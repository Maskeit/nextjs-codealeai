// Solo cliente. Exporta ResultsData (resultados en vivo o un reporte guardado)
// a PDF, CSV o JSON. jsPDF se carga bajo demanda: solo pesa al exportar.
import { formatCost, formatLatency } from "@/lib/format"
import type { ResultsData } from "@/lib/results"

type Translate = (key: string, vars?: Record<string, string | number>) => string

export interface ExportOptions {
  // Nombre del reporte (título del PDF y del archivo)
  title: string
  lang: "es" | "en"
  t: Translate
  brandName: string
  generatedAt?: Date
}

interface ModelRow {
  provider: string
  model: string
  requests: number
  errors: number
  inputTokens: number
  outputTokens: number
  avgLatencyMs: number | null
  cost: number
}

// Una fila por modelo con uso, de todos los proveedores, del más caro al más barato.
function modelRows(data: ResultsData): ModelRow[] {
  return data.providers
    .flatMap((provider) =>
      provider.models
        .filter((model) => model.requests > 0)
        .map((model) => ({
          provider: provider.name,
          model: model.name,
          requests: model.requests,
          errors: model.errors ?? 0,
          inputTokens: model.inputTokens,
          outputTokens: model.outputTokens,
          avgLatencyMs: model.avgLatencyMs ?? null,
          cost: model.cost,
        }))
    )
    .sort((a, b) => b.cost - a.cost)
}

function fileName(title: string, extension: string): string {
  const slug = title
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
  const date = new Date().toISOString().slice(0, 10)
  return `${slug || "report"}-${date}.${extension}`
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function exportJson(data: ResultsData, { title }: ExportOptions) {
  download(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    fileName(title, "json")
  )
}

function csvCell(value: string | number | null): string {
  const text = value === null ? "" : String(value)
  return /[",\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function exportCsv(data: ResultsData, { title, t }: ExportOptions) {
  const header = [
    t("results.summary.provider"),
    t("results.panel.col_model"),
    t("results.panel.col_requests"),
    t("results.summary.errors"),
    t("results.summary.input"),
    t("results.summary.output"),
    `${t("results.summary.latency")} (ms)`,
    `${t("results.summary.cost")} (USD)`,
  ]
  const rows = modelRows(data).map((row) => [
    row.provider,
    row.model,
    row.requests,
    row.errors,
    row.inputTokens,
    row.outputTokens,
    row.avgLatencyMs === null ? null : Math.round(row.avgLatencyMs),
    row.cost,
  ])
  const csv = [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")
  // BOM para que Excel detecte UTF-8 (acentos).
  download(new Blob(["﻿", csv], { type: "text/csv;charset=utf-8" }), fileName(title, "csv"))
}

export async function exportPdf(data: ResultsData, options: ExportOptions) {
  const { title, lang, t, brandName } = options
  const generatedAt = options.generatedAt ?? new Date()
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ])

  const doc = new jsPDF({ unit: "pt", format: "a4" })
  const margin = 40
  const pageWidth = doc.internal.pageSize.getWidth()
  const number = (value: number) => value.toLocaleString(lang)
  const lastY = (fallback: number) =>
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? fallback

  // Encabezado
  doc.setFont("helvetica", "bold").setFontSize(18).text(title, margin, 56)
  doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(110)
  doc.text(
    `${brandName} · ${t("results.pdf.range")}: ${t(`results.range_${data.range}`)} · ${t("results.pdf.generated")}: ${generatedAt.toLocaleString(lang)}`,
    margin,
    74
  )
  doc.setTextColor(0)

  const headStyles = { fillColor: [24, 24, 27] as [number, number, number], textColor: 255 }
  const numeric = { halign: "right" as const }
  // columnStyles solo alinea el cuerpo: cabecera y pie se alinean aquí.
  const alignRight = (columns: number[]) => ({
    didParseCell: (hook: { column: { index: number }; cell: { styles: { halign: string } } }) => {
      if (columns.includes(hook.column.index)) hook.cell.styles.halign = "right"
    },
  })

  // 1. Totales
  const { totals } = data
  doc.setFont("helvetica", "bold").setFontSize(12).text(t("results.pdf.totals"), margin, 106)
  autoTable(doc, {
    startY: 114,
    margin: { left: margin, right: margin },
    head: [[t("results.pdf.metric"), t("results.pdf.value")]],
    body: [
      [t("results.stats.requests"), number(totals.requests)],
      [t("results.summary.errors"), number(totals.errors)],
      [t("results.stats.input_tokens"), number(totals.inputTokens)],
      [t("results.stats.output_tokens"), number(totals.outputTokens)],
      [t("results.stats.avg_latency"), formatLatency(totals.avgLatencyMs)],
      [t("results.stats.total_cost"), formatCost(totals.cost)],
      [
        t("results.stats.cost_per_request"),
        totals.requests ? formatCost(totals.cost / totals.requests) : "—",
      ],
    ],
    headStyles,
    styles: { fontSize: 9 },
    columnStyles: { 1: numeric },
    ...alignRight([1]),
    theme: "striped",
  })

  // 2. Resumen por proveedor
  let y = lastY(114) + 28
  doc.setFont("helvetica", "bold").setFontSize(12).text(t("results.summary.title"), margin, y)
  const providers = [...data.providers].sort((a, b) => b.cost - a.cost)
  autoTable(doc, {
    startY: y + 8,
    margin: { left: margin, right: margin },
    head: [[
      t("results.summary.provider"),
      t("results.summary.requests"),
      t("results.summary.errors"),
      t("results.summary.input"),
      t("results.summary.output"),
      t("results.summary.latency"),
      t("results.summary.cost"),
    ]],
    body: providers.map((provider) => [
      provider.keyHint ? `${provider.name} (····${provider.keyHint})` : provider.name,
      number(provider.requests),
      number(provider.errors),
      number(provider.inputTokens),
      number(provider.outputTokens),
      formatLatency(provider.avgLatencyMs),
      formatCost(provider.cost),
    ]),
    foot: [[
      t("results.summary.total"),
      number(totals.requests),
      number(totals.errors),
      number(totals.inputTokens),
      number(totals.outputTokens),
      formatLatency(totals.avgLatencyMs),
      formatCost(totals.cost),
    ]],
    headStyles,
    footStyles: { fillColor: [244, 244, 245], textColor: 0 },
    styles: { fontSize: 8.5 },
    columnStyles: { 1: numeric, 2: numeric, 3: numeric, 4: numeric, 5: numeric, 6: numeric },
    ...alignRight([1, 2, 3, 4, 5, 6]),
    showFoot: "lastPage",
  })

  // 3. Comparativa entre modelos
  const models = modelRows(data)
  y = lastY(y) + 28
  if (y > doc.internal.pageSize.getHeight() - 120) {
    doc.addPage()
    y = 56
  }
  doc.setFont("helvetica", "bold").setFontSize(12).text(t("results.pdf.models"), margin, y)
  if (models.length === 0) {
    doc.setFont("helvetica", "normal").setFontSize(9).text(t("results.charts.empty"), margin, y + 18)
  } else {
    autoTable(doc, {
      startY: y + 8,
      margin: { left: margin, right: margin },
      head: [[
        t("results.panel.col_model"),
        t("results.summary.provider"),
        t("results.panel.col_requests"),
        t("results.summary.errors"),
        t("results.panel.col_input"),
        t("results.panel.col_output"),
        t("results.summary.latency"),
        t("results.summary.cost"),
        t("results.pdf.cost_per_request"),
      ]],
      body: models.map((row) => [
        row.model,
        row.provider,
        number(row.requests),
        number(row.errors),
        number(row.inputTokens),
        number(row.outputTokens),
        formatLatency(row.avgLatencyMs),
        formatCost(row.cost),
        row.requests ? formatCost(row.cost / row.requests) : "—",
      ]),
      headStyles,
      styles: { fontSize: 8 },
      columnStyles: {
        2: numeric, 3: numeric, 4: numeric, 5: numeric, 6: numeric, 7: numeric, 8: numeric,
      },
      ...alignRight([2, 3, 4, 5, 6, 7, 8]),
    })
  }

  // Pie con número de página
  const pages = doc.getNumberOfPages()
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page)
    doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(130)
    doc.text(
      `${page} / ${pages}`,
      pageWidth - margin,
      doc.internal.pageSize.getHeight() - 20,
      { align: "right" }
    )
  }

  doc.save(fileName(title, "pdf"))
}
