import type { ModelMessage } from "@/lib/model-api"
import type { ReasoningEffort } from "@/lib/reasoning"
import { requireApiUser } from "@/lib/auth/session"
import { errorResponse, fromUpstreamResponse, UpstreamError } from "@/lib/upstream/errors"
import { ClientAbortError, upstreamFetch } from "@/lib/upstream/fetch"
import { buildEndpoint, getModelContext, type ModelContext } from "@/lib/upstream/provider"
import { parseChatRequest } from "@/lib/upstream/request"
import {
  createUsageTracker,
  recordUsage,
  type UsageContext,
  type UsageStatus,
} from "@/lib/usage"

interface UpstreamRequest {
  url: string
  headers: Record<string, string>
  body: Record<string, unknown>
  usage: UsageContext
}

const ENDPOINTS = {
  openai: "/chat/completions",
  "openai-responses": "/responses",
  anthropic: "/messages",
} as const

// Parámetros extra del modelo (JSON). Pisan los que arma la app: sirven para
// desactivar el razonamiento u otras opciones propias de cada proveedor.
function parseExtraBody(raw: string | null): Record<string, unknown> {
  if (!raw) return {}
  try {
    const parsed: unknown = JSON.parse(raw)
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {}
  } catch {
    return {}
  }
}

function buildRequest(
  { model, provider, protocol, baseUrl, headers }: ModelContext,
  messages: ModelMessage[],
  effort?: ReasoningEffort
): UpstreamRequest {
  const url = buildEndpoint(baseUrl, ENDPOINTS[protocol])
  const usage: UsageContext = {
    providerId: provider.id,
    modelId: model.id,
    inputPricePerMTok: model.inputPricePerMTok,
    outputPricePerMTok: model.outputPricePerMTok,
  }

  if (protocol === "anthropic") {
    return {
      url,
      headers,
      usage,
      body: {
        model: model.apiModelId,
        max_tokens: provider.maxTokens,
        stream: true,
        messages,
        ...(effort ? { output_config: { effort } } : {}),
      },
    }
  }

  if (protocol === "openai-responses") {
    return {
      url,
      headers,
      usage,
      body: {
        model: model.apiModelId,
        input: messages,
        stream: true,
        // Sin esto, cada respuesta quedaría guardada en el proveedor.
        store: false,
        max_output_tokens: provider.maxTokens,
        ...(effort ? { reasoning: { effort } } : {}),
      },
    }
  }

  // OpenAI exige max_completion_tokens en sus modelos nuevos; el resto de
  // endpoints compatibles (Kimi, Qwen, etc.) usan max_tokens.
  const isOpenAI = new URL(url).hostname === "api.openai.com"
  return {
    url,
    headers,
    usage,
    body: {
      model: model.apiModelId,
      messages,
      stream: true,
      // Sin esto OpenAI y compatibles no envían el uso en el stream.
      stream_options: { include_usage: true },
      ...(effort ? { reasoning_effort: effort } : {}),
      ...(isOpenAI
        ? { max_completion_tokens: provider.maxTokens }
        : { max_tokens: provider.maxTokens }),
    },
  }
}

// Reenvía el stream tal cual al cliente y, mientras pasa, cuenta los tokens.
// El registro se guarda una sola vez: al terminar, al fallar o si el cliente
// corta la respuesta (en ese caso con lo capturado hasta ese momento).
function trackUsage(
  upstream: ReadableStream<Uint8Array>,
  context: UsageContext,
  startedAt: number
): ReadableStream<Uint8Array> {
  const reader = upstream.getReader()
  const decoder = new TextDecoder()
  const tracker = createUsageTracker()
  let recorded = false

  function record(status: UsageStatus) {
    if (recorded) return
    recorded = true
    const usage = tracker.finish()
    // Error dentro del stream (sobrecarga, contenido bloqueado...): cuenta como error.
    const finalStatus = status === "success" && tracker.failed() ? "error" : status
    // Cortado sin ningún dato de uso: no hay nada relevante que guardar.
    if (!usage && finalStatus === "aborted") return
    if (!usage && finalStatus === "success") {
      console.warn(
        "El proveedor no devolvió información de uso; no se registró la petición."
      )
      return
    }
    void recordUsage(context, usage, { status: finalStatus, startedAt })
  }

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { done, value } = await reader.read()
        if (done) {
          tracker.push(decoder.decode())
          record("success")
          controller.close()
          return
        }
        tracker.push(decoder.decode(value, { stream: true }))
        controller.enqueue(value)
      } catch (error) {
        record("aborted")
        controller.error(error)
      }
    },
    cancel(reason) {
      record("aborted")
      return reader.cancel(reason)
    },
  })
}

export async function POST(request: Request) {
  try {
    await requireApiUser()
  } catch (error) {
    return errorResponse(error)
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return errorResponse(new UpstreamError("invalid_json", 400))
  }

  const chatRequest = parseChatRequest(body)
  if (!chatRequest) {
    return errorResponse(new UpstreamError("missing_data", 400))
  }

  let upstreamRequest: UpstreamRequest
  try {
    const context = await getModelContext(chatRequest.modelId)
    const built = buildRequest(
      context,
      chatRequest.messages,
      // Solo se envía si el modelo está marcado como compatible
      context.model.supportsReasoningEffort ? chatRequest.effort : undefined
    )
    upstreamRequest = {
      ...built,
      body: { ...built.body, ...parseExtraBody(context.model.extraBody) },
    }
  } catch (error) {
    return errorResponse(error)
  }

  const startedAt = Date.now()
  let upstream: Response
  try {
    upstream = await upstreamFetch(upstreamRequest.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        ...upstreamRequest.headers,
      },
      body: JSON.stringify(upstreamRequest.body),
      signal: request.signal,
    })
  } catch (error) {
    if (error instanceof ClientAbortError) {
      return new Response(null, { status: 499 })
    }
    void recordUsage(upstreamRequest.usage, undefined, { status: "error", startedAt })
    return errorResponse(error)
  }

  if (!upstream.ok) {
    void recordUsage(upstreamRequest.usage, undefined, { status: "error", startedAt })
    return errorResponse(await fromUpstreamResponse(upstream))
  }

  if (!upstream.body) {
    return errorResponse(new UpstreamError("no_stream", 502))
  }

  return new Response(
    trackUsage(upstream.body, upstreamRequest.usage, startedAt),
    {
      status: upstream.status,
      headers: {
        "Content-Type":
          upstream.headers.get("content-type") ?? "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        "X-Accel-Buffering": "no",
      },
    }
  )
}
