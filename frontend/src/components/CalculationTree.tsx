import { useId, useState, type KeyboardEvent } from 'react'
import type { CalculationNode } from '../features/invoices/api.ts'
import { formatValue } from '../lib/format.ts'

type Mode = 'default' | 'expanded' | 'collapsed'

/**
 * "Explain my bill": the invoice total broken down step by step, down to the prices, readings and days it starts
 * from. Each step is a disclosure button over its inputs; the first two levels are open, the rest on demand.
 */
export function CalculationTree({ root }: { root: CalculationNode }) {
  // Changing the mode remounts the tree, so every node takes the new default without each one being controlled.
  const [mode, setMode] = useState<{ mode: Mode; version: number }>({ mode: 'default', version: 0 })
  const set = (next: Mode) => setMode((m) => ({ mode: next, version: m.version + 1 }))
  const keysId = useId()

  return (
    <div>
      <div className="mb-3 flex gap-2 text-sm">
        <button type="button" onClick={() => set('expanded')} className="rounded-md px-2.5 py-1 text-teal-700 ring-1 ring-slate-200 hover:bg-slate-100">
          Expand all
        </button>
        <button type="button" onClick={() => set('collapsed')} className="rounded-md px-2.5 py-1 text-teal-700 ring-1 ring-slate-200 hover:bg-slate-100">
          Collapse all
        </button>
      </div>
      <p id={keysId} className="mb-2 text-xs text-slate-500">
        Keyboard: ↑ and ↓ move between steps, → opens a step, ← closes it or goes to the step above.
      </p>
      <ul
        key={mode.version}
        aria-label="How the total was calculated"
        aria-describedby={keysId}
        className="text-sm"
        onKeyDown={moveFocus}
      >
        <TreeNode node={root} depth={0} mode={mode.mode} />
      </ul>
    </div>
  )
}

/**
 * Arrow keys as in a file tree, on top of the disclosure buttons (which Tab still reaches one by one): a deep bill
 * has dozens of steps, and walking them with Tab alone is slow.
 */
function moveFocus(event: KeyboardEvent<HTMLUListElement>) {
  const current = event.target
  if (!(current instanceof HTMLButtonElement) || !current.hasAttribute('aria-expanded')) {
    return
  }
  // Only steps that are on screen: a closed step's inputs are not rendered, so they are never in this list.
  const steps = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button[aria-expanded]')]
  const index = steps.indexOf(current)
  const open = current.getAttribute('aria-expanded') === 'true'
  const children = document.getElementById(current.getAttribute('aria-controls') ?? '')
  const parent = current.closest('li')?.parentElement?.closest('li')?.querySelector<HTMLButtonElement>(':scope > button')

  let next: HTMLButtonElement | null | undefined
  switch (event.key) {
    case 'ArrowDown':
      next = steps[index + 1]
      break
    case 'ArrowUp':
      next = steps[index - 1]
      break
    case 'Home':
      next = steps[0]
      break
    case 'End':
      next = steps.at(-1)
      break
    case 'ArrowRight':
      if (!open) {
        current.click()
        event.preventDefault()
        return
      }
      next = children?.querySelector<HTMLButtonElement>('button[aria-expanded]')
      break
    case 'ArrowLeft':
      if (open) {
        current.click()
        event.preventDefault()
        return
      }
      next = parent
      break
    default:
      return
  }

  // The key is ours even at the first or last step, so the page does not scroll instead.
  event.preventDefault()
  next?.focus()
}

function TreeNode({ node, depth, mode }: { node: CalculationNode; depth: number; mode: Mode }) {
  const hasInputs = node.inputs.length > 0
  const [open, setOpen] = useState(mode === 'expanded' || (mode === 'default' && depth < 2))
  const childrenId = useId()

  const row = (
    <span className="flex flex-1 flex-wrap items-baseline justify-between gap-x-4">
      <span className={depth === 0 ? 'font-semibold' : ''}>{node.label}</span>
      <span className={`tabular-nums ${depth === 0 ? 'font-semibold' : ''}`}>{formatValue(node.result, node.unit)}</span>
    </span>
  )

  return (
    <li className="py-0.5">
      {hasInputs ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={childrenId}
          onClick={() => setOpen((o) => !o)}
          className="flex w-full items-baseline gap-2 rounded px-1 py-1 text-left hover:bg-slate-50"
        >
          <span aria-hidden="true" className="w-3 shrink-0 text-slate-400">
            {open ? '▾' : '▸'}
          </span>
          {row}
        </button>
      ) : (
        <div className="flex items-baseline gap-2 px-1 py-1">
          <span aria-hidden="true" className="w-3 shrink-0 text-slate-300">
            •
          </span>
          {row}
        </div>
      )}
      {node.formula && <p className="ml-6 text-xs text-slate-500">= {node.formula}</p>}
      {hasInputs && open && (
        <ul id={childrenId} className="ml-2.5 border-l border-slate-200 pl-3">
          {node.inputs.map((input, index) => (
            <TreeNode key={`${index}-${input.label}`} node={input} depth={depth + 1} mode={mode} />
          ))}
        </ul>
      )}
    </li>
  )
}
