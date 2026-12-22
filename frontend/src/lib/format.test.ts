import { describe, expect, it } from 'vitest'
import { formatCo2, formatDay, formatGermanClock, formatGermanQuarter, formatMeterKwh } from './format.ts'

describe('formatDay', () => {
  it('prints the calendar day the API sent, whatever the browser time zone', () => {
    expect(formatDay('2031-04-01')).toBe('1 Apr 2031')
    expect(formatDay('2030-12-31')).toBe('31 Dec 2030')
  })
})

describe('formatGermanClock', () => {
  it('shows German local time in summer and winter, whatever the browser time zone', () => {
    expect(formatGermanClock('2026-06-01T16:45:00Z')).toBe('18:45')
    expect(formatGermanClock('2026-12-01T16:45:00Z')).toBe('17:45')
  })
})

describe('formatMeterKwh', () => {
  it('rounds to the watt-hour', () => {
    expect(formatMeterKwh(0.1234)).toBe('0.123 kWh')
    expect(formatMeterKwh(0.05)).toBe('0.050 kWh')
  })
})

describe('formatGermanQuarter', () => {
  it('names the day, both clock times and the zone', () => {
    expect(formatGermanQuarter('2026-12-22T17:30:00Z', '2026-12-22T17:45:00Z')).toBe('22 Dec 2026, 18:30–18:45 CET')
  })

  it('gives each end its own zone across the clock change', () => {
    expect(formatGermanQuarter('2026-10-25T00:45:00Z', '2026-10-25T01:00:00Z')).toBe('25 Oct 2026, 02:45 CEST–02:00 CET')
  })
})

describe('formatCo2', () => {
  it('shows kilograms, and tonnes too from one tonne on', () => {
    expect(formatCo2(146.03)).toBe('146.0 kg CO₂')
    expect(formatCo2(1105.24)).toBe('1,105.2 kg CO₂ (1.11 t)')
  })
})
