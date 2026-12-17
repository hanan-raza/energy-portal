import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ErrorState, LoadingState } from '../components/QueryStates.tsx'
import { useConsumption, type ConsumptionChart, type Granularity } from '../features/consumption/api.ts'
import { ApiError } from '../lib/api.ts'
import { formatDay, formatKwh } from '../lib/format.ts'
import {
  currentGermanMonth,
  formatMonth,
  formatMonthOfDay,
  isMonth,
  monthRange,
  shiftMonth,
  yearOf,
  yearRange,
  type Month,
} from '../lib/period.ts'

// teal-600: validated for contrast and lightness on the white card (one series, so no legend and no second hue).
const seriesColor = '#0d9488'
const gridColor = '#e2e8f0'
const axisColor = '#64748b'

export default function ConsumptionChartPage() {
  const { maLoId = '' } = useParams()
  const [search, setSearch] = useSearchParams()
  // View and month live in the URL, so a chart can be bookmarked, shared and reached with the back button.
  const view: Granularity = search.get('view') === 'monthly' ? 'monthly' : 'daily'
  const monthParam = search.get('month')
  const month: Month = isMonth(monthParam) ? monthParam : currentGermanMonth()
  const range = view === 'daily' ? monthRange(month) : yearRange(month)
  const periodLabel = view === 'daily' ? formatMonth(month) : String(yearOf(month))
  const step = view === 'daily' ? 1 : 12

  const { data, error, isPending, isPlaceholderData, refetch } = useConsumption(maLoId, view, range.from, range.to)
  const feedIn = data?.direction === 'Generation'

  const go = (next: { view?: Granularity; month?: Month }) =>
    setSearch({ view: next.view ?? view, month: next.month ?? month })

  return (
    <section className="space-y-6">
      <Link to="/customers" className="text-sm font-medium text-teal-700 hover:underline">
        ← Customers
      </Link>

      <div>
        <h1 className="text-2xl font-semibold">{feedIn ? 'Feed-in' : 'Consumption'}</h1>
        <p className="mt-1 text-slate-600">
          Market location <span className="font-mono text-sm">{maLoId}</span>
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div role="group" aria-label="View" className="inline-flex rounded-md bg-slate-100 p-1">
          {(['daily', 'monthly'] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={view === option}
              onClick={() => go({ view: option })}
              className={`rounded px-3 py-1.5 text-sm font-medium ${
                view === option ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {option === 'daily' ? 'Daily' : 'Monthly'}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <PeriodButton label={view === 'daily' ? 'Previous month' : 'Previous year'} onClick={() => go({ month: shiftMonth(month, -step) })}>
            ←
          </PeriodButton>
          <span className="min-w-36 text-center font-medium tabular-nums" aria-live="polite">
            {periodLabel}
          </span>
          <PeriodButton label={view === 'daily' ? 'Next month' : 'Next year'} onClick={() => go({ month: shiftMonth(month, step) })}>
            →
          </PeriodButton>
        </div>
      </div>

      {isPending ? (
        <LoadingState label="Loading consumption…" />
      ) : error instanceof ApiError && error.status === 404 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-semibold">Market location not found</h2>
          <p className="mt-1 text-slate-600">The meter data service has no market location {maLoId}.</p>
        </div>
      ) : error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : (
        <div aria-busy={isPlaceholderData} className={`space-y-6 ${isPlaceholderData ? 'opacity-60' : ''}`}>
          <SummaryCard chart={data} periodLabel={periodLabel} feedIn={feedIn} />
          {data.points.length === 0 ? (
            <p className="rounded-lg border border-slate-200 bg-white p-6 text-slate-600">No meter values for {periodLabel}.</p>
          ) : (
            <ChartCard chart={data} view={view} periodLabel={periodLabel} from={range.from} to={range.to} feedIn={feedIn} />
          )}
        </div>
      )}
    </section>
  )
}

function PeriodButton({ label, onClick, children }: { label: string; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="rounded-md px-2.5 py-1.5 text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100 hover:text-slate-900"
    >
      {children}
    </button>
  )
}

function SummaryCard({ chart, periodLabel, feedIn }: { chart: ConsumptionChart; periodLabel: string; feedIn: boolean }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-sm font-medium text-slate-500">
        {feedIn ? 'Fed in' : 'Total consumption'} · {periodLabel}
      </h2>
      <p className="mt-1 text-3xl font-semibold tabular-nums">{formatKwh(chart.totalKwh)}</p>
      <p className="mt-2 text-sm text-slate-600">
        {chart.completenessPercent} % of 15-minute values stored, {chart.measuredPercent} % measured
      </p>
    </div>
  )
}

interface PlotPoint {
  day: string
  energyKwh: number | null
  /** False when values are missing: the mark is drawn hollow so a short month doesn't read as a drop in use. */
  complete: boolean
  completenessPercent: number | null
}

function completenessNote(point: PlotPoint): string {
  return point.complete || point.completenessPercent === null ? '' : ` (${point.completenessPercent} % of values)`
}

/**
 * Every day of the month (or every month of the year), with null where meter-data-service has no values: the axis
 * stays a true calendar, so a missing day is an empty slot instead of silently disappearing.
 */
function toPlotPoints(chart: ConsumptionChart, view: Granularity, from: string, to: string): PlotPoint[] {
  const byDay = new Map(chart.points.map((p) => [p.day, p]))
  const days: string[] = []
  if (view === 'daily') {
    for (let d = new Date(`${from}T00:00:00Z`); d <= new Date(`${to}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
      days.push(d.toISOString().slice(0, 10))
    }
  } else {
    const year = from.slice(0, 4)
    for (let m = 1; m <= 12; m++) {
      days.push(`${year}-${String(m).padStart(2, '0')}-01`)
    }
  }
  return days.map((day) => {
    const point = byDay.get(day)
    return {
      day,
      energyKwh: point?.energyKwh ?? null,
      complete: point === undefined || point.completenessPercent >= 100,
      completenessPercent: point?.completenessPercent ?? null,
    }
  })
}

function ChartCard(props: {
  chart: ConsumptionChart
  view: Granularity
  periodLabel: string
  from: string
  to: string
  feedIn: boolean
}) {
  const { chart, view, periodLabel, from, to, feedIn } = props
  const points = toPlotPoints(chart, view, from, to)
  const title = `${view === 'daily' ? 'Daily' : 'Monthly'} ${feedIn ? 'feed-in' : 'consumption'}, ${periodLabel}`
  const tickLabel = (day: string) => (view === 'daily' ? String(Number(day.slice(8))) : formatMonthOfDay(day))
  const pointLabel = (day: string) => (view === 'daily' ? formatDay(day) : formatMonthOfDay(day) + ' ' + day.slice(0, 4))

  const axes = (
    <>
      <CartesianGrid vertical={false} stroke={gridColor} />
      <XAxis dataKey="day" tickFormatter={tickLabel} tickLine={false} axisLine={{ stroke: gridColor }} tick={{ fill: axisColor, fontSize: 12 }} interval="preserveStartEnd" />
      <YAxis
        width={64}
        tickLine={false}
        axisLine={false}
        tick={{ fill: axisColor, fontSize: 12 }}
        tickFormatter={(kwh: number) => kwh.toLocaleString('en-GB')}
        label={{ value: 'kWh', angle: -90, position: 'insideLeft', fill: axisColor, fontSize: 12 }}
      />
      <Tooltip
        cursor={view === 'daily' ? { fill: '#f1f5f9' } : { stroke: '#94a3b8' }}
        labelFormatter={(day) => pointLabel(String(day))}
        formatter={(kwh, _name, item) => [
          formatKwh(Number(kwh)) + completenessNote(item.payload as PlotPoint),
          feedIn ? 'Fed in' : 'Consumption',
        ]}
      />
    </>
  )
  const anyIncomplete = points.some((p) => !p.complete)
  const hollow = { fill: '#ffffff', stroke: seriesColor, strokeWidth: 2 }

  return (
    <figure className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <figcaption className="mb-4 text-sm font-medium text-slate-500">{title}</figcaption>
      <div role="img" aria-label={`${title}. The values are listed in the table below the chart.`} className="h-80">
        <ResponsiveContainer width="100%" height="100%">
          {view === 'daily' ? (
            <BarChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              {axes}
              <Bar dataKey="energyKwh" fill={seriesColor} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false}>
                {points.map((point) => (
                  <Cell key={point.day} {...(point.complete ? { fill: seriesColor } : hollow)} />
                ))}
              </Bar>
            </BarChart>
          ) : (
            <LineChart data={points} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
              {axes}
              <Line
                dataKey="energyKwh"
                stroke={seriesColor}
                strokeWidth={2}
                dot={({ cx, cy, index }: { cx?: number; cy?: number; index?: number }) =>
                  cx === undefined || cy === undefined || index === undefined || points[index].energyKwh === null ? (
                    <g key={`dot-${index}`} />
                  ) : (
                    <circle
                      key={`dot-${index}`}
                      cx={cx}
                      cy={cy}
                      r={4}
                      {...(points[index].complete ? { fill: seriesColor, stroke: '#ffffff', strokeWidth: 2 } : hollow)}
                    />
                  )
                }
                activeDot={{ r: 5 }}
                isAnimationActive={false}
              />
            </LineChart>
          )}
        </ResponsiveContainer>
      </div>

      {anyIncomplete && (
        <p className="mt-3 flex items-center gap-2 text-xs text-slate-500">
          <span className="inline-block h-3 w-3 rounded-sm border-2 bg-white" style={{ borderColor: seriesColor }} aria-hidden="true" />
          Hollow: not all 15-minute values stored, so the total is lower than the real {feedIn ? 'feed-in' : 'consumption'}.
        </p>
      )}

      <details className="mt-4 text-sm">
        <summary className="cursor-pointer font-medium text-teal-700">Show values as a table</summary>
        <table className="mt-3 w-full max-w-md text-left">
          <caption className="sr-only">{title}</caption>
          <thead className="text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th scope="col" className="py-1">{view === 'daily' ? 'Day' : 'Month'}</th>
              <th scope="col" className="py-1 text-right">Energy</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {points.map((point) => (
              <tr key={point.day}>
                <td className="py-1">{pointLabel(point.day)}</td>
                <td className="py-1 text-right tabular-nums">
                  {point.energyKwh === null ? (
                    <span className="text-slate-400">No values</span>
                  ) : (
                    formatKwh(point.energyKwh) + completenessNote(point)
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}
