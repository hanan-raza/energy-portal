import { QueryCache, QueryClient } from '@tanstack/react-query'
import { currentUserKey } from '../features/auth/api.ts'
import { ApiError } from './api.ts'

export const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({
    // The session ended (expired, or signed out in another tab): back to the sign-in page instead of an error.
    onError: (error) => {
      if (error instanceof ApiError && error.status === 401) {
        queryClient.setQueryData(currentUserKey, null)
      }
    },
  }),
  defaultOptions: {
    queries: {
      // Meter data and invoices change in minutes, not seconds; avoid refetching on every tab focus.
      staleTime: 30_000,
      // One retry covers a backend that is still starting in docker compose without hiding real outages.
      retry: 1,
    },
  },
})
