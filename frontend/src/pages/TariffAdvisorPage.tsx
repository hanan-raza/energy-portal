import { Link, useParams, useSearchParams } from 'react-router-dom'
import { PeriodNav } from '../components/MarketLocationNav.tsx'
import { ErrorState, LoadingState } from '../components/QueryStates.tsx'
import { useCustomerContracts } from '../features/customers/api.ts'
import { useTariffAdvice, type ContractAdvice, type TariffAdvice } from '../features/tariffs/api.ts'
import {
  adviceRange,
  formatAdvicePeriod,
  formatAdvicePeriodParam,
  parseAdvicePeriod,
  shiftAdvicePeriod,
  toKind,
  type AdvicePeriod,
} from '../features/tariffs/period.ts'
import { reasonText, recommendationText } from '../features/tariffs/recommendation.ts'
import { ApiError } from '../lib/api.ts'
import { formatDay, formatKwh, formatMoney } from '../lib/format.ts'
import { TableScroll } from '../components/TableScroll.tsx'

export default function TariffAdvisorPage() {
  const { id = '' } = useParams()
  const [search, setSearch] = useSearchParams()
  const period = parseAdvicePeriod(search.get('period'))
  const range = adviceRange(period)
  const show = (next: AdvicePeriod) => setSearch({ period: formatAdvicePeriodParam(next) })

  // Only for the name in the heading; the comparison does not wait for it.
  const customer = useCustomerContracts(id).data?.customer
  const { data, error, isPending, isPlaceholderData, refetch } = useTariffAdvice(id, range.from, range.to)

  return (
    <section className="space-y-6">
      <Link to={`/customers/${id}`} className="text-sm font-medium text-teal-700 hover:underline">
        <span aria-hidden="true">←</span> {customer ? customer.name : 'Customer'}
      </Link>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Tariff advisor</h1>
          <p className="mt-1 text-slate-600">
            Your fixed tariff against the dynamic tariff, priced from your own 15-minute values.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <KindSwitch period={period} onChange={(kind) => show(toKind(period, kind))} />
          <PeriodNav
            label={formatAdvicePeriod(period)}
            unit={period.kind}
            onPrevious={() => show(shiftAdvicePeriod(period, -1))}
            onNext={() => show(shiftAdvicePeriod(period, 1))}
          />
        </div>
      </div>

      {isPending ? (
        <LoadingState label="Comparing tariffs…" shape="cards" />
      ) : error instanceof ApiError && error.status === 404 ? (
        <Notice title="Customer not found">The billing engine has no customer with this key.</Notice>
      ) : error instanceof ApiError && error.status === 422 ? (
        <Notice title={`No comparison for ${formatAdvicePeriod(period)}`}>{error.message}</Notice>
      ) : error instanceof ApiError && error.status === 503 ? (
        <Notice title="The tariff advisor is not set up">{error.message}</Notice>
      ) : error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : (
        <div aria-busy={isPlaceholderData} className={`space-y-6 ${isPlaceholderData ? 'opacity-60' : ''}`}>
          <Recommendation advice={data} />
          <div className="grid gap-4 md:grid-cols-2">
            <TotalCard
              title="Fixed tariff"
              tariff={fixedTariffNames(data)}
              total={data.fixedTotal}
              currency={data.currency}
              cheaper={data.cheaper === 'Fixed'}
            />
            <TotalCard
              title="Dynamic tariff"
              tariff={data.dynamicTariff}
              total={data.dynamicTotal}
              currency={data.currency}
              cheaper={data.cheaper === 'Dynamic'}
            />
          </div>
          <ContractTable advice={data} />
          <p className="text-sm text-slate-500">
            Both totals include base price, levies and VAT, as on an invoice. The dynamic tariff uses synthetic day-ahead
            prices for demonstration, not real market data.
          </p>
        </div>
      )}
    </section>
  )
}

function Recommendation({ advice }: { advice: TariffAdvice }) {
  const percent =
    advice.differencePercent !== null && advice.cheaper !== 'Neither'
      ? `${advice.differencePercent.toLocaleString('en-GB')} % of the fixed-tariff total. `
      : ''
  return (
    <div className="rounded-lg border border-teal-200 bg-teal-50 p-6">
      <h2 className="text-sm font-medium text-teal-800">
        Recommendation · {formatDay(advice.periodStart)} – {formatDay(advice.periodEnd)}
      </h2>
      <p className="mt-1 text-2xl font-semibold text-slate-900">{recommendationText(advice)}</p>
      <p className="mt-2 text-sm text-slate-700">
        {percent}
        {reasonText(advice)}
      </p>
    </div>
  )
}

function TotalCard(props: { title: string; tariff: string; total: number; currency: string; cheaper: boolean }) {
  return (
    <div
      className={`rounded-lg border bg-white p-6 shadow-sm ${props.cheaper ? 'border-teal-600 ring-1 ring-teal-600' : 'border-slate-200'}`}
    >
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-sm font-medium text-slate-500">
          {props.title} · <span className="text-slate-700">{props.tariff}</span>
        </h2>
        {props.cheaper && (
          <span className="rounded-full bg-teal-100 px-2 py-0.5 text-xs font-medium text-teal-800">Cheaper</span>
        )}
      </div>
      <p className="mt-1 text-3xl font-semibold tabular-nums">{formatMoney(props.total, props.currency)}</p>
    </div>
  )
}

function fixedTariffNames(advice: TariffAdvice): string {
  return [...new Set(advice.contracts.flatMap((c) => c.fixedTariffs))].join(', ')
}

function ContractTable({ advice }: { advice: TariffAdvice }) {
  return (
    <TableScroll label="Comparison per contract">
      <table className="min-w-full divide-y divide-slate-200 text-sm">
        <caption className="sr-only">Comparison per contract</caption>
        <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            <th scope="col" className="px-4 py-3">Contract</th>
            <th scope="col" className="px-4 py-3">Compared</th>
            <th scope="col" className="px-4 py-3 text-right">Consumption</th>
            <th scope="col" className="px-4 py-3 text-right">Fixed</th>
            <th scope="col" className="px-4 py-3 text-right">Dynamic</th>
            <th scope="col" className="px-4 py-3">Cheaper</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {advice.contracts.map((contract) => (
            <ContractRow key={contract.contractNumber} contract={contract} currency={advice.currency} />
          ))}
        </tbody>
      </table>
    </TableScroll>
  )
}

function ContractRow({ contract, currency }: { contract: ContractAdvice; currency: string }) {
  return (
    <tr>
      <td className="px-4 py-3 font-medium">{contract.contractNumber}</td>
      <td className="px-4 py-3 tabular-nums">
        {formatDay(contract.periodStart)} – {formatDay(contract.periodEnd)}
      </td>
      <td className="px-4 py-3 text-right tabular-nums">{formatKwh(contract.consumptionKwh)}</td>
      <td className="px-4 py-3 text-right tabular-nums">{formatMoney(contract.fixedTotal, currency)}</td>
      <td className="px-4 py-3 text-right tabular-nums">{formatMoney(contract.dynamicTotal, currency)}</td>
      <td className="px-4 py-3">
        {contract.cheaper === 'Neither' ? 'Same' : `${contract.cheaper}, by ${formatMoney(contract.difference, currency)}`}
      </td>
    </tr>
  )
}

function KindSwitch({ period, onChange }: { period: AdvicePeriod; onChange: (kind: AdvicePeriod['kind']) => void }) {
  return (
    <div role="group" aria-label="Compare by" className="inline-flex rounded-md ring-1 ring-slate-200">
      {(['month', 'year'] as const).map((kind) => (
        <button
          key={kind}
          type="button"
          aria-pressed={period.kind === kind}
          onClick={() => onChange(kind)}
          className={`px-3 py-1.5 text-sm font-medium first:rounded-l-md last:rounded-r-md ${
            period.kind === kind ? 'bg-teal-700 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          {kind === 'month' ? 'Month' : 'Year'}
        </button>
      ))}
    </div>
  )
}

function Notice({ title, children }: { title: string; children: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-1 text-slate-600">{children}</p>
    </div>
  )
}
