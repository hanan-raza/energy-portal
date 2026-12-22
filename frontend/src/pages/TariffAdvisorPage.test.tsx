import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TariffAdvice } from '../features/tariffs/api.ts'
import { renderPage, stubFetch } from '../test/render.tsx'
import TariffAdvisorPage from './TariffAdvisorPage.tsx'
import { expectNoAxeViolations } from '../test/axe.ts'

const customerId = 'd9fe446e-968b-4074-4081-08df4aeb663d'
const apiPath = `/bff/customers/${customerId}/tariff-advice`
const contractsPath = `/bff/customers/${customerId}/contracts`

const november: TariffAdvice = {
  customerId,
  periodStart: '2026-11-01',
  periodEnd: '2026-11-30',
  dynamicTariff: 'Spot flex',
  currency: 'EUR',
  fixedTotal: 118.4,
  dynamicTotal: 104.17,
  cheaper: 'Dynamic',
  difference: 14.23,
  differencePercent: 12.02,
  contracts: [
    {
      contractNumber: 'V-63a82c',
      periodStart: '2026-11-01',
      periodEnd: '2026-11-30',
      fixedTariffs: ['Night saver'],
      consumptionKwh: 287.412,
      fixedTotal: 118.4,
      dynamicTotal: 104.17,
      cheaper: 'Dynamic',
      difference: 14.23,
    },
  ],
}

const fixedCheaper: TariffAdvice = {
  ...november,
  dynamicTotal: 124.85,
  cheaper: 'Fixed',
  difference: 6.45,
  differencePercent: 5.45,
  contracts: [{ ...november.contracts[0], dynamicTotal: 124.85, cheaper: 'Fixed', difference: 6.45 }],
}

const contracts = { customer: { id: customerId, customerNumber: 'K-63a82c', name: 'Erika Mustermann' }, contracts: [] }

const page = (query = 'period=2026-11') => ({
  path: '/customers/:id/tariff-advice',
  url: `/customers/${customerId}/tariff-advice?${query}`,
})

function lastQuery(fetchMock: ReturnType<typeof stubFetch>) {
  const call = fetchMock.mock.calls.filter(([url]) => String(url).startsWith(apiPath)).at(-1)!
  const query = new URL(String(call[0]), 'http://localhost').searchParams
  return [query.get('periodStart'), query.get('periodEnd')]
}

describe('TariffAdvisorPage', () => {
  afterEach(() => vi.useRealTimers())

  it('says how much the dynamic tariff would have saved and shows both totals side by side', async () => {
    const fetchMock = stubFetch({ [apiPath]: { body: november }, [contractsPath]: { body: contracts } })

    renderPage(<TariffAdvisorPage />, page())

    expect(await screen.findByText('Dynamic tariff would have saved you €14.23 this period')).toBeInTheDocument()
    expect(screen.getByText(/^12.02 % of the fixed-tariff total\. Your consumption pattern suits hourly prices/)).toBeInTheDocument()
    expect(screen.getByText('Recommendation · 1 Nov 2026 – 30 Nov 2026')).toBeInTheDocument()

    const fixed = screen.getByRole('heading', { name: 'Fixed tariff · Night saver' }).closest('div.rounded-lg') as HTMLElement
    const dynamic = screen.getByRole('heading', { name: 'Dynamic tariff · Spot flex' }).closest('div.rounded-lg') as HTMLElement
    expect(fixed).toHaveTextContent('€118.40')
    expect(within(fixed).queryByText('Cheaper')).not.toBeInTheDocument()
    expect(dynamic).toHaveTextContent('€104.17')
    expect(within(dynamic).getByText('Cheaper')).toBeInTheDocument()

    const rows = within(screen.getByRole('table', { name: 'Comparison per contract' })).getAllByRole('row').slice(1)
    expect(rows[0]).toHaveTextContent('V-63a82c1 Nov 2026 – 30 Nov 2026287.4 kWh€118.40€104.17Dynamic, by €14.23')
    expect(screen.getByText(/synthetic day-ahead prices for demonstration/)).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'Erika Mustermann' })).toHaveAttribute('href', `/customers/${customerId}`)
    expect(lastQuery(fetchMock)).toEqual(['2026-11-01', '2026-11-30'])
  })

  it('says how much the fixed tariff protected the customer from when it was cheaper', async () => {
    stubFetch({ [apiPath]: { body: fixedCheaper }, [contractsPath]: { body: contracts } })

    renderPage(<TariffAdvisorPage />, page())

    expect(await screen.findByText('Fixed tariff protected you from €6.45 extra cost this period')).toBeInTheDocument()
    expect(screen.getByText(/the fixed tariff was the better choice/)).toBeInTheDocument()
    const fixed = screen.getByRole('heading', { name: 'Fixed tariff · Night saver' }).closest('div.rounded-lg') as HTMLElement
    expect(within(fixed).getByText('Cheaper')).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Comparison per contract' })).toHaveTextContent('Fixed, by €6.45')
  })

  it('does not advise a switch for a difference of a few cents', async () => {
    stubFetch({
      [apiPath]: { body: { ...november, fixedTotal: 113.38, dynamicTotal: 113.16, difference: 0.22, differencePercent: 0.19 } },
      [contractsPath]: { body: contracts },
    })

    renderPage(<TariffAdvisorPage />, page())

    expect(await screen.findByText('Dynamic tariff would have saved you €0.22 this period')).toBeInTheDocument()
    expect(screen.getByText('0.19 % of the fixed-tariff total. The difference is small, so either tariff suits your consumption pattern.')).toBeInTheDocument()
  })

  it('names no winner when both tariffs cost the same', async () => {
    stubFetch({
      [apiPath]: {
        body: {
          ...november,
          dynamicTotal: 118.4,
          cheaper: 'Neither',
          difference: 0,
          differencePercent: 0,
          contracts: [{ ...november.contracts[0], dynamicTotal: 118.4, cheaper: 'Neither', difference: 0 }],
        },
      },
      [contractsPath]: { body: contracts },
    })

    renderPage(<TariffAdvisorPage />, page())

    expect(await screen.findByText('Both tariffs would have cost the same this period')).toBeInTheDocument()
    expect(screen.queryByText(/% of the fixed-tariff total/)).not.toBeInTheDocument()
    expect(screen.queryByText('Cheaper', { selector: 'span' })).not.toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Comparison per contract' })).toHaveTextContent('Same')
  })

  it('opens on the last complete month and compares the current year only so far', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-22T09:00:00Z'))
    const fetchMock = stubFetch({ [apiPath]: { body: november }, [contractsPath]: { body: contracts } })

    renderPage(<TariffAdvisorPage />, page(''))

    await screen.findByText('Dynamic tariff would have saved you €14.23 this period')
    expect(screen.getByText('November 2026')).toBeInTheDocument()
    expect(lastQuery(fetchMock)).toEqual(['2026-11-01', '2026-11-30'])

    await userEvent.click(screen.getByRole('button', { name: 'Year' }))
    expect(await screen.findByText('2026')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Year' })).toHaveAttribute('aria-pressed', 'true')
    expect(lastQuery(fetchMock)).toEqual(['2026-01-01', '2026-11-30'])

    await userEvent.click(screen.getByRole('button', { name: 'Previous year' }))
    expect(await screen.findByText('2025')).toBeInTheDocument()
    expect(lastQuery(fetchMock)).toEqual(['2025-01-01', '2025-12-31'])

    await userEvent.click(screen.getByRole('button', { name: 'Month' }))
    expect(await screen.findByText('December 2025')).toBeInTheDocument()
    expect(lastQuery(fetchMock)).toEqual(['2025-12-01', '2025-12-31'])
  })

  it('shows the billing engine’s reason when it cannot compare the period', async () => {
    stubFetch({
      [apiPath]: {
        status: 422,
        body: { title: 'The tariffs cannot be compared', detail: 'No contract of customer K-63a82c supplies between 2026-01-01 and 2026-01-31.' },
      },
      [contractsPath]: { body: contracts },
    })

    renderPage(<TariffAdvisorPage />, page('period=2026-01'))

    expect(await screen.findByRole('heading', { name: 'No comparison for January 2026' })).toBeInTheDocument()
    expect(screen.getByText(/No contract of customer K-63a82c supplies/)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('explains a missing set-up, an unknown customer and an outage differently', async () => {
    stubFetch({ [apiPath]: { status: 503, body: { title: 'No dynamic tariff configured', detail: 'Set TariffAdvisor:DynamicTariffId.' } } })
    const { unmount } = renderPage(<TariffAdvisorPage />, page())
    expect(await screen.findByRole('heading', { name: 'The tariff advisor is not set up' })).toBeInTheDocument()
    expect(screen.getByText('Set TariffAdvisor:DynamicTariffId.')).toBeInTheDocument()
    unmount()

    stubFetch({ [apiPath]: { status: 404, body: { title: 'Unknown customer' } } })
    const second = renderPage(<TariffAdvisorPage />, page())
    expect(await screen.findByRole('heading', { name: 'Customer not found' })).toBeInTheDocument()
    second.unmount()

    stubFetch({ [apiPath]: { status: 502, body: { title: 'A backend service is unavailable', detail: 'energy-billing-engine is not reachable.' } } })
    renderPage(<TariffAdvisorPage />, page())
    expect(await screen.findByRole('alert')).toHaveTextContent('A backend service is unavailable')
  })

  it('has no accessibility violations axe can find', async () => {
    stubFetch({ [apiPath]: { body: november }, [contractsPath]: { body: contracts } })
    const { container } = renderPage(<TariffAdvisorPage />, page())
    await screen.findByText('Dynamic tariff would have saved you €14.23 this period')

    await expectNoAxeViolations(container)
  })
})
