import { NavLink, Outlet } from 'react-router-dom'

// Pages are added to this list as they are built, so the navigation never links to an empty route.
const navigation = [
  { to: '/', label: 'Overview', end: true },
  { to: '/customers', label: 'Customers', end: false },
  { to: '/messages', label: 'Messages', end: false },
  { to: '/live', label: 'Live meter', end: false },
]

export default function Layout() {
  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-8 px-6 py-4">
          <NavLink to="/" className="flex items-center gap-2 text-lg font-semibold text-teal-800">
            <img src="/favicon.svg" alt="" className="h-7 w-7" />
            Energy Portal
          </NavLink>
          <nav aria-label="Main" className="flex gap-1">
            {navigation.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                // "Customers" stays highlighted on a customer's detail page; "Overview" only on "/".
                end={item.end}
                className={({ isActive }) =>
                  `rounded-md px-3 py-2 text-sm font-medium ${
                    isActive ? 'bg-teal-50 text-teal-800' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">
        <Outlet />
      </main>
    </div>
  )
}
