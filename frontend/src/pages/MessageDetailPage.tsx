import { Link, useParams } from 'react-router-dom'
import { MessageStateBadge } from '../components/MessageStateBadge.tsx'
import { ErrorState, LoadingState } from '../components/QueryStates.tsx'
import { useMessage, type ExplainedSegment, type MessageDetail } from '../features/messages/api.ts'
import { ApiError } from '../lib/api.ts'
import { formatGermanTime } from '../lib/format.ts'

export default function MessageDetailPage() {
  const { id = '' } = useParams()
  const { data, error, isPending, refetch } = useMessage(id)

  return (
    <section className="space-y-6">
      <Link to="/messages" className="text-sm font-medium text-teal-700 hover:underline">
        <span aria-hidden="true">←</span> Inbox
      </Link>

      {isPending ? (
        <LoadingState label="Loading message…" shape="detail" />
      ) : error instanceof ApiError && error.status === 404 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-6">
          <h1 className="text-xl font-semibold">Message not found</h1>
          <p className="mt-1 text-slate-600">The parser has no message with this ID. It keeps messages in memory, so a restart empties the inbox.</p>
        </div>
      ) : error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : (
        <>
          <Header message={data} />
          {data.errors.length > 0 && <Errors message={data} />}
          <Raw content={data.content} />
          <Explanation message={data} />
        </>
      )}
    </section>
  )
}

function Header({ message }: { message: MessageDetail }) {
  return (
    <div>
      <h1 className="flex items-center gap-3 text-2xl font-semibold">
        {message.messageTypes.length > 0 ? `${message.messageTypes.join(', ')} message` : 'Message'}
        <MessageStateBadge state={message.state} />
      </h1>
      <ol aria-label="History" className="mt-2 flex flex-wrap gap-x-2 text-sm text-slate-600">
        {message.history.map((step, index) => (
          <li key={index}>
            {index > 0 && <span aria-hidden="true">→ </span>}
            {step.to} <span className="tabular-nums text-slate-500">{formatGermanTime(step.at)}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

function Errors({ message }: { message: MessageDetail }) {
  return (
    <section aria-labelledby="errors-heading" className="rounded-lg border border-red-200 bg-red-50 p-4">
      <h2 id="errors-heading" className="font-semibold text-red-900">
        Why it was rejected
      </h2>
      <ul className="mt-2 space-y-1 text-sm text-red-900">
        {message.errors.map((e, index) => (
          <li key={index}>
            {/* A syntax error before any segment was read has no tag to point at. */}
            {e.segment && <span className="mr-2 rounded bg-white px-1.5 py-0.5 font-mono text-xs ring-1 ring-red-200">{e.segment}</span>}
            {e.message}
          </li>
        ))}
      </ul>
    </section>
  )
}

function Raw({ content }: { content: string }) {
  return (
    <details className="rounded-lg border border-slate-200 bg-white shadow-sm">
      <summary className="cursor-pointer px-6 py-4 font-semibold">Raw message</summary>
      <pre className="max-h-96 overflow-auto border-t border-slate-200 bg-slate-50 px-6 py-4 font-mono text-xs leading-relaxed whitespace-pre-wrap break-all">
        {content}
      </pre>
    </details>
  )
}

function Explanation({ message }: { message: MessageDetail }) {
  return (
    <section aria-labelledby="explain-heading" className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <h2 id="explain-heading" className="text-lg font-semibold">Segment by segment</h2>
      <p className="mb-4 mt-1 text-sm text-slate-600">What each segment is for and what each value means, code lists and time zones resolved.</p>
      {message.segments ? (
        <ol className="space-y-3">
          {message.segments.map((s, index) => (
            <Segment key={index} segment={s} />
          ))}
        </ol>
      ) : (
        <p className="text-slate-600">This text cannot be explained: {message.explanationError}</p>
      )}
    </section>
  )
}

function Segment({ segment }: { segment: ExplainedSegment }) {
  return (
    <li className="rounded-md border border-slate-200">
      <div className="flex items-baseline gap-3 bg-slate-50 px-3 py-2">
        <span className="font-mono text-sm font-semibold text-teal-800">{segment.segment}</span>
        <span className="text-sm text-slate-700">{segment.description}</span>
      </div>
      {segment.fields.length > 0 && (
        <table className="min-w-full text-sm">
          <caption className="sr-only">Values of {segment.segment}</caption>
          <tbody className="divide-y divide-slate-100">
            {segment.fields.map((f, index) => (
              <tr key={index}>
                <th scope="row" className="w-1/4 px-3 py-1.5 text-left font-normal text-slate-500">{f.name}</th>
                <td className="w-1/4 px-3 py-1.5 font-mono text-xs break-all">{f.value}</td>
                <td className="px-3 py-1.5">{f.meaning}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </li>
  )
}
