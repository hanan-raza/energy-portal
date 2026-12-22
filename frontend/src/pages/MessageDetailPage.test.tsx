import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderPage, stubFetch } from '../test/render.tsx'
import MessageDetailPage from './MessageDetailPage.tsx'
import { expectNoAxeViolations } from '../test/axe.ts'

const content = "UNB+UNOC:3+9900000000003:500+9900000000010:500+261025:0130+REF1'\nUNH+1+MSCONS:D:04B:UN:2.4c'\nQTY+220:-1:KWH'"

const message = {
  id: 'm1',
  state: 'Rejected',
  receivedAt: '2026-10-25T00:30:00Z',
  messageTypes: ['MSCONS'],
  errors: [{ segment: 'QTY', message: 'Message 1: quantity -1 is negative.' }],
  history: [
    { from: null, to: 'Received', at: '2026-10-25T00:30:00Z' },
    { from: 'Received', to: 'Rejected', at: '2026-10-25T01:30:00Z' },
  ],
  content,
  segments: [
    { segment: 'UNB', description: 'Interchange header', fields: [{ name: 'Sender identification', value: '9900000000003', meaning: 'Market partner ID (BDEW code)' }] },
    { segment: 'UNH', description: 'Message header', fields: [{ name: 'Message type', value: 'MSCONS', meaning: 'Metered services consumption report' }] },
    { segment: 'QTY', description: 'Quantity', fields: [{ name: 'Quantity qualifier', value: '220', meaning: 'Measured value' }] },
  ],
  explanationError: null,
}

const page = { path: '/messages/:id', url: '/messages/m1' }

describe('MessageDetailPage', () => {
  it('shows type, state, history in German time and why it was rejected', async () => {
    stubFetch({ '/bff/messages/m1': { body: message } })

    renderPage(<MessageDetailPage />, page)

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('MSCONS messageRejected')
    // One real hour apart, both at 02:30 local: the zone tells them apart.
    expect(screen.getByRole('list', { name: 'History' })).toHaveTextContent('Received 25 Oct 2026, 02:30:00 CEST→ Rejected 25 Oct 2026, 02:30:00 CET')
    expect(screen.getByRole('region', { name: 'Why it was rejected' })).toHaveTextContent('QTYMessage 1: quantity -1 is negative.')
  })

  it('explains every segment and keeps the raw text one click away', async () => {
    stubFetch({ '/bff/messages/m1': { body: message } })
    renderPage(<MessageDetailPage />, page)

    const explanation = await screen.findByRole('region', { name: 'Segment by segment' })
    const segments = within(explanation).getAllByRole('listitem')
    expect(segments).toHaveLength(3)
    expect(segments[0]).toHaveTextContent('UNBInterchange header')
    expect(within(segments[0]).getByRole('rowheader', { name: 'Sender identification' }).parentElement).toHaveTextContent('9900000000003Market partner ID (BDEW code)')

    const raw = screen.getByText('Raw message')
    expect(screen.getByText(/QTY\+220:-1:KWH/)).not.toBeVisible()
    await userEvent.click(raw)
    expect(screen.getByText(/QTY\+220:-1:KWH/)).toBeVisible()
    expect(screen.getByText(/QTY\+220:-1:KWH/).textContent).toBe(content)
  })

  it('shows text that is not EDIFACT with the reason instead of an explanation', async () => {
    stubFetch({
      '/bff/messages/m1': {
        body: { ...message, messageTypes: [], segments: null, content: 'hello', errors: [{ segment: '', message: 'Syntax error at line 1, column 1' }], explanationError: "Not readable as EDIFACT at line 1, column 6: expected '+'" },
      },
    })

    renderPage(<MessageDetailPage />, page)

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(/^MessageRejected$/)
    expect(screen.getByRole('region', { name: 'Why it was rejected' }).querySelectorAll('.font-mono')).toHaveLength(0)
    expect(screen.getByText("This text cannot be explained: Not readable as EDIFACT at line 1, column 6: expected '+'")).toBeInTheDocument()
  })

  it('shows "not found" for an unknown message', async () => {
    stubFetch({ '/bff/messages/m1': { status: 404, body: { title: 'Unknown message' } } })

    renderPage(<MessageDetailPage />, page)

    expect(await screen.findByRole('heading', { name: 'Message not found' })).toBeInTheDocument()
  })

  it('has no accessibility violations axe can find', async () => {
    stubFetch({ '/bff/messages/m1': { body: message } })
    const { container } = renderPage(<MessageDetailPage />, page)
    await screen.findByRole('heading', { level: 1 })

    await expectNoAxeViolations(container)
  })
})
