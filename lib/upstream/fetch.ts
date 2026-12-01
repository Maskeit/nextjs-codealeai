// Solo servidor. fetch hacia el proveedor con timeout de conexión y errores normalizados.
import {
  ClientAbortError,
  fromNetworkError,
  fromUpstreamResponse,
  UpstreamError,
} from "@/lib/upstream/errors"

export { ClientAbortError }

const DEFAULT_TIMEOUT_MS = 120_000

function timeoutMs(): number {
  const value = Number(process.env.UPSTREAM_TIMEOUT_MS)
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_TIMEOUT_MS
}

interface UpstreamFetchOptions extends Omit<RequestInit, "signal"> {
  // Señal de la petición entrante: si el cliente corta, se corta el upstream.
  signal?: AbortSignal
  timeoutMs?: number
}

// El timeout cubre hasta recibir las cabeceras, no la duración del stream:
// una respuesta larga en streaming no debe cortarse por tiempo.
export async function upstreamFetch(
  url: string,
  { signal, timeoutMs: ms = timeoutMs(), ...init }: UpstreamFetchOptions = {}
): Promise<Response> {
  const timeout = new AbortController()
  const timer = setTimeout(
    () => timeout.abort(new DOMException("Upstream timeout", "TimeoutError")),
    ms
  )
  const combined = signal ? AbortSignal.any([signal, timeout.signal]) : timeout.signal

  try {
    return await fetch(url, { cache: "no-store", ...init, signal: combined })
  } catch (error) {
    if (signal?.aborted) throw new ClientAbortError()
    if (timeout.signal.aborted) {
      throw new UpstreamError("timeout", 504, { providerMessage: `> ${ms} ms` })
    }
    throw fromNetworkError(error)
  } finally {
    clearTimeout(timer)
  }
}

// Para endpoints JSON (models, balance, tokens): lanza UpstreamError si no es ok.
export async function upstreamJson<T = unknown>(
  url: string,
  options: UpstreamFetchOptions = {}
): Promise<T> {
  const response = await upstreamFetch(url, {
    ...options,
    headers: { Accept: "application/json", ...options.headers },
  })
  if (!response.ok) throw await fromUpstreamResponse(response)
  try {
    return (await response.json()) as T
  } catch {
    throw new UpstreamError("unparseable_response", 502)
  }
}
