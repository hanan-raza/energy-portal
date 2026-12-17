import { ApiError } from '../lib/api.ts'

export function LoadingState({ label }: { label: string }) {
  return (
    <div role="status" className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-6 text-slate-600">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-teal-600 border-t-transparent" aria-hidden="true" />
      {label}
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
