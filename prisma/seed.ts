// Proveedores y modelos iniciales (tomados del chat original).
// Idempotente: no pisa API keys, precios ni cambios que hayas hecho en /config.
// Los precios quedan en 0: rellénalos en /config para ver costos reales.
import "dotenv/config"
import { checkPasswordPolicy, hashPassword } from "../lib/auth/password"
import { createPrismaClient } from "../lib/prisma-client"
import {
  EncryptionConfigError,
  encryptSecret,
  isEncrypted,
  isEncryptionConfigured,
  keyHintOf,
} from "../lib/secret-box"

const db = createPrismaClient()

const providers = [
  {
    slug: "openai",
    name: "OpenAI",
    protocol: "openai",
    baseUrl: "https://api.openai.com/v1",
    authHeader: "Authorization",
    authScheme: "Bearer",
    models: [
      { apiModelId: "gpt-5", displayName: "GPT-5" },
      { apiModelId: "gpt-5-mini", displayName: "GPT-5 mini" },
    ],
  },
  {
    slug: "anthropic",
    name: "Anthropic",
    protocol: "anthropic",
    baseUrl: "https://api.anthropic.com/v1",
    authHeader: "x-api-key",
    authScheme: null,
    extraHeaders: JSON.stringify({ "anthropic-version": "2023-06-01" }),
    models: [
      { apiModelId: "claude-sonnet-4-5", displayName: "Claude Sonnet 4.5" },
      { apiModelId: "claude-haiku-4-5", displayName: "Claude Haiku 4.5" },
    ],
  },
  {
    slug: "oneprovider",
    name: "OneProvider",
    protocol: "anthropic",
    baseUrl: "https://api.oneprovider.dev/v1",
    authHeader: "x-api-key",
    authScheme: null,
    extraHeaders: JSON.stringify({ "anthropic-version": "2023-06-01" }),
    maxTokens: 1024,
    models: [
      { apiModelId: "claude-sonnet-5-5", displayName: "Claude Sonnet 5.5" },
      { apiModelId: "claude-opus-5-5", displayName: "Claude Opus 5.5" },
      { apiModelId: "claude-haiku-4-5", displayName: "Claude Haiku 4.5" },
    ],
  },
  {
    slug: "qwen",
    name: "Qwen",
    protocol: "openai",
    baseUrl: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
    authHeader: "Authorization",
    authScheme: "Bearer",
    models: [
      { apiModelId: "qwen-plus", displayName: "Qwen Plus" },
      { apiModelId: "qwen-max", displayName: "Qwen Max" },
    ],
  },
]

async function main() {
  for (const { models, ...data } of providers) {
    // update vacío: si el proveedor ya existe no se toca nada.
    const provider = await db.provider.upsert({
      where: { slug: data.slug },
      update: {},
      create: data,
    })
    for (const model of models) {
      await db.model.upsert({
        where: {
          providerId_apiModelId: {
            providerId: provider.id,
            apiModelId: model.apiModelId,
          },
        },
        update: {},
        create: { ...model, providerId: provider.id },
      })
    }
  }
  console.log(`Seed listo: ${providers.length} proveedores.`)
  // El usuario inicial va primero: un fallo al cifrar keys no debe dejarte sin poder entrar.
  await bootstrapAdmin()
  await protectApiKeys()
}

// Migra las API keys guardadas en texto plano (versiones anteriores) a su forma cifrada y
// rellena keyHint. Idempotente: lo ya cifrado no se toca. Si hay keys en claro y falta
// KEY_ENCRYPTION_SECRET, falla a propósito: la app no debe arrancar con keys sin proteger.
async function protectApiKeys() {
  const rows = await db.provider.findMany({
    where: { apiKey: { not: null } },
    select: { id: true, name: true, apiKey: true },
  })
  const legacy = rows.filter((row) => row.apiKey && !isEncrypted(row.apiKey))
  if (legacy.length === 0) return
  if (!isEncryptionConfigured()) throw new EncryptionConfigError()

  for (const row of legacy) {
    const plain = row.apiKey as string
    await db.provider.update({
      where: { id: row.id },
      data: { apiKey: encryptSecret(plain), keyHint: keyHintOf(plain) },
    })
    console.log(`API key de ${row.name} cifrada.`)
  }
}

// Primer usuario sin necesidad de terminal: define ADMIN_EMAIL y ADMIN_PASSWORD en el
// primer arranque. Solo crea la cuenta si no existe (nunca pisa una contraseña) y
// conviene quitar ADMIN_PASSWORD del entorno después.
async function bootstrapAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase()
  const password = process.env.ADMIN_PASSWORD
  if (!email && !password) return
  if (!email || !password) {
    console.warn("Usuario inicial omitido: define ADMIN_EMAIL y ADMIN_PASSWORD a la vez.")
    return
  }
  const problem = checkPasswordPolicy(password)
  if (problem) {
    console.warn(`Usuario inicial omitido: ${problem}`)
    return
  }
  if (await db.user.findUnique({ where: { email } })) {
    console.log(`Usuario inicial: ${email} ya existe, no se modifica.`)
    return
  }
  await db.user.create({ data: { email, passwordHash: await hashPassword(password) } })
  console.log(`Usuario inicial creado: ${email}`)
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
