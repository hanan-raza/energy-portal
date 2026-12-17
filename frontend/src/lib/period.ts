/** A calendar month as "yyyy-MM", the form the consumption page keeps in its URL. */
export type Month = string

const monthPattern = /^(\d{4})-(0[1-9]|1[0-2])$/

export function isMonth(value: string | null): value is Month {
  return value !== null && monthPattern.test(value)
}

/** The month it is in Germany now: the meter data is in German calendar days, whatever zone the viewer is in. */
export function currentGermanMonth(now: Date = new Date()): Month {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit' }).formatToParts(now)
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}`
}

/** First and last day of a month, inclusive, as the API expects them. */
export function monthRange(month: Month): { from: string; to: string } {
  const [year, monthNumber] = split(month)
  // Day 0 of the next month is the last day of this one; UTC so no local clock change can shift it.
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()
  return { from: `${month}-01`, to: `${month}-${String(lastDay).padStart(2, '0')}` }
}

/** 1 January to 31 December of the month's year. */
export function yearRange(month: Month): { from: string; to: string } {
  const [year] = split(month)
  return { from: `${year}-01-01`, to: `${year}-12-31` }
}

export function shiftMonth(month: Month, delta: number): Month {
  const [year, monthNumber] = split(month)
  const shifted = new Date(Date.UTC(year, monthNumber - 1 + delta, 1))
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}`
}

export function yearOf(month: Month): number {
  return split(month)[0]
}

const monthLong = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const monthShort = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' })

/** "2031-03" → "March 2031". */
export function formatMonth(month: Month): string {
  return monthLong.format(new Date(`${month}-01T00:00:00Z`))
}

/** "2031-03-01" → "Mar": the label of a point in the monthly view. */
export function formatMonthOfDay(isoDay: string): string {
  return monthShort.format(new Date(`${isoDay}T00:00:00Z`))
}

function split(month: Month): [number, number] {
  const [year, monthNumber] = month.split('-').map(Number)
  return [year, monthNumber]
}
