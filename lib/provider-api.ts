// Cliente de los endpoints utilitarios (/api/providers/*, /api/chat/tokens).
// Los errores usan el formato de lib/upstream/errors: muéstralos con getModelErrorMessage.
import axios from "axios"

import type { ModelMessage } from "@/lib/model-api"

export interface RemoteModel {
  id: string
  displayName: string
}

export interface BalanceView {
  available: number | null
  currency: string | null
}

export async function fetchRemoteModels(providerId: string): Promise<RemoteModel[]> {
  const { data } = await axios.get<{ models: RemoteModel[] }>(
    `/api/providers/${encodeURIComponent(providerId)}/models`
  )
  return data.models
}

export async function fetchBalance(providerId: string): Promise<BalanceView> {
  const { data } = await axios.get<BalanceView>(
    `/api/providers/${encodeURIComponent(providerId)}/balance`
  )
  return data
}

export async function estimateTokens(
  modelId: string,
  messages: ModelMessage[],
  signal?: AbortSignal
): Promise<number> {
  const { data } = await axios.post<{ inputTokens: number }>(
    "/api/chat/tokens",
    { modelId, messages },
    { signal }
  )
  return data.inputTokens
}

// true si el error es "el proveedor no tiene este endpoint" (para ocultar la función).
export function isUnsupportedEndpoint(error: unknown): boolean {
  if (!axios.isAxiosError(error)) return false
  const body: unknown = error.response?.data
  return (
    typeof body === "object" &&
    body !== null &&
    (body as { error?: { code?: unknown } }).error?.code === "unsupported_endpoint"
  )
}
