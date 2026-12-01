// Hash de contraseñas con scrypt (node:crypto, sin dependencias).
// Autocontenido a propósito: lo importan también prisma/seed.ts y scripts/users.ts.
import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto"

const N = 2 ** 15
const R = 8
const P = 1
const KEY_LENGTH = 64
export const MIN_PASSWORD_LENGTH = 12
// Tope para que una contraseña enorme no sirva para agotar la CPU.
export const MAX_PASSWORD_LENGTH = 256

function derive(password: string, salt: Buffer, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEY_LENGTH, { ...options, maxmem: 256 * 1024 * 1024 }, (error, key) =>
      error ? reject(error) : resolve(key)
    )
  })
}

// Formato: scrypt$N$r$p$salt(base64)$hash(base64)
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await derive(password, salt, { N, r: R, p: P })
  return ["scrypt", N, R, P, salt.toString("base64"), key.toString("base64")].join("$")
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, n, r, p, salt, hash] = stored.split("$")
  if (scheme !== "scrypt" || !n || !r || !p || !salt || !hash) return false
  try {
    const expected = Buffer.from(hash, "base64")
    const key = await derive(password, Buffer.from(salt, "base64"), {
      N: Number(n),
      r: Number(r),
      p: Number(p),
    })
    return key.length === expected.length && timingSafeEqual(key, expected)
  } catch {
    return false
  }
}

// Mensaje de error si la contraseña no cumple la política; undefined si es válida.
export function checkPasswordPolicy(password: string): string | undefined {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return `La contraseña no puede superar ${MAX_PASSWORD_LENGTH} caracteres.`
  }
  return undefined
}
