// Solo servidor. Consultas de proveedores/modelos para /config y el chat.
// Nunca devuelve la API key completa: solo si existe y sus últimos 4 caracteres.
import { connection } from "next/server"

import { requireUser } from "@/lib/auth/session"
import { db } from "@/lib/db"
import type { ChatModelOption } from "@/lib/model-api"
import { isProtocol, toProtocol, type ModelProtocol } from "@/lib/protocols"

export interface EndpointView {
  id: string
  protocol: ModelProtocol
  baseUrl: string
  authHeader: string
  authScheme: string | null
  extraHeaders: string | null
}

export interface ModelView {
  id: string
  apiModelId: string
  displayName: string
  inputPricePerMTok: number
  outputPricePerMTok: number
  supportsReasoningEffort: boolean
  // null = protocolo principal del proveedor
  protocol: ModelProtocol | null
  extraBody: string | null
}

export interface ProviderView {
  id: string
  name: string
  slug: string
  protocol: ModelProtocol
  baseUrl: string
  hasKey: boolean
  keyHint: string | null
  authHeader: string
  authScheme: string | null
  extraHeaders: string | null
  maxTokens: number
  isActive: boolean
  endpoints: EndpointView[]
  models: ModelView[]
}

export async function listProviders(): Promise<ProviderView[]> {
  await connection() // datos por petición, nunca prerenderizados
  await requireUser()
  const rows = await db.provider.findMany({
    orderBy: { createdAt: "asc" },
    include: {
      models: { orderBy: { createdAt: "asc" } },
      endpoints: { orderBy: { createdAt: "asc" } },
    },
  })

  return rows.map((provider) => ({
    id: provider.id,
    name: provider.name,
    slug: provider.slug,
    protocol: toProtocol(provider.protocol),
    baseUrl: provider.baseUrl,
    hasKey: Boolean(provider.apiKey),
    keyHint: provider.apiKey ? provider.apiKey.slice(-4) : null,
    authHeader: provider.authHeader,
    authScheme: provider.authScheme,
    extraHeaders: provider.extraHeaders,
    maxTokens: provider.maxTokens,
    isActive: provider.isActive,
    endpoints: provider.endpoints.map((endpoint) => ({
      id: endpoint.id,
      protocol: toProtocol(endpoint.protocol),
      baseUrl: endpoint.baseUrl,
      authHeader: endpoint.authHeader,
      authScheme: endpoint.authScheme,
      extraHeaders: endpoint.extraHeaders,
    })),
    models: provider.models.map((model) => ({
      id: model.id,
      apiModelId: model.apiModelId,
      displayName: model.displayName,
      inputPricePerMTok: model.inputPricePerMTok,
      outputPricePerMTok: model.outputPricePerMTok,
      supportsReasoningEffort: model.supportsReasoningEffort,
      protocol: model.protocol && isProtocol(model.protocol) ? model.protocol : null,
      extraBody: model.extraBody,
    })),
  }))
}

// Modelos disponibles en el chat: proveedor activo y con clave guardada.
export async function listChatModels(): Promise<ChatModelOption[]> {
  await connection()
  await requireUser()
  const rows = await db.model.findMany({
    where: { provider: { isActive: true, apiKey: { not: null } } },
    orderBy: [{ provider: { createdAt: "asc" } }, { createdAt: "asc" }],
    include: { provider: { include: { endpoints: true } } },
  })

  return rows
    .filter((model) => model.provider.apiKey)
    .map((model) => ({
      id: model.id,
      name: model.displayName,
      providerId: model.providerId,
      providerName: model.provider.name,
      protocol: toProtocol(model.protocol ?? model.provider.protocol),
      supportsReasoningEffort: model.supportsReasoningEffort,
    }))
}
