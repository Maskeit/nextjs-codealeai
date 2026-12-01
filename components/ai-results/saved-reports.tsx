"use client"

import { useTransition } from "react"
import { Trash2Icon } from "lucide-react"
import { toast } from "sonner"

import { deleteReport } from "@/app/results/actions"
import { useLang } from "@/components/LangProvider"
import { ExportMenu } from "@/components/ai-results/export-menu"
import { Button } from "@/components/ui/button"
import { useConfirm } from "@/hooks/use-confirm"
import { formatCost, formatTokens } from "@/lib/format"
import type { ReportSummary, ResultsData } from "@/lib/results"

async function loadSnapshot(id: string): Promise<ResultsData> {
  const response = await fetch(`/api/reports/${encodeURIComponent(id)}`, { cache: "no-store" })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const body = (await response.json()) as { data: ResultsData }
  return body.data
}

// Reportes guardados: se pueden exportar o borrar aunque se limpie el historial.
export function SavedReports({ reports }: { reports: ReportSummary[] }) {
  const { t, lang } = useLang()
  const confirm = useConfirm()
  const [pending, startTransition] = useTransition()

  async function remove(report: ReportSummary) {
    if (!(await confirm(t("results.reports.delete_confirm", { name: report.name })))) return
    startTransition(async () => {
      const result = await deleteReport(report.id)
      const text = t(`results.messages.${result.message}`)
      if (result.ok) toast.success(text)
      else toast.error(text)
    })
  }

  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-sm font-medium">{t("results.reports.title")}</h2>
        <p className="text-xs text-muted-foreground">{t("results.reports.description")}</p>
      </div>
      {reports.length === 0 ? (
        <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
          {t("results.reports.empty")}
        </p>
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {reports.map((report) => (
            <li key={report.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{report.name}</p>
                <p className="text-xs text-muted-foreground">
                  {new Date(report.createdAt).toLocaleString(lang)} · {t(`results.range_${report.range}`)} ·{" "}
                  {t("results.reports.summary", {
                    requests: formatTokens(report.requests, lang),
                    cost: formatCost(report.cost),
                  })}
                </p>
              </div>
              <ExportMenu getData={() => loadSnapshot(report.id)} title={report.name} />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="text-destructive hover:text-destructive"
                disabled={pending}
                aria-label={t("results.reports.delete", { name: report.name })}
                onClick={() => void remove(report)}
              >
                <Trash2Icon />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
