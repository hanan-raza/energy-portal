import type { ReactNode } from 'react'

/**
 * The frame of a table that can be wider than the screen. It scrolls sideways, so it is a named, focusable region:
 * without focus, a keyboard user could not reach the columns off to the right (axe: scrollable-region-focusable).
 */
export function TableScroll({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm"
    >
      {children}
    </div>
  )
}
