import { useCallback, useEffect, useState } from 'react'
import { createLiveConnection, mergeReadings, type LiveConnection, type LiveMeterReading, type LiveStatus } from './stream.ts'

/**
 * Connects to the live meter hub for as long as the component is mounted. On connect and after every reconnect it
 * asks the hub for the last day of readings, so values pushed while the connection was down are not lost.
 */
export function useLiveMeter(createConnection: () => LiveConnection = createLiveConnection) {
  const [readings, setReadings] = useState<LiveMeterReading[]>([])
  const [status, setStatus] = useState<LiveStatus>('connecting')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    // Set on unmount: callbacks of a connection being torn down (React runs effects twice in development) must not
    // change the state of the one that replaced it.
    let disposed = false
    // Readings pushed while a GetRecent call is in flight; the hub may send them before its answer.
    let pushedDuringCatchUp: LiveMeterReading[] | null = null
    const connection = createConnection()

    const catchUp = async () => {
      pushedDuringCatchUp = []
      const recent = await connection.invoke('GetRecent')
      const pushed = pushedDuringCatchUp
      pushedDuringCatchUp = null
      if (!disposed) {
        // The hub's snapshot replaces what the page had instead of being merged into it: after a server restart the
        // sequence numbers start again at 1, and the old readings would otherwise interleave with the new ones.
        setReadings(mergeReadings(recent, pushed))
        setStatus('live')
      }
    }

    connection.on('Reading', (reading) => {
      pushedDuringCatchUp?.push(reading)
      if (!disposed) {
        setReadings((current) => mergeReadings(current, [reading]))
      }
    })
    connection.onreconnecting(() => !disposed && setStatus('reconnecting'))
    connection.onreconnected(() => {
      void catchUp().catch(() => !disposed && setStatus('reconnecting'))
    })
    connection.onclose(() => !disposed && setStatus('disconnected'))

    connection
      .start()
      .then(catchUp)
      .catch(() => !disposed && setStatus('disconnected'))

    return () => {
      disposed = true
      void connection.stop()
    }
  }, [createConnection, attempt])

  const retry = useCallback(() => {
    setStatus('connecting')
    setAttempt((n) => n + 1)
  }, [])
  return { readings, status, retry }
}
