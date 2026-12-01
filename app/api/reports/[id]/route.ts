// GET /api/reports/:id -> snapshot (ResultsData) de un reporte guardado.
import { db } from "@/lib/db"
import { errorResponse, UpstreamError } from "@/lib/upstream/errors"

export async function GET(_request: Request, ctx: RouteContext<"/api/reports/[id]">) {
  try {
    const { id } = await ctx.params
    const report = await db.report.findUnique({ where: { id } })
    if (!report) throw new UpstreamError("report_not_found", 404)
    return Response.json(
      { id: report.id, name: report.name, createdAt: report.createdAt, data: report.data },
      { headers: { "Cache-Control": "no-store" } }
    )
  } catch (error) {
    return errorResponse(error)
  }
}
