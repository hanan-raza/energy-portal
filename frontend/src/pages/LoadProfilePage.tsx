import { useState, type CSSProperties } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { MarketLocationHeader, MarketLocationNotFound, PeriodNav } from '../components/MarketLocationNav.tsx'
import { ErrorState, LoadingState } from '../components/QueryStates.tsx'
import { useLoadProfile } from '../features/consumption/api.ts'
import {
  buildGrid,
  colorFor,
  isFallBack,
  medianKwhPerHour,
  scaleBins,
  zeroColor,
  type DayRow,
  type HourCell,
} from '../features/consumption/heatmap.ts'
import { ApiError } from '../lib/api.ts'
import { formatKwh } from '../lib/format.ts'
import { currentGermanMonth, formatMonth, isMonth, monthRange, shiftMonth, type Month } from '../lib/period.ts'

const weekdayDay = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', timeZone: 'UTC' })
const fullDay = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const kwh3 = new Intl.NumberFormat('en-GB', { minimumFractionDigits: 3, maximumFractionDigits: 3 })

const hourLabel = (hour: number) => `${String(hour).padStart(2, '0')}:00`
const slotLabel = (hour: number) => `${hourLabel(hour)}–${hourLabel((hour + 1) % 24)}`
const dayDate = (day: string) => new Date(`${day}T00:00:00Z`)

export default function LoadProfilePage() {
  const { maLoId = '' } = useParams()
  const [search, setSearch] = useSearchParams()
  const monthParam = search.get('month')
  const month: Month = isMonth(monthParam) ? monthParam : currentGermanMonth()
  const { from, to } = monthRange(month)

  const { data, error, isPending, isPlaceholderData, refetch } = useLoadProfile(maLoId, from, to)
  const feedIn = data?.direction === 'Generation'

  return (
    <section className="space-y-6">
      <Link to="/customers" className="text-sm font-medium text-teal-700 hover:underline">
        <span aria-hidden="true">←</span> Customers
      </Link>

      <MarketLocationHeader maLoId={maLoId} title={feedIn ? 'Feed-in' : 'Consumption'} month={month} />

      <div className="flex justify-end">
        <PeriodNav
          label={formatMonth(month)}
          unit="month"
          onPrevious={() => setSearch({ month: shiftMonth(month, -1) })}
          onNext={() => setSearch({ month: shiftMonth(month, 1) })}
        />
      </div>

      {isPending ? (
        <LoadingState label="Loading load profile…" shape="chart" />
      ) : error instanceof ApiError && error.status === 404 ? (
        <MarketLocationNotFound maLoId={maLoId} />
      ) : error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : data.intervals.length === 0 ? (
        <p className="rounded-lg border border-slate-200 bg-white p-6 text-slate-600">No meter values for {formatMonth(month)}.</p>
      ) : (
        <div aria-busy={isPlaceholderData} className={isPlaceholderData ? 'opacity-60' : ''}>
          <HeatMap rows={buildGrid(data.intervals, from, to)} title={`Load profile, ${formatMonth(month)}`} />
        </div>
      )}
    </section>
  )
}

interface Hovered {
  row: DayRow
  cell: HourCell
  x: number
  y: number
}

function HeatMap({ rows, title }: { rows: DayRow[]; title: string }) {
  const median = medianKwhPerHour(rows)
  const [hovered, setHovered] = useState<Hovered | null>(null)

  return (
    <figure className="relative rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <figcaption className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm font-medium text-slate-500">{title}</span>
        {median !== null && (
          <span className="text-xs text-slate-500">
            Median hour: <span className="font-medium text-slate-700 tabular-nums">{kwh3.format(median)} kWh</span>
          </span>
        )}
      </figcaption>

      <Legend />

      {/* Focusable and named: on a narrow screen the 24 hour columns scroll, and the keyboard must reach them. */}
      <div role="region" aria-label="Heat-map" tabIndex={0} className="mt-4 overflow-x-auto" onMouseLeave={() => setHovered(null)}>
        {/* A real table: rows are days, columns hours, and every cell has a label, so a screen reader can walk it. */}
        <table className="w-full border-separate border-spacing-[2px] text-xs">
          <caption className="sr-only">{title}: energy per hour; colour shows the hour against the median hour.</caption>
          <thead>
            <tr>
              <th scope="col" className="w-20">
                <span className="sr-only">Day</span>
              </th>
              {/* Every third hour is printed; every header still has its text, so table navigation reads it. */}
              {Array.from({ length: 24 }, (_, hour) => (
                <th key={hour} scope="col" className="font-normal text-slate-500 tabular-nums">
                  {hour % 3 === 0 && <span aria-hidden="true">{hour}</span>}
                  <span className="sr-only">{slotLabel(hour)}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.day}>
                <th scope="row" className="pr-2 text-left font-normal whitespace-nowrap text-slate-600">
                  {weekdayDay.format(dayDate(row.day))}
                </th>
                {row.cells.map((cell) => (
                  <td
                    key={cell.hour}
                    aria-label={cellLabel(row.day, cell)}
                    onMouseEnter={(event) => {
                      const box = event.currentTarget.getBoundingClientRect()
                      const frame = event.currentTarget.closest('figure')!.getBoundingClientRect()
                      setHovered({ row, cell, x: box.left - frame.left + box.width / 2, y: box.top - frame.top })
                    }}
                    className="h-5 min-w-5 rounded-sm"
                    style={cellStyle(cell, median)}
                  />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {hovered && <CellTooltip {...hovered} />}
    </figure>
  )
}

function cellStyle(cell: HourCell, median: number | null): CSSProperties {
  switch (cell.kind) {
    case 'value':
      return {
        backgroundColor: colorFor(cell.kwhPerHour, median),
        boxShadow: cell.energyKwh === 0 ? 'inset 0 0 0 1px #e2e8f0' : undefined,
      }
    case 'missing':
      // Hatched, not grey: grey is "typical" on this scale, and missing must not look like a value.
      return { background: 'repeating-linear-gradient(45deg, #ffffff 0 3px, #cbd5e1 3px 4px)' }
    case 'skipped':
      // Dashed and empty: unlike a white 0 kWh hour, there is no hour here at all.
      return { backgroundColor: 'transparent', outline: '1px dashed #94a3b8', outlineOffset: '-1px' }
  }
}

function cellLabel(day: string, cell: HourCell): string {
  const when = `${fullDay.format(dayDate(day))}, ${slotLabel(cell.hour)}`
  switch (cell.kind) {
    case 'value':
      return `${when}${cell.clockHours === 2 ? ' (twice, clock change)' : ''}: ${formatKwh(cell.energyKwh)}`
    case 'missing':
      return `${when}: no values`
    case 'skipped':
      return `${when}: does not exist (clocks go forward)`
  }
}

function CellTooltip({ row, cell, x, y }: Hovered) {
  return (
    <div
      role="tooltip"
      className="pointer-events-none absolute z-10 w-64 -translate-x-1/2 -translate-y-full rounded-md bg-slate-900 px-3 py-2 text-xs text-white shadow-lg"
      style={{ left: x, top: y - 6 }}
    >
      <p className="font-medium">
        {fullDay.format(dayDate(row.day))}, {slotLabel(cell.hour)}
      </p>
      {cell.kind === 'value' ? (
        <>
          <p className="mt-0.5 text-sm tabular-nums">
            {kwh3.format(cell.energyKwh)} kWh
            {cell.clockHours === 2 && <span className="text-slate-300"> over 2 hours (clocks go back, 02:00 happens twice)</span>}
          </p>
          <table className="mt-1.5 w-full text-slate-300 tabular-nums">
            <tbody>
              {cell.quarters.map((q) => (
                <tr key={`${q.time}${q.utcOffset}`}>
                  <td>
                    {q.time}
                    {isFallBack(row.day) && cell.hour === 2 && <span className="text-slate-400"> {q.utcOffset}</span>}
                  </td>
                  <td className="text-right">{kwh3.format(q.energyKwh)} kWh</td>
                  <td className="pl-2 text-right">{q.status === 'Measured' ? '' : q.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : cell.kind === 'missing' ? (
        <p className="mt-0.5 text-slate-300">No values stored for this hour.</p>
      ) : (
        <p className="mt-0.5 text-slate-300">Does not exist: clocks go forward from 02:00 to 03:00.</p>
      )}
    </div>
  )
}

function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600" aria-label="Colour scale">
      <div className="flex items-center gap-1.5">
        <span>Below median</span>
        <div className="flex">
          {scaleBins.map((bin) => (
            <span key={bin.label} title={`${bin.label} of the median hour`} className="h-3 w-6 first:rounded-l-sm last:rounded-r-sm" style={{ backgroundColor: bin.color }} />
          ))}
        </div>
        <span>Above median</span>
      </div>
      <LegendSwatch style={{ backgroundColor: zeroColor, boxShadow: 'inset 0 0 0 1px #cbd5e1' }} label="0 kWh" />
      <LegendSwatch style={cellStyle({ kind: 'missing', hour: 0 }, null)} label="No values" />
      <LegendSwatch style={cellStyle({ kind: 'skipped', hour: 2 }, null)} label="Hour skipped (clocks go forward)" />
    </div>
  )
}

function LegendSwatch({ style, label }: { style: CSSProperties; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="h-3 w-3 rounded-sm" style={style} />
      {label}
    </span>
  )
}
