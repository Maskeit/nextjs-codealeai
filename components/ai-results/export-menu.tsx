"use client"

import { useState } from "react"
import { DownloadIcon, FileJsonIcon, FileSpreadsheetIcon, FileTextIcon } from "lucide-react"
import { toast } from "sonner"

import { useLang } from "@/components/LangProvider"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { brand } from "@/lib/brand"
import { exportCsv, exportJson, exportPdf } from "@/lib/report-export"
import type { ResultsData } from "@/lib/results"

type Format = "pdf" | "csv" | "json"

// `getData` permite cargar el snapshot solo al exportar (reportes guardados).
export function ExportMenu({
  getData,
  title,
  size = "sm",
  disabled,
}: {
  getData: () => Promise<ResultsData> | ResultsData
  title: string
  size?: "sm" | "xs"
  disabled?: boolean
}) {
  const { t, lang } = useLang()
  const [busy, setBusy] = useState(false)

  async function run(format: Format) {
    setBusy(true)
    try {
      const data = await getData()
      const options = { title, lang, t, brandName: brand.name }
      if (format === "pdf") await exportPdf(data, options)
      else if (format === "csv") exportCsv(data, options)
      else exportJson(data, options)
      toast.success(t("results.messages.exported"))
    } catch (error) {
      console.error(error)
      toast.error(t("results.messages.export_failed"))
    } finally {
      setBusy(false)
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size={size} disabled={busy || disabled}>
          <DownloadIcon />
          {t("results.actions.export")}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => void run("pdf")}>
          <FileTextIcon />
          {t("results.actions.export_pdf")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void run("csv")}>
          <FileSpreadsheetIcon />
          {t("results.actions.export_csv")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void run("json")}>
          <FileJsonIcon />
          {t("results.actions.export_json")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
