import { expect, it } from 'vitest'
import { companyName, proper } from '../src/main/company'

const org = (login: string, name?: string) => ({ login, name, type: 'Organization' })
it('spells the company one way for everyone who joins', () => {
  expect(companyName(org('tallpine', 'Tall Pine'))).toBe('Tall Pine'); expect(companyName(org('tallpine', 'tall pine'))).toBe('Tall Pine')
  expect(companyName(org('tallpine'), '', 'Tall Pine')).toBe('Tall Pine'); expect(companyName(org('tallpine'), '# Test Company A: Knowledge Base\n\nThe home of Tall Pine.')).toBe('Tall Pine')
  expect(companyName(org('tall-pine'))).toBe('Tall Pine'); expect(companyName(org('tallpine'), '', 'Somewhere Else')).toBe('Tallpine')
})
it('uses the Knowledge Base\'s own title when a person, not a company, owns it', () => {
  expect(companyName({ login: 'sam', name: 'Sam Reed', type: 'User' }, '# Tall Pine: Knowledge Base')).toBe('Tall Pine'); expect(companyName({ login: 'sam', type: 'User' }, '', 'tall pine')).toBe('Tall Pine')
})
it('capitalizes each word and leaves deliberate spellings alone', () => { expect(proper('  tall   pine of maine ')).toBe('Tall Pine of Maine'); expect(proper('eBay IBM')).toBe('eBay IBM') })
