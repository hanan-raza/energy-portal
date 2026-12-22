import { NavLink } from 'react-router-dom'

/** Title, MaLo-ID and the tabs shared by the pages of one market location; the month carries over between tabs. */
export function MarketLocationHeader({ maLoId, title, month }: { maLoId: string; title: string; month: string }) {
  const tabs = [
    { to: `/market-locations/${maLoId}/consumption?month=${month}`, label: 'Consumption' },
    { to: `/market-locations/${maLoId}/load-profile?month=${month}`, label: 'Load profile' },
    { to: `/market-locations/${maLoId}/co2?month=${month}`, label: 'CO₂' },
  ]
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">{title}</h1>
        <p className="mt-1 text-slate-600">
          Market location <span className="font-mono text-sm">{maLoId}</span>
        </p>
      </div>
      <nav aria-label="Market location views" className="flex gap-1 border-b border-slate-200">
        {tabs.map((tab) => (
          <NavLink
            key={tab.label}
            to={tab.to}
            className={({ isActive }) =>
              `-mb-px border-b-2 px-3 py-2 text-sm font-medium ${
                isActive ? 'border-teal-600 text-teal-800' : 'border-transparent text-slate-600 hover:text-slate-900'
              }`
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}

/** Previous / next buttons around the period's name. */
export function PeriodNav(props: { label: string; unit: 'month' | 'year'; onPrevious: () => void; onNext: () => void }) {
  return (
    <div className="flex items-center gap-2">
      <PeriodButton label={`Previous ${props.unit}`} onClick={props.onPrevious}>
        ←
      </PeriodButton>
      <span className="min-w-36 text-center font-medium tabular-nums" aria-live="polite">
        {props.label}
      </span>
      <PeriodButton label={`Next ${props.unit}`} onClick={props.onNext}>
        →
      </PeriodButton>
    </div>
  )
}

function PeriodButton({ label, onClick, children }: { label: string; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="rounded-md px-2.5 py-1.5 text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100 hover:text-slate-900"
    >
      {children}
    </button>
  )
}

/** A 404 from the BFF: meter-data-service has no such market location. Not an error state; nothing to retry. */
export function MarketLocationNotFound({ maLoId }: { maLoId: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-6">
      <h2 className="text-lg font-semibold">Market location not found</h2>
      <p className="mt-1 text-slate-600">The meter data service has no market location {maLoId}.</p>
    </div>
  )
}
