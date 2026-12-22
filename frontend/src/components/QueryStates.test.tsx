import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { LoadingState } from './QueryStates.tsx'

describe('LoadingState', () => {
  it('announces its label and keeps the skeleton blocks away from screen readers', () => {
    const { container } = render(<LoadingState label="Loading invoice…" shape="detail" />)

    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Loading invoice…')
    const bones = container.querySelector('[aria-hidden="true"]')!
    expect(bones.className).toContain('motion-safe:animate-pulse')
    expect(bones.children.length).toBeGreaterThan(1)
  })

  it('draws the shape of the page to come', () => {
    const chart = render(<LoadingState label="Loading chart…" shape="chart" />)
    expect(chart.container.querySelector('.h-72')).not.toBeNull()
    chart.unmount()

    const table = render(<LoadingState label="Loading customers…" />)
    // A header and five rows.
    expect(table.container.querySelectorAll('.border-t').length).toBe(5)
  })
})
