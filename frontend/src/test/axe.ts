import axe from 'axe-core'
import { expect } from 'vitest'

/**
 * Runs axe on what a page rendered and fails with the rule names and elements. Colour contrast is left out:
 * jsdom does not lay out or paint, so axe cannot measure it there (checked on screenshots instead).
 */
export async function expectNoAxeViolations(container: Element) {
  const results = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } })
  const violations = results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
  expect(violations).toEqual([])
}
