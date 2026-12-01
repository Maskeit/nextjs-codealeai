"use client"

import { useEffect, useState } from "react"

import type { ModelMessage } from "@/lib/model-api"
import { estimateTokens, isUnsupportedEndpoint } from "@/lib/provider-api"

// Modelos cuyo proveedor no tiene endpoint de conteo: no se vuelve a preguntar.
const unsupported = new Set<string>()

// Estimación de tokens de entrada (historial + texto escrito), con debounce.
// `history` debe ser estable entre renders (useMemo) para no repetir peticiones.
// Devuelve null si no hay texto, si el proveedor no lo soporta o si falló.
export function useTokenEstimate(
  modelId: string | undefined,
  history: ModelMessage[],
  text: string,
  enabled: boolean
): number | null {
  const [estimate, setEstimate] = useState<number | null>(null)
  const content = text.trim()
  const active = enabled && Boolean(modelId) && Boolean(content) && !unsupported.has(modelId ?? "")

  useEffect(() => {
    if (!active || !modelId) return

    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const messages = [...history, { role: "user" as const, content }]
        setEstimate(await estimateTokens(modelId, messages, controller.signal))
      } catch (error) {
        if (controller.signal.aborted) return
        if (isUnsupportedEndpoint(error)) unsupported.add(modelId)
        setEstimate(null)
      }
    }, 700)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [active, modelId, content, history])

  return active ? estimate : null
}
