import { currentGermanMonth, formatMonth, isMonth, monthRange, shiftMonth, type Month } from '../../lib/period.ts'

/** What the advisor compares: one month ("2026-11") or one year ("2026"), as kept in the URL. */
export type AdvicePeriod = { kind: 'month'; month: Month } | { kind: 'year'; year: number }

/**
 * The last month that is over in Germany. The comparison needs every 15-minute value of the period, so the month
 * still running would always be refused.
 */
export function lastCompleteMonth(now: Date = new Date()): Month {
  return shiftMonth(currentGermanMonth(now), -1)
}

/** Reads the URL value; anything else falls back to the last complete month. */
export function parseAdvicePeriod(value: string | null, now: Date = new Date()): AdvicePeriod {
  if (value !== null && /^\d{4}$/.test(value)) {
    return { kind: 'year', year: Number(value) }
  }
  return { kind: 'month', month: isMonth(value) ? value : lastCompleteMonth(now) }
}

export function formatAdvicePeriodParam(period: AdvicePeriod): string {
  return period.kind === 'month' ? period.month : String(period.year)
}

/**
 * First and last day to compare. The current year stops at the end of the last complete month, so "this year" means
 * "this year so far" rather than a period the billing engine has no values for yet.
 */
export function adviceRange(period: AdvicePeriod, now: Date = new Date()): { from: string; to: string } {
  if (period.kind === 'month') {
    return monthRange(period.month)
  }
  const last = lastCompleteMonth(now)
  const to = Number(last.slice(0, 4)) === period.year ? monthRange(last).to : `${period.year}-12-31`
  return { from: `${period.year}-01-01`, to }
}

export function shiftAdvicePeriod(period: AdvicePeriod, delta: number): AdvicePeriod {
  return period.kind === 'month'
    ? { kind: 'month', month: shiftMonth(period.month, delta) }
    : { kind: 'year', year: period.year + delta }
}

/** Switching to months lands on the year's last complete month; switching to years keeps the month's year. */
export function toKind(period: AdvicePeriod, kind: AdvicePeriod['kind'], now: Date = new Date()): AdvicePeriod {
  if (period.kind === kind) {
    return period
  }
  if (period.kind === 'month') {
    return { kind: 'year', year: Number(period.month.slice(0, 4)) }
  }
  const last = lastCompleteMonth(now)
  return { kind: 'month', month: Number(last.slice(0, 4)) === period.year ? last : `${period.year}-12` }
}

export function formatAdvicePeriod(period: AdvicePeriod): string {
  return period.kind === 'month' ? formatMonth(period.month) : String(period.year)
}
