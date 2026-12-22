import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { CalculationNode } from '../features/invoices/api.ts'
import { CalculationTree } from './CalculationTree.tsx'

const leaf = (label: string, result: number, unit = 'EUR'): CalculationNode => ({ label, result, unit, formula: null, inputs: [] })

// Gross → Net → (Energy → Consumption → readings, Base price), VAT: four levels, so level 3 starts closed.
const tree: CalculationNode = {
  label: 'Gross total',
  result: 89.25,
  unit: 'EUR',
  formula: 'Net total + VAT',
  inputs: [
    {
      label: 'Net total',
      result: 75,
      unit: 'EUR',
      formula: 'Energy + Base price',
      inputs: [
        {
          label: 'Energy',
          result: 75,
          unit: 'EUR',
          formula: 'Consumption × price',
          inputs: [
            {
              label: 'Consumption',
              result: 250,
              unit: 'kWh',
              formula: 'End − start',
              inputs: [leaf('End reading', 250, 'kWh'), leaf('Start reading', 0, 'kWh')],
            },
            leaf('Energy price', 0.3, 'EUR/kWh'),
          ],
        },
        leaf('Base price', 0),
      ],
    },
    leaf('VAT', 14.25),
  ],
}

const step = (label: RegExp) => screen.getByRole('button', { name: label })

describe('CalculationTree keyboard', () => {
  it('moves between the steps on screen with the up and down arrows, Home and End', async () => {
    render(<CalculationTree root={tree} />)
    step(/^Gross total/).focus()

    await userEvent.keyboard('{ArrowDown}')
    expect(step(/^Net total/)).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}')
    expect(step(/^Energy/)).toHaveFocus()
    // Consumption is inside the closed Energy step, so there is nothing further down.
    await userEvent.keyboard('{ArrowDown}')
    expect(step(/^Energy/)).toHaveFocus()

    await userEvent.keyboard('{Home}')
    expect(step(/^Gross total/)).toHaveFocus()
    await userEvent.keyboard('{End}')
    expect(step(/^Energy/)).toHaveFocus()
    await userEvent.keyboard('{ArrowUp}')
    expect(step(/^Net total/)).toHaveFocus()
  })

  it('opens a step with the right arrow, then enters it; the left arrow closes it, then goes to the step above', async () => {
    render(<CalculationTree root={tree} />)
    step(/^Energy/).focus()
    expect(step(/^Energy/)).toHaveAttribute('aria-expanded', 'false')

    await userEvent.keyboard('{ArrowRight}')
    expect(step(/^Energy/)).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Energy price')).toBeInTheDocument()
    expect(step(/^Energy/)).toHaveFocus()

    await userEvent.keyboard('{ArrowRight}')
    expect(step(/^Consumption/)).toHaveFocus()

    await userEvent.keyboard('{ArrowLeft}')
    expect(step(/^Energy/)).toHaveFocus()
    await userEvent.keyboard('{ArrowLeft}')
    expect(step(/^Energy/)).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('Energy price')).not.toBeInTheDocument()
    await userEvent.keyboard('{ArrowLeft}')
    expect(step(/^Net total/)).toHaveFocus()
  })

  it('tells keyboard users about the arrow keys', () => {
    render(<CalculationTree root={tree} />)

    expect(screen.getByRole('list', { name: 'How the total was calculated' })).toHaveAccessibleDescription(/↑ and ↓ move between steps/)
  })
})
