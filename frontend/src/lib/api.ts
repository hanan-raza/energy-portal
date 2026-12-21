/** A failed call to the portal API, with the problem details it sent if there were any. */
export class ApiError extends Error {
  readonly status: number
  readonly title: string

  constructor(status: number, title: string, detail?: string) {
    super(detail ?? title)
    this.name = 'ApiError'
    this.status = status
    this.title = title
  }
}

interface ProblemDetails {
  title?: string
  detail?: string
}

/** GETs JSON from the portal API; any non-2xx answer becomes an {@link ApiError}. */
export async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, { headers: { Accept: 'application/json' }, signal })
  if (!response.ok) {
    const problem = await readProblem(response)
    throw new ApiError(response.status, problem.title ?? `Request failed with ${response.status}`, problem.detail)
  }
  return (await response.json()) as T
}

// The BFF answers errors as problem details; a proxy or crash may send HTML or nothing, which must not hide the status.
async function readProblem(response: Response): Promise<ProblemDetails> {
  try {
    return (await response.json()) as ProblemDetails
  } catch {
    return {}
  }
}

/** POSTs a raw body (e.g. a file) and reads the JSON answer; any non-2xx answer becomes an {@link ApiError}. */
export async function postBody<T>(path: string, body: BodyInit, contentType: string): Promise<T> {
  const response = await fetch(path, { method: 'POST', body, headers: { 'Content-Type': contentType, Accept: 'application/json' } })
  if (!response.ok) {
    const problem = await readProblem(response)
    throw new ApiError(response.status, problem.title ?? `Request failed with ${response.status}`, problem.detail)
  }
  return (await response.json()) as T
}
