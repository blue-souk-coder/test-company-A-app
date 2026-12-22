/** Services that let any app connect through their own sign-in page: nothing to register, no keys to paste. `scope` is the least each one offers for reading. Where a service has no such choice it is left out, and this app still calls only what the service marks as read-only. */
export const SIGN_IN = {
  notion: { name: 'Notion', url: 'https://mcp.notion.com/mcp', holds: 'pages, documents and databases the team writes in Notion' },
  granola: { name: 'Granola', url: 'https://mcp.granola.ai/mcp', scope: 'mcp offline_access', holds: 'meeting notes and transcripts' },
  fireflies: { name: 'Fireflies', url: 'https://api.fireflies.ai/mcp', scope: 'profile email askfred.read', holds: 'meeting transcripts and summaries' },
  linear: { name: 'Linear', url: 'https://mcp.linear.app/mcp', scope: 'read', holds: 'projects, issues and who is working on what' },
  airtable: { name: 'Airtable', url: 'https://mcp.airtable.com/mcp', scope: 'data.records:read schema.bases:read data.recordComments:read workspacesAndBases:read', holds: 'tables the company keeps, such as customers, orders or content' },
  attio: { name: 'Attio', url: 'https://mcp.attio.com/mcp', scope: 'openid offline_access mcp', holds: 'customer relationships: companies, people and deals' },
  klaviyo: { name: 'Klaviyo', url: 'https://mcp.klaviyo.com/mcp', holds: 'email campaigns, flows, audiences and their results' },
  calendly: { name: 'Calendly', url: 'https://mcp.calendly.com', scope: 'mcp:contacts:read mcp:notetaker:read mcp:scheduling:read', holds: 'booked meetings and who booked them' },
  clickup: { name: 'ClickUp', url: 'https://mcp.clickup.com/mcp', scope: 'read', holds: 'tasks, projects and documents' },
  todoist: { name: 'Todoist', url: 'https://ai.todoist.net/mcp', scope: 'data:read', holds: 'personal and shared tasks' }
} as const satisfies Record<string, { name: string; url: string; scope?: string; holds: string }>
export type SignInKind = keyof typeof SIGN_IN
export const signsIn = (k: string): k is SignInKind => Object.hasOwn(SIGN_IN, k)
/** Mercury can be joined through its own page too, and then no token is ever pasted. */
export const MERCURY = { url: 'https://mcp.mercury.com/mcp', scope: 'read offline_access' }

/** The four parts of Google, each a connection of its own. One sign-in can open several. */
export const GOOGLE = {
  gmail: { name: 'Gmail', scopes: ['gmail.readonly'], parts: ['gmail'] },
  calendar: { name: 'Google Calendar', scopes: ['calendar.readonly'], parts: ['calendar'] },
  meet: { name: 'Google Meet notes', scopes: ['drive.readonly', 'meetings.space.readonly'], parts: ['meet', 'drive'] },
  drive: { name: 'Google Drive', scopes: ['drive.readonly'], parts: ['drive'] }
} as const
export type GoogleKind = keyof typeof GOOGLE
export const GOOGLE_KINDS = Object.keys(GOOGLE) as [GoogleKind, ...GoogleKind[]]
export const isGoogle = (k: string): k is GoogleKind => Object.hasOwn(GOOGLE, k)
