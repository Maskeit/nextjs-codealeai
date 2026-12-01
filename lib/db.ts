// Solo servidor: route handlers, server components y server actions.
// No importar desde componentes "use client" (contiene acceso a la base y API keys).
import type { PrismaClient } from "@/lib/generated/prisma/client"
import { createPrismaClient } from "@/lib/prisma-client"

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient }

// Se crea en la primera consulta, no al importar: así `next build` funciona
// sin DATABASE_URL (en Docker la base solo existe al ejecutar el contenedor).
function getClient(): PrismaClient {
  if (!globalForPrisma.prisma) globalForPrisma.prisma = createPrismaClient()
  return globalForPrisma.prisma
}

export const db = new Proxy({} as PrismaClient, {
  get(_target, property) {
    const client = getClient()
    const value: unknown = Reflect.get(client, property, client)
    return typeof value === "function" ? value.bind(client) : value
  },
})
