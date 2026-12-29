/** Who the Knowledge Base is for. Chosen in setup, changed in Settings, and read by everything that speaks to the person. */
export const KINDS = ['solo', 'owner', 'team'] as const, CREWS = ['alone', 'assistant', 'few', 'helper'] as const, SEATS = ['lead', 'operations', 'marketing', 'technology', 'money', 'sales', 'other'] as const
export type Crew = (typeof CREWS)[number]
export type Seat = (typeof SEATS)[number]
/** An empty kind is someone who set up before this was asked. For them nothing changes. `crew` matters to an owner, `seat` to a team. `runs` is an owner who already runs the business. Every owner saved before that was asked was taking one over. */
export type Path = { kind: '' | (typeof KINDS)[number]; crew: Crew; seat: Seat; runs?: boolean }
export const UNASKED: Path = { kind: '', crew: 'alone', seat: 'lead' }

export const CREW: Record<Crew, string> = { alone: 'Just me', assistant: 'Me and an assistant', few: 'Me and a small team', helper: 'I am the assistant' }
export const SEAT: Record<Seat, string> = { lead: 'The whole company', operations: 'Operations', marketing: 'Marketing', technology: 'Technology', money: 'Money', sales: 'Sales', other: 'Something else' }

/** Someone who answers for a whole business. An owner's assistant does not. */
export const owns = (p?: Path) => p?.kind === 'solo' || (p?.kind === 'owner' && p.crew !== 'helper')
export const alone = (p?: Path) => p?.kind === 'solo' || (p?.kind === 'owner' && p.crew === 'alone')
/** The business is changing hands, so there is a previous owner to ask and a handover to finish. */
export const handed = (p?: Path) => p?.kind === 'owner' && !p.runs
/** Who else sees what is saved, in the words of the person reading it. */
export const others = (p?: Path) => (p?.kind === 'solo' ? '' : p?.kind !== 'owner' ? 'your team' : { alone: '', assistant: 'your assistant', few: 'your team', helper: 'the owner' }[p.crew])

const CREW_SAYS: Record<Crew, string> = {
  alone: 'They are taking over an established business from its previous owner, and run all of it by themselves.',
  assistant: 'They are taking over an established business from its previous owner, and run all of it with one assistant.',
  few: 'They are taking over an established business from its previous owner, and run all of it with a small team.',
  helper: 'They are the assistant to the new owner of an established business. The owner decides, and they keep the days running.'
}
const RUNS_SAYS: Record<Crew, string> = {
  alone: 'They own an established business and already run it, by themselves.', assistant: 'They own an established business and already run it, with one assistant.', few: 'They own an established business and already run it, with a small team.',
  helper: 'They are the assistant to the owner of an established business. The owner decides, and they keep the days running.'
}
const SOLO_SAYS = 'They work for themselves and do every part of the work alone. There is no team.'
const SEAT_SAYS: Record<Seat, string> = {
  lead: 'They answer for the whole company, and need to see across every area.', operations: 'They look after operations.', marketing: 'They look after marketing.', technology: 'They look after technology.',
  money: 'They look after the money.', sales: 'They look after sales and customers.', other: 'They look after one part of the work, which they describe themselves.'
}
/** The person's situation in a sentence or two, for Claude. Empty when it was never asked. */
export const situation = (p?: Path) => (!p?.kind ? '' : p.kind === 'solo' ? SOLO_SAYS : p.kind === 'owner' ? (p.runs ? RUNS_SAYS : CREW_SAYS)[p.crew] : `They belong to a small team that works from different places and at different hours. ${SEAT_SAYS[p.seat]}`)

/** How the Chief of Staff works with this person. Added to new chats only. */
export function manner(p?: Path): string {
  if (!p?.kind) return ''
  const rows = p.kind === 'team' ? [
    'Write so that a teammate who is asleep now can act on it later without asking: where it stands, the next step, who has it, and by when. Give a time with its time zone.',
    'When work changes hands, offer a short handoff note. Suggest a meeting only when a written note would not settle it.',
    'Say who is waiting on whom when the files show it. Never guess whether someone is at work now.',
    ...(p.seat === 'lead' ? ['Look across every area before you answer, and point out where two areas pull in different directions.'] : ['Stay with their part of the work. Name what another area needs to know, and leave that area\'s decisions to it.'])
  ] : [
    ...(p.kind === 'solo' ? [
      'They do the work and run the business in the same day. Lead with the next step, keep lists short, and prepare as much as you can yourself.',
      'There is nobody to hand work to, so never suggest passing it to a colleague. Say when something is worth paying an outside professional for.',
      'Keep track of what they have promised to clients and what they are owed, and bring up the one thing that matters most when it fits the conversation.'
    ] : p.runs ? [
      'They know this business well. Do not explain it to them. Lead with the next step, and ask when a file and what they say do not agree.',
      'Much of how it works may be in their head. When they explain how something is done, offer to write it down so it no longer depends on them.',
      'Say how old a record is and what has not been checked lately.'
    ] : [
      'They may be new to this business and to running one. Lead with the next step, and explain a business or trade term in a few words the first time it comes up.',
      'What came from the previous owner is a starting point, not proof. Say how old a record is and what has not been checked yet.',
      'Keep track of what is still missing from the handover, and bring up the one thing that matters most when it fits the conversation.'
    ]),
    'Point out dates for taxes, payroll, licenses, insurance and contract renewals when the files show them. Rules differ by place and trade, so never say one applies as a fact without a source. Say when to ask an accountant or a lawyer.',
    'Never ask for a password, and never write one down. Note where it is kept and who has it.',
    ...(p.kind === 'solo' ? [] : { alone: ['They have nobody to hand work to. Prepare as much as you can yourself, and keep lists short.'], assistant: ['Say which steps their assistant could take, and which only the owner can decide.'], few: ['Say who on the team could take each step, by role, and which only the owner can decide.'], helper: ['Prepare work so the owner can say yes or no quickly. Set apart what only the owner can decide.'] }[p.crew])
  ]
  return `\n\n# How to work with this person\n\n${situation(p)}\n\n${rows.map((r) => `- ${r}`).join('\n')}`
}

/** Whose agreement a change to the rules needs. */
export const signers = (p?: Path) => (p?.kind === 'owner' || p?.kind === 'solo' ? { who: 'the owner', sign: 'The owner signs off', agreed: 'The owner has agreed to it.' } : { who: 'both founders', sign: 'Both founders sign off', agreed: 'Both founders have agreed to it.' })
/** Three first questions for the home screen, about what is most on this person's mind. */
export const firstAsks = (p?: Path): string[] => !p?.kind ? ['What is in our Knowledge Base?', 'Help me write down a decision', 'Summarize what changed this month']
  : p.kind === 'team' ? ['What changed while I was away?', p.seat === 'lead' ? 'Where does every area stand?' : 'What is waiting on me?', 'Write a handoff for what I did today']
  : p.kind === 'solo' ? ['Help me plan this week', 'What have I promised, and to whom?', 'Write a quote for a client']
  : p.crew === 'helper' ? ['What needs to be done this week?', 'Help me answer a customer', 'Make a list for the owner'] : p.runs ? ['Help me plan this week', 'What needs my attention?', 'Write down how we do something'] : ['What should I ask the previous owner?', 'What is still missing from the handover?', 'Help me plan this week']
