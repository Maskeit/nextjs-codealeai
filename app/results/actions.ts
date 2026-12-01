"use server"

import { revalidatePath } from "next/cache"

import { requireUser } from "@/lib/auth/session"
import { db } from "@/lib/db"
import type { Prisma } from "@/lib/generated/prisma/client"
import { getResults, parseRange, rangeStart } from "@/lib/results"

// `message` es una clave de results.messages.* (se traduce en el cliente).
export type ResultsActionState =
  | { ok: true; message: string; count?: number }
  | { ok: false; message: string }

const ok = (message: string, count?: number): ResultsActionState => ({ ok: true, message, count })
const fail = (message: string): ResultsActionState => ({ ok: false, message })

function refresh() {
  revalidatePath("/results")
}

// Borra el historial de uso. "range" = solo el rango pedido; "all" = todo.
// Los reportes guardados no se tocan: son una copia independiente.
export async function clearResults(rangeId: string, scope: "range" | "all"): Promise<ResultsActionState> {
  await requireUser()
  try {
    const since = scope === "range" ? rangeStart(parseRange(rangeId)) : undefined
    const { count } = await db.usageRecord.deleteMany({
      where: since ? { createdAt: { gte: since } } : undefined,
    })
    refresh()
    return ok("cleared", count)
  } catch (error) {
    console.error("No se pudo limpiar el historial:", error)
    return fail("clear_failed")
  }
}

// Guarda una foto de los resultados del rango actual (sin API keys).
export async function saveReport(rangeId: string, name: string): Promise<ResultsActionState> {
  await requireUser()
  const range = parseRange(rangeId)
  const title = name.trim().slice(0, 120)
  if (!title) return fail("report_name_required")

  try {
    const data = await getResults(range)
    if (data.totals.requests === 0) return fail("report_empty")
    // keyHint es solo informativo (últimos 4 caracteres) y ya lo ve la UI.
    await db.report.create({
      data: { name: title, range, data: data as unknown as Prisma.InputJsonValue },
    })
    refresh()
    return ok("report_saved")
  } catch (error) {
    console.error("No se pudo guardar el reporte:", error)
    return fail("report_save_failed")
  }
}

export async function deleteReport(id: string): Promise<ResultsActionState> {
  await requireUser()
  try {
    await db.report.delete({ where: { id } })
    refresh()
    return ok("report_deleted")
  } catch {
    return fail("report_delete_failed")
  }
}
