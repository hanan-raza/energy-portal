import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { getJson } from '../../lib/api.ts'

/** One month of GET /bff/market-locations/{malo}/co2. */
export interface Co2Month {
  /** First day of the month inside the period, yyyy-MM-dd. */
  month: string
  energyKwh: number
  /** Grid emission factor applied, g CO₂ per kWh. */
  factorGramsPerKwh: number
  co2Kg: number
  /** Share of the month's 15-minute intervals that have a value. */
  completenessPercent: number
}

export interface Co2Report {
  marketLocationId: string
  /** Generation: the CO₂ is what the grid avoided thanks to this feed-in, not what was emitted. */
  direction: 'Consumption' | 'Generation'
  from: string
  to: string
  totalKwh: number
  totalKg: number
  completenessPercent: number
  /** Where the factors come from; synthetic in this portal, and the page always says so. */
  factorSource: string
  /** Only months with values, in time order. */
  months: Co2Month[]
}

export function useCo2(maLoId: string, from: string, to: string) {
  return useQuery({
    queryKey: ['market-locations', maLoId, 'co2', from, to] as const,
    queryFn: ({ signal }) =>
      getJson<Co2Report>(`/bff/market-locations/${encodeURIComponent(maLoId)}/co2?${new URLSearchParams({ from, to })}`, signal),
    placeholderData: keepPreviousData,
  })
}
