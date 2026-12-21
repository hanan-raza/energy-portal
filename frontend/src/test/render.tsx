import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi } from 'vitest'

/** Renders a page at a URL, with routing and a fresh query cache that does not retry (tests want the error at once). */
export function renderPage(page: ReactElement, { path = '/', url = path }: { path?: string; url?: string } = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path={path} element={page} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

/** One stubbed answer: JSON `body`, or `raw` bytes (e.g. a PDF) with their own `headers`. */
export interface StubRoute {
  status?: number
  body?: unknown
  raw?: BodyInit
  headers?: Record<string, string>
}

/**
 * Replaces fetch with answers by URL path (the query string is ignored); returns the mock to inspect calls.
 * A key may start with a method ("POST /bff/messages") when one path answers GET and POST differently.
 */
export function stubFetch(routes: Record<string, StubRoute>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const path = new URL(url, 'http://localhost').pathname
    const route = routes[`${init?.method ?? 'GET'} ${path}`] ?? routes[path]
    if (!route) {
      return new Response(null, { status: 404 })
    }
    if (route.raw !== undefined) {
      return new Response(route.raw, { status: route.status ?? 200, headers: route.headers })
    }
    return new Response(route.body === undefined ? null : JSON.stringify(route.body), {
      status: route.status ?? 200,
      headers: { 'Content-Type': route.status && route.status >= 400 ? 'application/problem+json' : 'application/json' },
    })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}
