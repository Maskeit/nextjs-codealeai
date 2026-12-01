// Protocolos de request/stream soportados (seguro en cliente y servidor).
// - openai:           POST /chat/completions (OpenAI y compatibles: Kimi, Qwen, DeepSeek...)
// - openai-responses: POST /responses (Responses API)
// - anthropic:        POST /messages (Anthropic Messages API)
export const PROTOCOLS = ["openai", "openai-responses", "anthropic"] as const

export type ModelProtocol = (typeof PROTOCOLS)[number]

export function isProtocol(value: unknown): value is ModelProtocol {
  return typeof value === "string" && (PROTOCOLS as readonly string[]).includes(value)
}

export function toProtocol(value: string): ModelProtocol {
  return isProtocol(value) ? value : "openai"
}
