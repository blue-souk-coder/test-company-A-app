import { expect, it } from 'vitest'
import { SIGNS, signFor } from '../src/shared/signs'

it('gives a chat the symbol its name plainly calls for', () => {
  expect(['Finance', 'finance-team', 'Team Payroll', 'marketing', 'Launch', 'sales', 'design', 'general', 'Customer Support', 'legal'].map(signFor)).toEqual(['money', 'money', 'money', 'megaphone', 'rocket', 'growth', 'palette', 'hash', 'support', 'legal'])
  expect(signFor('zebra')).toBeNull(); expect(signFor('')).toBeNull(); expect(SIGNS.length).toBeGreaterThanOrEqual(48); expect(SIGNS.length).toBeLessThanOrEqual(60)
})
