const dayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

/**
 * Formats a calendar day from the API ("2031-04-01") as "1 Apr 2031". The day is read and printed in UTC:
 * `new Date("2031-04-01")` is midnight UTC, which a browser west of Greenwich would otherwise show as 31 March.
 */
export function formatDay(isoDay: string): string {
  return dayFormat.format(new Date(`${isoDay}T00:00:00Z`))
}

const kwhFormat = new Intl.NumberFormat('en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/** 1234.567 → "1,234.6 kWh". One decimal is what a customer reads; the API keeps the exact value. */
export function formatKwh(kwh: number): string {
  return `${kwhFormat.format(kwh)} kWh`
}

/** 128.15 → "€128.15", -128.15 → "-€128.15". */
export function formatMoney(amount: number, currency: string): string {
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(amount)
}

const preciseFormat = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 6 })
const centsFormat = new Intl.NumberFormat('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 6 })

/**
 * A value with its unit, as the billing engine computed it: prices keep their six decimals (0.328767 EUR per day),
 * so a reader can redo the multiplication; whole euro amounts still show cents.
 */
export function formatValue(value: number, unit: string): string {
  return `${(unit === 'EUR' ? centsFormat : preciseFormat).format(value)} ${unit}`
}

const germanTimeFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Berlin',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  timeZoneName: 'short',
})

/** An instant in German time with its zone, e.g. "21 Dec 2026, 10:00:00 CET"; summer instants show "CEST". */
export function formatGermanTime(instant: string): string {
  return germanTimeFormat.format(new Date(instant))
}
