// Solo servidor. Errores normalizados hacia el cliente: siempre
// { error: { code, message, status, params?, providerMessage?, retryAfter? } }.
// El cliente traduce `code` con errors.<code> y muestra providerMessage como detalle.

export interface UpstreamErrorOptions {
  params?: Record<string, string>
  // Mensaje original del proveedor (si lo hubo)
  providerMessage?: string
  // Segundos sugeridos antes de reintentar (429)
  retryAfter?: number
}

export class UpstreamError extends Error {
  readonly params?: Record<string, string>
  readonly providerMessage?: string
  readonly retryAfter?: number

  constructor(
    readonly code: string,
    readonly status = 400,
    options: UpstreamErrorOptions = {}
  ) {
    super(options.providerMessage ?? code)
    this.params = options.params
    this.providerMessage = options.providerMessage
    this.retryAfter = options.retryAfter
  }

  get retryable(): boolean {
    return this.status === 429 || this.status >= 500
  }
}

// El cliente cortó la petición: no es un error que haya que mostrar.
export class ClientAbortError extends Error {
  constructor() {
    super("aborted")
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

// Extrae el mensaje de los formatos conocidos:
// OpenAI / compatibles: { error: { message, code, type } }
// Anthropic:            { type: "error", error: { type, message } }
// Kimi / Moonshot:      { error: { message, type } } o { code, message, status: false }
export function extractProviderMessage(body: unknown): string | undefined {
  if (typeof body === "string") {
    const text = body.trim()
    if (!text) return undefined
    try {
      return extractProviderMessage(JSON.parse(text))
    } catch {
      return text.slice(0, 500)
    }
  }
  if (!isRecord(body)) return undefined

  const error = body.error
  if (typeof error === "string") return error
  if (isRecord(error)) {
    if (typeof error.message === "string") return error.message
    if (typeof error.type === "string") return error.type
  }
  if (typeof body.message === "string") return body.message
  if (typeof body.detail === "string") return body.detail
  return undefined
}

function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined
  const seconds = Number(value)
  if (Number.isFinite(seconds)) return Math.max(0, Math.round(seconds))
  const date = Date.parse(value)
  return Number.isNaN(date) ? undefined : Math.max(0, Math.round((date - Date.now()) / 1000))
}

// Convierte una respuesta HTTP no-ok del proveedor en un UpstreamError.
export async function fromUpstreamResponse(response: Response): Promise<UpstreamError> {
  let text = ""
  try {
    text = await response.text()
  } catch {
    // Sin cuerpo legible.
  }
  const providerMessage = extractProviderMessage(text)
  const retryAfter = parseRetryAfter(response.headers.get("retry-after"))
  const status = response.status
  const mentionsModel = /model/i.test(providerMessage ?? "")

  let code: string
  if (status === 401 || status === 403) code = "api_key_rejected"
  else if (status === 402) code = "insufficient_balance"
  else if (status === 404) code = mentionsModel ? "model_not_found_upstream" : "endpoint_not_found"
  else if (status === 408 || status === 504) code = "timeout"
  else if (status === 413) code = "payload_too_large"
  else if (status === 429) code = "rate_limited"
  else if (status >= 500) code = "provider_unavailable"
  else if (status === 400 && mentionsModel && /not (found|exist)|invalid model/i.test(providerMessage ?? ""))
    code = "model_not_found_upstream"
  else code = "bad_request"

  return new UpstreamError(code, status, {
    providerMessage,
    retryAfter,
    params: retryAfter !== undefined ? { seconds: String(retryAfter) } : undefined,
  })
}

// Errores de red de fetch (undici): el código real viene en error.cause.code.
export function fromNetworkError(error: unknown): UpstreamError {
  const cause = isRecord(error) && isRecord(error.cause) ? error.cause : undefined
  const causeCode = typeof cause?.code === "string" ? cause.code : ""
  const name = error instanceof Error ? error.name : ""
  const detail =
    (typeof cause?.message === "string" && cause.message) ||
    (error instanceof Error ? error.message : undefined)

  let code = "connect_failed"
  if (name === "TimeoutError" || causeCode === "UND_ERR_CONNECT_TIMEOUT" || causeCode === "ETIMEDOUT")
    code = "timeout"
  else if (causeCode === "ENOTFOUND" || causeCode === "EAI_AGAIN") code = "dns_failed"
  else if (/CERT|SSL|TLS|SELF_SIGNED/i.test(causeCode)) code = "tls_error"

  return new UpstreamError(code, code === "timeout" ? 504 : 502, {
    providerMessage: detail,
  })
}

export function errorBody(error: UpstreamError) {
  return {
    error: {
      code: error.code,
      message: error.providerMessage ?? error.code,
      status: error.status,
      params: error.params,
      providerMessage: error.providerMessage,
      retryAfter: error.retryAfter,
    },
  }
}

// Respuesta JSON uniforme para cualquier error (los desconocidos son 500 "unexpected").
export function errorResponse(error: unknown): Response {
  if (error instanceof ClientAbortError) return new Response(null, { status: 499 })
  const normalized =
    error instanceof UpstreamError
      ? error
      : new UpstreamError("unexpected", 500, {
          providerMessage: error instanceof Error ? error.message : undefined,
        })
  if (!(error instanceof UpstreamError)) console.error(error)

  const headers: Record<string, string> = { "Cache-Control": "no-store" }
  if (normalized.retryAfter !== undefined) headers["Retry-After"] = String(normalized.retryAfter)
  return Response.json(errorBody(normalized), { status: normalized.status, headers })
}
