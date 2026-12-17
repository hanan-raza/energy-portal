import { describe, expect, it } from 'vitest'
import { formatKwh } from './format.ts'
import { currentGermanMonth, formatMonth, isMonth, monthRange, shiftMonth, yearRange } from './period.ts'

describe('period', () => {
  it('gives the first and last day of a month, February in leap and common years included', () => {
    expect(monthRange('2031-03')).toEqual({ from: '2031-03-01', to: '2031-03-31' })
    expect(monthRange('2031-02')).toEqual({ from: '2031-02-01', to: '2031-02-28' })
    expect(monthRange('2032-02')).toEqual({ from: '2032-02-01', to: '2032-02-29' })
    expect(yearRange('2031-07')).toEqual({ from: '2031-01-01', to: '2031-12-31' })
  })

  it('shifts months across year ends', () => {
    expect(shiftMonth('2031-01', -1)).toBe('2030-12')
    expect(shiftMonth('2031-12', 1)).toBe('2032-01')
    expect(shiftMonth('2031-03', -12)).toBe('2030-03')
  })

  it('takes the month from the German clock, not the viewer’s', () => {
    // 23:30 UTC on 31 March is already 1 April in Berlin (summer time, UTC+2).
    expect(currentGermanMonth(new Date('2031-03-31T23:30:00Z'))).toBe('2031-04')
    // 22:30 UTC on 31 December is 23:30 in Berlin (winter time): still December.
    expect(currentGermanMonth(new Date('2031-12-31T22:30:00Z'))).toBe('2031-12')
  })

  it('accepts only real months from the URL', () => {
    expect(isMonth('2031-03')).toBe(true)
    expect(isMonth('2031-13')).toBe(false)
    expect(isMonth('2031-3')).toBe(false)
    expect(isMonth(null)).toBe(false)
  })

  it('formats months and energy for people', () => {
    expect(formatMonth('2031-03')).toBe('March 2031')
    expect(formatKwh(1234.567)).toBe('1,234.6 kWh')
    expect(formatKwh(0)).toBe('0.0 kWh')
  })
})
