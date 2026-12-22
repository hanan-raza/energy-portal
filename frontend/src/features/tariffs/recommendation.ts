import { formatMoney } from '../../lib/format.ts'
import type { TariffAdvice } from './api.ts'

/** The sentence a customer reads first; the cards below it show where the amount comes from. */
export function recommendationText(advice: Pick<TariffAdvice, 'cheaper' | 'difference' | 'currency'>): string {
  const amount = formatMoney(advice.difference, advice.currency)
  switch (advice.cheaper) {
    case 'Dynamic':
      return `Dynamic tariff would have saved you ${amount} this period`
    case 'Fixed':
      return `Fixed tariff protected you from ${amount} extra cost this period`
    case 'Neither':
      return 'Both tariffs would have cost the same this period'
  }
}

/**
 * Below this share of the fixed total, the verdict is too close to advise a switch: a few cents a month are within what
 * another month's weather or prices would change.
 */
export const smallDifferencePercent = 3

/** What the verdict means for the customer's choice, in one sentence. */
export function reasonText(advice: Pick<TariffAdvice, 'cheaper' | 'differencePercent'>): string {
  if (advice.cheaper !== 'Neither' && advice.differencePercent !== null && advice.differencePercent < smallDifferencePercent) {
    return 'The difference is small, so either tariff suits your consumption pattern.'
  }
  switch (advice.cheaper) {
    case 'Dynamic':
      return 'Your consumption pattern suits hourly prices, so a switch is worth considering.'
    case 'Fixed':
      return 'Hourly prices would have cost you more, so the fixed tariff was the better choice.'
    case 'Neither':
      return 'There is no price reason to switch either way.'
  }
}
