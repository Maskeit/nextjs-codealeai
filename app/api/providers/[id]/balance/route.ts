// GET /api/providers/:id/balance -> saldo de la cuenta (GET /users/me/balance).
// Si el proveedor no tiene ese endpoint responde 404 { code: "unsupported_endpoint" }.
import type { BalanceView } from "@/lib/provider-api"
import { requireApiUser } from "@/lib/auth/session"
import { errorResponse, UpstreamError } from "@/lib/upstream/errors"
import { upstreamJson } from "@/lib/upstream/fetch"
import { buildEndpoint, getProviderContext } from "@/lib/upstream/provider"

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function toNumber(value: unknown): number | null {
  const parsed = typeof value === "string" ? Number(value) : value
  return typeof parsed === "number" && Number.isFinite(parsed) ? parsed : null
}

// Kimi / Moonshot: { data: { available_balance, cash_balance, voucher_balance } }
// DeepSeek y similares: { balance_infos: [{ currency, total_balance }] }
// Genérico: { available | balance, currency }
function normalize(payload: unknown): BalanceView {
  if (!isRecord(payload)) throw new UpstreamError("unparseable_response", 502)
  const data = isRecord(payload.data) ? payload.data : payload

  if (Array.isArray(data.balance_infos) && isRecord(data.balance_infos[0])) {
    const info = data.balance_infos[0]
    return {
      available: toNumber(info.total_balance),
      currency: typeof info.currency === "string" ? info.currency : null,
    }
  }

  return {
    available: toNumber(data.available_balance ?? data.available ?? data.balance),
    currency: typeof data.currency === "string" ? data.currency : null,
  }
}

export async function GET(request: Request, ctx: RouteContext<"/api/providers/[id]/balance">) {
  try {
    await requireApiUser()
    const { id } = await ctx.params
    const { provider, protocol, headers } = await getProviderContext(id)
    if (protocol === "anthropic") throw new UpstreamError("unsupported_endpoint", 404)

    const payload = await upstreamJson(buildEndpoint(provider.baseUrl, "/users/me/balance"), {
      headers,
      signal: request.signal,
    }).catch((error: unknown) => {
      if (error instanceof UpstreamError && (error.status === 404 || error.status === 405)) {
        throw new UpstreamError("unsupported_endpoint", 404, {
          providerMessage: error.providerMessage,
        })
      }
      throw error
    })
    return Response.json(normalize(payload))
  } catch (error) {
    return errorResponse(error)
  }
}
