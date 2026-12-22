import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderPage, stubFetch } from '../test/render.tsx'
import InvoiceDetailPage from './InvoiceDetailPage.tsx'
import { expectNoAxeViolations } from '../test/axe.ts'

const invoice = {
  id: 'i1',
  invoiceNumber: 'R-0000000001',
  contractNumber: 'V-2001',
  type: 'Invoice',
  status: 'Issued',
  issuedOn: '2041-02-01',
  cancelledInvoiceNumber: null,
  periodStart: '2041-01-01',
  periodEnd: '2041-01-31',
  currency: 'EUR',
  netTotal: 107.69,
  vatTotal: 20.46,
  grossTotal: 128.15,
  lines: [
    { position: 1, type: 'BasePrice', description: 'Base price', quantity: 31, unit: 'days', unitPrice: 0.328767, amount: 10.19 },
    { position: 2, type: 'Energy', description: 'Energy', quantity: 250, unit: 'kWh', unitPrice: 0.3, amount: 75 },
    { position: 3, type: 'Vat', description: 'VAT 19 %', quantity: 107.69, unit: 'EUR', unitPrice: 0.19, amount: 20.46 },
  ],
}

// Three levels below the root: the meter readings are only visible once "Consumption" is opened.
const tree = {
  label: 'Gross total',
  result: 128.15,
  unit: 'EUR',
  formula: 'net total + VAT',
  inputs: [
    {
      label: 'Net total',
      result: 107.69,
      unit: 'EUR',
      formula: 'sum of the lines',
      inputs: [
        {
          label: 'Energy',
          result: 75,
          unit: 'EUR',
          formula: 'consumption × energy price',
          inputs: [
            {
              label: 'Consumption',
              result: 250,
              unit: 'kWh',
              formula: 'end reading − start reading',
              inputs: [
                { label: 'End reading', result: 250, unit: 'kWh', formula: null, inputs: [] },
                { label: 'Start reading', result: 0, unit: 'kWh', formula: null, inputs: [] },
              ],
            },
            { label: 'Energy price', result: 0.3, unit: 'EUR/kWh', formula: null, inputs: [] },
          ],
        },
      ],
    },
    { label: 'VAT', result: 20.46, unit: 'EUR', formula: 'net total × 19 %', inputs: [] },
  ],
}

const page = { path: '/invoices/:id', url: '/invoices/i1' }

describe('InvoiceDetailPage', () => {
  beforeEach(() => {
    // jsdom has no blob URLs; the download only needs some URL to put on the link.
    URL.createObjectURL = vi.fn(() => 'blob:invoice')
    URL.revokeObjectURL = vi.fn()
  })

  afterEach(() => vi.restoreAllMocks())

  it('shows header, totals and lines with prices to six decimals', async () => {
    stubFetch({ '/bff/invoices/i1': { body: invoice }, '/bff/invoices/i1/explain': { body: tree } })

    renderPage(<InvoiceDetailPage />, page)

    expect(await screen.findByRole('heading', { name: /Invoice R-0000000001/, level: 1 })).toHaveTextContent('Issued')
    expect(screen.getByText('Amount due').nextSibling).toHaveTextContent('€128.15')
    const rows = within(screen.getByRole('table', { name: 'Invoice lines' })).getAllByRole('row').slice(1)
    expect(rows[0]).toHaveTextContent('Base price31 days0.328767 EUR/day€10.19')
    expect(rows[2]).toHaveTextContent('VAT 19 %107.69 EUR19 %€20.46')
  })

  it('explains the bill as a tree: two levels open, deeper steps on demand, expand and collapse all', async () => {
    stubFetch({ '/bff/invoices/i1': { body: invoice }, '/bff/invoices/i1/explain': { body: tree } })
    renderPage(<InvoiceDetailPage />, page)

    const root = await screen.findByRole('button', { name: /Gross total/ })
    expect(root).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('button', { name: /Net total/ })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('= net total × 19 %')).toBeInTheDocument()
    const energy = screen.getByRole('button', { name: /^▸?\s*Energy/ })
    expect(energy).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('Consumption')).not.toBeInTheDocument()

    await userEvent.click(energy)
    expect(screen.getByRole('button', { name: /Consumption/ })).toHaveTextContent('250 kWh')
    expect(screen.getByText('Energy price').parentElement).toHaveTextContent('0.3 EUR/kWh')

    await userEvent.click(screen.getByRole('button', { name: 'Expand all' }))
    expect(screen.getByText('Start reading')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Collapse all' }))
    expect(screen.getByRole('button', { name: /Gross total/ })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('Net total')).not.toBeInTheDocument()
  })

  it('says so when no calculation was recorded, without an error box', async () => {
    stubFetch({
      '/bff/invoices/i1': { body: invoice },
      '/bff/invoices/i1/explain': { status: 409, body: { title: 'No calculation recorded', detail: 'Invoice R-0000000001 was created before calculation trees were recorded.' } },
    })

    renderPage(<InvoiceDetailPage />, page)

    expect(await screen.findByText('Invoice R-0000000001 was created before calculation trees were recorded.')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('downloads the PDF under the name the server gives', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    stubFetch({
      '/bff/invoices/i1': { body: invoice },
      '/bff/invoices/i1/explain': { body: tree },
      '/bff/invoices/i1/pdf': {
        raw: new Blob(['%PDF-1.7'], { type: 'application/pdf' }),
        headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename=R-0000000001.pdf' },
      },
    })
    renderPage(<InvoiceDetailPage />, page)

    await userEvent.click(await screen.findByRole('button', { name: 'Download PDF' }))

    expect(click).toHaveBeenCalledTimes(1)
    const link = click.mock.contexts[0] as HTMLAnchorElement
    expect(link.download).toBe('R-0000000001.pdf')
    expect(link.href).toBe('blob:invoice')
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:invoice')
    expect(screen.getByRole('button', { name: 'Download PDF' })).toBeEnabled()
  })

  it('shows why a PDF cannot be created instead of saving an error as a file', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    stubFetch({
      '/bff/invoices/i1': { body: invoice },
      '/bff/invoices/i1/explain': { body: tree },
      '/bff/invoices/i1/pdf': { status: 409, body: { title: 'Invoice not complete', detail: 'Invoice R-0000000001 has no VAT line and cannot be printed.' } },
    })
    renderPage(<InvoiceDetailPage />, page)

    await userEvent.click(await screen.findByRole('button', { name: 'Download PDF' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('The PDF could not be created: Invoice R-0000000001 has no VAT line and cannot be printed.')
    expect(click).not.toHaveBeenCalled()
  })

  it('names a credit note and the invoice it cancels', async () => {
    stubFetch({
      '/bff/invoices/i1': { body: { ...invoice, type: 'CreditNote', cancelledInvoiceNumber: 'R-0000000000', grossTotal: -128.15 } },
      '/bff/invoices/i1/explain': { body: tree },
    })

    renderPage(<InvoiceDetailPage />, page)

    expect(await screen.findByRole('heading', { name: /Credit note R-0000000001/, level: 1 })).toBeInTheDocument()
    expect(screen.getByText('Cancels invoice R-0000000000.')).toBeInTheDocument()
    expect(screen.getByText('Credited').nextSibling).toHaveTextContent('-€128.15')
  })


  it('does not call a draft total an amount due', async () => {
    stubFetch({ '/bff/invoices/i1': { body: { ...invoice, status: 'Draft', issuedOn: null } }, '/bff/invoices/i1/explain': { body: tree } })

    renderPage(<InvoiceDetailPage />, page)

    expect(await screen.findByText('Draft total (not final)')).toBeInTheDocument()
    expect(screen.queryByText('Amount due')).not.toBeInTheDocument()
  })

  it('shows "not found" for an unknown invoice', async () => {
    stubFetch({ '/bff/invoices/i1': { status: 404, body: { title: 'Unknown invoice' } } })

    renderPage(<InvoiceDetailPage />, page)

    expect(await screen.findByRole('heading', { name: 'Invoice not found' })).toBeInTheDocument()
  })

  it('has no accessibility violations axe can find', async () => {
    stubFetch({ '/bff/invoices/i1': { body: invoice }, '/bff/invoices/i1/explain': { body: tree } })
    const { container } = renderPage(<InvoiceDetailPage />, page)
    await screen.findByRole('list', { name: 'How the total was calculated' })

    await expectNoAxeViolations(container)
  })
})
