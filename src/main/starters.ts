import type { Path } from '../shared/path'

/** One first file for a new company, about the thing its people need most. Everything empty says so, and nothing is assumed. The names, ids and dates are the template's own, which the setup script swaps for the company's. */
const page = (id: string, title: string, summary: string, tags: string, body: string) => `---
id: tca-${id}
title: "${title}"
owner: Avery Stone
status: draft
last_updated: 2026-12-21
tags: [${tags}]
primary_domain: operations
confidentiality: internal
pii: false
summary: "${summary}"
---

# ${title}

${body}
`
const EMPTY = 'Not found yet'
const table = (rows: string[]) => `| What to gather | Where it is now | Who knows it | Checked |\n| --- | --- | --- | --- |\n${rows.map((r) => `| ${r} | ${EMPTY} | ${EMPTY} | No |`).join('\n')}`
const HANDOVER = page('handover-checklist', 'Handover checklist', 'What to gather from the previous owner, and what is still missing.', 'handover, checklist', `What to gather while the previous owner can still answer questions. Fill in a row when you find something, and change "No" to the date you checked it.

Not every row applies to every business. An accountant and a lawyer can say which taxes, filings, licenses and contracts apply here.

Never write a password in this file. Note where it is kept and who has it. Personal details about customers and employees belong in \`restricted/\`.

## Customers and work

${table(['Customer list, with how to reach each one', 'Work under way, and what was promised', 'Service contracts and when they renew', 'Prices, discounts and special arrangements', 'Warranties and complaints still open'])}

## Money

${table(['Bank accounts and who can sign', 'Unpaid invoices, both ways', 'Loans, leases and other debts', 'Bookkeeping records and the system they are in', 'Bills that repeat, and how each is paid'])}

## Taxes, registration and insurance

${table(['Business registration and its number', 'Past tax returns and who prepared them', 'Tax dates that are coming up', 'Licenses and permits, with their end dates', 'Insurance policies, with their end dates'])}

## People and payroll

${table(['Everyone who works here, and what each one does', 'How and when people are paid', 'Agreements, time off owed and benefits', 'What only one person knows how to do'])}

## Suppliers, equipment and premises

${table(['Suppliers, terms and account contacts', 'Equipment and vehicles, with service records', 'The lease or deed', 'Keys, alarms and where they are'])}

## Accounts and systems

${table(['Email, calendar and phone numbers', 'Website, domain and online listings', 'Software the business pays for', 'Where passwords are kept, and who has them'])}

## Questions for the previous owner

- Which three customers would you call first?
- What goes wrong every year, and when?
- What have you promised that is not written down?
- What would you have fixed next?`)
const HOURS = page('working-across-time-zones', 'Working across time zones', 'Who works when, and how work changes hands without a meeting.', 'handoffs, teamwork', `How work keeps moving when people are not awake at the same time.

## Who works when

Add one row for each person.

| Who | Looks after | Usual hours | Time zone |
| --- | --- | --- | --- |
| Not filled in yet | Not filled in yet | Not filled in yet | Not filled in yet |

## What a handoff says

A handoff is written so that the next person can start without asking anything.

1. Where it stands, in one or two sentences.
2. The next step, and who has it.
3. When it is needed, with the time zone.
4. What has been decided, and what is still open.
5. Links to the files it depends on.

## When something is stuck

Not decided yet. Agree on how long to wait for an answer, and who decides when someone cannot be reached.

## When a meeting is worth it

Not decided yet. A good starting point is to meet only for what a written note could not settle.`)

export function starterFile(p?: Path): { path: string; text: string } | null {
  return p?.kind === 'owner' ? { path: 'operations/handover-checklist.md', text: HANDOVER } : p?.kind === 'team' ? { path: 'operations/working-across-time-zones.md', text: HOURS } : null
}
