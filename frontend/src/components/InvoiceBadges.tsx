import type { InvoiceStatus } from '../features/invoices/api.ts'

const statusStyle: Record<InvoiceStatus, string> = {
  Issued: 'bg-teal-50 text-teal-800 ring-teal-200',
  Cancelled: 'bg-slate-100 text-slate-600 ring-slate-200',
  Draft: 'bg-amber-50 text-amber-800 ring-amber-200',
}

export function StatusBadge({ status }: { status: InvoiceStatus }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${statusStyle[status]}`}>{status}</span>
}
