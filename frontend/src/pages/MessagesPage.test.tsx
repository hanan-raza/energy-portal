import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { charsetOf } from '../features/messages/api.ts'
import { renderPage, stubFetch, type StubRoute } from '../test/render.tsx'
import MessagesPage from './MessagesPage.tsx'
import { expectNoAxeViolations } from '../test/axe.ts'

const processed = {
  id: 'm2', receivedAt: '2026-10-25T01:30:00Z', state: 'Processed', messageTypes: ['MSCONS'],
  sender: '9900000000003', controlReference: 'REF2', errorCount: 0,
}
const rejected = {
  id: 'm1', receivedAt: '2026-10-25T00:30:00Z', state: 'Rejected', messageTypes: [],
  sender: null, controlReference: null, errorCount: 1,
}

const page = { path: '/messages', url: '/messages' }

describe('MessagesPage', () => {
  it('lists messages in German time, with type, sender, reference and state', async () => {
    stubFetch({ '/bff/messages': { body: [processed, rejected] } })

    renderPage(<MessagesPage />, page)

    const rows = within(await screen.findByRole('table')).getAllByRole('row').slice(1)
    // Both arrived at 02:30 on the fall-back day; only the zone tells them apart.
    expect(within(rows[0]).getByRole('link', { name: '25 Oct 2026, 02:30:00 CET' })).toHaveAttribute('href', '/messages/m2')
    expect(rows[0]).toHaveTextContent('MSCONS9900000000003REF2Processed')
    expect(rows[1]).toHaveTextContent('25 Oct 2026, 02:30:00 CEST')
    expect(rows[1]).toHaveTextContent('Not EDIFACT——Rejected1 error')
  })

  it('uploads a file, says how it went and refreshes the list', async () => {
    const routes: Record<string, StubRoute> = {
      'GET /bff/messages': { body: [rejected] },
      'POST /bff/messages': { status: 201, body: { id: 'm2', state: 'Rejected', errors: [{ segment: 'QTY', message: 'negative' }, { segment: 'NAD', message: 'short' }] } },
    }
    const fetchMock = stubFetch(routes)
    renderPage(<MessagesPage />, page)
    await screen.findByRole('table')

    // The parser has stored the new message by the time the list is asked again.
    routes['GET /bff/messages'] = { body: [processed, rejected] }
    const file = new File(['UNB+UNOC:3+9900000000003:500'], 'reading.edi', { type: 'text/plain' })
    await userEvent.upload(screen.getByLabelText('Upload EDIFACT file'), file)

    expect(await screen.findByRole('status')).toHaveTextContent('The message was received but rejected with 2 errors.')
    expect(within(screen.getByRole('status')).getByRole('link', { name: 'View message' })).toHaveAttribute('href', '/messages/m2')
    await waitFor(() => expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(3))

    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!
    expect(new Headers(post[1]!.headers).get('Content-Type')).toBe('text/plain; charset=utf-8')
  })

  it('shows why an upload failed', async () => {
    stubFetch({
      'GET /bff/messages': { body: [] },
      'POST /bff/messages': { status: 400, body: { title: 'Empty file', detail: 'The file contains no EDIFACT text.' } },
    })
    renderPage(<MessagesPage />, page)
    expect(await screen.findByText(/No messages yet/)).toBeInTheDocument()

    await userEvent.upload(screen.getByLabelText('Upload EDIFACT file'), new File([''], 'empty.edi', { type: 'text/plain' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Upload failed: The file contains no EDIFACT text.')
  })

  it('shows the cause when the parser is down', async () => {
    stubFetch({ '/bff/messages': { status: 502, body: { title: 'A backend service is unavailable', detail: 'edifact-energy-parser is not reachable.' } } })

    renderPage(<MessagesPage />, page)

    expect(await screen.findByRole('alert')).toHaveTextContent('edifact-energy-parser is not reachable.')
  })
})

describe('charsetOf', () => {
  it('sends UTF-8 files as UTF-8 and ISO 8859-1 (UNOC) files as Latin-1', () => {
    expect(charsetOf(new TextEncoder().encode("NAD+DP++Groß'"))).toBe('utf-8')
    // "ß" as the single Latin-1 byte 0xDF, which is never valid UTF-8 on its own.
    expect(charsetOf(Uint8Array.from([0x47, 0x72, 0x6f, 0xdf]))).toBe('iso-8859-1')
    expect(charsetOf(new TextEncoder().encode("UNB+UNOA:3'"))).toBe('utf-8')
  })

  it('has no accessibility violations axe can find', async () => {
    stubFetch({ '/bff/messages': { body: [processed, rejected] } })
    const { container } = renderPage(<MessagesPage />, page)
    await screen.findByRole('table')

    await expectNoAxeViolations(container)
  })
})
