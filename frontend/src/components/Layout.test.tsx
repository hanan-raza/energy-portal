import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { CurrentUser } from '../features/auth/api.ts'
import { UserContext } from '../features/auth/user.ts'
import { expectNoAxeViolations } from '../test/axe.ts'
import Layout from './Layout.tsx'

const staff: CurrentUser = { name: 'Sam Staff', role: 'staff', customerId: null }
const erika: CurrentUser = { name: 'Erika Mustermann', role: 'customer', customerId: 'c-1' }

function renderLayout(user: CurrentUser = staff) {
  return render(
    <UserContext.Provider value={user}>
      <MemoryRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<h1>Overview</h1>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </UserContext.Provider>,
  )
}

function navLinks() {
  const nav = screen.getByRole('navigation', { name: 'Main' })
  return [...nav.querySelectorAll('a')].map((a) => [a.textContent, a.getAttribute('href')])
}

describe('Layout', () => {
  it('offers a skip link as the first Tab stop, pointing at the focusable main region', async () => {
    renderLayout()

    await userEvent.tab()

    const skip = screen.getByRole('link', { name: 'Skip to main content' })
    expect(skip).toHaveFocus()
    expect(skip).toHaveAttribute('href', '#main')
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main')
    expect(screen.getByRole('main')).toHaveAttribute('tabindex', '-1')
  })

  it('gives staff the cross-customer pages', () => {
    renderLayout(staff)

    expect(navLinks()).toEqual([
      ['Overview', '/'],
      ['Customers', '/customers'],
      ['Messages', '/messages'],
      ['Live meter', '/live'],
    ])
  })

  it('gives a customer links into their own account only', () => {
    renderLayout(erika)

    expect(navLinks()).toEqual([
      ['My account', '/customers/c-1'],
      ['Invoices', '/customers/c-1/invoices'],
      ['Tariff advisor', '/customers/c-1/tariff-advice'],
      ['Live meter', '/live'],
    ])
  })

  it('names the signed-in user and signs out with a POST to the BFF', () => {
    renderLayout(erika)

    expect(screen.getByText('Erika Mustermann')).toBeInTheDocument()
    expect(screen.getByText('Customer')).toBeInTheDocument()
    const form = screen.getByRole('button', { name: 'Sign out' }).closest('form')
    expect(form).toHaveAttribute('method', 'post')
    expect(form).toHaveAttribute('action', '/bff/auth/logout')
  })

  it('has no accessibility violations axe can find', async () => {
    const { container } = renderLayout()

    await expectNoAxeViolations(container)
  })
})
