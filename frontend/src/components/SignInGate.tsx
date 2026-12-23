import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useCurrentUser } from '../features/auth/api.ts'
import { customerHome, UserContext, useUser } from '../features/auth/user.ts'
import SignInPage from '../pages/SignInPage.tsx'
import { ErrorState, LoadingState } from './QueryStates.tsx'

/**
 * Renders the portal only for a signed-in user, and the sign-in page otherwise. The BFF enforces every rule; this
 * only keeps the browser from showing pages that would answer 401 or 403.
 */
export default function SignInGate({ children }: { children: ReactNode }) {
  const { data: user, error, isPending, refetch } = useCurrentUser()

  if (isPending) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-8">
        <LoadingState label="Checking sign-in…" shape="detail" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-8">
        <ErrorState error={error} onRetry={() => void refetch()} />
      </div>
    )
  }

  if (!user) {
    return <SignInPage />
  }

  return <UserContext.Provider value={user}>{children}</UserContext.Provider>
}

/** A staff page; a customer who follows a link to one lands on their own account instead. */
export function StaffOnly({ children }: { children: ReactNode }) {
  const user = useUser()
  return user.role === 'staff' ? children : <Navigate to={customerHome(user)} replace />
}
