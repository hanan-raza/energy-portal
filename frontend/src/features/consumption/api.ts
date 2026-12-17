import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { getJson } from '../../lib/api.ts'

export type Granularity = 'daily' | 'monthly'

/** One bar (a day) or line point (a month). */
export interface ConsumptionPoint {
  /** German calendar day the bucket starts on, yyyy-MM-dd; for a month its first day. */
  day: string
  energyKwh: number
  /** Share of the bucket's 15-minute intervals that have a value; below 100 the bar is low because values are missing. */
  completenessPercent: number
}

/** GET /bff/market-locations/{malo}/consumption. */
export interface ConsumptionChart {
  marketLocationId: string
  /** Generation means a feed-in location (Einspeisung), e.g. a PV plant. */
  direction: 'Consumption' | 'Generation'
  granularity: Granularity
  from: string
  to: string
  totalKwh: number
  /** Share of the period's 15-minute intervals that have a value. */
  completenessPercent: number
  /** Share that was measured rather than substituted (Ersatzwert). */
  measuredPercent: number
  /** Only days or months that have values, in time order. */
  points: ConsumptionPoint[]
}

export const consumptionKeys = {
  chart: (maLoId: string, granularity: Granularity, from: string, to: string) =>
    ['market-locations', maLoId, 'consumption', granularity, from, to] as const,
}

export function useConsumption(maLoId: string, granularity: Granularity, from: string, to: string) {
  return useQuery({
    queryKey: consumptionKeys.chart(maLoId, granularity, from, to),
    queryFn: ({ signal }) =>
      getJson<ConsumptionChart>(
        `/bff/market-locations/${encodeURIComponent(maLoId)}/consumption?${new URLSearchParams({ granularity, from, to })}`,
        signal,
      ),
    // Paging to the next month keeps the old chart on screen until the new one arrives, instead of a spinner flash.
    placeholderData: keepPreviousData,
  })
}
