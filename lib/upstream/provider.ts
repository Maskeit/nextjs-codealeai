// Solo servidor. Carga proveedores/modelos de la base y arma URLs y cabeceras.
import { db } from "@/lib/db"
import type { Model, Provider, ProviderEndpoint } from "@/lib/generated/prisma/client"
import { toProtocol, type ModelProtocol } from "@/lib/protocols"
import { decryptSecret, EncryptionConfigError } from "@/lib/secret-box"
import { UpstreamError } from "@/lib/upstream/errors"

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

// Sufijos de endpoint que el usuario pudo haber pegado en la Base URL.
const ENDPOINT_SUFFIXES = ["/chat/completions", "/messages", "/responses"]

// baseUrl puede venir con o sin el sufijo del endpoint; se quita y se agrega `path`.
export function buildEndpoint(baseUrl: string, path: string): string {
  let url: URL
  try {
    url = new URL(baseUrl.trim())
  } catch {
    throw new UpstreamError("invalid_base_url", 400)
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new UpstreamError("base_url_not_http", 400)
  }

  let base = url.pathname.replace(/\/+$/, "")
  const suffix = ENDPOINT_SUFFIXES.find((item) => base.endsWith(item))
  if (suffix) base = base.slice(0, -suffix.length)
  url.pathname = `${base}${path.startsWith("/") ? path : `/${path}`}`
  return url.toString()
}

export function parseExtraHeaders(raw: string | null): Record<string, string> {
  if (!raw) return {}
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed)) return {}
    return Object.fromEntries(
      Object.entries(parsed).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string"
      )
    )
  } catch {
    return {}
  }
}

// Campos de conexión que pueden variar por protocolo.
interface EndpointFields {
  baseUrl: string
  authHeader: string
  authScheme: string | null
  extraHeaders: string | null
}

// Endpoint a usar para `protocol`: el principal del proveedor, o el adicional
// configurado para ese protocolo (con su propia URL y autenticación).
export function resolveEndpoint(
  provider: Provider & { endpoints: ProviderEndpoint[] },
  protocol: ModelProtocol
): EndpointFields {
  if (toProtocol(provider.protocol) === protocol) return provider
  const endpoint = provider.endpoints.find((item) => item.protocol === protocol)
  if (!endpoint) {
    throw new UpstreamError("protocol_not_configured", 400, {
      params: { name: provider.name, protocol },
    })
  }
  return endpoint
}

// Cabeceras extra + autenticación. Exige que el proveedor esté activo y con clave.
export function buildAuthHeaders(
  provider: Provider,
  endpoint: EndpointFields = provider
): Record<string, string> {
  if (!provider.isActive) {
    throw new UpstreamError("provider_disabled", 400, { params: { name: provider.name } })
  }
  if (!provider.apiKey) {
    throw new UpstreamError("missing_api_key", 400, { params: { name: provider.name } })
  }
  // La key vive cifrada en la base; solo se descifra aquí, justo antes de usarla.
  let apiKey: string
  try {
    apiKey = decryptSecret(provider.apiKey)
  } catch (error) {
    console.error(error)
    const code = error instanceof EncryptionConfigError ? "encryption_not_configured" : "key_decrypt_failed"
    throw new UpstreamError(code, 500, { params: { name: provider.name } })
  }
  return {
    ...parseExtraHeaders(endpoint.extraHeaders),
    [endpoint.authHeader]: endpoint.authScheme ? `${endpoint.authScheme} ${apiKey}` : apiKey,
  }
}

export interface ProviderContext {
  provider: Provider
  protocol: ModelProtocol
  // Base URL del endpoint que corresponde a `protocol`
  baseUrl: string
  headers: Record<string, string>
}

export interface ModelContext extends ProviderContext {
  model: Model
}

export async function getProviderContext(providerId: string): Promise<ProviderContext> {
  const provider = await db.provider.findUnique({ where: { id: providerId } })
  if (!provider) throw new UpstreamError("provider_not_found", 404)
  return {
    provider,
    protocol: toProtocol(provider.protocol),
    baseUrl: provider.baseUrl,
    headers: buildAuthHeaders(provider),
  }
}

export async function getModelContext(modelId: string): Promise<ModelContext> {
  const model = await db.model.findUnique({
    where: { id: modelId },
    include: { provider: { include: { endpoints: true } } },
  })
  if (!model) throw new UpstreamError("model_not_found", 404)
  const { provider, ...rest } = model
  const protocol = toProtocol(rest.protocol ?? provider.protocol)
  const endpoint = resolveEndpoint(provider, protocol)
  return {
    model: rest,
    provider,
    protocol,
    baseUrl: endpoint.baseUrl,
    headers: buildAuthHeaders(provider, endpoint),
  }
}
