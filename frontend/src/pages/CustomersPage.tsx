import { Link } from 'react-router-dom'
import { ErrorState, LoadingState } from '../components/QueryStates.tsx'
import { useCustomers } from '../features/customers/api.ts'
import { TableScroll } from '../components/TableScroll.tsx'

export default function CustomersPage() {
  const { data, error, isPending, refetch } = useCustomers()

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Customers</h1>
        <p className="mt-2 text-slate-600">End customers with their market locations and supply contracts.</p>
      </div>

      {isPending ? (
        <LoadingState label="Loading customers…" />
      ) : error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : data.length === 0 ? (
        <p className="rounded-lg border border-slate-200 bg-white p-6 text-slate-600">No customers yet.</p>
      ) : (
        <TableScroll label="Customers">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <caption className="sr-only">Customers</caption>
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th scope="col" className="px-4 py-3">Customer</th>
                <th scope="col" className="px-4 py-3">Market locations</th>
                <th scope="col" className="px-4 py-3 text-right">Active contracts</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.map((customer) => (
                <tr key={customer.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link to={`/customers/${customer.id}`} className="font-medium text-teal-800 hover:underline">
                      {customer.name}
                    </Link>
                    <div className="text-xs text-slate-500">{customer.customerNumber}</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-700">
                    {customer.marketLocationIds.length === 0
                      ? <span className="font-sans text-slate-400">None</span>
                      : customer.marketLocationIds.map((id) => <div key={id}>{id}</div>)}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {customer.activeContracts}
                    <span className="text-slate-400"> of {customer.contracts}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      )}
    </section>
  )
}
