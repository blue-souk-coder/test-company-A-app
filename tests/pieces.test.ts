import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import Markdown from 'react-markdown'
import gfm from 'remark-gfm'
import { expect, test } from 'vitest'
import { pieces } from '../src/renderer/src/Text'

const html = (t: string) => renderToStaticMarkup(createElement(Markdown, { remarkPlugins: [gfm], children: t })).replace(/>\s+</g, '><').trim()
const SAMPLES = {
  words: 'One line.\n\nAnother, with **bold** and [a file](a/b.md).\n\n\nAfter a wide gap.',
  headings: '# Orders\n\nTwo came in.\n\n## Next\nSend them.\n\nTitle below\n===\n\nEnd.',
  lists: 'First:\n\n- one\n\n- two\n\n  more about two\n\n- three\n\n1. a\n\n2. b\n\nThen words.\n\n3. c',
  table: 'Before.\n\n| Nursery | Order |\n| --- | --- |\n| Oakfield | 120 |\n\nAfter.',
  code: 'See:\n\n```js\nconst a = 1\n\nconst b = 2\n```\n\nAfter.\n\n~~~\n```\n\nstill code\n~~~\n\nEnd.\n\n````\n```\n\ninside\n````',
  open: 'Coming:\n\n```chart\n{ "a": 1,\n\n"b"',
  quote: '> One\n\n> Two\n\nThree\n\n    indented code\n\n    and more\n\nFour',
  links: 'A [link][one].\n\nMore.\n\n[one]: https://example.com',
  footnotes: 'A note.[^1]\n\nMore.\n\n[^1]: Here.\n\n    And here.',
  rule: 'Above\n\n---\n\nBelow\n\n***\n\nEnd', empty: '', gaps: '\n\nStarts late.\n\n'
}
test('an answer read in pieces looks exactly like one read whole, however much of it has arrived', () => {
  for (const [name, t] of Object.entries(SAMPLES)) for (let n = 0; n <= t.length; n++) { const now = t.slice(0, n), all = pieces(now); expect(all.join(''), name).toBe(now); expect(all.map(html).join(''), `${name} at ${n}`).toBe(html(now)) }
})
test('only the end of a long answer is read again as it grows', () => {
  const long = Array.from({ length: 80 }, (_, i) => `Paragraph ${i} of the answer.`).join('\n\n'), was = pieces(long), now = pieces(`${long} And a few more words`)
  expect(was).toHaveLength(80); expect(now.slice(0, -1)).toEqual(was.slice(0, -1))
})
