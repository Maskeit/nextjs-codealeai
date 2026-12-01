// Gestión manual de usuarios (lista blanca). No hay registro público.
//
//   pnpm users create <email>     crea un usuario (pide la contraseña sin mostrarla)
//   pnpm users passwd <email>     cambia la contraseña
//   pnpm users disable <email>    revoca el acceso (las sesiones abiertas dejan de valer)
//   pnpm users enable <email>     lo reactiva
//   pnpm users delete <email>     lo elimina
//   pnpm users list               lista los usuarios
//
// Para automatizar, la contraseña puede venir en USER_PASSWORD (así no queda en el historial).
// En Docker/Coolify: abre una terminal del contenedor y ejecuta `pnpm users create <email>`.
import "dotenv/config"
import { createInterface } from "node:readline/promises"
import { Writable } from "node:stream"

import { checkPasswordPolicy, hashPassword } from "../lib/auth/password"
import { createPrismaClient } from "../lib/prisma-client"

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

async function askHidden(question: string): Promise<string> {
  let muted = false
  const output = new Writable({
    write(chunk, encoding, callback) {
      if (!muted) process.stdout.write(chunk, encoding)
      callback()
    },
  })
  const rl = createInterface({ input: process.stdin, output, terminal: true })
  process.stdout.write(question)
  muted = true
  const answer = await rl.question("")
  muted = false
  rl.close()
  process.stdout.write("\n")
  return answer
}

async function readPassword(confirm: boolean): Promise<string> {
  const fromEnv = process.env.USER_PASSWORD
  const password = fromEnv ?? (await askHidden("Contraseña: "))
  const problem = checkPasswordPolicy(password)
  if (problem) throw new Error(problem)
  if (confirm && fromEnv === undefined && (await askHidden("Repite la contraseña: ")) !== password) {
    throw new Error("Las contraseñas no coinciden.")
  }
  return password
}

function normalizeEmail(value: string | undefined): string {
  const email = (value ?? "").trim().toLowerCase()
  if (!EMAIL_PATTERN.test(email)) throw new Error("Indica un email válido.")
  return email
}

async function main() {
  const db = createPrismaClient()
  const [command, arg] = process.argv.slice(2)

  try {
    switch (command) {
      case "create": {
        const email = normalizeEmail(arg)
        if (await db.user.findUnique({ where: { email } })) throw new Error(`Ya existe ${email}.`)
        const passwordHash = await hashPassword(await readPassword(true))
        await db.user.create({ data: { email, passwordHash } })
        console.log(`Usuario creado: ${email}`)
        break
      }
      case "passwd": {
        const email = normalizeEmail(arg)
        if (!(await db.user.findUnique({ where: { email } }))) throw new Error(`No existe ${email}.`)
        const passwordHash = await hashPassword(await readPassword(true))
        await db.user.update({ where: { email }, data: { passwordHash } })
        console.log(`Contraseña actualizada: ${email}`)
        break
      }
      case "disable":
      case "enable": {
        const email = normalizeEmail(arg)
        await db.user.update({ where: { email }, data: { isActive: command === "enable" } })
        console.log(`${command === "enable" ? "Activado" : "Desactivado"}: ${email}`)
        break
      }
      case "delete": {
        const email = normalizeEmail(arg)
        await db.user.delete({ where: { email } })
        console.log(`Eliminado: ${email}`)
        break
      }
      case "list": {
        const users = await db.user.findMany({ orderBy: { createdAt: "asc" } })
        if (users.length === 0) console.log("No hay usuarios.")
        for (const user of users) {
          const last = user.lastLoginAt ? user.lastLoginAt.toISOString() : "nunca"
          console.log(`${user.isActive ? "activo  " : "inactivo"}  ${user.email}  (último acceso: ${last})`)
        }
        break
      }
      default:
        console.log("Uso: pnpm users <create|passwd|disable|enable|delete> <email>  |  pnpm users list")
        process.exitCode = command ? 1 : 0
    }
  } finally {
    await db.$disconnect()
  }
}

main().catch((error: unknown) => {
  const code = (error as { code?: string }).code
  console.error(code === "P2025" ? "No existe ese usuario." : error instanceof Error ? error.message : error)
  process.exit(1)
})
