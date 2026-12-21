import { HubConnectionBuilder, LogLevel } from '@microsoft/signalr'

/** One 15-minute value as the hub sends it (LiveMeterReading in the API). */
export interface LiveMeterReading {
  sequence: number
  intervalStart: string
  intervalEnd: string
  energyKwh: number
}

export type LiveStatus = 'connecting' | 'live' | 'reconnecting' | 'disconnected'

/** The part of a SignalR HubConnection the page uses; tests pass a fake with the same shape. */
export interface LiveConnection {
  start(): Promise<void>
  stop(): Promise<void>
  on(method: 'Reading', handler: (reading: LiveMeterReading) => void): void
  invoke(method: 'GetRecent'): Promise<LiveMeterReading[]>
  onreconnecting(callback: (error?: Error) => void): void
  onreconnected(callback: (connectionId?: string) => void): void
  onclose(callback: (error?: Error) => void): void
}

export const hubPath = '/hubs/live-meter'

/** How many readings the chart keeps: one day of quarter-hours, like the hub's own buffer. */
export const windowSize = 96

export function createLiveConnection(): LiveConnection {
  return (
    new HubConnectionBuilder()
      .withUrl(hubPath)
      // Retries after 0, 2, 10 and 30 s, then gives up and closes; the page then offers a manual retry.
      .withAutomaticReconnect()
      .configureLogging(LogLevel.Warning)
      .build()
  )
}

/**
 * Adds readings to the window: duplicates (a pushed reading that is also in a later GetRecent snapshot) count once,
 * the order follows the sequence numbers whatever order they arrived in, and only the newest `windowSize` stay.
 */
export function mergeReadings(current: LiveMeterReading[], incoming: LiveMeterReading[]): LiveMeterReading[] {
  const bySequence = new Map(current.map((r) => [r.sequence, r]))
  for (const reading of incoming) {
    bySequence.set(reading.sequence, reading)
  }
  return [...bySequence.values()].sort((a, b) => a.sequence - b.sequence).slice(-windowSize)
}
