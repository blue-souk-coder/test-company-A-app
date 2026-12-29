import type { Block, Script } from './world'

const F = (kind: string, title: string, detail: string, more = {}) => ({ kind, title, detail, when: '2026-10-04', who: ['Dana Reed'], source: 'email from Dana Reed, 2026-10-04', link: '', document: '', sure: 'high', standing: 'current', ...more })
const FOUND = [
  [F('customer', 'Northside Studio orders every quarter', 'Northside Studio buys about 40 rugs a quarter at trade prices.'), F('customer', 'Lark Hotels asked for a second order', 'Lark Hotels wants 25 runners by March.', { standing: 'open' }), F('partner', 'Harbor Freight carries West Coast orders', 'Harbor Freight has carried them since October 4 at a fixed rate until spring.')],
  [F('decision', 'Move the West Coast to Harbor Freight', 'Decided because pickups were late three weeks in a row.'), F('rhythm', 'The team meets every Monday', 'A 30 minute meeting on orders, cash and what is stuck.'), F('commitment', 'Send Lark Hotels a sample set', 'Jordan promised it by January 9.', { standing: 'open', who: ['Jordan Vale'] })],
  [F('money', 'Shipping is the second largest cost', 'It was about 14 percent of sales in the autumn.'), F('process', 'How a damaged order is handled', 'A photo, a replacement within five days, and a note to the carrier.'), F('question', 'Whether the spring rate still holds', 'Two messages name two different rates.', { standing: 'open' })]
]
const FILES = [
  ['strategy', 'Where things stand', 'What Acme does, who it works with, and what comes next', [1, 2, 3, 6], true], ['market', 'Customers that matter', 'Northside Studio and Lark Hotels, and what each is waiting for', [1, 2, 6], true],
  ['operations', 'Working with Harbor Freight', 'Rates, pickups, and who to ask', [3, 4], true], ['operations', 'When an order arrives damaged', 'What to do, step by step, within five days', [8], false], ['finance', 'What shipping costs', 'The share of sales, and what moved it', [7], false],
  ['people', 'How the week runs', 'The Monday meeting, and what it settles', [5], false], ['decision', 'Move the West Coast to Harbor Freight', 'Why the carrier changed on October 4', [4], false]
] as const
const TEXT: Record<string, string> = {
  'Where things stand': 'Acme Goods is four people who sell handmade rugs online. Two customers account for most trade orders, and Harbor Freight carries everything on the West Coast.\n\n## Under way\n\n- Lark Hotels wants 25 runners by March. See [the customers](file:2).\n- Harbor Freight took over on October 4. See [the carrier](file:3).\n\n## Coming next\n\n- [ ] @Jordan Vale: send Lark Hotels a sample set (due 2027-01-09)\n\nSource: email from Dana Reed, 2026-10-04.\n\n## Not known yet\n\nWhether the spring rate still holds.'
}
/** A small company with a real past, told by a stand-in. `pace` lets a person, or a picture, see each part happen. */
export const pastCrew = (pace = 0): ((body: Parameters<Script>[0]) => Promise<Block[]> | null) => (body) => {
  const props = body.output_config?.format?.schema?.properties, text = JSON.stringify(body.messages), turn = body.messages.filter((m) => m.role === 'assistant').length, after = async (n: number, b: Block[]) => { await new Promise((ok) => setTimeout(ok, pace * n)); return b }, say = (x: unknown): Block[] => [{ type: 'text', text: JSON.stringify(x) }]
  if (body.tools?.some((t) => t.name === 'note_findings')) {
    if (turn >= FOUND.length * 2) return after(1, [{ type: 'tool_use', name: 'finish_reading', input: { covered: 'Everything from December 2025 to December 2026.', left_out: '' } }])
    return after(1, turn % 2 ? [{ type: 'tool_use', name: 'note_findings', input: { findings: FOUND[(turn - 1) / 2] } }] : [{ type: 'tool_use', name: 'read_service', input: { path: `user/repos?after:2026/${12 - turn}` } }])
  }
  if (props?.picture) return after(3, say({ picture: 'Your company sells handmade rugs, mostly to two trade customers. You moved the West Coast to Harbor Freight in October, and Lark Hotels is waiting for samples.', files: FILES.map(([area, title, about, findings, first]) => ({ area, title, about, findings, first, date: area === 'decision' ? '2026-10-04' : '', attendees: [], meeting_type: 'none' })), questions: ['Two messages name two different spring rates for Harbor Freight. Which one holds?', 'Who looks after Lark Hotels now?'], asks: ['What is Lark Hotels waiting for?', 'What did we agree with Harbor Freight?', 'What do I do when a rug arrives damaged?'] }))
  if (props?.issues) return after(3, say({ issues: [] }))
  if (props?.files) return after(3, say({ files: FILES.flatMap(([, title, about], i) => text.includes(`File ${i + 1}: ${title}`) ? [{ n: i + 1, summary: about, tags: ['history'], body: TEXT[title] ?? `${about}. This is what the past year shows.\n\n## What we know\n\nHarbor Freight has carried West Coast orders since October 4. Source: email from Dana Reed, 2026-10-04.` }] : []) }))
  return null
}

/** Open the menu if it is folded. A plain press would fold it away again where it starts open. */
export async function openMenu(mac: { locator(s: string): { getAttribute(n: string): Promise<string | null>; click(): Promise<void> } }) {
  const menu = mac.locator('.menu-button')
  if (await menu.getAttribute('aria-expanded') === 'false') await menu.click()
}
