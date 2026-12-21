import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getJson, postBody } from '../../lib/api.ts'

/** Workflow state of a received message: Received → Validated → Processed, or Rejected. */
export type MessageState = 'Received' | 'Validated' | 'Processed' | 'Rejected'

/** One row of the inbox (Posteingang), from GET /bff/messages. */
export interface MessageRow {
  id: string
  /** UTC instant; shown in German time. */
  receivedAt: string
  state: MessageState
  /** EDIFACT message types in the interchange, e.g. MSCONS; empty when the text was not EDIFACT. */
  messageTypes: string[]
  /** Market partner ID of the sender (Absender), from UNB. */
  sender: string | null
  /** Interchange control reference (Datenaustauschreferenz), from UNB. */
  controlReference: string | null
  errorCount: number
}

/** A rejection reason (Ablehnungsgrund) and the segment it is about. */
export interface MessageError {
  segment: string
  message: string
}

export interface StateChange {
  from: MessageState | null
  to: MessageState
  at: string
}

export interface ExplainedField {
  name: string
  value: string
  meaning: string
}

export interface ExplainedSegment {
  segment: string
  description: string
  fields: ExplainedField[]
}

/** GET /bff/messages/{id}. */
export interface MessageDetail {
  id: string
  state: MessageState
  receivedAt: string
  messageTypes: string[]
  errors: MessageError[]
  history: StateChange[]
  /** The raw EDIFACT exactly as received. */
  content: string
  /** Null when the text cannot be split into segments; then explanationError says why. */
  segments: ExplainedSegment[] | null
  explanationError: string | null
}

export interface UploadResult {
  id: string
  state: MessageState
  errors: MessageError[]
}

export function useMessages() {
  return useQuery({
    queryKey: ['messages'] as const,
    queryFn: ({ signal }) => getJson<MessageRow[]>('/bff/messages?take=100', signal),
    // Messages also arrive straight at the parser (from market partners), not only through this page's upload.
    refetchInterval: 15_000,
  })
}

export function useMessage(id: string) {
  return useQuery({
    queryKey: ['messages', id] as const,
    queryFn: ({ signal }) => getJson<MessageDetail>(`/bff/messages/${encodeURIComponent(id)}`, signal),
  })
}

export function useUploadMessage() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (file: File) => {
      const bytes = new Uint8Array(await file.arrayBuffer())
      return postBody<UploadResult>('/bff/messages', bytes, `text/plain; charset=${charsetOf(bytes)}`)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['messages'] }),
  })
}

/**
 * EDIFACT files carry no charset header: UNOA/UNOB are ASCII, which is valid UTF-8, while UNOC files are usually
 * ISO 8859-1, where an umlaut is a byte that is never valid UTF-8 on its own. So: UTF-8 if it decodes, Latin-1 if not.
 * The bytes go to the server unchanged either way.
 */
export function charsetOf(bytes: Uint8Array): 'utf-8' | 'iso-8859-1' {
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    return 'utf-8'
  } catch {
    return 'iso-8859-1'
  }
}
