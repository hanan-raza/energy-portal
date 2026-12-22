import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { MessageStateBadge } from '../components/MessageStateBadge.tsx'
import { ErrorState, LoadingState } from '../components/QueryStates.tsx'
import { useMessages, useUploadMessage, type MessageRow, type UploadResult } from '../features/messages/api.ts'
import { formatGermanTime } from '../lib/format.ts'
import { TableScroll } from '../components/TableScroll.tsx'

export default function MessagesPage() {
  const { data, error, isPending, refetch } = useMessages()
  const upload = useUploadMessage()
  const input = useRef<HTMLInputElement>(null)

  const onFile = (file: File | undefined) => {
    if (file) {
      upload.mutate(file)
    }
    // Lets the same file be chosen again, e.g. after fixing it.
    if (input.current) {
      input.current.value = ''
    }
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Message inbox</h1>
          <p className="mt-1 text-slate-600">EDIFACT market messages (MSCONS, UTILMD) received by the parser, newest first.</p>
        </div>
        <label className={`cursor-pointer rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 ${upload.isPending ? 'pointer-events-none opacity-60' : ''}`}>
          {upload.isPending ? 'Uploading…' : 'Upload EDIFACT file'}
          <input
            ref={input}
            type="file"
            accept=".edi,.edifact,.txt,text/plain"
            className="sr-only"
            disabled={upload.isPending}
            onChange={(e) => onFile(e.target.files?.[0])}
          />
        </label>
      </div>

      {upload.data && <UploadOutcome result={upload.data} />}
      {upload.error && (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">
          Upload failed: {upload.error.message}
        </p>
      )}

      {isPending ? (
        <LoadingState label="Loading messages…" />
      ) : error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : data.length === 0 ? (
        <p className="rounded-lg border border-slate-200 bg-white p-6 text-slate-600">No messages yet. Upload an EDIFACT file to see it here.</p>
      ) : (
        <MessageTable messages={data} />
      )}
    </section>
  )
}

function UploadOutcome({ result }: { result: UploadResult }) {
  const rejected = result.state === 'Rejected'
  return (
    <p role="status" className={`rounded-md border px-4 py-2 text-sm ${rejected ? 'border-red-200 bg-red-50 text-red-800' : 'border-teal-200 bg-teal-50 text-teal-900'}`}>
      {rejected
        ? `The message was received but rejected with ${result.errors.length} ${result.errors.length === 1 ? 'error' : 'errors'}.`
        : `The message was received and ${result.state.toLowerCase()}.`}{' '}
      <Link to={`/messages/${result.id}`} className="font-medium underline">
        View message
      </Link>
    </p>
  )
}

function MessageTable({ messages }: { messages: MessageRow[] }) {
  return (
    <TableScroll label="Received messages">
      <table className="min-w-full divide-y divide-slate-200 text-sm">
        <caption className="sr-only">Received messages, newest first</caption>
        <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            <th scope="col" className="px-4 py-3">Received (German time)</th>
            <th scope="col" className="px-4 py-3">Type</th>
            <th scope="col" className="px-4 py-3">Sender</th>
            <th scope="col" className="px-4 py-3">Reference</th>
            <th scope="col" className="px-4 py-3">State</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {messages.map((m) => (
            <tr key={m.id}>
              <td className="px-4 py-3 whitespace-nowrap">
                <Link to={`/messages/${m.id}`} className="font-medium text-teal-700 tabular-nums hover:underline">
                  {formatGermanTime(m.receivedAt)}
                </Link>
              </td>
              <td className="px-4 py-3">
                {m.messageTypes.length > 0 ? (
                  m.messageTypes.join(', ')
                ) : (
                  <span className="text-slate-500">Not EDIFACT</span>
                )}
              </td>
              <td className="px-4 py-3 font-mono text-xs">{m.sender ?? <span className="font-sans text-slate-400">—</span>}</td>
              <td className="px-4 py-3 font-mono text-xs">{m.controlReference ?? <span className="font-sans text-slate-400">—</span>}</td>
              <td className="px-4 py-3">
                <MessageStateBadge state={m.state} />
                {m.errorCount > 0 && (
                  <span className="ml-2 text-xs text-slate-500">
                    {m.errorCount} {m.errorCount === 1 ? 'error' : 'errors'}
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableScroll>
  )
}
