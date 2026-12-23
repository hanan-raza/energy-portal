import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderPage, stubFetch } from '../test/render.tsx'
import LoadProfilePage from './LoadProfilePage.tsx'
import { expectNoAxeViolations } from '../test/axe.ts'

const apiPath = '/bff/market-locations/51238696781/load-profile'

const quarters = (day: string, hour: number, utcOffset: string, energyKwh: number, status = 'Measured') =>
  [0, 15, 30, 45].map((minute) => ({ day, hour, minute, utcOffset, energyKwh, status }))

const october = {
  marketLocationId: '51238696781',
  direction: 'Consumption',
  from: '2026-10-01',
  to: '2026-10-31',
  intervals: [
    ...quarters('2026-10-24', 18, '+02:00', 0.2),
    ...quarters('2026-10-25', 2, '+02:00', 0.05),
    ...quarters('2026-10-25', 2, '+01:00', 0.05, 'Replaced'),
  ],
}

const page = (month = '2026-10') => ({
  path: '/market-locations/:maLoId/load-profile',
  url: `/market-locations/51238696781/load-profile?month=${month}`,
})

describe('LoadProfilePage', () => {
  it('lays the month out as days by hours, with a label on every cell', async () => {
    const fetchMock = stubFetch({ [apiPath]: { body: october } })

    renderPage(<LoadProfilePage />, page())

    expect(screen.getByRole('status')).toHaveTextContent('Loading load profile')
    const table = await screen.findByRole('table', { name: /Load profile, October 2026/ })
    const rows = within(table).getAllByRole('row')
    expect(rows).toHaveLength(1 + 31)
    expect(within(rows[0]).getAllByRole('columnheader')).toHaveLength(1 + 24)
    expect(within(table).getByLabelText('Sat, 24 Oct 2026, 18:00–19:00: 0.8 kWh', { selector: 'td' })).toBeInTheDocument()
    expect(within(table).getByLabelText('Sat, 24 Oct 2026, 17:00–18:00: no values', { selector: 'td' })).toBeInTheDocument()
    // The fall-back day's 02:00 hour holds both real hours.
    expect(within(table).getByLabelText('Sun, 25 Oct 2026, 02:00–03:00 (twice, clock change): 0.4 kWh', { selector: 'td' })).toBeInTheDocument()

    const query = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost').searchParams
    expect([query.get('from'), query.get('to')]).toEqual(['2026-10-01', '2026-10-31'])
  })

  it('shows the exact quarter hours of a cell on hover, with the offset when 02:00 happens twice', async () => {
    stubFetch({ [apiPath]: { body: october } })
    renderPage(<LoadProfilePage />, page())

    await userEvent.hover(await screen.findByLabelText(/Sun, 25 Oct 2026, 02:00–03:00/, { selector: 'td' }))

    const tooltip = screen.getByRole('tooltip')
    expect(tooltip).toHaveTextContent('Sun, 25 Oct 2026, 02:00–03:00')
    expect(tooltip).toHaveTextContent('0.400 kWh over 2 hours')
    expect(within(tooltip).getAllByRole('row')).toHaveLength(8)
    expect(within(tooltip).getAllByRole('row')[0]).toHaveTextContent('02:00 +02:000.050 kWh')
    expect(within(tooltip).getAllByRole('row')[4]).toHaveTextContent('02:00 +01:000.050 kWhReplaced')
  })

  it('marks the hour the clocks skip in March as not existing', async () => {
    stubFetch({ [apiPath]: { body: { ...october, from: '2026-03-01', to: '2026-03-31', intervals: quarters('2026-03-29', 3, '+02:00', 0.1) } } })

    renderPage(<LoadProfilePage />, page('2026-03'))

    expect(await screen.findByLabelText('Sun, 29 Mar 2026, 02:00–03:00: does not exist (clocks go forward)', { selector: 'td' })).toBeInTheDocument()
  })

  it('keeps the month when switching to the consumption tab', async () => {
    stubFetch({ [apiPath]: { body: october } })

    renderPage(<LoadProfilePage />, page())

    await screen.findByRole('table')
    expect(screen.getByRole('link', { name: 'Consumption' })).toHaveAttribute('href', '/market-locations/51238696781/consumption?month=2026-10')
  })

  it('says when a month has no values', async () => {
    stubFetch({ [apiPath]: { body: { ...october, intervals: [] } } })

    renderPage(<LoadProfilePage />, page())

    expect(await screen.findByText('No meter values for October 2026.')).toBeInTheDocument()
  })

  it('shows "not found" for 404 and the cause for 502', async () => {
    stubFetch({ [apiPath]: { status: 404, body: { title: 'Unknown market location' } } })
    const { unmount } = renderPage(<LoadProfilePage />, page())
    expect(await screen.findByRole('heading', { name: 'Market location not found' })).toBeInTheDocument()
    unmount()

    stubFetch({ [apiPath]: { status: 502, body: { title: 'A backend service is unavailable', detail: 'meter-data-service is not reachable.' } } })
    renderPage(<LoadProfilePage />, page())
    expect(await screen.findByRole('alert')).toHaveTextContent('meter-data-service is not reachable.')
  })

  // A month is about 750 heat-map cells, and axe checks each one; with the other test files running in
  // parallel that takes longer than the default 5 s.
  it('has no accessibility violations axe can find', { timeout: 30_000 }, async () => {
    stubFetch({ [apiPath]: { body: october } })
    const { container } = renderPage(<LoadProfilePage />, page())
    await screen.findByRole('table', { name: /Load profile, October 2026/ })

    await expectNoAxeViolations(container)
  })
})
