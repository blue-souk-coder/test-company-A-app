import { expect, it } from 'vitest'
import { settle } from '../src/renderer/src/Text'

it('shows half-written marks as they will look', () => {
  expect(settle('See [the carrier rev')).toBe('See the carrier rev')
  expect(settle('See [the review](operations/ca')).toBe('See the review')
  expect(settle('See [the review](a.md) for')).toBe('See [the review](a.md) for')
  expect(settle('Hello **Carrier')).toBe('Hello **Carrier**')
  expect(settle('Hello **')).toBe('Hello ')
  expect(settle('Hello **Carrier B** is')).toBe('Hello **Carrier B** is')
  expect(settle('One.\n\n- **First.** Yes\n- ')).toBe('One.\n\n- **First.** Yes\n')
  expect(settle('One.\n\n## ')).toBe('One.\n\n')
  expect(settle('```\n[a')).toBe('```\n[a')
})
