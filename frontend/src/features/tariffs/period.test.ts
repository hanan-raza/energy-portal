import { describe, expect, it } from 'vitest'
import { adviceRange, lastCompleteMonth, parseAdvicePeriod, shiftAdvicePeriod, toKind } from './period.ts'

// 22 December 2026, 10:00 in Berlin.
const now = new Date('2026-12-22T09:00:00Z')

describe('advice period', () => {
  it('defaults to the last month that is over in Germany', () => {
    expect(lastCompleteMonth(now)).toBe('2026-11')
    // 23:30 UTC on 31 December is already January in Berlin, so December is over there.
    expect(lastCompleteMonth(new Date('2026-12-31T23:30:00Z'))).toBe('2026-12')
    expect(parseAdvicePeriod(null, now)).toEqual({ kind: 'month', month: '2026-11' })
    expect(parseAdvicePeriod('2026-13', now)).toEqual({ kind: 'month', month: '2026-11' })
    expect(parseAdvicePeriod('2025', now)).toEqual({ kind: 'year', year: 2025 })
  })

  it('compares the current year only up to the end of the last complete month', () => {
    expect(adviceRange({ kind: 'year', year: 2026 }, now)).toEqual({ from: '2026-01-01', to: '2026-11-30' })
    expect(adviceRange({ kind: 'year', year: 2025 }, now)).toEqual({ from: '2025-01-01', to: '2025-12-31' })
    expect(adviceRange({ kind: 'month', month: '2028-02' }, now)).toEqual({ from: '2028-02-01', to: '2028-02-29' })
  })

  it('pages by the period’s own unit and switches units without losing the year', () => {
    expect(shiftAdvicePeriod({ kind: 'month', month: '2026-01' }, -1)).toEqual({ kind: 'month', month: '2025-12' })
    expect(shiftAdvicePeriod({ kind: 'year', year: 2026 }, -1)).toEqual({ kind: 'year', year: 2025 })
    expect(toKind({ kind: 'month', month: '2025-04' }, 'year', now)).toEqual({ kind: 'year', year: 2025 })
    expect(toKind({ kind: 'year', year: 2026 }, 'month', now)).toEqual({ kind: 'month', month: '2026-11' })
    expect(toKind({ kind: 'year', year: 2025 }, 'month', now)).toEqual({ kind: 'month', month: '2025-12' })
  })
})
