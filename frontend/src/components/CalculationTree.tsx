import { useId, useState } from 'react'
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
      <ul key={mode.version} aria-label="How the total was calculated" className="text-sm">
        <TreeNode node={root} depth={0} mode={mode.mode} />
      </ul>
    </div>
  )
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
