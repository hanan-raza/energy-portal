import { describe, expect, it } from 'vitest'
import { mergeReadings, windowSize, type LiveMeterReading } from './stream.ts'

const reading = (sequence: number): LiveMeterReading => ({
  sequence,
  intervalStart: new Date(Date.UTC(2026, 11, 22) + sequence * 900_000).toISOString(),
  intervalEnd: new Date(Date.UTC(2026, 11, 22) + (sequence + 1) * 900_000).toISOString(),
  energyKwh: sequence / 1000,
})
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => reading(from + i))

describe('mergeReadings', () => {
  it('counts a reading that arrives twice once', () => {
    expect(mergeReadings(range(1, 3), range(2, 4)).map((r) => r.sequence)).toEqual([1, 2, 3, 4])
  })

  it('orders by sequence, not by arrival', () => {
    expect(mergeReadings([reading(5)], [reading(3), reading(4)]).map((r) => r.sequence)).toEqual([3, 4, 5])
  })

  it('keeps only the newest day of readings', () => {
    const merged = mergeReadings(range(1, windowSize), [reading(windowSize + 1)])

    expect(merged).toHaveLength(windowSize)
    expect(merged[0].sequence).toBe(2)
    expect(merged.at(-1)?.sequence).toBe(windowSize + 1)
  })
})
