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
      {/* First stop for Tab: skips the navigation, which is the same on every page. Moved off screen rather than
          sr-only, because Tailwind's not-sr-only resets the padding and the link would sit on the logo unboxed. */}
      <a
        href="#main"
        className="absolute left-4 top-4 z-10 -translate-y-24 rounded-md bg-white px-3 py-2 text-sm font-medium text-teal-800 shadow-md focus:translate-y-0"
      >
        Skip to main content
      </a>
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
      {/* tabIndex -1: the skip link moves focus here, not only the scroll position. */}
      <main id="main" tabIndex={-1} className="mx-auto max-w-6xl px-6 py-8 focus:outline-none">
        <Outlet />
      </main>
    </div>
  )
}
