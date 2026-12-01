// Crea el cliente de Prisma con el driver adapter de PostgreSQL.
// Lo usan lib/db.ts (app) y prisma/seed.ts, para no duplicar la configuración.
import { PrismaPg } from "@prisma/adapter-pg"

import { PrismaClient } from "./generated/prisma/client"

export function createPrismaClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error("DATABASE_URL no está definida (revisa .env)")
  }
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) })
}
