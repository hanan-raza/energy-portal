import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderPage, stubFetch } from '../test/render.tsx'
import InvoicesPage from './InvoicesPage.tsx'
import { expectNoAxeViolations } from '../test/axe.ts'

const body = {
  customer: { id: 'c1', customerNumber: 'K-1001', name: 'Jürgen Groß' },
  invoices: [
    {
      id: 'i2', invoiceNumber: 'R-0000000002', contractNumber: 'V-2001', type: 'CreditNote', status: 'Issued', issuedOn: '2041-02-03',
      cancelledInvoiceNumber: 'R-0000000001', periodStart: '2041-01-01', periodEnd: '2041-01-31', currency: 'EUR', grossTotal: -128.15,
    },
    {
      id: 'i1', invoiceNumber: 'R-0000000001', contractNumber: 'V-2001', type: 'Invoice', status: 'Cancelled', issuedOn: null,
      cancelledInvoiceNumber: null, periodStart: '2041-01-01', periodEnd: '2041-01-31', currency: 'EUR', grossTotal: 128.15,
    },
  ],
}

const page = { path: '/customers/:id/invoices', url: '/customers/c1/invoices' }

describe('InvoicesPage', () => {
  it('lists invoices and credit notes with period, date, total and status', async () => {
    stubFetch({ '/bff/customers/c1/invoices': { body } })

    renderPage(<InvoicesPage />, page)

    expect(screen.getByRole('status')).toHaveTextContent('Loading invoices')
    expect(await screen.findByText('Jürgen Groß · Customer number K-1001')).toBeInTheDocument()
    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1)
    expect(rows[0]).toHaveTextContent('R-0000000002Credit note for R-0000000001')
    expect(rows[0]).toHaveTextContent('1 Jan 2041 – 31 Jan 2041')
    expect(rows[0]).toHaveTextContent('3 Feb 2041')
    expect(rows[0]).toHaveTextContent('-€128.15')
    expect(rows[1]).toHaveTextContent('€128.15Cancelled')
    expect(within(rows[1]).getByRole('link', { name: 'R-0000000001' })).toHaveAttribute('href', '/invoices/i1')
  })

  it('says when a customer has no invoices', async () => {
    stubFetch({ '/bff/customers/c1/invoices': { body: { ...body, invoices: [] } } })

    renderPage(<InvoicesPage />, page)

    expect(await screen.findByText('No invoices yet.')).toBeInTheDocument()
  })

  it('shows "not found" for 404 and the cause for 502', async () => {
    stubFetch({ '/bff/customers/c1/invoices': { status: 404, body: { title: 'Unknown customer' } } })
    const { unmount } = renderPage(<InvoicesPage />, page)
    expect(await screen.findByRole('heading', { name: 'Customer not found' })).toBeInTheDocument()
    unmount()

    stubFetch({ '/bff/customers/c1/invoices': { status: 502, body: { title: 'A backend service is unavailable', detail: 'energy-billing-engine is not reachable.' } } })
    renderPage(<InvoicesPage />, page)
    expect(await screen.findByRole('alert')).toHaveTextContent('energy-billing-engine is not reachable.')
  })

  it('has no accessibility violations axe can find', async () => {
    stubFetch({ '/bff/customers/c1/invoices': { body } })
    const { container } = renderPage(<InvoicesPage />, page)
    await screen.findByRole('table')

    await expectNoAxeViolations(container)
  })
})
