import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderPage, stubFetch } from '../test/render.tsx'
import ConsumptionChartPage from './ConsumptionChartPage.tsx'

const apiPath = '/bff/market-locations/51238696781/consumption'

const march = {
  marketLocationId: '51238696781',
  direction: 'Consumption',
  granularity: 'daily',
  from: '2031-03-01',
  to: '2031-03-31',
  totalKwh: 17.25,
  completenessPercent: 6.45,
  measuredPercent: 6.38,
  points: [
    { day: '2031-03-30', energyKwh: 8.5, completenessPercent: 100 },
    { day: '2031-03-31', energyKwh: 8.75, completenessPercent: 100 },
  ],
}

const page = (query = 'month=2031-03') => ({
  path: '/market-locations/:maLoId/consumption',
  url: `/market-locations/51238696781/consumption?${query}`,
})

function requestedQuery(fetchMock: ReturnType<typeof stubFetch>, call = -1) {
  const url = String(fetchMock.mock.calls.at(call)![0])
  return new URL(url, 'http://localhost').searchParams
}

describe('ConsumptionChartPage', () => {
  it('shows the month’s total and every day of the month, empty days included', async () => {
    const fetchMock = stubFetch({ [apiPath]: { body: march } })

    renderPage(<ConsumptionChartPage />, page())

    expect(screen.getByRole('status')).toHaveTextContent('Loading consumption')
    expect(await screen.findByText('17.3 kWh')).toBeInTheDocument()
    expect(screen.getByText('Total consumption · March 2031')).toBeInTheDocument()
    expect(screen.getByText('6.45 % of 15-minute values stored, 6.38 % measured')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /Daily consumption, March 2031/ })).toBeInTheDocument()

    const query = requestedQuery(fetchMock)
    expect([query.get('granularity'), query.get('from'), query.get('to')]).toEqual(['daily', '2031-03-01', '2031-03-31'])

    const rows = within(screen.getByRole('table', { name: 'Daily consumption, March 2031' })).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(31)
    expect(rows[0]).toHaveTextContent('1 Mar 2031No values')
    expect(rows[29]).toHaveTextContent('30 Mar 20318.5 kWh')
    expect(screen.queryByText(/^Hollow/)).not.toBeInTheDocument()
  })

  it('switches to monthly totals for the whole year', async () => {
    const fetchMock = stubFetch({ [apiPath]: { body: march } })
    renderPage(<ConsumptionChartPage />, page())
    await screen.findByText('17.3 kWh')

    stubFetch({
      [apiPath]: {
        body: { ...march, granularity: 'monthly', from: '2031-01-01', to: '2031-12-31', totalKwh: 3150, points: [{ day: '2031-03-01', energyKwh: 300.04, completenessPercent: 52.15 }] },
      },
    })
    await userEvent.click(screen.getByRole('button', { name: 'Monthly' }))

    expect(await screen.findByText('3,150.0 kWh')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Monthly' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Total consumption · 2031')).toBeInTheDocument()
    const rows = within(screen.getByRole('table', { name: 'Monthly consumption, 2031' })).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(12)
    // Half a month of values must not read as half the consumption.
    expect(rows[2]).toHaveTextContent('Mar 2031300.0 kWh (52.15 % of values)')
    expect(screen.getByText(/^Hollow: not all 15-minute values stored/)).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('asks for the right days when paging to the previous month', async () => {
    const fetchMock = stubFetch({ [apiPath]: { body: march } })
    renderPage(<ConsumptionChartPage />, page('month=2031-03'))
    await screen.findByText('17.3 kWh')

    await userEvent.click(screen.getByRole('button', { name: 'Previous month' }))

    expect(await screen.findByText('February 2031')).toBeInTheDocument()
    const query = requestedQuery(fetchMock)
    expect([query.get('from'), query.get('to')]).toEqual(['2031-02-01', '2031-02-28'])
  })

  it('calls a generation location’s energy feed-in', async () => {
    stubFetch({ [apiPath]: { body: { ...march, direction: 'Generation' } } })

    renderPage(<ConsumptionChartPage />, page())

    expect(await screen.findByRole('heading', { name: 'Feed-in', level: 1 })).toBeInTheDocument()
    expect(screen.getByText('Fed in · March 2031')).toBeInTheDocument()
  })

  it('says when a month has no values instead of drawing an empty chart', async () => {
    stubFetch({ [apiPath]: { body: { ...march, totalKwh: 0, completenessPercent: 0, measuredPercent: 0, points: [] } } })

    renderPage(<ConsumptionChartPage />, page())

    expect(await screen.findByText('No meter values for March 2031.')).toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('shows "not found" for an unknown market location', async () => {
    stubFetch({ [apiPath]: { status: 404, body: { title: 'Unknown market location' } } })

    renderPage(<ConsumptionChartPage />, page())

    expect(await screen.findByRole('heading', { name: 'Market location not found' })).toBeInTheDocument()
  })

  it('names the service when the meter data service is down', async () => {
    stubFetch({
      [apiPath]: { status: 502, body: { title: 'A backend service is unavailable', detail: 'meter-data-service is not reachable.' } },
    })

    renderPage(<ConsumptionChartPage />, page())

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('meter-data-service is not reachable.')
    expect(within(alert).getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})
