import { _electron, expect, test, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { CHIEF } from '../src/shared/chief'
import { ORG_FILE } from '../src/shared/org'
import { FERNHILL, hub } from './hub'
import { fakeClaude, git, makeWorld } from './world'
import type { OrgDraft } from '../src/shared/org'

const SHOTS = resolve(process.env.SHOTS ?? 'test-results/shots'); mkdirSync(SHOTS, { recursive: true })
const PORT = Number(process.env.TCA_TEST_PORT ?? 47898) + 60
type World = { w: ReturnType<typeof makeWorld>; g: Awaited<ReturnType<typeof hub>>; claude: Awaited<ReturnType<typeof fakeClaude>> }
/** One person's own clean computer: their own files, their own app, their own GitHub account. */
async function computer({ w, g, claude }: World, login: string, port: number, opened: boolean | 'seen' = false) {
  const data = join(w.dir, `data-${login}`), home = join(w.dir, `home-${login}`); mkdirSync(data, { recursive: true }); mkdirSync(home, { recursive: true }); if (opened === 'seen') writeFileSync(join(data, 'settings.json'), JSON.stringify({ introSeen: true })) // the opening is walked through elsewhere
  const app = await _electron.launch({ args: ['.', '--use-mock-keychain'], env: { ...process.env, TCA_TEST_DATA: data, TCA_TEST_HOME: home, TCA_WHO: login, TCA_TEST_CLAUDE: claude.url, TCA_TEST_GITHUB: g.url, TCA_TEST_PORT: String(PORT + port) } as Record<string, string> }), page = await app.firstWindow(), errors: string[] = []; page.setDefaultTimeout(10_000)
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.text()} ${m.location().url}`) })
  let n = 0; const shot = async (name: string, wait = 800) => { await page.waitForTimeout(wait); await page.screenshot({ path: join(SHOTS, `org-${login.split('-')[0]}-${String(++n).padStart(2, '0')}-${name}.png`) }) }
  if (!opened) {
    await expect(page.locator('.intro:not(.unseen)')).toBeAttached({ timeout: 20_000 }); await page.getByRole('button', { name: 'Open', exact: true }).click(); await page.getByRole('button', { name: 'Continue' }).click({ timeout: 25_000 })
    const started = page.getByRole('button', { name: 'Get started' }); while (!await started.isVisible()) { await page.getByRole('button', { name: 'Next' }).click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(150) } await started.click()
  }
  return { app, page, errors, shot, press: (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' }).click() }
}
const head = (page: Page, name: string | RegExp) => expect(page.getByRole('heading', { name })).toBeVisible({ timeout: 30_000 })
const step = async (what: string, job: () => Promise<void>) => test.step(what, job)

test.describe.configure({ mode: 'parallel' })
async function made(orgs: Parameters<typeof hub>[1]['orgs']): Promise<World & { done: () => void }> { const w = makeWorld({ shared: false }); w.instead({}); const g = await hub(w.dir, { accounts: structuredClone(FERNHILL.accounts), orgs }), claude = await fakeClaude(() => [{ type: 'text', text: 'Hello.' }]); return { w, g, claude, done: () => { claude.close(); g.close(); w.done() } } }
/** The same organization, set up without the screens, for a test that begins after that. */
async function ready(at: World): Promise<string> {
  const c = await computer(at, 'nadia-osei', 7, true), call = <T,>(m: string, p?: unknown) => c.page.evaluate(([k, x]) => (window as unknown as { bridge: { call: (m: unknown, p: unknown) => Promise<{ value?: unknown; error?: string }> } }).bridge.call(k, x), [m, p]).then((r) => { if (r.error) throw new Error(r.error); return r.value as T })
  const person = (login: string, name: string, title: string, area: 'operations' | 'marketing' | 'sales' | 'money') => ({ login, name, title, area, admin: false }), [money, all] = await call<[never, never]>('orgSuggest', { areas: ['operations'] })
  await call('orgSave', { name: 'Fernhill Supply', about: 'We sell garden tools to small nurseries.', home: { how: 'fresh', owner: 'fernhill', repoName: 'fernhill-supply-knowledge-base', repo: '' }, you: { name: 'Nadia Osei', title: 'Owner', area: 'lead' }, claude: 'company', google: 'later', connections: ['gmail', 'calendar', 'drive', 'notion'], workspaces: [money, all], people: [person('theo-lind', 'Theo Lind', 'Operations manager', 'operations'), person('priya-raman', 'Priya Raman', 'Marketing lead', 'marketing'), person('jonah-vale', 'Jonah Vale', 'Sales', 'sales'), person('mara-quinn', 'Mara Quinn', 'Bookkeeper', 'money')] } satisfies Partial<OrgDraft>)
  const { id } = await call<{ id: string }>('orgLaunch'); await call('orgFinish'); await call('update', { setupDone: true, introSeen: true, tourSeen: true }); await c.app.close(); return id
}

test('an administrator with nothing sets up a whole organization', async () => {
  const world = await made({}), { w, g } = world
  try {
    let id = ''
    const nadia = await computer(world, 'nadia-osei', 0), p = nadia.page
    try {
      await step('the administrator starts with nothing', async () => {
        await nadia.press('I don\u2019t have one'); await nadia.press(/^I\u2019m setting it up for my organization/); await nadia.press('The whole company'); await nadia.press('Continue')
        await head(p, 'Set up once, for everyone'); await nadia.shot('checklist'); await nadia.press('Begin')
        await head(p, 'About your organization'); await p.getByLabel('Name of the organization').fill('Fernhill Supply'); await p.getByLabel('What the organization does').fill('We sell garden tools to small nurseries.'); await p.getByLabel('How the team works').fill('Two shifts, with one meeting on Mondays.'); await nadia.shot('about'); await nadia.press('Continue')
        await head(p, 'A little about you'); await p.getByLabel('Your name').fill('Nadia Osei'); await p.getByLabel('Your title').fill('Owner'); await nadia.shot('you'); await nadia.press('Continue')
      })
      await step('makes the GitHub organization, and the app notices', async () => {
        await head(p, 'First, a GitHub organization'); await nadia.shot('why'); await nadia.press('Someone else should do this'); await head(p, 'Ask someone else to make it'); await nadia.shot('someone-else'); await nadia.press('Go back')
        await nadia.press('Create one'); await head(p, 'Create it on GitHub'); await nadia.press('Open GitHub'); await nadia.press('I am stuck here'); await nadia.shot('create')
        g.orgs.fernhill = { people: { 'nadia-osei': 'admin' } }; await head(p, 'Where should it live?'); await expect(p.getByRole('button', { name: /github.com\/fernhill/ })).toHaveAttribute('aria-pressed', 'true'); await expect(p.getByText('One protection is missing on the free plan')).toBeVisible(); await nadia.shot('home'); await nadia.press('Continue')
      })
      await step('chooses the Claude policy, and adds a key', async () => {
        await head(p, 'Which Claude key will people use?'); await nadia.shot('claude'); await nadia.press('Continue'); await head(p, 'Your own key'); await nadia.shot('key')
        await p.locator('input[type=password]').fill('a-made-up-company-stand-in-key'); await nadia.press('Check and store it')
      })
      await step('looks through Google, and leaves it for later', async () => {
        await head(p, 'Do you use Google Workspace?'); await nadia.shot('google'); await nadia.press(/^Yes, set it up now/)
        if (await p.getByRole('heading', { name: 'Let Google know this app' }).isVisible().catch(() => false)) for (const [i, h] of ['Let Google know this app', 'Turn on what people will read', 'Say who it is for', 'Make the sign-in'].entries()) { await head(p, h); await nadia.shot(`google-${i + 1}`); await nadia.press('I have done this') }
        await nadia.shot('google-file'); await nadia.press('Finish later')
      })
      await step('chooses apps, people and workspaces', async () => {
        await head(p, 'What should be ready for them?'); await p.getByRole('button', { name: /^Notion/ }).click(); await nadia.shot('apps'); await nadia.press('Continue')
        await head(p, 'Who is joining?'); await p.getByLabel('Name', { exact: true }).fill('Theo Lind'); await p.getByLabel('Title').fill('Operations manager'); await p.getByLabel('GitHub username').fill('theo-lnd'); await nadia.press('Look them up'); await expect(p.getByText('GitHub knows nobody by that username')).toBeVisible(); await nadia.shot('person-wrong')
        await p.getByLabel('GitHub username').fill('theo-lind'); await nadia.press('Look them up'); await expect(p.getByText('Is this the right person?')).toBeVisible(); await nadia.shot('person'); await nadia.press('Yes, that is them')
        await nadia.press('Paste a list of people'); await p.getByLabel('One person on each line').fill('Priya Raman, Marketing lead, @priya-raman, administrator\nJonah Vale, Sales, @jonah-vale\nMara Quinn\tBookkeeper\t@mara-quinn'); await nadia.press('Add 3 people'); await expect(p.getByText('Confirmed on GitHub as mara-quinn')).toBeVisible({ timeout: 15_000 }); await nadia.shot('people'); await nadia.press('Continue')
        await head(p, 'A good place to start'); await expect(p.locator('.setup-card .set')).toHaveCount(6); await nadia.shot('workspaces'); await nadia.press('Continue')
      })
      await step('looks everything over', async () => { await head(p, 'Ready to launch'); await nadia.shot('review'); expect(g.log.filter((l) => !/ GET /.test(l)), 'nothing was made or sent before Launch').toEqual([]) })
      await step('launches', async () => {
        await nadia.press('Launch'); await expect(p.getByText('Six specialists set out')).toBeVisible({ timeout: 10_000 }); await expect(p.getByRole('button', { name: 'See your Organization ID' })).toBeVisible({ timeout: 90_000 }); await nadia.shot('launched'); await nadia.press('See your Organization ID')
        await head(p, 'Fernhill Supply is ready'); id = (await p.getByLabel('Organization ID').textContent())!; expect(id).toBe('FERNHILL-14SC-0PJ6'); await nadia.shot('ready'); await nadia.press(/^Open Fernhill Supply/); await expect(p.getByRole('navigation', { name: 'workspaces' })).toBeVisible({ timeout: 25_000 })
      })
      expect(g.repo('fernhill/fernhill-supply-knowledge-base')!.asked.map((i) => [i.to, i.level])).toEqual([['theo-lind', 'push'], ['priya-raman', 'admin'], ['jonah-vale', 'push'], ['mara-quinn', 'push']]); expect(git(w.origin, 'show', `main:${ORG_FILE}`)).not.toContain('a-made-up-company-stand-in-key'); expect(nadia.errors).toEqual([])
    } finally { await nadia.app.close() }

  } finally { world.done() }
})

test('four people join by the ID, and nobody else gets in', async () => {
  const world = await made(structuredClone(FERNHILL.orgs)), { g } = world
  try {
    const id = await ready(world)
    // Four people, each at a clean computer, all at once. What they are asked for is only what nobody else could answer.
    const took: Record<string, number> = {}
    await Promise.all(([['theo-lind', 'Theo Lind', 'Operations manager'], ['priya-raman', 'Priya Raman', 'Marketing lead'], ['jonah-vale', 'Jonah Vale', 'Sales'], ['mara-quinn', 'Mara Quinn', 'Bookkeeper']] as const).map(async ([login, name], i) => {
      const began = Date.now(), c = await computer(world, login, i + 1), q = c.page
      try {
        await q.getByLabel('Organization ID').fill(id); await c.press('Continue'); await head(q, 'Nadia Osei invited you'); await expect(q.getByText(`You are signed in to GitHub as ${login}.`)).toBeVisible(); if (!i) await c.shot('invited'); await c.press('Accept both')
        await head(q, 'Already done for you'); await expect(q.getByText('Nadia Osei set up Fernhill Supply.')).toBeVisible(); await expect(q.getByText('You are in it.')).toBeVisible(); if (!i) await c.shot('done-for-you', 1400); await c.press('Continue')
        await head(q, 'A little about you'); await expect(q.getByLabel('Your name')).toHaveValue(name); if (!i) await c.shot('you'); await c.press('Continue')
        await head(q, 'Your Claude key'); await expect(q.getByText('Nadia Osei gives you yours')).toBeVisible(); if (!i) await c.shot('key'); await q.locator('input[type=password]').fill('a-made-up-company-stand-in-key'); await c.press('Check and store it')
        await head(q, 'Sign in to your apps'); if (!i) await c.shot('apps'); await c.press(/^Continue/)
        await head(q, 'Start with a question'); if (!i) await c.shot('slide'); await c.press('Skip this'); await expect(q.getByRole('navigation', { name: 'workspaces' })).toBeVisible({ timeout: 25_000 }); took[login] = Date.now() - began; if (!i) await c.shot('inside', 2500)
        expect(c.errors).toEqual([])
      } finally { await c.app.close() }
    }))
    console.log('seconds to join, clicks made by a machine:', JSON.stringify(Object.fromEntries(Object.entries(took).map(([k, v]) => [k, Math.round(v / 1000)])))); for (const t of Object.values(took)) expect(t).toBeLessThan(5 * 60_000)

    await step('someone who was not invited learns nothing, and moves on once invited', async () => {
      const sol = await computer(world, 'sol-reyes', 6), q = sol.page
      try {
        // One letter wrong is caught as it is typed, before anybody is asked
        await q.getByLabel('Organization ID').fill(id.replace(/6$/, '7')); await sol.press('Continue'); await expect(q.getByText('That ID is not quite right')).toBeVisible()
        await q.getByLabel('Organization ID').fill(id); await sol.press('Continue'); await head(q, 'Ask your administrator'); await expect(q.getByText('There is no invitation for sol\u2011reyes yet, or this ID is wrong.')).toBeVisible(); await expect(q.locator('body')).not.toContainText(/Fernhill Supply|Nadia/); await sol.shot('not-invited')
        g.invite('sol-reyes', 'nadia-osei'); await head(q, 'Nadia Osei invited you'); expect(sol.errors.filter((e) => !/404/.test(e))).toEqual([])
      } finally { await sol.app.close() }
    })

  } finally { world.done() }
})

test('the administrator looks after it on the Organization page', async () => {
  const world = await made(structuredClone(FERNHILL.orgs)), { g } = world
  try {
    await ready(world); for (const who of ['theo-lind', 'jonah-vale']) g.enter(who)
    await step('the page', async () => {
      const again = await computer(world, 'nadia-osei', 7, true), q = again.page
      try {
        await expect(q.getByRole('navigation', { name: 'workspaces' })).toBeVisible({ timeout: 25_000 })
        await q.keyboard.press('Meta+,'); await q.getByRole('tab', { name: 'Organization' }).click(); await expect(q.getByText('Joined').first()).toBeVisible({ timeout: 15_000 }); await again.shot('org-page'); await q.locator('.settings .part').evaluate((e) => e.scrollTo(0, e.scrollHeight)); await again.shot('org-page-end'); await asks(again)('update', { theme: 'light' }); await again.shot('org-page-light'); await asks(again)('update', { theme: 'dark' })
        await q.getByRole('button', { name: 'Remove Jonah Vale' }).click(); await expect(q.getByText('It cannot take back files they already copied')).toBeVisible(); await again.shot('remove'); await q.getByRole('button', { name: 'Remove from GitHub too' }).click()
        await expect(q.getByText('Review this commit')).toBeVisible(); await expect(q.getByRole('button', { name: 'Approve and commit' })).toBeEnabled(); await again.shot('remove-review'); expect(g.repo('fernhill/fernhill-supply-knowledge-base')!.people['jonah-vale']).toBeUndefined(); expect(again.errors).toEqual([])
      } finally { await again.app.close() }
    })
  } finally { world.done() }
})

const asks = (c: Awaited<ReturnType<typeof computer>>) => <T,>(m: string, p?: unknown) => c.page.evaluate(([k, x]) => (window as unknown as { bridge: { call: (m: unknown, p: unknown) => Promise<{ value?: unknown; error?: string }> } }).bridge.call(k, x), [m, p]).then((r) => { if (r.error) throw new Error(`${m}: ${r.error}`); return r.value as T })

test('somebody who already uses the app turns it into an organization, with a break in the middle', async () => {
  const world = await made(structuredClone(FERNHILL.orgs)), { g } = world
  try {
    let c = await computer(world, 'nadia-osei', 8, true), q = c.page, call = asks(c)
    try {
      await call('update', { path: { kind: 'solo', crew: 'alone', seat: 'lead' }, team: 'Fernhill Supply', name: 'Nadia Osei', initials: 'no', title: 'Owner' }); await call('createCompany', { company: 'Fernhill Supply', repoName: 'fernhill-kb', founder: 'Nadia Osei', isPublic: false }); await call('setKey', { key: 'a-made-up-company-stand-in-key' })
      await call('addMine', { workspaces: [{ name: 'Spring Catalog', purpose: 'Get the catalog out.', symbol: 'rocket', stone: 'tide', members: ['everyone'], reads: ['operations/'], always: [], never: [], recurring: [], save_prompts: 'when-finished', notes: '' }] }); await call('chatSend', { id: null, workspace: null, text: 'Remember the greenhouse' }); await call('update', { setupDone: true, introSeen: true, tourSeen: true }); await q.reload(); await expect(q.getByRole('navigation', { name: 'workspaces' })).toBeVisible({ timeout: 25_000 }); await q.waitForTimeout(600)
      await q.keyboard.press('Meta+,'); await q.getByRole('tab', { name: 'You', exact: true }).click(); await expect(q.getByText('Turn this into an organization')).toBeVisible({ timeout: 15_000 }); await q.getByText('Turn this into an organization').scrollIntoViewIfNeeded(); await c.shot('turn'); await c.press('Start')
      await head(q, 'Set up once, for everyone'); await c.shot('turn-list'); await c.press('Begin'); await head(q, 'About your organization'); await expect(q.getByLabel('Name of the organization')).toHaveValue('Fernhill Supply'); await q.getByLabel('What the organization does').fill('We sell garden tools.'); await c.press('Continue')
      if (await q.getByLabel('Your title').isVisible({ timeout: 1500 }).catch(() => false)) await c.press('Continue')
      await head(q, 'Where should it move to?'); await c.press(/github.com\/fernhill/); await c.shot('turn-move'); await c.press('Continue'); await head(q, 'Which Claude key will people use?'); await q.waitForTimeout(600)
    } finally { await c.app.close() }
    // The app was closed. It opens as it always did, and the setup carries on from the same step
    c = await computer(world, 'nadia-osei', 9, true); q = c.page; call = asks(c)
    try {
      await expect(q.getByRole('navigation', { name: 'workspaces' })).toBeVisible({ timeout: 25_000 }); await q.waitForTimeout(600); await q.keyboard.press('Meta+,'); await q.getByRole('tab', { name: 'You', exact: true }).click(); await c.press('Carry on'); await head(q, 'Which Claude key will people use?'); await c.press('Continue')
      await head(q, 'Do you use Google Workspace?'); await c.press('We do not use Google'); await head(q, 'What should be ready for them?'); await c.press('Continue without apps'); await head(q, 'Who is joining?'); await c.press('Add people later'); await head(q, 'A good place to start'); await c.press('Continue')
      await head(q, 'Ready to launch'); await c.shot('turn-review'); expect(g.log.filter((l) => / (POST|PUT|PATCH|DELETE) (?!repos\/nadia-osei\/fernhill-kb-chat)/.test(l)), 'nothing moved before Launch').toEqual([]); await c.press('Launch'); await c.press('See your Organization ID').catch(async () => { await expect(q.getByRole('button', { name: 'See your Organization ID' })).toBeVisible({ timeout: 90_000 }); await c.press('See your Organization ID') })
      await head(q, 'Fernhill Supply is ready'); await c.shot('turn-ready'); await c.press(/^(Open|Back to) /); await expect(q.getByRole('navigation', { name: 'workspaces' })).toBeVisible({ timeout: 25_000 }); await c.shot('turn-inside')
      const s = await call<{ settings: { repo: string; path: { kind: string } }; workspaces: { name: string }[]; chats: { title: string }[] }>('state'); expect(s.settings).toMatchObject({ repo: 'fernhill/fernhill-kb', path: { kind: 'team' } }); expect(s.workspaces.map((x) => x.name)).toContain('Spring Catalog'); expect(s.chats).toHaveLength(1); expect(c.errors).toEqual([])
    } finally { await c.app.close() }
  } finally { world.done() }
})

test('setup that was closed halfway carries on from the same step', async () => {
  const world = await made(structuredClone(FERNHILL.orgs))
  try {
    let c = await computer(world, 'priya-raman', 10, 'seen'), q = c.page
    try { await head(q, 'Do you have an Organization ID?'); await asks(c)('orgSave', { name: 'Birch Heating', about: 'We fix boilers.', at: 'people', people: [{ login: 'theo-lind', name: 'Theo Lind', title: 'Fitter', area: 'operations', admin: false }] }) } finally { await c.app.close() }
    c = await computer(world, 'priya-raman', 11, true); q = c.page; try { await head(q, 'Who is joining?'); await expect(q.getByText('Fitter, Operations')).toBeVisible(); await c.shot('resumed') } finally { await c.app.close() }
  } finally { world.done() }
})

test('joining survives an old invitation, no internet and a closed app', async () => {
  const world = await made(structuredClone(FERNHILL.orgs)), { g } = world
  try {
    const id = await ready(world)
    // An invitation that ran out, then no internet, then a new invitation
    g.age('theo-lind'); let c = await computer(world, 'theo-lind', 12, 'seen'), q = c.page
    try {
      await q.getByLabel('Organization ID').fill(id.toLowerCase().replaceAll('-', ' ')); await c.press('Continue'); await head(q, 'Your invitation ran out'); await c.shot('expired'); await c.press('Use another GitHub account'); await head(q, 'Use another account'); await c.shot('other-account'); await c.press('Stay with theo-lind')
      g.offline(true); await head(q, 'No connection to GitHub'); await c.shot('offline'); g.offline(false); await head(q, 'Your invitation ran out'); g.invite('theo-lind', 'nadia-osei'); await head(q, 'Nadia Osei invited you'); await c.press('Accept both'); await head(q, 'Already done for you')
    } finally { await c.app.close() }
    // Closed before the end: the same place is waiting, with nothing to type again
    c = await computer(world, 'theo-lind', 13, true); q = c.page; try { await head(q, 'Already done for you') } finally { await c.app.close() }
  } finally { world.done() }
})

test('a damaged organization file, or one from a newer app, stops nobody and opens nothing', async () => {
  const world = await made(structuredClone(FERNHILL.orgs))
  try {
    const id = await ready(world)
    // An ID for a Knowledge Base whose organization file was never written, or was damaged
    git(world.w.dir, 'clone', '--quiet', world.w.origin, join(world.w.dir, 'elsewhere')); const at = join(world.w.dir, 'elsewhere'), put = (text: string) => { writeFileSync(join(at, ORG_FILE), text); git(at, 'add', '-A'); git(at, '-c', 'user.name=x', '-c', 'user.email=x@x', 'commit', '-qm', 'x'); git(at, 'push', '-q', 'origin', 'HEAD:main') }
    put('{ "format": 1, "people": "all of them", "admin": true }'); let c = await computer(world, 'mara-quinn', 14, 'seen'), q = c.page
    try { await q.getByLabel('Organization ID').fill(id); await c.press('Continue'); await c.press('Accept both'); await head(q, 'One file could not be read'); await c.shot('damaged'); await c.press('Carry on without it'); await head(q, 'A little about you') } finally { await c.app.close() }
    put('{ "format": 9 }'); c = await computer(world, 'jonah-vale', 15, 'seen'); q = c.page
    try { await q.getByLabel('Organization ID').fill(id); await c.press('Continue'); await c.press('Accept both'); await head(q, 'This app is too old'); await c.shot('too-old') } finally { await c.app.close() }
  } finally { world.done() }
})
