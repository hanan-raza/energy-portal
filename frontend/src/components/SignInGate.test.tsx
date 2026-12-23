import { screen } from '@testing-library/react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useUser } from '../features/auth/user.ts'
import { expectNoAxeViolations } from '../test/axe.ts'
import { renderPage, stubFetch } from '../test/render.tsx'
import SignInGate, { StaffOnly } from './SignInGate.tsx'

function Greeting() {
  const user = useUser()
  return <h1>Hello {user.name}</h1>
}

function Where() {
  return <p>at {useLocation().pathname}</p>
}

describe('SignInGate', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('shows the sign-in page when the BFF says nobody is signed in, coming back to the same page', async () => {
    stubFetch({ '/bff/auth/me': { status: 401, body: { title: 'Sign-in required' } } })
    renderPage(
      <SignInGate>
        <Greeting />
      </SignInGate>,
      { path: '/customers/:id/invoices', url: '/customers/c-1/invoices?year=2026' },
    )

    const signIn = await screen.findByRole('link', { name: 'Sign in' })
    expect(signIn).toHaveAttribute('href', '/bff/auth/login?returnUrl=%2Fcustomers%2Fc-1%2Finvoices%3Fyear%3D2026')
    expect(screen.queryByRole('heading', { name: /Hello/ })).not.toBeInTheDocument()
  })

  it('renders the portal for a signed-in user', async () => {
    stubFetch({ '/bff/auth/me': { body: { name: 'Erika Mustermann', role: 'customer', customerId: 'c-1' } } })
    renderPage(
      <SignInGate>
        <Greeting />
      </SignInGate>,
    )

    expect(await screen.findByRole('heading', { name: 'Hello Erika Mustermann' })).toBeInTheDocument()
  })

  it('reports a BFF that cannot answer instead of offering a sign-in that would fail too', async () => {
    stubFetch({ '/bff/auth/me': { status: 502, body: { title: 'Unavailable' } } })
    renderPage(
      <SignInGate>
        <Greeting />
      </SignInGate>,
    )

    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Sign in' })).not.toBeInTheDocument()
  })

  it('sends a customer from a staff page to their own account', async () => {
    stubFetch({ '/bff/auth/me': { body: { name: 'Erika Mustermann', role: 'customer', customerId: 'c-1' } } })
    renderPage(
      <SignInGate>
        <Routes>
          <Route
            path="/messages"
            element={
              <StaffOnly>
                <h1>Inbox</h1>
              </StaffOnly>
            }
          />
          <Route path="/customers/:id" element={<Where />} />
        </Routes>
      </SignInGate>,
      { path: '*', url: '/messages' },
    )

    expect(await screen.findByText('at /customers/c-1')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Inbox' })).not.toBeInTheDocument()
  })

  it('has a sign-in page without accessibility violations axe can find', async () => {
    stubFetch({ '/bff/auth/me': { status: 401 } })
    const { container } = renderPage(
      <SignInGate>
        <Greeting />
      </SignInGate>,
    )
    await screen.findByRole('link', { name: 'Sign in' })

    await expectNoAxeViolations(container)
  })
})
