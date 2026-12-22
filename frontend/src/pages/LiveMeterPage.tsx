import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { LoadingState } from '../components/QueryStates.tsx'
import { createLiveConnection, type LiveConnection, type LiveMeterReading, type LiveStatus } from '../features/live/stream.ts'
import { useLiveMeter } from '../features/live/useLiveMeter.ts'
import { formatGermanClock, formatGermanQuarter, formatGermanTime, formatKwh, formatMeterKwh } from '../lib/format.ts'

// Same single-series teal as the consumption chart, validated on the white card.
const seriesColor = '#0d9488'
const gridColor = '#e2e8f0'
const axisColor = '#64748b'

const statusLabel: Record<LiveStatus, string> = {
  connecting: 'Connecting',
  live: 'Live',
  reconnecting: 'Reconnecting',
  disconnected: 'Disconnected',
}

const statusStyle: Record<LiveStatus, string> = {
  connecting: 'bg-slate-100 text-slate-700',
  live: 'bg-emerald-50 text-emerald-800',
  reconnecting: 'bg-amber-50 text-amber-800',
  disconnected: 'bg-red-50 text-red-800',
}

export default function LiveMeterPage({ createConnection = createLiveConnection }: { createConnection?: () => LiveConnection }) {
  const { readings, status, retry } = useLiveMeter(createConnection)
  const latest = readings.at(-1)

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Live meter</h1>
          <p className="mt-1 text-sm text-slate-600">
            A simulated household smart meter. Each new point is the next 15-minute value; the demo plays one quarter-hour
            every few seconds.
          </p>
        </div>
        <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium ${statusStyle[status]}`}>
          <span
            className={`h-2 w-2 rounded-full bg-current ${status === 'live' ? 'animate-pulse' : ''}`}
            aria-hidden="true"
          />
          {statusLabel[status]}
        </span>
      </div>

      {status === 'reconnecting' && (
        <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">Connection lost. Reconnecting…</p>
          <p className="mt-1">The chart keeps the last values received and fills in the gap once the connection is back.</p>
        </div>
      )}
      {status === 'disconnected' && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <p className="font-semibold">The live stream is unavailable</p>
          <p className="mt-1">The portal could not reach the live meter hub{readings.length > 0 ? '; the chart shows the last values received' : ''}.</p>
          <button
            type="button"
            onClick={retry}
            className="mt-3 rounded-md bg-white px-3 py-1.5 font-medium text-red-800 ring-1 ring-red-300 hover:bg-red-100"
          >
            Try again
          </button>
        </div>
      )}

      {latest === undefined ? (
        status === 'connecting' && <LoadingState label="Connecting to the live meter…" shape="chart" />
      ) : (
        <>
          <Summary readings={readings} latest={latest} />
          <ChartCard readings={readings} />
        </>
      )}
    </section>
  )
}

function Summary({ readings, latest }: { readings: LiveMeterReading[]; latest: LiveMeterReading }) {
  const total = readings.reduce((sum, r) => sum + r.energyKwh, 0)
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <Card title="Latest quarter-hour" value={formatMeterKwh(latest.energyKwh)}>
        {formatGermanQuarter(latest.intervalStart, latest.intervalEnd)}
      </Card>
      {/* A quarter-hour's kWh times four is the average power in kW over that quarter-hour. */}
      <Card title="Average power" value={`${(latest.energyKwh * 4).toLocaleString('en-GB', { maximumFractionDigits: 2 })} kW`}>
        over the latest quarter-hour
      </Card>
      <Card title="Last 24 hours" value={formatKwh(total)}>
        {readings.length} of 96 quarter-hours
      </Card>
    </div>
  )
}

function Card({ title, value, children }: { title: string; value: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-sm font-medium text-slate-500">{title}</h2>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      <p className="mt-1 text-sm text-slate-600">{children}</p>
    </div>
  )
}

function ChartCard({ readings }: { readings: LiveMeterReading[] }) {
  const title = '15-minute consumption, last 24 hours'
  return (
    <figure className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <figcaption className="mb-4 text-sm font-medium text-slate-500">{title}</figcaption>
      <div role="img" aria-label={`${title}. The values are listed in the table below the chart.`} className="h-80">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={readings} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke={gridColor} />
            <XAxis
              dataKey="intervalStart"
              tickFormatter={formatGermanClock}
              tickLine={false}
              axisLine={{ stroke: gridColor }}
              tick={{ fill: axisColor, fontSize: 12 }}
              minTickGap={40}
            />
            <YAxis
              width={64}
              domain={[0, 'auto']}
              tickLine={false}
              axisLine={false}
              tick={{ fill: axisColor, fontSize: 12 }}
              tickFormatter={(kwh: number) => kwh.toLocaleString('en-GB')}
              label={{ value: 'kWh', angle: -90, position: 'insideLeft', fill: axisColor, fontSize: 12 }}
            />
            <Tooltip
              cursor={{ stroke: '#94a3b8' }}
              labelFormatter={(start) => `From ${formatGermanTime(String(start))}`}
              formatter={(kwh) => [formatMeterKwh(Number(kwh)), 'Consumption']}
            />
            {/* No animation: a new point every few seconds would otherwise redraw the whole line each time. */}
            <Line dataKey="energyKwh" stroke={seriesColor} strokeWidth={2} dot={false} activeDot={{ r: 5 }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <details className="mt-4 text-sm">
        <summary className="cursor-pointer font-medium text-teal-700">Show values as a table</summary>
        <table className="mt-3 w-full max-w-md text-left">
          <caption className="sr-only">{title}</caption>
          <thead className="text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th scope="col" className="py-1">Quarter-hour from</th>
              <th scope="col" className="py-1 text-right">Energy</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {[...readings].reverse().map((reading) => (
              <tr key={reading.sequence}>
                <td className="py-1">{formatGermanTime(reading.intervalStart)}</td>
                <td className="py-1 text-right tabular-nums">{formatMeterKwh(reading.energyKwh)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}
