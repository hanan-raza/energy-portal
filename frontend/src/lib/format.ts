const dayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

/**
 * Formats a calendar day from the API ("2031-04-01") as "1 Apr 2031". The day is read and printed in UTC:
 * `new Date("2031-04-01")` is midnight UTC, which a browser west of Greenwich would otherwise show as 31 March.
 */
export function formatDay(isoDay: string): string {
  return dayFormat.format(new Date(`${isoDay}T00:00:00Z`))
}
