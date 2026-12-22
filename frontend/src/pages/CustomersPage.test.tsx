import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderPage, stubFetch } from '../test/render.tsx'
import CustomersPage from './CustomersPage.tsx'
import { expectNoAxeViolations } from '../test/axe.ts'

const customers = [
  {
    id: 'c1',
    customerNumber: 'K-1001',
    name: 'Jürgen Groß',
    marketLocationIds: ['41373559241', '51238696781'],
    activeContracts: 2,
    contracts: 3,
  },
  { id: 'c2', customerNumber: 'K-1002', name: 'Erika Mustermann', marketLocationIds: [], activeContracts: 0, contracts: 0 },
]

describe('CustomersPage', () => {
  it('shows a loading state, then one row per customer with market locations and active contracts', async () => {
    stubFetch({ '/bff/customers': { body: customers } })

    renderPage(<CustomersPage />)

    expect(screen.getByRole('status')).toHaveTextContent('Loading customers')
    const link = await screen.findByRole('link', { name: 'Jürgen Groß' })
    expect(link).toHaveAttribute('href', '/customers/c1')

    const row = link.closest('tr')!
    expect(within(row).getByText('K-1001')).toBeInTheDocument()
    expect(within(row).getByText('41373559241')).toBeInTheDocument()
    expect(within(row).getByText('51238696781')).toBeInTheDocument()
    expect(row).toHaveTextContent('2 of 3')

    const empty = screen.getByRole('link', { name: 'Erika Mustermann' }).closest('tr')!
    expect(within(empty).getByText('None')).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('explains an unavailable billing engine and loads again on retry', async () => {
    const fetchMock = stubFetch({
      '/bff/customers': {
        status: 502,
        body: { title: 'A backend service is unavailable', detail: 'energy-billing-engine is not reachable.' },
      },
    })

    renderPage(<CustomersPage />)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('A backend service is unavailable')
    expect(alert).toHaveTextContent('energy-billing-engine is not reachable.')

    stubFetch({ '/bff/customers': { body: customers } })
    await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('link', { name: 'Jürgen Groß' })).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('says so when there are no customers', async () => {
    stubFetch({ '/bff/customers': { body: [] } })

    renderPage(<CustomersPage />)

    expect(await screen.findByText('No customers yet.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('has no accessibility violations axe can find', async () => {
    stubFetch({ '/bff/customers': { body: customers } })
    const { container } = renderPage(<CustomersPage />)
    await screen.findByRole('link', { name: 'Jürgen Groß' })

    await expectNoAxeViolations(container)
    // The table frame scrolls sideways on a narrow screen, so the keyboard must be able to focus it.
    expect(screen.getByRole('region', { name: 'Customers' })).toHaveAttribute('tabindex', '0')
  })
})
