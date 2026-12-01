// POST /api/chat/tokens { modelId, messages } -> { inputTokens }
// Estima los tokens de entrada con el endpoint del proveedor:
// - openai (Kimi/Moonshot y compatibles): POST /tokenizers/estimate-token-count
// - openai-responses:                     POST /responses/input_tokens
// - anthropic:                            POST /messages/count_tokens
import { requireApiUser } from "@/lib/auth/session"
import { errorResponse, UpstreamError } from "@/lib/upstream/errors"
import { upstreamJson } from "@/lib/upstream/fetch"
import { buildEndpoint, getModelContext } from "@/lib/upstream/provider"
import { parseChatRequest } from "@/lib/upstream/request"

const ENDPOINTS = {
  openai: "/tokenizers/estimate-token-count",
  "openai-responses": "/responses/input_tokens",
  anthropic: "/messages/count_tokens",
} as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function readCount(payload: unknown): number {
  const data = isRecord(payload) && isRecord(payload.data) ? payload.data : payload
  const count = isRecord(data) ? (data.total_tokens ?? data.input_tokens) : undefined
  if (typeof count !== "number") throw new UpstreamError("unparseable_response", 502)
  return count
}

export async function POST(request: Request) {
  try {
    await requireApiUser()
    const body = parseChatRequest(await request.json().catch(() => undefined))
    if (!body) throw new UpstreamError("missing_data", 400)

    const { model, provider, protocol, headers } = await getModelContext(body.modelId)
    const payload =
      protocol === "openai-responses"
        ? { model: model.apiModelId, input: body.messages }
        : { model: model.apiModelId, messages: body.messages }

    const result = await upstreamJson(buildEndpoint(provider.baseUrl, ENDPOINTS[protocol]), {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(payload),
      signal: request.signal,
      timeoutMs: 15_000,
    }).catch((error: unknown) => {
      if (error instanceof UpstreamError && (error.status === 404 || error.status === 405)) {
        throw new UpstreamError("unsupported_endpoint", 404)
      }
      throw error
    })

    return Response.json({ inputTokens: readCount(result) })
  } catch (error) {
    return errorResponse(error)
  }
}
