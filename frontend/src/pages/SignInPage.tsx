import { useLocation } from 'react-router-dom'
import { signInHref } from '../features/auth/api.ts'

const demoAccounts = [
  { user: 'staff', password: 'staff', who: 'Supplier staff: every customer and the EDIFACT inbox' },
  { user: 'erika', password: 'erika', who: 'Customer Erika Mustermann: her contract, invoices and consumption' },
  { user: 'max', password: 'max', who: 'Customer Max Mustermann: no contract yet, so no data' },
]

/** Shown instead of the portal when nobody is signed in. The sign-in itself happens on Keycloak's page. */
export default function SignInPage() {
  const location = useLocation()
  const returnTo = `${location.pathname}${location.search}`

  return (
    <main id="main" className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
      <div className="rounded-lg border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex items-center gap-2 text-lg font-semibold text-teal-800">
          <img src="/favicon.svg" alt="" className="h-7 w-7" />
          Energy Portal
        </div>
        <h1 className="mt-6 text-2xl font-semibold">Sign in</h1>
        <p className="mt-2 text-slate-600">
          Customers see their own contracts, invoices and consumption; staff see every customer and the market
          messages.
        </p>
        <a
          href={signInHref(returnTo)}
          className="mt-6 inline-block rounded-md bg-teal-700 px-4 py-2 font-medium text-white hover:bg-teal-800"
        >
          Sign in
        </a>
      </div>
      <section aria-labelledby="demo-accounts" className="mt-6 text-sm text-slate-600">
        <h2 id="demo-accounts" className="font-medium text-slate-800">
          Demo accounts
        </h2>
        <ul className="mt-2 space-y-1">
          {demoAccounts.map((account) => (
            <li key={account.user}>
              <span className="font-mono text-slate-800">
                {account.user} / {account.password}
              </span>{' '}
              · {account.who}
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}
