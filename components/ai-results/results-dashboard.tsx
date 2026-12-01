import { CompareSection } from "@/components/ai-results/compare-section"
import { OverviewCharts } from "@/components/ai-results/overview-charts"
import { ResultsActions } from "@/components/ai-results/results-actions"
import { SavedReports } from "@/components/ai-results/saved-reports"
import { ProviderSummary } from "@/components/ai-results/provider-table"
import { ResultsFilters } from "@/components/ai-results/results-filters"
import { StatTiles } from "@/components/ai-results/stat-tiles"
import { getResults, listReports, parseRange } from "@/lib/results"

export async function ResultsDashboard({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const range = parseRange((await searchParams).range)
  const [data, reports] = await Promise.all([getResults(range), listReports()])

  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <ResultsFilters range={data.range} />
        <ResultsActions data={data} />
      </div>
      <StatTiles totals={data.totals} />
      <OverviewCharts days={data.days} providers={data.providers} />

      <ProviderSummary data={data} />

      <CompareSection providers={data.providers} />

      <SavedReports reports={reports} />
    </div>
  )
}
