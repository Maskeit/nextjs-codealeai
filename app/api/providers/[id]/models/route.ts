// GET /api/providers/:id/models -> modelos que ofrece el proveedor (GET /models).
import type { RemoteModel } from "@/lib/provider-api"
import { requireApiUser } from "@/lib/auth/session"
import { errorResponse, UpstreamError } from "@/lib/upstream/errors"
import { upstreamJson } from "@/lib/upstream/fetch"
import { buildEndpoint, getProviderContext } from "@/lib/upstream/provider"

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

// OpenAI / compatibles: { data: [{ id, ... }] }; Anthropic: { data: [{ id, display_name }] }
function normalize(payload: unknown): RemoteModel[] {
  const list = isRecord(payload) && Array.isArray(payload.data) ? payload.data : undefined
  if (!list) throw new UpstreamError("unparseable_response", 502)
  return list
    .filter((item): item is Record<string, unknown> => isRecord(item) && typeof item.id === "string")
    .map((item) => ({
      id: String(item.id),
      displayName: typeof item.display_name === "string" ? item.display_name : String(item.id),
    }))
    .sort((a, b) => a.id.localeCompare(b.id))
}

export async function GET(request: Request, ctx: RouteContext<"/api/providers/[id]/models">) {
  try {
    await requireApiUser()
    const { id } = await ctx.params
    const { provider, protocol, headers } = await getProviderContext(id)
    const url = new URL(buildEndpoint(provider.baseUrl, "/models"))
    if (protocol === "anthropic") url.searchParams.set("limit", "1000")

    const payload = await upstreamJson(url.toString(), { headers, signal: request.signal })
    return Response.json({ models: normalize(payload) })
  } catch (error) {
    return errorResponse(error)
  }
}
