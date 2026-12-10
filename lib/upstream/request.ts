// Validación del body { modelId, messages } que envía el chat.
import type { ModelMessage } from "@/lib/model-api"
import { isReasoningEffort, type ReasoningEffort } from "@/lib/reasoning"

export interface ChatRequestBody {
  modelId: string
  messages: ModelMessage[]
  effort?: ReasoningEffort
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

export function parseChatRequest(value: unknown): ChatRequestBody | undefined {
  if (
    !isRecord(value) ||
    typeof value.modelId !== "string" ||
    !value.modelId.trim() ||
    !Array.isArray(value.messages)
  ) {
    return undefined
  }

  const messages = value.messages.filter(
    (message): message is ModelMessage =>
      isRecord(message) &&
      (message.role === "user" || message.role === "assistant") &&
      typeof message.content === "string"
  )

  if (messages.length !== value.messages.length) {
    return undefined
  }

  if (value.effort !== undefined && !isReasoningEffort(value.effort)) {
    return undefined
  }

  return { modelId: value.modelId.trim(), messages, effort: value.effort }
}
