import { describe, expect, it } from 'vitest'
import type { LoadProfileInterval } from './api.ts'
import { binIndex, buildGrid, colorFor, isFallBack, isSpringForward, medianKwhPerHour, scaleBins, zeroColor } from './heatmap.ts'

function quarterHours(day: string, hour: number, utcOffset: string, energyKwh: number): LoadProfileInterval[] {
  return [0, 15, 30, 45].map((minute) => ({ day, hour, minute, utcOffset, energyKwh, status: 'Measured' }))
}

describe('clock-change days', () => {
  it('are the last Sundays of March and October', () => {
    expect(isSpringForward('2026-03-29')).toBe(true)
    expect(isSpringForward('2031-03-30')).toBe(true)
    expect(isSpringForward('2026-03-22')).toBe(false)
    expect(isFallBack('2026-10-25')).toBe(true)
    expect(isFallBack('2031-10-26')).toBe(true)
    expect(isFallBack('2026-10-18')).toBe(false)
  })
})

describe('buildGrid', () => {
  it('gives every day 24 hour cells, empty hours marked missing', () => {
    const rows = buildGrid(quarterHours('2026-10-01', 18, '+02:00', 0.15), '2026-10-01', '2026-10-03')

    expect(rows.map((r) => r.day)).toEqual(['2026-10-01', '2026-10-02', '2026-10-03'])
    expect(rows.every((r) => r.cells.length === 24)).toBe(true)
    const evening = rows[0].cells[18]
    expect(evening).toMatchObject({ kind: 'value', energyKwh: 0.6, kwhPerHour: 0.6, clockHours: 1 })
    expect(evening.kind === 'value' && evening.quarters.map((q) => q.time)).toEqual(['18:00', '18:15', '18:30', '18:45'])
    expect(rows[0].cells[17].kind).toBe('missing')
    expect(rows[1].cells.every((c) => c.kind === 'missing')).toBe(true)
  })

  it('puts both 02:00 hours of the fall-back day in one cell, coloured per hour', () => {
    const rows = buildGrid(
      [...quarterHours('2026-10-25', 2, '+02:00', 0.1), ...quarterHours('2026-10-25', 2, '+01:00', 0.1)],
      '2026-10-25',
      '2026-10-25',
    )

    const cell = rows[0].cells[2]
    expect(cell.kind).toBe('value')
    if (cell.kind !== 'value') return
    expect(cell.quarters).toHaveLength(8)
    expect(cell.clockHours).toBe(2)
    expect(cell.energyKwh).toBeCloseTo(0.8)
    // Twice the energy of a normal hour, but not twice as red: it is two hours.
    expect(cell.kwhPerHour).toBeCloseTo(0.4)
  })

  it('marks 02:00 on the spring-forward day as not existing rather than missing', () => {
    const rows = buildGrid([], '2026-03-28', '2026-03-29')

    expect(rows[1].cells[2].kind).toBe('skipped')
    expect(rows[1].cells[3].kind).toBe('missing')
    expect(rows[0].cells[2].kind).toBe('missing')
  })
})

describe('diverging scale', () => {
  it('centres on the median hour, ignoring hours without energy', () => {
    const rows = buildGrid(
      [
        ...quarterHours('2026-06-01', 0, '+02:00', 0),
        ...quarterHours('2026-06-01', 1, '+02:00', 0),
        ...quarterHours('2026-06-01', 12, '+02:00', 0.25),
        ...quarterHours('2026-06-01', 13, '+02:00', 0.5),
      ],
      '2026-06-01',
      '2026-06-01',
    )

    // PV at night is 0 kWh; counting it would drag the median to 0 and paint every sunny hour dark red.
    expect(medianKwhPerHour(rows)).toBeCloseTo(1.5)
    expect(medianKwhPerHour(buildGrid([], '2026-06-01', '2026-06-01'))).toBeNull()
  })

  it('bins hours by their share of the median: grey around it, blue below, red above', () => {
    expect(scaleBins[binIndex(1, 1)].color).toBe('#efefef')
    expect(binIndex(0.49, 1)).toBe(0)
    expect(binIndex(0.5, 1)).toBe(1)
    expect(binIndex(1.99, 1)).toBe(5)
    expect(binIndex(2, 1)).toBe(6)
    expect(binIndex(50, 1)).toBe(6)
    expect(colorFor(0, 1)).toBe(zeroColor)
  })
})
