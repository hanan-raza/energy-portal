import { QueryClient } from '@tanstack/react-query'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Meter data and invoices change in minutes, not seconds; avoid refetching on every tab focus.
      staleTime: 30_000,
      // One retry covers a backend that is still starting in docker compose without hiding real outages.
      retry: 1,
    },
  },
})
