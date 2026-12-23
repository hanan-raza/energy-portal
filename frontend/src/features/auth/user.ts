import { createContext, useContext } from 'react'
import type { CurrentUser } from './api.ts'

/** The signed-in user for everything inside the sign-in gate. */
export const UserContext = createContext<CurrentUser | null>(null)

/** The signed-in user; only used below the gate, which renders nothing else without one. */
export function useUser(): CurrentUser {
  const user = useContext(UserContext)
  if (!user) {
    throw new Error('useUser needs a signed-in user (render it inside the sign-in gate)')
  }
  return user
}

/** A customer's own pages: where "home" is for them. */
export function customerHome(user: CurrentUser): string {
  return user.customerId ? `/customers/${user.customerId}` : '/no-account'
}
