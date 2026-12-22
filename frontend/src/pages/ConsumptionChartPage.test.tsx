import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderPage, stubFetch } from '../test/render.tsx'
import ConsumptionChartPage from './ConsumptionChartPage.tsx'
import { expectNoAxeViolations } from '../test/axe.ts'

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

/** The consumption requests only; the page also asks for the forecast. */
function consumptionCalls(fetchMock: ReturnType<typeof stubFetch>) {
  return fetchMock.mock.calls.map((call) => new URL(String(call[0]), 'http://localhost')).filter((url) => url.pathname === apiPath)
}

function requestedQuery(fetchMock: ReturnType<typeof stubFetch>, call = -1) {
  return consumptionCalls(fetchMock).at(call)!.searchParams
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
    expect(consumptionCalls(fetchMock)).toHaveLength(1)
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

const forecastPath = '/bff/market-locations/51238696781/forecast'

const december = {
  ...march,
  from: '2026-12-01',
  to: '2026-12-31',
  points: [
    { day: '2026-12-15', energyKwh: 10.29, completenessPercent: 100 },
    { day: '2026-12-16', energyKwh: 10.35, completenessPercent: 100 },
  ],
}

const forecast = {
  marketLocationId: '51238696781',
  direction: 'Consumption',
  historyFrom: '2026-09-17',
  historyTo: '2026-12-16',
  historyDays: 91,
  filledDays: 2,
  confidencePercent: 95,
  trainedAt: '2026-12-22T00:05:37Z',
  points: Array.from({ length: 7 }, (_, i) => ({
    day: `2026-12-${17 + i}`,
    energyKwh: i === 2 || i === 3 ? 11.3 : 10.5,
    lowerKwh: i === 2 || i === 3 ? 11.2 : 10.4,
    upperKwh: i === 2 || i === 3 ? 11.4 : 10.6,
  })),
}

describe('ConsumptionChartPage forecast', () => {
  it('overlays the forecast on the month it falls in, with what it was trained on', async () => {
    const fetchMock = stubFetch({ [apiPath]: { body: december }, [forecastPath]: { body: forecast } })

    renderPage(<ConsumptionChartPage />, page('month=2026-12'))

    expect(await screen.findByText('Forecast · 17 Dec 2026 – 23 Dec 2026')).toBeInTheDocument()
    // 5 × 10.5 + 2 × 11.3
    expect(screen.getByText('75.1 kWh expected consumption over 7 days')).toBeInTheDocument()
    expect(screen.getByText(/trained on 91 days up to 16 Dec 2026 \(2 interpolated\)/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Show / })).not.toBeInTheDocument()

    const legend = screen.getByRole('list', { name: 'Legend' })
    expect(legend).toHaveTextContent('Consumption (meter data)')
    expect(legend).toHaveTextContent('Forecast')
    expect(legend).toHaveTextContent('95 % range')

    const rows = within(screen.getByRole('table', { name: 'Daily consumption, December 2026' })).getAllByRole('row')
    expect(rows[0]).toHaveTextContent('DayEnergyForecast')
    expect(rows[16]).toHaveTextContent('16 Dec 202610.4 kWh')
    expect(rows[17]).toHaveTextContent('17 Dec 2026No values10.5 kWh (10.4 kWh – 10.6 kWh)')
    expect(rows[19]).toHaveTextContent('19 Dec 2026No values11.3 kWh (11.2 kWh – 11.4 kWh)')

    expect(new URL(String(fetchMock.mock.calls.find((c) => String(c[0]).includes('/forecast'))![0]), 'http://localhost').search).toBe('?days=7')
  })

  it('offers to jump to the forecast month when another month is shown', async () => {
    const fetchMock = stubFetch({ [apiPath]: { body: march }, [forecastPath]: { body: forecast } })
    renderPage(<ConsumptionChartPage />, page('month=2031-03'))

    await userEvent.click(await screen.findByRole('button', { name: 'Show December 2026' }))

    expect(await screen.findByText('December 2026')).toBeInTheDocument()
    const query = requestedQuery(fetchMock)
    expect([query.get('from'), query.get('to')]).toEqual(['2026-12-01', '2026-12-31'])
    expect(screen.getByRole('list', { name: 'Legend' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Show December 2026' })).not.toBeInTheDocument()
  })

  it('explains a missing forecast in a sentence and still shows the chart', async () => {
    stubFetch({
      [apiPath]: { body: march },
      [forecastPath]: {
        status: 422,
        body: { title: 'Not enough history for a forecast', detail: 'The forecast needs at least 31 complete days of meter data in the last 119 days; it has 12.' },
      },
    })

    renderPage(<ConsumptionChartPage />, page())

    expect(await screen.findByText(/No forecast: The forecast needs at least 31 complete days/)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /Daily consumption, March 2031/ })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('does not ask for a forecast in the monthly view', async () => {
    const fetchMock = stubFetch({ [apiPath]: { body: march }, [forecastPath]: { body: forecast } })

    renderPage(<ConsumptionChartPage />, page('view=monthly&month=2031-03'))

    await screen.findByText('17.3 kWh')
    expect(fetchMock.mock.calls.some((c) => String(c[0]).includes('/forecast'))).toBe(false)
    expect(screen.queryByText(/^Forecast ·/)).not.toBeInTheDocument()
  })

  it('has no accessibility violations axe can find', async () => {
    stubFetch({ [apiPath]: { body: march } })
    const { container } = renderPage(<ConsumptionChartPage />, page())
    await screen.findByText('17.3 kWh')

    await expectNoAxeViolations(container)
  })
})
