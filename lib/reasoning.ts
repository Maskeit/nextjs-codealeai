// Nivel de esfuerzo de razonamiento (seguro en cliente y servidor).
export const REASONING_EFFORTS = ["low", "medium", "high"] as const

export type ReasoningEffort = (typeof REASONING_EFFORTS)[number]

export function isReasoningEffort(value: unknown): value is ReasoningEffort {
  return typeof value === "string" && (REASONING_EFFORTS as readonly string[]).includes(value)
}
