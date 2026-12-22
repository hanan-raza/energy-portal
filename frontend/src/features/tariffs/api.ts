import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { getJson } from '../../lib/api.ts'

/** Which tariff cost less over the period; Neither when both totals are equal to the cent. */
export type CheaperTariff = 'Fixed' | 'Dynamic' | 'Neither'

/** One supply contract (Liefervertrag) of GET /bff/customers/{id}/tariff-advice. */
export interface ContractAdvice {
  contractNumber: string
  /** The part of the requested period in which the contract supplies, yyyy-MM-dd, inclusive. */
  periodStart: string
  periodEnd: string
  /** Fixed tariffs in effect, in date order (more than one after a tariff change). */
  fixedTariffs: string[]
  consumptionKwh: number
  fixedTotal: number
  dynamicTotal: number
  cheaper: CheaperTariff
  /** How much less the cheaper tariff cost; never negative. */
  difference: number
}

/** The customer's fixed tariffs against the dynamic tariff; amounts are gross, as on the invoice. */
export interface TariffAdvice {
  customerId: string
  periodStart: string
  periodEnd: string
  dynamicTariff: string
  currency: string
  fixedTotal: number
  dynamicTotal: number
  cheaper: CheaperTariff
  difference: number
  /** The difference in percent of the fixed total; null when the fixed total is zero. */
  differencePercent: number | null
  contracts: ContractAdvice[]
}

export function useTariffAdvice(customerId: string, periodStart: string, periodEnd: string) {
  return useQuery({
    queryKey: ['customers', customerId, 'tariff-advice', periodStart, periodEnd] as const,
    queryFn: ({ signal }) =>
      getJson<TariffAdvice>(
        `/bff/customers/${encodeURIComponent(customerId)}/tariff-advice?${new URLSearchParams({ periodStart, periodEnd })}`,
        signal,
      ),
    placeholderData: keepPreviousData,
    // A 422 (no supply, missing values) or 503 (not set up) will not change on a retry.
    retry: false,
  })
}
