import axios from "axios"

import type { ModelProtocol } from "@/lib/protocols"
import type { ReasoningEffort } from "@/lib/reasoning"

export type { ModelProtocol } from "@/lib/protocols"

// Modelo seleccionable en el chat (viene de la base, sin la API key)
export interface ChatModelOption {
  id: string
  name: string
  providerId: string
  providerName: string
  protocol: ModelProtocol
  supportsReasoningEffort: boolean
}

export interface ModelMessage {
  role: "user" | "assistant"
  content: string
}

interface StreamModelOptions {
  protocol: ModelProtocol
  modelId: string
  messages: ModelMessage[]
  effort?: ReasoningEffort
  signal: AbortSignal
  onToken: (token: string) => void
  // Resumen del razonamiento del modelo (no cuenta como respuesta)
  onReasoning?: (token: string) => void
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function getTextDelta(protocol: ModelProtocol, value: unknown): string {
  if (!isRecord(value)) {
    return ""
  }

  if (
    protocol === "anthropic" &&
    value.type === "content_block_delta" &&
    isRecord(value.delta) &&
    typeof value.delta.text === "string"
  ) {
    return value.delta.text
  }

  // Responses API: { type: "response.output_text.delta", delta: "..." }
  if (value.type === "response.output_text.delta") {
    return typeof value.delta === "string" ? value.delta : ""
  }

  const choices = value.choices
  if (!Array.isArray(choices) || !isRecord(choices[0])) {
    return ""
  }

  const delta = choices[0].delta
  if (!isRecord(delta)) {
    return ""
  }

  if (typeof delta.content === "string") {
    return delta.content
  }

  if (Array.isArray(delta.content)) {
    return delta.content
      .filter(
        (part): part is Record<string, unknown> =>
          isRecord(part) && typeof part.text === "string"
      )
      .map((part) => (typeof part.text === "string" ? part.text : ""))
      .join("")
  }

  return ""
}

// Texto de razonamiento ("hilo de pensamiento") de un evento del stream.
function getReasoningDelta(protocol: ModelProtocol, value: unknown): string {
  if (!isRecord(value)) return ""

  // Anthropic: { type: "content_block_delta", delta: { type: "thinking_delta", thinking } }
  if (
    protocol === "anthropic" &&
    value.type === "content_block_delta" &&
    isRecord(value.delta) &&
    typeof value.delta.thinking === "string"
  ) {
    return value.delta.thinking
  }

  // Responses API
  if (
    value.type === "response.reasoning_summary_text.delta" ||
    value.type === "response.reasoning_text.delta"
  ) {
    return typeof value.delta === "string" ? value.delta : ""
  }

  // Chat completions: delta.reasoning_content (Kimi, DeepSeek, Qwen) o delta.reasoning (OpenRouter)
  const choices = value.choices
  if (!Array.isArray(choices) || !isRecord(choices[0]) || !isRecord(choices[0].delta)) {
    return ""
  }
  const { reasoning_content, reasoning } = choices[0].delta
  if (typeof reasoning_content === "string") return reasoning_content
  return typeof reasoning === "string" ? reasoning : ""
}

function getFullResponseText(protocol: ModelProtocol, value: unknown): string {
  if (!isRecord(value)) {
    return ""
  }

  if (
    protocol === "anthropic" &&
    Array.isArray(value.content)
  ) {
    return value.content
      .filter(
        (part): part is Record<string, unknown> =>
          isRecord(part) && part.type === "text" && typeof part.text === "string"
      )
      .map((part) => (typeof part.text === "string" ? part.text : ""))
      .join("")
  }

  // Responses API: output[].content[] con type "output_text"
  if (protocol === "openai-responses") {
    if (typeof value.output_text === "string") return value.output_text
    if (!Array.isArray(value.output)) return ""
    return value.output
      .flatMap((item) => (isRecord(item) && Array.isArray(item.content) ? item.content : []))
      .filter(
        (part): part is Record<string, unknown> =>
          isRecord(part) && part.type === "output_text" && typeof part.text === "string"
      )
      .map((part) => String(part.text))
      .join("")
  }

  const choices = value.choices
  if (!Array.isArray(choices) || !isRecord(choices[0])) {
    return ""
  }

  const message = choices[0].message
  return isRecord(message) && typeof message.content === "string"
    ? message.content
    : ""
}

// Error con clave de traducción (errors.<key>); getModelErrorMessage la resuelve.
// `detail` conserva el mensaje original del proveedor, si lo hubo.
export class ModelError extends Error {
  constructor(
    readonly key: string,
    readonly params?: Record<string, string>,
    readonly detail?: string
  ) {
    super(detail ?? key)
  }
}

// Error enviado dentro del stream. Formatos:
// OpenAI / compatibles: { error: { message } }
// Anthropic:            { type: "error", error: { type, message } }
// Responses API:        { type: "error", message, code } | { type: "response.failed", response: { error } }
function getStreamError(value: unknown): ModelError | undefined {
  if (!isRecord(value)) return undefined

  let source: unknown
  if (isRecord(value.error)) source = value.error
  else if (value.type === "error") source = value
  else if (value.type === "response.failed" && isRecord(value.response)) {
    source = value.response.error ?? {}
  } else return undefined

  const message =
    isRecord(source) && typeof source.message === "string" ? source.message : undefined
  return new ModelError("provider_error", undefined, message)
}

type Translate = (key: string, vars?: Record<string, string | number>) => string

export async function streamModelResponse({
  protocol,
  modelId,
  messages,
  effort,
  signal,
  onToken,
  onReasoning,
}: StreamModelOptions): Promise<void> {
  let buffer = ""
  let receivedLength = 0
  let receivedSseFrame = false
  let receivedDelta = false
  let parseError: Error | undefined
  let incompleteReason: string | undefined

  function processLine(line: string) {
    if (!line.startsWith("data:")) {
      return
    }

    const data = line.slice(5).trim()
    if (!data || data === "[DONE]") {
      return
    }

    receivedSseFrame = true
    let payload: unknown

    try {
      payload = JSON.parse(data)
    } catch {
      parseError = new ModelError("invalid_event")
      return
    }

    const streamError = getStreamError(payload)
    if (streamError) {
      parseError = streamError
      return
    }

    // Responses API: el stream puede cortarse (p. ej. el razonamiento agotó max_output_tokens)
    if (isRecord(payload) && payload.type === "response.incomplete" && isRecord(payload.response)) {
      const details = payload.response.incomplete_details
      incompleteReason =
        isRecord(details) && typeof details.reason === "string" ? details.reason : "unknown"
    }

    const reasoning = getReasoningDelta(protocol, payload)
    if (reasoning) onReasoning?.(reasoning)

    const token = getTextDelta(protocol, payload)
    if (token) {
      receivedDelta = true
      onToken(token)
    }
  }

  function processText(text: string) {
    const fragment = text.slice(receivedLength)
    receivedLength = text.length
    buffer += fragment

    const lines = buffer.split(/\r?\n/)
    buffer = lines.pop() ?? ""
    lines.forEach(processLine)
  }

  const response = await axios.post<string>(
    "/api/chat",
    { modelId, messages, ...(effort ? { effort } : {}) },
    {
      adapter: "xhr",
      headers: {
        "Content-Type": "application/json",
      },
      responseType: "text",
      signal,
      onDownloadProgress: ({ event }) => {
        const xhr = event?.target
        if (xhr instanceof XMLHttpRequest) {
          processText(xhr.responseText)
        }
      },
    }
  )

  if (typeof response.data === "string") {
    processText(response.data)
  }
  if (buffer.trim()) {
    processLine(buffer)
  }
  if (parseError) {
    throw parseError
  }

  if (!receivedSseFrame && typeof response.data === "string") {
    let payload: unknown
    try {
      payload = JSON.parse(response.data)
    } catch {
      throw new ModelError("unparseable_response")
    }

    const text = getFullResponseText(protocol, payload)
    if (text) {
      onToken(text)
      receivedDelta = true
    }
  }

  if (!receivedDelta) {
    throw new ModelError(
      "empty_response",
      undefined,
      incompleteReason ? `response.incomplete: ${incompleteReason}` : undefined
    )
  }
}

// Mensaje listo para mostrar. Los errores con código (del servidor o ModelError)
// se traducen con `t`; si el proveedor dio un detalle, se agrega entre paréntesis.
// Sirve para cualquier llamada axios a /api/* que use el formato de lib/upstream/errors.
export function getModelErrorMessage(error: unknown, t: Translate): string {
  function compose(code: string, params?: unknown, detail?: unknown): string {
    const key = `errors.${code}`
    const translated = t(key, isRecord(params) ? (params as Record<string, string>) : undefined)
    const extra = typeof detail === "string" && detail.trim() ? detail.trim() : ""
    if (translated === key) return extra || t("errors.unexpected")
    return extra && extra !== code ? `${translated} (${extra})` : translated
  }

  if (error instanceof ModelError) {
    return compose(error.key, error.params, error.detail)
  }

  if (axios.isAxiosError(error)) {
    const rawData: unknown = error.response?.data
    let responseData: unknown = rawData
    if (typeof rawData === "string") {
      try {
        responseData = JSON.parse(rawData)
      } catch {
        if (rawData.trim()) {
          return rawData
        }
      }
    }

    if (isRecord(responseData) && isRecord(responseData.error)) {
      const { code, message, params, providerMessage } = responseData.error
      if (typeof code === "string") {
        return compose(code, params, providerMessage)
      }
      if (typeof message === "string") {
        return message
      }
    }

    if (!error.response) return t("errors.connect_failed")
    if (error.response.status === 401) return t("errors.api_key_rejected")
    return error.message || t("errors.request_failed")
  }

  return error instanceof Error ? error.message : t("errors.unexpected")
}
