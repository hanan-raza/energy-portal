import { ApiError } from '../lib/api.ts'

/** The layout a page will have once its data is there, so the content does not jump when it arrives. */
export type LoadingShape = 'table' | 'chart' | 'detail' | 'cards'

/**
 * Loading skeleton: grey blocks in the shape of the page that is coming, with the label as text (and as the
 * status a screen reader announces). The pulse is skipped for readers who asked for reduced motion.
 */
export function LoadingState({ label, shape = 'table' }: { label: string; shape?: LoadingShape }) {
  return (
    <div role="status" className="space-y-4">
      <p className="text-sm text-slate-500">{label}</p>
      <div aria-hidden="true" className="space-y-4 motion-safe:animate-pulse">
        {shape === 'table' && <TableBones />}
        {shape === 'chart' && (
          <>
            <CardBones />
            <div className="rounded-lg border border-slate-200 bg-white p-6">
              <Bone className="w-48" />
              <div className="mt-4 h-72 rounded bg-slate-100" />
            </div>
          </>
        )}
        {shape === 'detail' && (
          <>
            <CardBones />
            <TableBones rows={3} />
          </>
        )}
        {shape === 'cards' && (
          <>
            <CardBones />
            <div className="grid gap-4 md:grid-cols-2">
              <CardBones />
              <CardBones />
            </div>
            <TableBones rows={1} />
          </>
        )}
      </div>
    </div>
  )
}

function Bone({ className }: { className: string }) {
  return <div className={`h-4 rounded bg-slate-200 ${className}`} />
}

function CardBones() {
  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-6">
      <Bone className="w-40" />
      <div className="h-8 w-56 rounded bg-slate-200" />
      <Bone className="w-3/4" />
    </div>
  )
}

function TableBones({ rows = 5 }: { rows?: number }) {
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
      <div className="bg-slate-50 px-4 py-3">
        <Bone className="w-1/3" />
      </div>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex gap-6 border-t border-slate-100 px-4 py-3">
          <Bone className="w-1/4" />
          <Bone className="w-1/3" />
          <Bone className="w-1/6" />
        </div>
      ))}
    </div>
  )
}

/** Explains a failed request; a 502 from the portal means a backend service is down, not that something is missing. */
export function ErrorState({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  const unavailable = error instanceof ApiError && error.status === 502
  return (
    <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-6">
      <h2 className="font-semibold text-red-800">
        {unavailable ? 'A backend service is unavailable' : 'Something went wrong'}
      </h2>
      <p className="mt-1 text-sm text-red-700">{error.message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 rounded-md bg-white px-3 py-1.5 text-sm font-medium text-red-800 ring-1 ring-red-300 hover:bg-red-100"
        >
          Try again
        </button>
      )}
    </div>
  )
}
