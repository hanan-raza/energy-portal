import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderPage, stubFetch } from '../test/render.tsx'
import CustomerDetailPage from './CustomerDetailPage.tsx'
import { expectNoAxeViolations } from '../test/axe.ts'

const detail = {
  customer: { id: 'c1', customerNumber: 'K-1001', name: 'Jürgen Groß' },
  contracts: [
    {
      contractNumber: 'V-2000',
      marketLocationId: '51238696781',
      startDate: '2030-01-01',
      endDate: '2030-12-31',
      active: false,
      tariff: 'Basic',
      tariffType: 'Fixed',
    },
    {
      contractNumber: 'V-2001',
      marketLocationId: '41373559241',
      startDate: '2031-04-01',
      endDate: null,
      active: true,
      tariff: 'Dynamic',
      tariffType: 'Dynamic',
    },
  ],
}

const page = { path: '/customers/:id', url: '/customers/c1' }

describe('CustomerDetailPage', () => {
  it('lists the contracts with their supply dates, tariff and status', async () => {
    stubFetch({ '/bff/customers/c1/contracts': { body: detail } })

    renderPage(<CustomerDetailPage />, page)

    expect(screen.getByRole('status')).toHaveTextContent('Loading contracts')
    expect(await screen.findByRole('heading', { name: 'Jürgen Groß' })).toBeInTheDocument()
    expect(screen.getByText('Customer number K-1001')).toBeInTheDocument()

    const ended = screen.getByText('V-2000').closest('tr')!
    expect(within(ended).getByText('1 Jan 2030')).toBeInTheDocument()
    expect(within(ended).getByText('31 Dec 2030')).toBeInTheDocument()
    expect(within(ended).getByText('Fixed')).toBeInTheDocument()
    expect(within(ended).getByText('Inactive')).toBeInTheDocument()

    const running = screen.getByText('V-2001').closest('tr')!
    expect(within(running).getByText('1 Apr 2031')).toBeInTheDocument()
    expect(within(running).getByText('Open-ended')).toBeInTheDocument()
    expect(within(running).getByText('Active')).toBeInTheDocument()
  })

  it('shows "not found" for a customer the billing engine does not know', async () => {
    stubFetch({
      '/bff/customers/c1/contracts': { status: 404, body: { title: 'Unknown customer', detail: 'No customer with key c1.' } },
    })

    renderPage(<CustomerDetailPage />, page)

    expect(await screen.findByRole('heading', { name: 'Customer not found' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('treats an error page from a proxy as a failure, not as data', async () => {
    stubFetch({ '/bff/customers/c1/contracts': { status: 500 } })

    renderPage(<CustomerDetailPage />, page)

    expect(await screen.findByRole('alert')).toHaveTextContent('Request failed with 500')
  })

  it('says so when the customer has no contracts', async () => {
    stubFetch({ '/bff/customers/c1/contracts': { body: { ...detail, contracts: [] } } })

    renderPage(<CustomerDetailPage />, page)

    expect(await screen.findByText('No contracts yet.')).toBeInTheDocument()
  })

  it('has no accessibility violations axe can find', async () => {
    stubFetch({ '/bff/customers/c1/contracts': { body: detail } })
    const { container } = renderPage(<CustomerDetailPage />, page)
    await screen.findByRole('heading', { name: 'Jürgen Groß' })

    await expectNoAxeViolations(container)
  })
})
