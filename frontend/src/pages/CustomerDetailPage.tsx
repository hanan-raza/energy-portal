import { useContext } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ErrorState, LoadingState } from '../components/QueryStates.tsx'
import { UserContext } from '../features/auth/user.ts'
import { useCustomerContracts, type ContractRow } from '../features/customers/api.ts'
import { ApiError } from '../lib/api.ts'
import { formatDay } from '../lib/format.ts'
import { TableScroll } from '../components/TableScroll.tsx'

export default function CustomerDetailPage() {
  const { id = '' } = useParams()
  const { data, error, isPending, refetch } = useCustomerContracts(id)
  // A customer has no customer list to go back to; this page is their home.
  const isCustomer = useContext(UserContext)?.role === 'customer'

  return (
    <section className="space-y-6">
      {!isCustomer && (
        <Link to="/customers" className="text-sm font-medium text-teal-700 hover:underline">
          <span aria-hidden="true">←</span> All customers
        </Link>
      )}

      {isPending ? (
        <LoadingState label="Loading contracts…" />
      ) : error instanceof ApiError && error.status === 404 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-6">
          <h1 className="text-xl font-semibold">{isCustomer ? 'No contracts yet' : 'Customer not found'}</h1>
          <p className="mt-1 text-slate-600">
            {isCustomer
              ? 'There is no supply contract under your account yet. Please contact customer service.'
              : 'The billing engine has no customer with this key.'}
          </p>
        </div>
      ) : error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold">{data.customer.name}</h1>
              <p className="mt-1 text-slate-600">Customer number {data.customer.customerNumber}</p>
            </div>
            <div className="flex gap-2">
              <Link
                to={`/customers/${data.customer.id}/tariff-advice`}
                className="rounded-md px-3 py-1.5 text-sm font-medium text-teal-700 ring-1 ring-slate-200 hover:bg-slate-100"
              >
                Tariff advisor <span aria-hidden="true">→</span>
              </Link>
              <Link
                to={`/customers/${data.customer.id}/invoices`}
                className="rounded-md px-3 py-1.5 text-sm font-medium text-teal-700 ring-1 ring-slate-200 hover:bg-slate-100"
              >
                Invoices <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
          <ContractTable contracts={data.contracts} />
        </>
      )}
    </section>
  )
}

function ContractTable({ contracts }: { contracts: ContractRow[] }) {
  if (contracts.length === 0) {
    return <p className="rounded-lg border border-slate-200 bg-white p-6 text-slate-600">No contracts yet.</p>
  }

  return (
    <TableScroll label="Supply contracts">
      <table className="min-w-full divide-y divide-slate-200 text-sm">
        <caption className="sr-only">Supply contracts</caption>
        <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            <th scope="col" className="px-4 py-3">Contract</th>
            <th scope="col" className="px-4 py-3">Market location</th>
            <th scope="col" className="px-4 py-3">Start of supply</th>
            <th scope="col" className="px-4 py-3">End of supply</th>
            <th scope="col" className="px-4 py-3">Tariff today</th>
            <th scope="col" className="px-4 py-3">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {contracts.map((contract) => (
            <tr key={contract.contractNumber}>
              <td className="px-4 py-3 font-medium">{contract.contractNumber}</td>
              <td className="px-4 py-3 font-mono text-xs">
                <Link
                  to={`/market-locations/${contract.marketLocationId}/consumption`}
                  className="text-teal-700 hover:underline"
                  title="Show consumption"
                >
                  {contract.marketLocationId}
                </Link>
              </td>
              <td className="px-4 py-3 tabular-nums">{formatDay(contract.startDate)}</td>
              <td className="px-4 py-3 tabular-nums">
                {contract.endDate ? formatDay(contract.endDate) : <span className="text-slate-400">Open-ended</span>}
              </td>
              <td className="px-4 py-3">
                {contract.tariff}{' '}
                <span
                  className={`ml-1 rounded-full px-2 py-0.5 text-xs font-medium ${
                    contract.tariffType === 'Dynamic' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {contract.tariffType}
                </span>
              </td>
              <td className="px-4 py-3">
                {contract.active ? (
                  <span className="font-medium text-teal-700">Active</span>
                ) : (
                  <span className="text-slate-500">Inactive</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableScroll>
  )
}
