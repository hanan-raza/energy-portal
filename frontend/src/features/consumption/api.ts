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

/** One stored 15-minute value at its place on the German clock. */
export interface LoadProfileInterval {
  /** German calendar day, yyyy-MM-dd. */
  day: string
  /** Local clock hour 0–23; on the fall-back day hour 2 occurs twice, told apart by utcOffset. */
  hour: number
  minute: number
  /** "+01:00" (winter time) or "+02:00" (summer time). */
  utcOffset: string
  energyKwh: number
  /** Measured, Estimated or Replaced (substitute value, Ersatzwert). */
  status: string | null
}

/** GET /bff/market-locations/{malo}/load-profile. */
export interface LoadProfile {
  marketLocationId: string
  direction: 'Consumption' | 'Generation'
  from: string
  to: string
  /** Stored values in time order; missing intervals are left out. */
  intervals: LoadProfileInterval[]
}

export function useLoadProfile(maLoId: string, from: string, to: string) {
  return useQuery({
    queryKey: ['market-locations', maLoId, 'load-profile', from, to] as const,
    queryFn: ({ signal }) =>
      getJson<LoadProfile>(
        `/bff/market-locations/${encodeURIComponent(maLoId)}/load-profile?${new URLSearchParams({ from, to })}`,
        signal,
      ),
    placeholderData: keepPreviousData,
  })
}

/** One forecast day with its confidence band. */
export interface ForecastPoint {
  day: string
  energyKwh: number
  lowerKwh: number
  upperKwh: number
}

/** GET /bff/market-locations/{malo}/forecast: SSA forecast for the days after the last complete day of history. */
export interface ConsumptionForecast {
  marketLocationId: string
  direction: 'Consumption' | 'Generation'
  /** First and last day the model was trained on. */
  historyFrom: string
  historyTo: string
  historyDays: number
  /** Training days that were missing or incomplete and were interpolated. */
  filledDays: number
  /** Probability that a day falls inside its band, e.g. 95. */
  confidencePercent: number
  trainedAt: string
  points: ForecastPoint[]
}

export const forecastDays = 7

export function useForecast(maLoId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['market-locations', maLoId, 'forecast', forecastDays] as const,
    queryFn: ({ signal }) =>
      getJson<ConsumptionForecast>(
        `/bff/market-locations/${encodeURIComponent(maLoId)}/forecast?days=${forecastDays}`,
        signal,
      ),
    enabled,
    // The BFF retrains at most hourly; paging between months must not ask again.
    staleTime: 60 * 60 * 1000,
    // 422 (too little history) and 404 are answers, not hiccups.
    retry: false,
  })
}
