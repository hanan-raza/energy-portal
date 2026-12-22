import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { CalculationTree } from '../components/CalculationTree.tsx'
import { StatusBadge } from '../components/InvoiceBadges.tsx'
import { ErrorState, LoadingState } from '../components/QueryStates.tsx'
import { downloadInvoicePdf, typeLabel, useExplanation, useInvoice, type InvoiceDetail } from '../features/invoices/api.ts'
import { ApiError } from '../lib/api.ts'
import { formatDay, formatMoney, formatValue } from '../lib/format.ts'
import { TableScroll } from '../components/TableScroll.tsx'

export default function InvoiceDetailPage() {
  const { id = '' } = useParams()
  // The list passes its URL along, so "back" returns to the customer's invoices; opened directly, it goes to customers.
  const from = (useLocation().state as { from?: string } | null)?.from
  const { data, error, isPending, refetch } = useInvoice(id)

  return (
    <section className="space-y-6">
      {/* A link named "Back" says nothing out of context (a screen reader's list of links), so it names its target. */}
      <Link to={from ?? '/customers'} className="text-sm font-medium text-teal-700 hover:underline">
        <span aria-hidden="true">←</span> {from ? 'Back to invoices' : 'Back to customers'}
      </Link>

      {isPending ? (
        <LoadingState label="Loading invoice…" shape="detail" />
      ) : error instanceof ApiError && error.status === 404 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-6">
          <h1 className="text-xl font-semibold">Invoice not found</h1>
          <p className="mt-1 text-slate-600">The billing engine has no invoice with this key.</p>
        </div>
      ) : error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : (
        <>
          <Header invoice={data} />
          <Totals invoice={data} />
          <Lines invoice={data} />
          <Explanation id={id} />
        </>
      )}
    </section>
  )
}

function Header({ invoice }: { invoice: InvoiceDetail }) {
  const [download, setDownload] = useState<{ busy: boolean; error?: Error }>({ busy: false })

  const onDownload = async () => {
    setDownload({ busy: true })
    try {
      await downloadInvoicePdf(invoice.id, `${invoice.invoiceNumber}.pdf`)
      setDownload({ busy: false })
    } catch (error) {
      setDownload({ busy: false, error: error as Error })
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 text-2xl font-semibold">
            {typeLabel(invoice.type)} {invoice.invoiceNumber} <StatusBadge status={invoice.status} />
          </h1>
          <p className="mt-1 text-slate-600">
            Contract <span className="font-mono text-sm">{invoice.contractNumber}</span> · {formatDay(invoice.periodStart)} –{' '}
            {formatDay(invoice.periodEnd)}
            {invoice.issuedOn && <> · issued {formatDay(invoice.issuedOn)}</>}
          </p>
          {invoice.cancelledInvoiceNumber && (
            <p className="mt-1 text-sm text-slate-600">Cancels invoice {invoice.cancelledInvoiceNumber}.</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => void onDownload()}
          disabled={download.busy}
          className="rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
        >
          {download.busy ? 'Preparing PDF…' : 'Download PDF'}
        </button>
      </div>
      {download.error && (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">
          The PDF could not be created: {download.error.message}
        </p>
      )}
    </div>
  )
}

function Totals({ invoice }: { invoice: InvoiceDetail }) {
  const items = [
    { label: 'Net', value: invoice.netTotal },
    { label: 'VAT', value: invoice.vatTotal },
    // A draft may still lack its VAT line, so its total is not yet an amount anyone owes.
    { label: invoice.status === 'Draft' ? 'Draft total (not final)' : invoice.type === 'CreditNote' ? 'Credited' : 'Amount due', value: invoice.grossTotal },
  ]
  return (
    <dl className="grid gap-4 sm:grid-cols-3">
      {items.map((item, index) => (
        <div key={item.label} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
          <dt className="text-sm text-slate-500">{item.label}</dt>
          <dd className={`mt-1 tabular-nums ${index === 2 ? 'text-2xl font-semibold' : 'text-lg'}`}>
            {formatMoney(item.value, invoice.currency)}
          </dd>
        </div>
      ))}
    </dl>
  )
}

function Lines({ invoice }: { invoice: InvoiceDetail }) {
  return (
    <TableScroll label="Invoice lines">
      <table className="min-w-full divide-y divide-slate-200 text-sm">
        <caption className="sr-only">Invoice lines</caption>
        <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            <th scope="col" className="px-4 py-3">#</th>
            <th scope="col" className="px-4 py-3">Description</th>
            <th scope="col" className="px-4 py-3 text-right">Quantity</th>
            <th scope="col" className="px-4 py-3 text-right">Unit price</th>
            <th scope="col" className="px-4 py-3 text-right">Amount</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {invoice.lines.map((line) => (
            <tr key={line.position}>
              <td className="px-4 py-3 text-slate-500 tabular-nums">{line.position}</td>
              <td className="px-4 py-3">{line.description}</td>
              <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">{formatValue(line.quantity, line.unit)}</td>
              <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
                {line.type === 'Vat'
                  ? `${formatValue(line.unitPrice * 100, '%')}`
                  : formatValue(line.unitPrice, `${invoice.currency}/${perUnit(line.unit)}`)}
              </td>
              <td className="px-4 py-3 text-right font-medium tabular-nums">{formatMoney(line.amount, invoice.currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableScroll>
  )
}

function Explanation({ id }: { id: string }) {
  const { data, error, isPending, refetch } = useExplanation(id)
  return (
    <section aria-labelledby="explain-heading" className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <h2 id="explain-heading" className="text-lg font-semibold">Explain my bill</h2>
      <p className="mb-4 mt-1 text-sm text-slate-600">Every amount, broken down to the prices, readings and days it was calculated from.</p>
      {isPending ? (
        <LoadingState label="Loading calculation…" shape="table" />
      ) : error instanceof ApiError && error.status === 409 ? (
        <p className="text-slate-600">{error.message}</p>
      ) : error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : (
        <CalculationTree root={data} />
      )}
    </section>
  )
}

// "EUR/days" reads wrong: a price is per one unit.
function perUnit(unit: string): string {
  return unit === 'days' ? 'day' : unit
}
