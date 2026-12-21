import type { MessageState } from '../features/messages/api.ts'

// The label always carries the state; colour only repeats it.
const style: Record<MessageState, string> = {
  Processed: 'bg-teal-50 text-teal-800 ring-teal-200',
  Rejected: 'bg-red-50 text-red-800 ring-red-200',
  Validated: 'bg-slate-100 text-slate-700 ring-slate-200',
  Received: 'bg-slate-100 text-slate-700 ring-slate-200',
}

export function MessageStateBadge({ state }: { state: MessageState }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${style[state]}`}>{state}</span>
}
