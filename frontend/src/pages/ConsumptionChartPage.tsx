import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Area, Bar, CartesianGrid, Cell, ComposedChart, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { MarketLocationHeader, MarketLocationNotFound, PeriodNav } from '../components/MarketLocationNav.tsx'
import { ErrorState, LoadingState } from '../components/QueryStates.tsx'
import {
  useConsumption,
  useForecast,
  type ConsumptionChart,
  type ConsumptionForecast,
  type Granularity,
} from '../features/consumption/api.ts'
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
// teal-800: the forecast is the same quantity, so the same hue family; dashed and darker so it reads as a separate,
// predicted series next to the measured bars, with the legend naming both.
const forecastColor = '#115e59'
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
  const forecastQuery = useForecast(maLoId, view === 'daily')
  const feedIn = data?.direction === 'Generation'
  const forecast = view === 'daily' ? forecastQuery.data : undefined
  const forecastInView = forecast?.points.some((p) => p.day >= range.from && p.day <= range.to) ?? false

  const go = (next: { view?: Granularity; month?: Month }) =>
    setSearch({ view: next.view ?? view, month: next.month ?? month })

  return (
    <section className="space-y-6">
      <Link to="/customers" className="text-sm font-medium text-teal-700 hover:underline">
        <span aria-hidden="true">←</span> Customers
      </Link>

      <MarketLocationHeader maLoId={maLoId} title={feedIn ? 'Feed-in' : 'Consumption'} month={month} />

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

        <PeriodNav
          label={periodLabel}
          unit={view === 'daily' ? 'month' : 'year'}
          onPrevious={() => go({ month: shiftMonth(month, -step) })}
          onNext={() => go({ month: shiftMonth(month, step) })}
        />
      </div>

      {isPending ? (
        <LoadingState label="Loading consumption…" shape="chart" />
      ) : error instanceof ApiError && error.status === 404 ? (
        <MarketLocationNotFound maLoId={maLoId} />
      ) : error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : (
        <div aria-busy={isPlaceholderData} className={`space-y-6 ${isPlaceholderData ? 'opacity-60' : ''}`}>
          <SummaryCard chart={data} periodLabel={periodLabel} feedIn={feedIn} />
          {view === 'daily' && (
            <ForecastCard
              forecast={forecastQuery.data}
              error={forecastQuery.error}
              isPending={forecastQuery.isPending}
              inView={forecastInView}
              feedIn={feedIn}
              onShow={(month) => go({ month })}
            />
          )}
          {data.points.length === 0 && !forecastInView ? (
            <p className="rounded-lg border border-slate-200 bg-white p-6 text-slate-600">No meter values for {periodLabel}.</p>
          ) : (
            <ChartCard
              chart={data}
              view={view}
              periodLabel={periodLabel}
              from={range.from}
              to={range.to}
              feedIn={feedIn}
              forecast={forecast}
            />
          )}
        </div>
      )}
    </section>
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

/**
 * The forecast in a few lines: where it fits, what it expects, what it was trained on. A market location with too
 * little history gets a sentence, not an error box: the chart above it is still fine.
 */
function ForecastCard(props: {
  forecast: ConsumptionForecast | undefined
  error: Error | null
  isPending: boolean
  inView: boolean
  feedIn: boolean
  onShow: (month: Month) => void
}) {
  const { forecast, error, isPending, inView, feedIn, onShow } = props
  const what = feedIn ? 'feed-in' : 'consumption'
  if (isPending || (error instanceof ApiError && error.status === 404)) {
    return null
  }
  if (error) {
    return (
      <p className="rounded-lg border border-slate-200 bg-white px-6 py-4 text-sm text-slate-600">
        {error instanceof ApiError && error.status === 422 ? 'No forecast: ' : 'Forecast unavailable: '}
        {error.message}
      </p>
    )
  }
  if (!forecast || forecast.points.length === 0) {
    return null
  }

  const first = forecast.points[0]
  const last = forecast.points[forecast.points.length - 1]
  const total = forecast.points.reduce((sum, p) => sum + p.energyKwh, 0)
  const startMonth = first.day.slice(0, 7) as Month
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white px-6 py-4 shadow-sm">
      <div>
        <h2 className="text-sm font-medium text-slate-500">
          Forecast · {formatDay(first.day)} – {formatDay(last.day)}
        </h2>
        <p className="mt-1 text-lg font-semibold tabular-nums">
          {formatKwh(total)} expected {what} over {forecast.points.length} days
        </p>
        <p className="mt-1 text-sm text-slate-600">
          SSA time-series model trained on {forecast.historyDays} days up to {formatDay(forecast.historyTo)}
          {forecast.filledDays > 0 ? ` (${forecast.filledDays} interpolated)` : ''}. The band holds each day with{' '}
          {forecast.confidencePercent} % probability.
        </p>
      </div>
      {!inView && (
        <button
          type="button"
          onClick={() => onShow(startMonth)}
          className="rounded-md px-3 py-1.5 text-sm font-medium text-teal-700 ring-1 ring-teal-200 hover:bg-teal-50"
        >
          Show {formatMonth(startMonth)}
        </button>
      )}
    </div>
  )
}

interface PlotPoint {
  day: string
  energyKwh: number | null
  /** False when values are missing: the mark is drawn hollow so a short month doesn't read as a drop in use. */
  complete: boolean
  completenessPercent: number | null
  forecastKwh: number | null
  /** [lower, upper] of the forecast's confidence band; Recharts draws a two-value Area as a band. */
  forecastBand: [number, number] | null
}

function completenessNote(point: PlotPoint): string {
  return point.complete || point.completenessPercent === null ? '' : ` (${point.completenessPercent} % of values)`
}

/**
 * Every day of the month (or every month of the year), with null where meter-data-service has no values: the axis
 * stays a true calendar, so a missing day is an empty slot instead of silently disappearing.
 */
function toPlotPoints(
  chart: ConsumptionChart,
  view: Granularity,
  from: string,
  to: string,
  forecast: ConsumptionForecast | undefined,
): PlotPoint[] {
  const byDay = new Map(chart.points.map((p) => [p.day, p]))
  const forecastByDay = new Map((forecast?.points ?? []).map((p) => [p.day, p]))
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
    const predicted = forecastByDay.get(day)
    return {
      day,
      energyKwh: point?.energyKwh ?? null,
      complete: point === undefined || point.completenessPercent >= 100,
      completenessPercent: point?.completenessPercent ?? null,
      forecastKwh: predicted?.energyKwh ?? null,
      forecastBand: predicted ? [predicted.lowerKwh, predicted.upperKwh] : null,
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
  forecast?: ConsumptionForecast
}) {
  const { chart, view, periodLabel, from, to, feedIn, forecast } = props
  const points = toPlotPoints(chart, view, from, to, forecast)
  const anyForecast = points.some((p) => p.forecastKwh !== null)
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
        formatter={(kwh, _name, item) =>
          item.dataKey === 'forecastBand' && Array.isArray(kwh)
            ? [`${formatKwh(Number(kwh[0]))} – ${formatKwh(Number(kwh[1]))}`, `${forecast?.confidencePercent ?? 95} % range`]
            : item.dataKey === 'forecastKwh'
              ? [formatKwh(Number(kwh)), 'Forecast']
              : [formatKwh(Number(kwh)) + completenessNote(item.payload as PlotPoint), feedIn ? 'Fed in' : 'Consumption']
        }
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
            <ComposedChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              {axes}
              {/* Band first so the bars and the forecast line sit on top of it. */}
              {anyForecast && (
                <Area dataKey="forecastBand" stroke="none" fill={seriesColor} fillOpacity={0.15} isAnimationActive={false} />
              )}
              <Bar dataKey="energyKwh" fill={seriesColor} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false}>
                {points.map((point) => (
                  <Cell key={point.day} {...(point.complete ? { fill: seriesColor } : hollow)} />
                ))}
              </Bar>
              {anyForecast && (
                <Line
                  dataKey="forecastKwh"
                  stroke={forecastColor}
                  strokeWidth={2}
                  strokeDasharray="6 4"
                  dot={{ r: 4, fill: '#ffffff', stroke: forecastColor, strokeWidth: 2, strokeDasharray: '0' }}
                  isAnimationActive={false}
                />
              )}
            </ComposedChart>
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

      {anyForecast && (
        <ul aria-label="Legend" className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-600">
          <li className="flex items-center gap-2">
            <span className="inline-block h-3 w-3 rounded-sm" style={{ backgroundColor: seriesColor }} aria-hidden="true" />
            {feedIn ? 'Fed in' : 'Consumption'} (meter data)
          </li>
          <li className="flex items-center gap-2">
            <svg width="24" height="8" aria-hidden="true">
              <line x1="0" y1="4" x2="24" y2="4" stroke={forecastColor} strokeWidth="2" strokeDasharray="6 4" />
            </svg>
            Forecast
          </li>
          <li className="flex items-center gap-2">
            <span className="inline-block h-3 w-5 rounded-sm" style={{ backgroundColor: seriesColor, opacity: 0.15 }} aria-hidden="true" />
            {forecast?.confidencePercent} % range
          </li>
        </ul>
      )}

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
              {anyForecast && <th scope="col" className="py-1 text-right">Forecast</th>}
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
                {anyForecast && (
                  <td className="py-1 text-right tabular-nums">
                    {point.forecastKwh !== null && point.forecastBand !== null
                      ? `${formatKwh(point.forecastKwh)} (${formatKwh(point.forecastBand[0])} – ${formatKwh(point.forecastBand[1])})`
                      : ''}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}
