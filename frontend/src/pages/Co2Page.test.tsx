import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderPage, stubFetch } from '../test/render.tsx'
import Co2Page from './Co2Page.tsx'
import { expectNoAxeViolations } from '../test/axe.ts'

const apiPath = '/bff/market-locations/51238696781/co2'

const year2026 = {
  marketLocationId: '51238696781',
  direction: 'Consumption',
  from: '2026-01-01',
  to: '2026-12-31',
  totalKwh: 808.5,
  totalKg: 330.11,
  completenessPercent: 21.36,
  factorSource: 'Synthetic emission factors for demonstration; not official grid data.',
  months: [
    { month: '2026-01-01', energyKwh: 339.6, factorGramsPerKwh: 430, co2Kg: 146.03, completenessPercent: 100 },
    { month: '2026-03-01', energyKwh: 304, factorGramsPerKwh: 375, co2Kg: 114, completenessPercent: 100 },
    { month: '2026-12-01', energyKwh: 164.9, factorGramsPerKwh: 425, co2Kg: 70.08, completenessPercent: 51.61 },
  ],
}

const page = (query = 'month=2026-12') => ({
  path: '/market-locations/:maLoId/co2',
  url: `/market-locations/51238696781/co2?${query}`,
})

describe('Co2Page', () => {
  it('shows the year’s estimate with its unit, the calculation per month and the synthetic-data note', async () => {
    const fetchMock = stubFetch({ [apiPath]: { body: year2026 } })

    renderPage(<Co2Page />, page())

    expect(await screen.findByText('330.1 kg CO₂')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'CO₂ estimate', level: 1 })).toBeInTheDocument()
    expect(screen.getByText('Annual CO₂ estimate · 2026')).toBeInTheDocument()
    // 330.11 kg / 808.5 kWh = 408 g/kWh on average.
    expect(screen.getByText('From 808.5 kWh consumed, at an average of 408 g CO₂/kWh.')).toBeInTheDocument()
    expect(screen.getByText(/stored for 21.36 % of the year, so the real total for 2026 is higher/)).toBeInTheDocument()

    const note = screen.getByRole('complementary', { name: 'About these figures' })
    expect(note).toHaveTextContent('About these figures: Synthetic emission factors for demonstration')
    expect(note).toHaveTextContent('not a carbon footprint for reporting')
    expect(note).toHaveTextContent('not official grid data')

    const rows = within(screen.getByRole('table', { name: 'Monthly CO₂ estimate, 2026' })).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(12)
    expect(rows[0]).toHaveTextContent('Jan 2026339.6 kWh430 g/kWh146.0 kg CO₂')
    expect(rows[1]).toHaveTextContent('Feb 2026No values')
    expect(rows[11]).toHaveTextContent('Dec 2026164.9 kWh (51.61 % of values)425 g/kWh70.1 kg CO₂')
    expect(screen.getByText(/^Hollow: not all 15-minute values stored/)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /Monthly CO₂ estimate, 2026/ })).toBeInTheDocument()

    const query = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost').searchParams
    expect([query.get('from'), query.get('to')]).toEqual(['2026-01-01', '2026-12-31'])
  })

  it('calls a feed-in location’s figure CO₂ avoided', async () => {
    stubFetch({ [apiPath]: { body: { ...year2026, direction: 'Generation' } } })

    renderPage(<Co2Page />, page())

    expect(await screen.findByRole('heading', { name: 'CO₂ avoided', level: 1 })).toBeInTheDocument()
    expect(screen.getByText('For 808.5 kWh fed in, at an average of 408 g CO₂/kWh.')).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Monthly CO₂ avoided, 2026' })).toBeInTheDocument()
  })

  it('pages by year and keeps the month for the other tabs', async () => {
    const fetchMock = stubFetch({ [apiPath]: { body: year2026 } })
    renderPage(<Co2Page />, page('month=2026-06'))
    await screen.findByText('330.1 kg CO₂')
    expect(screen.getByRole('link', { name: 'Consumption' })).toHaveAttribute('href', '/market-locations/51238696781/consumption?month=2026-06')

    await userEvent.click(screen.getByRole('button', { name: 'Previous year' }))

    expect(await screen.findByText('2025')).toBeInTheDocument()
    const query = new URL(String(fetchMock.mock.calls.at(-1)![0]), 'http://localhost').searchParams
    expect([query.get('from'), query.get('to')]).toEqual(['2025-01-01', '2025-12-31'])
    expect(screen.getByRole('link', { name: 'CO₂' })).toHaveAttribute('href', '/market-locations/51238696781/co2?month=2025-06')
  })

  it('says when a year has no values, and still says the factors are synthetic', async () => {
    stubFetch({ [apiPath]: { body: { ...year2026, totalKwh: 0, totalKg: 0, completenessPercent: 0, months: [] } } })

    renderPage(<Co2Page />, page())

    expect(await screen.findByText('No meter values for 2026.')).toBeInTheDocument()
    expect(screen.getByRole('complementary', { name: 'About these figures' })).toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('shows "not found" for an unknown market location and the cause when the service is down', async () => {
    stubFetch({ [apiPath]: { status: 404, body: { title: 'Unknown market location' } } })
    const { unmount } = renderPage(<Co2Page />, page())
    expect(await screen.findByRole('heading', { name: 'Market location not found' })).toBeInTheDocument()
    unmount()

    stubFetch({ [apiPath]: { status: 502, body: { title: 'A backend service is unavailable', detail: 'meter-data-service is not reachable.' } } })
    renderPage(<Co2Page />, page())
    expect(await screen.findByRole('alert')).toHaveTextContent('meter-data-service is not reachable.')
  })

  it('has no accessibility violations axe can find', async () => {
    stubFetch({ [apiPath]: { body: year2026 } })
    const { container } = renderPage(<Co2Page />, page())
    await screen.findByText('330.1 kg CO₂')

    await expectNoAxeViolations(container)
  })
})
