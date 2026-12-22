import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { MarketLocationHeader, MarketLocationNotFound, PeriodNav } from '../components/MarketLocationNav.tsx'
import { ErrorState, LoadingState } from '../components/QueryStates.tsx'
import { useCo2, type Co2Month, type Co2Report } from '../features/co2/api.ts'
import { ApiError } from '../lib/api.ts'
import { formatCo2, formatKwh } from '../lib/format.ts'
import { currentGermanMonth, formatMonthOfDay, isMonth, shiftMonth, yearOf, yearRange, type Month } from '../lib/period.ts'

// One series, so the portal's single teal; hollow bars mark months with missing values, as on the consumption chart.
const seriesColor = '#0d9488'
const gridColor = '#e2e8f0'
const axisColor = '#64748b'

export default function Co2Page() {
  const { maLoId = '' } = useParams()
  const [search, setSearch] = useSearchParams()
  // The month (not just the year) stays in the URL, so switching tabs keeps the reader's place.
  const monthParam = search.get('month')
  const month: Month = isMonth(monthParam) ? monthParam : currentGermanMonth()
  const year = yearOf(month)
  const range = yearRange(month)

  const { data, error, isPending, isPlaceholderData, refetch } = useCo2(maLoId, range.from, range.to)
  const avoided = data?.direction === 'Generation'

  return (
    <section className="space-y-6">
      <Link to="/customers" className="text-sm font-medium text-teal-700 hover:underline">
        <span aria-hidden="true">←</span> Customers
      </Link>

      <MarketLocationHeader maLoId={maLoId} title={avoided ? 'CO₂ avoided' : 'CO₂ estimate'} month={month} />

      <div className="flex justify-end">
        <PeriodNav
          label={String(year)}
          unit="year"
          onPrevious={() => setSearch({ month: shiftMonth(month, -12) })}
          onNext={() => setSearch({ month: shiftMonth(month, 12) })}
        />
      </div>

      {isPending ? (
        <LoadingState label="Loading CO₂ estimate…" shape="chart" />
      ) : error instanceof ApiError && error.status === 404 ? (
        <MarketLocationNotFound maLoId={maLoId} />
      ) : error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : (
        <div aria-busy={isPlaceholderData} className={`space-y-6 ${isPlaceholderData ? 'opacity-60' : ''}`}>
          <Disclaimer source={data.factorSource} />
          {data.months.length === 0 ? (
            <p className="rounded-lg border border-slate-200 bg-white p-6 text-slate-600">No meter values for {year}.</p>
          ) : (
            <>
              <SummaryCard report={data} year={year} avoided={avoided} />
              <ChartCard report={data} year={year} avoided={avoided} />
            </>
          )}
        </div>
      )}
    </section>
  )
}

/** Always on screen with the figures: a synthetic factor must never pass for an official one. */
function Disclaimer({ source }: { source: string }) {
  return (
    <aside aria-label="About these figures" className="rounded-lg border border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-900">
      <strong className="font-semibold">About these figures:</strong> {source} They show how an estimate works and are not
      a carbon footprint for reporting.
    </aside>
  )
}

function SummaryCard({ report, year, avoided }: { report: Co2Report; year: number; avoided: boolean }) {
  const averageFactor = report.totalKwh > 0 ? (report.totalKg * 1000) / report.totalKwh : 0
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-sm font-medium text-slate-500">
        {avoided ? 'CO₂ avoided' : 'Annual CO₂ estimate'} · {year}
      </h2>
      <p className="mt-1 text-3xl font-semibold tabular-nums">{formatCo2(report.totalKg)}</p>
      <p className="mt-2 text-sm text-slate-600">
        {avoided ? 'For' : 'From'} {formatKwh(report.totalKwh)} {avoided ? 'fed in' : 'consumed'}, at an average of{' '}
        {Math.round(averageFactor)} g CO₂/kWh.
      </p>
      {report.completenessPercent < 100 && (
        <p className="mt-1 text-sm text-slate-600">
          Values are stored for {report.completenessPercent} % of the year, so the real total for {year} is higher.
        </p>
      )}
    </div>
  )
}

interface PlotPoint {
  month: string
  co2Kg: number | null
  source: Co2Month | undefined
}

/** All twelve months, with null where there are no values, so a missing month is an empty slot, not a gap that closes. */
function toPlotPoints(report: Co2Report, year: number): PlotPoint[] {
  const byMonth = new Map(report.months.map((m) => [m.month.slice(0, 7), m]))
  return Array.from({ length: 12 }, (_, i) => {
    const month = `${year}-${String(i + 1).padStart(2, '0')}-01`
    const source = byMonth.get(month.slice(0, 7))
    return { month, co2Kg: source?.co2Kg ?? null, source }
  })
}

function calculation(m: Co2Month): string {
  const share = m.completenessPercent < 100 ? `, ${m.completenessPercent} % of values` : ''
  return `${formatKwh(m.energyKwh)} × ${m.factorGramsPerKwh} g/kWh${share}`
}

function ChartCard({ report, year, avoided }: { report: Co2Report; year: number; avoided: boolean }) {
  const points = toPlotPoints(report, year)
  const title = `Monthly CO₂ ${avoided ? 'avoided' : 'estimate'}, ${year}`
  const hollow = { fill: '#ffffff', stroke: seriesColor, strokeWidth: 2 }
  const anyIncomplete = report.months.some((m) => m.completenessPercent < 100)

  return (
    <figure className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <figcaption className="mb-4 text-sm font-medium text-slate-500">{title}</figcaption>
      <div role="img" aria-label={`${title}. The values are listed in the table below the chart.`} className="h-80">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
            <CartesianGrid vertical={false} stroke={gridColor} />
            <XAxis dataKey="month" tickFormatter={formatMonthOfDay} tickLine={false} axisLine={{ stroke: gridColor }} tick={{ fill: axisColor, fontSize: 12 }} />
            <YAxis
              width={72}
              tickLine={false}
              axisLine={false}
              tick={{ fill: axisColor, fontSize: 12 }}
              tickFormatter={(kg: number) => kg.toLocaleString('en-GB')}
              label={{ value: 'kg CO₂', angle: -90, position: 'insideLeft', fill: axisColor, fontSize: 12 }}
            />
            <Tooltip
              cursor={{ fill: '#f1f5f9' }}
              labelFormatter={(month) => `${formatMonthOfDay(String(month))} ${year}`}
              formatter={(kg, _name, item) => {
                const source = (item.payload as PlotPoint).source
                return [`${formatCo2(Number(kg))}${source ? ` (${calculation(source)})` : ''}`, avoided ? 'Avoided' : 'Emitted']
              }}
            />
            <Bar dataKey="co2Kg" fill={seriesColor} radius={[4, 4, 0, 0]} maxBarSize={40} isAnimationActive={false}>
              {points.map((point) => (
                <Cell
                  key={point.month}
                  {...(point.source === undefined || point.source.completenessPercent >= 100 ? { fill: seriesColor } : hollow)}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {anyIncomplete && (
        <p className="mt-3 flex items-center gap-2 text-xs text-slate-500">
          <span className="inline-block h-3 w-3 rounded-sm border-2 bg-white" style={{ borderColor: seriesColor }} aria-hidden="true" />
          Hollow: not all 15-minute values stored, so the month's CO₂ is underestimated.
        </p>
      )}

      <details className="mt-4 text-sm">
        <summary className="cursor-pointer font-medium text-teal-700">Show values as a table</summary>
        <table className="mt-3 w-full max-w-2xl text-left">
          <caption className="sr-only">{title}</caption>
          <thead className="text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th scope="col" className="py-1">Month</th>
              <th scope="col" className="py-1 text-right">Energy</th>
              <th scope="col" className="py-1 text-right">Factor</th>
              <th scope="col" className="py-1 text-right">CO₂</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {points.map(({ month, source }) => (
              <tr key={month}>
                <td className="py-1">
                  {formatMonthOfDay(month)} {year}
                </td>
                {source === undefined ? (
                  <td colSpan={3} className="py-1 text-right text-slate-400">
                    No values
                  </td>
                ) : (
                  <>
                    <td className="py-1 text-right tabular-nums">
                      {formatKwh(source.energyKwh)}
                      {source.completenessPercent < 100 && ` (${source.completenessPercent} % of values)`}
                    </td>
                    <td className="py-1 text-right tabular-nums">{source.factorGramsPerKwh} g/kWh</td>
                    <td className="py-1 text-right tabular-nums">{formatCo2(source.co2Kg)}</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}
