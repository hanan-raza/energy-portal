import { Link, useParams } from 'react-router-dom'
import { StatusBadge } from '../components/InvoiceBadges.tsx'
import { ErrorState, LoadingState } from '../components/QueryStates.tsx'
import { typeLabel, useCustomerInvoices, type InvoiceRow } from '../features/invoices/api.ts'
import { ApiError } from '../lib/api.ts'
import { formatDay, formatMoney } from '../lib/format.ts'
import { TableScroll } from '../components/TableScroll.tsx'

export default function InvoicesPage() {
  const { id = '' } = useParams()
  const { data, error, isPending, refetch } = useCustomerInvoices(id)

  return (
    <section className="space-y-6">
      <Link to={`/customers/${id}`} className="text-sm font-medium text-teal-700 hover:underline">
        <span aria-hidden="true">←</span> Customer details
      </Link>

      {isPending ? (
        <LoadingState label="Loading invoices…" />
      ) : error instanceof ApiError && error.status === 404 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-6">
          <h1 className="text-xl font-semibold">Customer not found</h1>
          <p className="mt-1 text-slate-600">The billing engine has no customer with this key.</p>
        </div>
      ) : error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : (
        <>
          <div>
            <h1 className="text-2xl font-semibold">Invoices</h1>
            <p className="mt-1 text-slate-600">
              {data.customer.name} · Customer number {data.customer.customerNumber}
            </p>
          </div>
          <InvoiceTable invoices={data.invoices} customerId={id} />
        </>
      )}
    </section>
  )
}

function InvoiceTable({ invoices, customerId }: { invoices: InvoiceRow[]; customerId: string }) {
  if (invoices.length === 0) {
    return <p className="rounded-lg border border-slate-200 bg-white p-6 text-slate-600">No invoices yet.</p>
  }

  return (
    <TableScroll label="Invoices and credit notes">
      <table className="min-w-full divide-y divide-slate-200 text-sm">
        <caption className="sr-only">Invoices and credit notes, newest billing period first</caption>
        <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            <th scope="col" className="px-4 py-3">Number</th>
            <th scope="col" className="px-4 py-3">Billing period</th>
            <th scope="col" className="px-4 py-3">Invoice date</th>
            <th scope="col" className="px-4 py-3">Contract</th>
            <th scope="col" className="px-4 py-3 text-right">Total</th>
            <th scope="col" className="px-4 py-3">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {invoices.map((invoice) => (
            <tr key={invoice.id}>
              <td className="px-4 py-3">
                <Link
                  to={`/invoices/${invoice.id}`}
                  state={{ from: `/customers/${customerId}/invoices` }}
                  className="font-medium text-teal-700 hover:underline"
                >
                  {invoice.invoiceNumber}
                </Link>
                {invoice.type === 'CreditNote' && (
                  <span className="mt-0.5 block text-xs text-slate-500">
                    {typeLabel(invoice.type)} for {invoice.cancelledInvoiceNumber}
                  </span>
                )}
              </td>
              <td className="px-4 py-3 tabular-nums whitespace-nowrap">
                {formatDay(invoice.periodStart)} – {formatDay(invoice.periodEnd)}
              </td>
              <td className="px-4 py-3 tabular-nums">{invoice.issuedOn ? formatDay(invoice.issuedOn) : <span className="text-slate-400">—</span>}</td>
              <td className="px-4 py-3 font-mono text-xs">{invoice.contractNumber}</td>
              <td className={`px-4 py-3 text-right font-medium tabular-nums ${invoice.status === 'Cancelled' ? 'text-slate-400 line-through' : ''}`}>
                {formatMoney(invoice.grossTotal, invoice.currency)}
              </td>
              <td className="px-4 py-3">
                <StatusBadge status={invoice.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableScroll>
  )
}
