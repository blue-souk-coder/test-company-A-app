/** The symbols a team chat can wear: what each is called, and the words in a chat's name that call for it. Everyday words that say little on their own come last. */
const ALL = {
  hash: ['Hash', 'general all everyone'], money: ['Dollar sign', 'finance finances financial money budget budgets cash funding fundraising payroll revenue expense expenses accounting treasury'],
  invoice: ['Receipt', 'invoice invoices receipt receipts bill bills billing tax taxes'], card: ['Card', 'payment payments card cards subscription subscriptions'], bank: ['Bank', 'bank banking loan loans grant grants government investor investors investment'],
  growth: ['Rising line', 'sales growth pipeline leads forecast'], chart: ['Chart', 'analytics metrics data report reports reporting numbers kpi kpis'], deal: ['Handshake', 'partner partners partnership partnerships deal deals client clients account accounts vendor vendors'],
  cart: ['Cart', 'shop store orders order ecommerce checkout purchasing'], bag: ['Shopping bag', 'retail merch merchandise wholesale'], tag: ['Tag', 'pricing price prices discount discounts promo promotions'], gift: ['Gift', 'gift gifts gifting birthday birthdays holiday holidays christmas'],
  megaphone: ['Megaphone', 'marketing announcement announcements ads advertising campaign campaigns news press pr social'], mail: ['Envelope', 'email emails mail newsletter newsletters inbox'], phone: ['Phone', 'phone call calls'], support: ['Headset', 'support customer customers service helpdesk'],
  chat: ['Speech bubble', 'chat chats talk discussion feedback'], coffee: ['Coffee', 'random coffee watercooler lounge offtopic break'], people: ['People', 'hr staff culture team teams people'], hire: ['New person', 'hiring recruiting recruitment onboarding candidates interviews jobs'],
  health: ['Heartbeat', 'health wellness benefits medical fitness'], heart: ['Heart', 'love community nonprofit donations charity volunteers wedding'], calendar: ['Calendar', 'event events calendar schedule scheduling conference'], clock: ['Clock', 'deadline deadlines standup daily shifts hours'],
  tasks: ['Checklist', 'task tasks todo todos project projects checklist'], map: ['Map', 'roadmap plan plans planning strategy map'], target: ['Target', 'goal goals okr okrs target targets priorities'], flag: ['Flag', 'milestone milestones flag'],
  crown: ['Crown', 'founders founder executive executives exec leadership board directors vip'], idea: ['Light bulb', 'idea ideas brainstorm brainstorming innovation inspiration'], rocket: ['Rocket', 'launch launches release releases startup'], star: ['Star', 'wins win review reviews favorites praise kudos'],
  sparkles: ['Sparkles', 'ai magic claude'], bot: ['Robot', 'bot bots agent agents automation automations robotics'], code: ['Code', 'engineering dev development developers code coding software tech technical website web app'], bug: ['Bug', 'bug bugs qa testing issues'], database: ['Database', 'database infrastructure devops server servers hosting'],
  shield: ['Shield', 'security privacy compliance safety insurance risk'], key: ['Key', 'key keys access passwords private confidential'], palette: ['Palette', 'design brand branding creative art graphics'], pen: ['Pen', 'writing content blog copy copywriting editorial'], camera: ['Camera', 'photo photos photography camera'], video: ['Video', 'video videos film youtube meeting meetings podcast'],
  book: ['Open book', 'docs documentation knowledge wiki reading library'], school: ['Graduation cap', 'training education learning school course courses'], file: ['Document', 'document documents notes files paperwork proposals'], legal: ['Scales', 'legal law contract contracts lawyers'],
  box: ['Box', 'product products inventory stock packaging samples'], truck: ['Truck', 'shipping logistics delivery deliveries freight'], factory: ['Factory', 'manufacturing production supplier suppliers sourcing factory'], wrench: ['Wrench', 'maintenance repair repairs tools'], gear: ['Gear', 'operations ops admin systems process'],
  home: ['House', 'home house property properties facilities'], building: ['Building', 'office hq building company realestate'], globe: ['Globe', 'international global export world language'], plane: ['Plane', 'travel trip trips flights'], food: ['Fork and knife', 'food lunch dinner kitchen restaurant catering menu'],
  puzzle: ['Puzzle piece', 'integrations integration plugins puzzle'], alert: ['Warning', 'urgent incident incidents emergency alerts alert'], science: ['Flask', 'research lab experiments science rnd']
} as const satisfies Record<string, readonly [string, string]>
export type SignName = keyof typeof ALL
export const SIGNS = Object.keys(ALL) as [SignName, ...SignName[]]
export const signTitle = (s: SignName) => ALL[s][0]
const LAST = ['team', 'teams', 'people', 'general', 'all', 'everyone', 'chat', 'chats', 'company', 'app', 'daily', 'project', 'projects']
/** The symbol a name plainly calls for, or null when it takes some thought. */
export function signFor(name: string): SignName | null {
  const words = name.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean), find = (w: string) => SIGNS.find((s) => ALL[s][1].split(' ').includes(w)) ?? null
  for (const w of [...words.filter((x) => !LAST.includes(x)), ...words.filter((x) => LAST.includes(x))]) { const s = find(w); if (s) return s }
  return null
}
