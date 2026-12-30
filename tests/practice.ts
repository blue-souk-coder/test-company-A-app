import { _electron, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { FERNHILL, hub } from './hub'
import { fakeClaude, makeWorld } from './world'

const say = (...lines: string[]) => console.log(`\n${lines.join('\n')}`), PORT = Number(process.env.TCA_TEST_PORT ?? 47898) + 95
/**
 * Setting up a made-up organization and joining it, by hand, on one computer. GitHub and Claude are stand-ins, so nothing is created, sent or paid for,
 * and all of it is gone afterwards. The windows come one after another: the administrator, somebody who was invited, and somebody who was not.
 */
export async function practice(drive?: (who: string, page: Page) => Promise<void>) {
  const w = makeWorld({ shared: false }); w.instead({})
  const g = await hub(w.dir, { accounts: structuredClone(FERNHILL.accounts), orgs: {} }), claude = await fakeClaude(() => [{ type: 'text', text: 'This is a practice run, so this is all I can say. With a real Claude key I would answer from your files.' }])
  // GitHub has no organization at first. It appears a little after the app begins to look for one
  const looks = () => g.log.filter((l) => l === 'nadia-osei GET user/memberships/orgs').length, t = setInterval(() => { if (!g.orgs.fernhill && looks() >= 5) g.orgs.fernhill = { people: { 'nadia-osei': 'admin' } } }, 1000)
  const open = async (who: string) => {
    const data = join(w.dir, `data-${who}`), home = join(w.dir, `home-${who}`), first = !mkdirSync(data, { recursive: true }) ? false : true; mkdirSync(home, { recursive: true }); if (first) writeFileSync(join(data, 'settings.json'), JSON.stringify({ introSeen: true }))
    const began = Date.now(), app = await _electron.launch({ args: ['.', '--use-mock-keychain'], env: { ...process.env, TCA_BY_HAND: '1', TCA_TEST_DATA: data, TCA_TEST_HOME: home, TCA_WHO: who, TCA_TEST_CLAUDE: claude.url, TCA_TEST_GITHUB: g.url, TCA_TEST_PORT: String(PORT) } as Record<string, string> })
    const gone = new Promise<void>((ok) => app.once('close', () => ok())), page = await app.firstWindow(); let joined = 0
    const watch = setInterval(() => void page.locator('.shell').isVisible().then((v) => { if (v) joined ||= Date.now() }, () => {}), 1000); page.once('close', () => void app.close().catch(() => {}))
    if (drive) { await drive(who, page); await app.close() }
    await gone; clearInterval(watch); return joined ? Math.round((joined - began) / 1000) : 0
  }
  try {
    say('A practice run. Nothing here is real, and nothing leaves this computer.', 'Buttons that open a web page do nothing. Any key of 20 letters or more works, for example: a-practice-key-for-today', 'Press Control and C here to stop.')
    say('Window 1. You are Nadia Osei, the administrator.', 'Choose \u201cI\u2019m the administrator for an organization\u201d.', 'When you press Create one, the GitHub organization appears by itself after about 15 seconds.', 'When it asks who is joining, choose \u201cPaste a list of people\u201d and paste this:', '', 'Theo Lind, Operations manager, @theo-lind', 'Priya Raman, Marketing lead, @priya-raman, administrator', 'Jonah Vale, Sales, @jonah-vale', 'Mara Quinn, Bookkeeper, @mara-quinn', '', 'At the end, press \u201cCopy only the ID\u201d, open the Knowledge Base, look at Settings, Organization, then close the window.')
    const ready = () => g.titles().includes('general')
    for (await open('nadia-osei'); !ready(); await open('nadia-osei')) say('You closed it before Launch had finished. It opens again where you were.')
    say('Window 2. You are Theo Lind, on another computer. Choose \u201cI\u2019m a member of an organization\u201d, then paste the ID.'); const took = await open('theo-lind'); if (took) say(`Theo was in after ${Math.floor(took / 60)} min ${took % 60} s. The goal is under five minutes.`)
    say('Window 3. You are Sol Reyes, who was never invited. Choose the same, and paste the same ID.'); await open('sol-reyes'); say('That was all of it. Everything made here has been cleared away.')
  } finally { clearInterval(t); claude.close(); g.close(); w.done() }
}
