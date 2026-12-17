import { describe, expect, it } from 'vitest'
import { formatDay } from './format.ts'

describe('formatDay', () => {
  it('prints the calendar day the API sent, whatever the browser time zone', () => {
    expect(formatDay('2031-04-01')).toBe('1 Apr 2031')
    expect(formatDay('2030-12-31')).toBe('31 Dec 2030')
  })
})
