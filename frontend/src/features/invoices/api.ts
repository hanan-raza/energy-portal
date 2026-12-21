import { useQuery } from '@tanstack/react-query'
import { ApiError, getJson } from '../../lib/api.ts'

export type InvoiceType = 'Invoice' | 'CreditNote'
export type InvoiceStatus = 'Draft' | 'Issued' | 'Cancelled'

/** A row of the invoice list, from GET /bff/customers/{id}/invoices. */
export interface InvoiceRow {
  id: string
  /** Rechnungsnummer. */
  invoiceNumber: string
  contractNumber: string
  /** A credit note (Stornorechnung) reverses an invoice; its total is negative. */
  type: InvoiceType
  status: InvoiceStatus
  /** Invoice date, yyyy-MM-dd; null for a draft. */
  issuedOn: string | null
  /** For a credit note, the invoice it cancels. */
  cancelledInvoiceNumber: string | null
  periodStart: string
  periodEnd: string
  currency: string
  grossTotal: number
}

export interface CustomerInvoices {
  customer: { id: string; customerNumber: string; name: string }
  invoices: InvoiceRow[]
}

export interface InvoiceLine {
  position: number
  /** What the line charges for, e.g. Energy, BasePrice, NetworkFee, Vat. */
  type: string
  description: string
  quantity: number
  unit: string
  unitPrice: number
  amount: number
}

/** GET /bff/invoices/{id}. */
export interface InvoiceDetail extends InvoiceRow {
  netTotal: number
  vatTotal: number
  lines: InvoiceLine[]
}

/** One step of "explain my bill": a value, how it was computed, and the values it came from. */
export interface CalculationNode {
  label: string
  result: number
  unit: string
  /** Null for plain inputs such as a price or a meter reading. */
  formula: string | null
  inputs: CalculationNode[]
}

export function useCustomerInvoices(customerId: string) {
  return useQuery({
    queryKey: ['customers', customerId, 'invoices'] as const,
    queryFn: ({ signal }) => getJson<CustomerInvoices>(`/bff/customers/${encodeURIComponent(customerId)}/invoices`, signal),
  })
}

export function useInvoice(id: string) {
  return useQuery({
    queryKey: ['invoices', id] as const,
    queryFn: ({ signal }) => getJson<InvoiceDetail>(`/bff/invoices/${encodeURIComponent(id)}`, signal),
  })
}

export function useExplanation(id: string) {
  return useQuery({
    queryKey: ['invoices', id, 'explain'] as const,
    queryFn: ({ signal }) => getJson<CalculationNode>(`/bff/invoices/${encodeURIComponent(id)}/explain`, signal),
    // The tree is stored with the invoice and never changes.
    staleTime: Infinity,
  })
}

/**
 * Fetches the PDF and hands it to the browser as a download. Not a plain link: a 409 ("not complete") would then
 * be saved as a .pdf file holding JSON, while here it becomes an error the page can show.
 */
export async function downloadInvoicePdf(id: string, fallbackName: string): Promise<void> {
  const response = await fetch(`/bff/invoices/${encodeURIComponent(id)}/pdf`, { headers: { Accept: 'application/pdf' } })
  if (!response.ok) {
    const problem = (await response.json().catch(() => ({}))) as { title?: string; detail?: string }
    throw new ApiError(response.status, problem.title ?? `Download failed with ${response.status}`, problem.detail)
  }

  const url = URL.createObjectURL(await response.blob())
  try {
    const link = document.createElement('a')
    link.href = url
    link.download = fileNameFrom(response.headers.get('Content-Disposition')) ?? fallbackName
    document.body.append(link)
    link.click()
    link.remove()
  } finally {
    URL.revokeObjectURL(url)
  }
}

function fileNameFrom(contentDisposition: string | null): string | null {
  const match = contentDisposition?.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i)
  return match ? decodeURIComponent(match[1]) : null
}

export function typeLabel(type: InvoiceType): string {
  return type === 'CreditNote' ? 'Credit note' : 'Invoice'
}
