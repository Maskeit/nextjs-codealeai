"use client"

import { useState, useTransition } from "react"
import { BookmarkPlusIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"

import { clearResults, saveReport, type ResultsActionState } from "@/app/results/actions"
import { useLang } from "@/components/LangProvider"
import { ExportMenu } from "@/components/ai-results/export-menu"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { useConfirm } from "@/hooks/use-confirm"
import type { ResultsData } from "@/lib/results"

// Exportar, guardar como reporte y limpiar el historial del rango visible.
export function ResultsActions({ data }: { data: ResultsData }) {
  const { t } = useLang()
  const confirm = useConfirm()
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState("")
  const [pending, startTransition] = useTransition()
  const empty = data.totals.requests === 0
  const rangeLabel = t(`results.range_${data.range}`)

  function notify(result: ResultsActionState) {
    const text = t(`results.messages.${result.message}`, { count: result.ok ? (result.count ?? 0) : 0 })
    if (result.ok) toast.success(text)
    else toast.error(text)
  }

  function submitReport(event: React.FormEvent) {
    event.preventDefault()
    startTransition(async () => {
      const result = await saveReport(data.range, name)
      notify(result)
      if (result.ok) {
        setSaving(false)
        setName("")
      }
    })
  }

  async function clear(scope: "range" | "all") {
    const message =
      scope === "all"
        ? t("results.actions.clear_all_confirm")
        : t("results.actions.clear_range_confirm", { range: rangeLabel })
    if (!(await confirm(message, { confirmLabel: t("results.actions.clear_confirm_button") }))) return
    startTransition(async () => notify(await clearResults(data.range, scope)))
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <ExportMenu
          getData={() => data}
          title={`${t("results.title")} · ${rangeLabel}`}
          disabled={empty}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={empty || pending}
          onClick={() => {
            setName(`${t("results.title")} · ${rangeLabel} · ${new Date().toLocaleDateString()}`)
            setSaving((value) => !value)
          }}
        >
          <BookmarkPlusIcon />
          {t("results.actions.save_report")}
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-destructive hover:text-destructive"
              disabled={pending}
            >
              <Trash2Icon />
              {t("results.actions.clear")}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuItem onSelect={() => void clear("range")}>
              {t("results.actions.clear_range", { range: rangeLabel })}
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={() => void clear("all")}>
              {t("results.actions.clear_all")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {saving && (
        <form onSubmit={submitReport} className="flex max-w-xl gap-2">
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={t("results.actions.report_name")}
            aria-label={t("results.actions.report_name")}
            maxLength={120}
            autoFocus
            required
          />
          <Button type="submit" size="sm" disabled={pending || !name.trim()}>
            {t("results.actions.save")}
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => setSaving(false)}>
            {t("common.cancel")}
          </Button>
        </form>
      )}
    </div>
  )
}
