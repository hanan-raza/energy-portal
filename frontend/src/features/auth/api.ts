import { useQuery } from '@tanstack/react-query'
import { ApiError, getJson } from '../../lib/api.ts'

/** Who is signed in, from the BFF's session cookie. The browser never sees a token. */
export interface CurrentUser {
  name: string
  role: 'staff' | 'customer'
  /** The billing customer key of a customer; null for staff. */
  customerId: string | null
}

export const currentUserKey = ['auth', 'me'] as const

/** The signed-in user, or null when nobody is (the BFF answers 401). */
export function useCurrentUser() {
  return useQuery({
    queryKey: currentUserKey,
    queryFn: async ({ signal }) => {
      try {
        return await getJson<CurrentUser>('/bff/auth/me', signal)
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          return null
        }
        throw error
      }
    },
    // A session lasts an hour; a 401 from any other call resets this (see queryClient.ts).
    staleTime: Infinity,
    retry: false,
  })
}

/**
 * Where the browser goes to sign in: a full page load, because the BFF redirects on to Keycloak's sign-in page and
 * back. The BFF only accepts paths inside the portal as the way back.
 */
export function signInHref(returnTo: string): string {
  return `/bff/auth/login?returnUrl=${encodeURIComponent(returnTo)}`
}

export const signOutAction = '/bff/auth/logout'
