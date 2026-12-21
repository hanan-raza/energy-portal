import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { LiveConnection, LiveMeterReading } from '../features/live/stream.ts'
import LiveMeterPage from './LiveMeterPage.tsx'

const quarter = 900_000
const firstStart = Date.UTC(2026, 11, 21, 17, 30)

const reading = (sequence: number, energyKwh = 0.1): LiveMeterReading => ({
  sequence,
  intervalStart: new Date(firstStart + (sequence - 1) * quarter).toISOString(),
  intervalEnd: new Date(firstStart + sequence * quarter).toISOString(),
  energyKwh,
})
const day = (from = 1) => Array.from({ length: 96 }, (_, i) => reading(from + i))

/** Stands in for the SignalR connection: the test decides what the hub answers and when it pushes or drops. */
class FakeConnection implements LiveConnection {
  recent: LiveMeterReading[] = day()
  failStart = false
  stopped = false
  private onReading?: (reading: LiveMeterReading) => void
  private onReconnecting?: () => void
  private onReconnected?: () => void
  private onClose?: () => void

  start = () => (this.failStart ? Promise.reject(new Error('Failed to fetch')) : Promise.resolve())
  stop = () => {
    this.stopped = true
    return Promise.resolve()
  }
  invoke = () => Promise.resolve(this.recent)
  on(_method: 'Reading', handler: (reading: LiveMeterReading) => void) {
    this.onReading = handler
  }
  onreconnecting(callback: () => void) {
    this.onReconnecting = callback
  }
  onreconnected(callback: () => void) {
    this.onReconnected = callback
  }
  onclose(callback: () => void) {
    this.onClose = callback
  }

  push = (r: LiveMeterReading) => act(() => this.onReading?.(r))
  drop = () => act(() => this.onReconnecting?.())
  restore = () => act(() => this.onReconnected?.())
  giveUp = () => act(() => this.onClose?.())
}

function renderLive(configure: (connection: FakeConnection, index: number) => void = () => {}) {
  const connections: FakeConnection[] = []
  const create = () => {
    const connection = new FakeConnection()
    configure(connection, connections.length)
    connections.push(connection)
    return connection
  }
  const view = render(<LiveMeterPage createConnection={create} />)
  return { connections, ...view }
}

const tableRows = () => within(screen.getByRole('table', { hidden: true })).getAllByRole('row', { hidden: true }).slice(1)

describe('LiveMeterPage', () => {
  it('fills the chart with the last day at once and shows the latest quarter-hour', async () => {
    renderLive((c) => (c.recent = [...day().slice(0, 95), reading(96, 0.2345)]))

    expect(await screen.findByText('Live')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Latest quarter-hour' }).parentElement).toHaveTextContent('0.235 kWh')
    // 18:30 CET + 95 quarter-hours: the last value covers 18:15–18:30 the next day.
    expect(screen.getByText('22 Dec 2026, 18:15–18:30 CET')).toBeInTheDocument()
    expect(screen.getByText('0.94 kW')).toBeInTheDocument()
    expect(screen.getByText('96 of 96 quarter-hours')).toBeInTheDocument()
    expect(tableRows()).toHaveLength(96)
  })

  it('adds each pushed reading and lets the oldest one go', async () => {
    const { connections } = renderLive()
    await screen.findByText('Live')

    connections[0].push(reading(97, 0.5))

    expect(screen.getByRole('heading', { name: 'Latest quarter-hour' }).parentElement).toHaveTextContent('0.500 kWh')
    const rows = tableRows()
    expect(rows).toHaveLength(96)
    expect(rows[0]).toHaveTextContent('0.500 kWh')
    expect(screen.queryByText(/21 Dec 2026, 18:30:00/)).not.toBeInTheDocument()
  })

  it('shows a reconnecting banner and fills the gap from the hub once back', async () => {
    const { connections } = renderLive()
    await screen.findByText('Live')

    connections[0].drop()

    expect(screen.getByRole('status')).toHaveTextContent('Connection lost. Reconnecting…')
    expect(tableRows()).toHaveLength(96)

    // Readings 97 and 98 were pushed while the connection was down; only the catch-up delivers them.
    connections[0].recent = day(3)
    connections[0].restore()

    expect(await screen.findByText('Live')).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(tableRows()[0]).toHaveTextContent('22 Dec 2026, 18:45:00 CET')
  })

  it('replaces the chart with the hub snapshot after the server restarted', async () => {
    const { connections } = renderLive()
    await screen.findByText('Live')
    connections[0].push(reading(97, 0.5))

    // A restarted server numbers from 1 again and has its own history: nothing of the old one may stay.
    connections[0].drop()
    connections[0].recent = day().map((r) => ({ ...r, energyKwh: 0.25 }))
    connections[0].restore()

    await screen.findByText('Live')
    const rows = tableRows()
    expect(rows).toHaveLength(96)
    rows.forEach((row) => expect(row).toHaveTextContent('0.250 kWh'))
  })

  it('keeps a reading pushed before the snapshot answer arrives', async () => {
    let answer: (readings: LiveMeterReading[]) => void = () => {}
    const { connections } = renderLive((c) => {
      c.invoke = () => new Promise((resolve) => (answer = resolve))
    })
    await act(() => Promise.resolve())

    connections[0].push(reading(97, 0.5))
    await act(async () => answer(day()))

    expect(await screen.findByText('Live')).toBeInTheDocument()
    expect(tableRows()[0]).toHaveTextContent('0.500 kWh')
  })

  it('offers a retry when the hub cannot be reached', async () => {
    const { connections } = renderLive((c, index) => (c.failStart = index === 0))

    expect(await screen.findByRole('alert')).toHaveTextContent('The live stream is unavailable')

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('Live')).toBeInTheDocument()
    expect(connections).toHaveLength(2)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('keeps the last values on screen when reconnecting gives up', async () => {
    const { connections } = renderLive()
    await screen.findByText('Live')

    connections[0].drop()
    connections[0].giveUp()

    expect(screen.getByRole('alert')).toHaveTextContent('the chart shows the last values received')
    expect(screen.getByText('Disconnected')).toBeInTheDocument()
    expect(tableRows()).toHaveLength(96)
  })

  it('closes the connection when the page is left', async () => {
    const { connections, unmount } = renderLive()
    await screen.findByText('Live')

    unmount()

    expect(connections[0].stopped).toBe(true)
  })
})
