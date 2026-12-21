import type { LoadProfileInterval } from './api.ts'

/** A quarter hour as the tooltip lists it. */
export interface Quarter {
  /** Local clock time, "02:15". */
  time: string
  utcOffset: string
  energyKwh: number
  status: string | null
}

/** One heat-map cell: a clock hour of a German calendar day. */
export type HourCell =
  | { kind: 'value'; hour: number; energyKwh: number; kwhPerHour: number; clockHours: 1 | 2; quarters: Quarter[] }
  /** No value stored for this hour. */
  | { kind: 'missing'; hour: number }
  /** 02:00–03:00 on the spring-forward day: the clock jumps from 02:00 to 03:00, so the hour does not exist. */
  | { kind: 'skipped'; hour: number }

export interface DayRow {
  day: string
  cells: HourCell[]
}

/**
 * Sunday of the last full week of a month: the EU switches clocks on the last Sunday of March and of October
 * (Directive 2000/84/EC), so these two days are 23 and 25 hours long in Germany.
 */
function lastSunday(year: number, monthIndex: number): string {
  const last = new Date(Date.UTC(year, monthIndex + 1, 0))
  last.setUTCDate(last.getUTCDate() - last.getUTCDay())
  return last.toISOString().slice(0, 10)
}

export function isSpringForward(day: string): boolean {
  return day === lastSunday(Number(day.slice(0, 4)), 2)
}

export function isFallBack(day: string): boolean {
  return day === lastSunday(Number(day.slice(0, 4)), 9)
}

/**
 * Days × clock hours from the BFF's intervals. A cell holds the energy of the hour; on the fall-back day 02:00 holds
 * two real hours (summer and winter time), so it is coloured by its energy per hour, not its sum.
 */
export function buildGrid(intervals: LoadProfileInterval[], from: string, to: string): DayRow[] {
  const byHour = new Map<string, LoadProfileInterval[]>()
  for (const interval of intervals) {
    const key = `${interval.day} ${interval.hour}`
    const list = byHour.get(key)
    if (list) list.push(interval)
    else byHour.set(key, [interval])
  }

  const rows: DayRow[] = []
  for (let d = new Date(`${from}T00:00:00Z`); d <= new Date(`${to}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
    const day = d.toISOString().slice(0, 10)
    const cells: HourCell[] = []
    for (let hour = 0; hour < 24; hour++) {
      const values = byHour.get(`${day} ${hour}`)
      if (hour === 2 && isSpringForward(day)) {
        cells.push({ kind: 'skipped', hour })
      } else if (!values) {
        cells.push({ kind: 'missing', hour })
      } else {
        const energyKwh = values.reduce((sum, v) => sum + v.energyKwh, 0)
        const clockHours = hour === 2 && isFallBack(day) ? 2 : 1
        cells.push({
          kind: 'value',
          hour,
          energyKwh,
          kwhPerHour: energyKwh / clockHours,
          clockHours,
          quarters: values.map((v) => ({
            time: `${String(v.hour).padStart(2, '0')}:${String(v.minute).padStart(2, '0')}`,
            utcOffset: v.utcOffset,
            energyKwh: v.energyKwh,
            status: v.status,
          })),
        })
      }
    }
    rows.push({ day, cells })
  }
  return rows
}

/**
 * The diverging scale's bins, as shares of the median hour: blue below typical, grey typical, red above. Centring on
 * the median makes the scale about this location's own habits, so a household's evening peak and a bakery's early
 * morning both stand out in red.
 */
export const scaleBins = [
  { upTo: 0.5, color: '#1b64be', label: '< 50 %' },
  { upTo: 0.75, color: '#6aabf1', label: '50–75 %' },
  { upTo: 0.9, color: '#cce3fd', label: '75–90 %' },
  { upTo: 1.1, color: '#efefef', label: '90–110 %' },
  { upTo: 1.5, color: '#f9c9c6', label: '110–150 %' },
  { upTo: 2, color: '#ee7b76', label: '150–200 %' },
  { upTo: Infinity, color: '#b8282c', label: '> 200 %' },
] as const

/** Colour of an hour with exactly 0 kWh (e.g. PV at night): no energy is not "far below typical". */
export const zeroColor = '#ffffff'

/** Median energy per hour over the hours that have energy; null if there are none. */
export function medianKwhPerHour(rows: DayRow[]): number | null {
  const values = rows
    .flatMap((r) => r.cells)
    .flatMap((c) => (c.kind === 'value' && c.kwhPerHour > 0 ? [c.kwhPerHour] : []))
    .sort((a, b) => a - b)
  if (values.length === 0) return null
  const middle = Math.floor(values.length / 2)
  return values.length % 2 === 1 ? values[middle] : (values[middle - 1] + values[middle]) / 2
}

/** Bins are half-open, [lower, upTo): exactly the median (ratio 1) is grey, 2× the median is the darkest red. */
export function binIndex(kwhPerHour: number, median: number): number {
  const ratio = kwhPerHour / median
  return scaleBins.findIndex((bin) => ratio < bin.upTo)
}

export function colorFor(kwhPerHour: number, median: number | null): string {
  if (kwhPerHour === 0 || median === null) return zeroColor
  return scaleBins[binIndex(kwhPerHour, median)].color
}
