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

const clockFormat = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' })

/** The German wall-clock time of an instant, "18:45"; for axis ticks, where the date and zone would be noise. */
export function formatGermanClock(instant: string): string {
  return clockFormat.format(new Date(instant))
}

const meterFormat = new Intl.NumberFormat('en-GB', { minimumFractionDigits: 3, maximumFractionDigits: 3 })

/** 0.1234 → "0.123 kWh": a 15-minute value at the meter's resolution of one watt-hour. */
export function formatMeterKwh(kwh: number): string {
  return `${meterFormat.format(kwh)} kWh`
}

const berlinDateFormat = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', day: 'numeric', month: 'short', year: 'numeric' })
const berlinZoneFormat = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', timeZoneName: 'short' })

function germanZone(instant: Date): string {
  return berlinZoneFormat.formatToParts(instant).find((part) => part.type === 'timeZoneName')?.value ?? ''
}

/**
 * A quarter-hour in German time, "22 Dec 2026, 18:30–18:45 CET". On the night the clocks go back both ends carry
 * their zone ("02:45 CEST–02:00 CET"), the only way to tell that 02:00 apart from the first one.
 */
export function formatGermanQuarter(start: string, end: string): string {
  const from = new Date(start)
  const to = new Date(end)
  const [fromZone, toZone] = [germanZone(from), germanZone(to)]
  const times =
    fromZone === toZone
      ? `${clockFormat.format(from)}–${clockFormat.format(to)} ${toZone}`
      : `${clockFormat.format(from)} ${fromZone}–${clockFormat.format(to)} ${toZone}`
  return `${berlinDateFormat.format(from)}, ${times}`
}

const kgFormat = new Intl.NumberFormat('en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/** 146.03 → "146.0 kg CO₂"; from one tonne on, the tonnes follow: "1,105.2 kg CO₂ (1.11 t)". */
export function formatCo2(kg: number): string {
  const tonnes = kg >= 1000 ? ` (${(kg / 1000).toLocaleString('en-GB', { maximumFractionDigits: 2 })} t)` : ''
  return `${kgFormat.format(kg)} kg CO₂${tonnes}`
}
