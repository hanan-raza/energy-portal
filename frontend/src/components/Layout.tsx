import { NavLink, Outlet } from 'react-router-dom'
import { signOutAction, type CurrentUser } from '../features/auth/api.ts'
import { customerHome, useUser } from '../features/auth/user.ts'

interface NavItem {
  to: string
  label: string
  end: boolean
}

// Staff work across customers; a customer only ever has their own account, so their links go straight to it.
function navigationFor(user: CurrentUser): NavItem[] {
  if (user.role === 'staff') {
    return [
      { to: '/', label: 'Overview', end: true },
      { to: '/customers', label: 'Customers', end: false },
      { to: '/messages', label: 'Messages', end: false },
      { to: '/live', label: 'Live meter', end: false },
    ]
  }

  const home = customerHome(user)
  return [
    { to: home, label: 'My account', end: true },
    { to: `${home}/invoices`, label: 'Invoices', end: false },
    { to: `${home}/tariff-advice`, label: 'Tariff advisor', end: false },
    { to: '/live', label: 'Live meter', end: false },
  ]
}

export default function Layout() {
  const user = useUser()
  const navigation = navigationFor(user)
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
          <NavLink to="/" className="flex shrink-0 items-center gap-2 text-lg font-semibold text-teal-800">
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
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="text-slate-700">
              {user.name}
              <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                {user.role === 'staff' ? 'Staff' : 'Customer'}
              </span>
            </span>
            {/* A form POST, not a link: signing out changes state, and the BFF only accepts it as a POST. */}
            <form method="post" action={signOutAction}>
              <button
                type="submit"
                className="rounded-md border border-slate-300 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100"
              >
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>
      {/* tabIndex -1: the skip link moves focus here, not only the scroll position. */}
      <main id="main" tabIndex={-1} className="mx-auto max-w-6xl px-6 py-8 focus:outline-none">
        <Outlet />
      </main>
    </div>
  )
}
