import { expect, test } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { TeamState } from '../src/shared/types'
import { asks, computer, made, ready, step } from './company'
import { FERNHILL } from './hub'
import { makeWorld } from './world'

const FIVE = [['nadia-osei', 'Nadia Osei', 'Owner', 'lead'], ['theo-lind', 'Theo Lind', 'Operations manager', 'operations'], ['priya-raman', 'Priya Raman', 'Marketing lead', 'marketing'], ['jonah-vale', 'Jonah Vale', 'Sales', 'sales'], ['mara-quinn', 'Mara Quinn', 'Bookkeeper', 'money']] as const
test('five people talk, one goes offline and returns, one is removed, and a second organization sees nothing', async () => {
  test.setTimeout(240_000)
  const env = { ...process.env }, other = makeWorld({ shared: false }), birch = other.clone('birch-kb'); Object.assign(process.env, env)
  const world = await made({ ...structuredClone(FERNHILL.orgs), birch: { people: { 'sol-reyes': 'admin' } } }), { g, w } = world, open: Awaited<ReturnType<typeof computer>>[] = []
  const start = async (login: string, port: number) => { const c = await computer(world, login, port, true, 'chat'); open.push(c); return c }
  try {
    const id = await ready(world), join_ = async (login: string, i: number) => { const c = await start(login, 10 + i), call = asks(c), [, name, title, area] = FIVE[i]!; await call('joinAccept', { id }); await call('joinEnter', { id }); await call('joinDone', { name, title, area }); await call('update', { setupDone: true, introSeen: true, tourSeen: true }); return c }
    const nadia = await start('nadia-osei', 10), [theo, priya, jonah] = await Promise.all([1, 2, 3].map((i) => join_(FIVE[i]![0], i))) as [typeof nadia, typeof nadia, typeof nadia], chat = (c: typeof nadia) => c.page.getByRole('dialog', { name: 'Team chat' })
    const enter = async (c: typeof nadia) => { await expect(c.page.getByRole('navigation', { name: 'workspaces' })).toBeVisible({ timeout: 25_000 }); await c.page.getByRole('button', { name: /^Team chat/ }).click(); await expect(chat(c).getByRole('button', { name: '# general' })).toBeVisible({ timeout: 15_000 }) }
    const say = async (c: typeof nadia, words: string) => { await chat(c).getByLabel('Message your team').fill(words); await chat(c).getByRole('button', { name: 'Send message' }).click() }

    await step('General is there with a welcome, and so is everyone, whether they have joined or not', async () => {
      await Promise.all([nadia, theo, priya, jonah].map(enter)); await expect(chat(theo).getByText('Welcome to Fernhill Supply')).toBeVisible(); await theo.shot('welcome')
      await chat(theo).getByRole('button', { name: 'People' }).click(); for (const [, name] of FIVE) await expect(chat(theo).getByText(name)).toBeVisible({ timeout: 15_000 }); await expect(chat(theo).getByRole('button', { name: /Mara Quinn.*Has not joined yet/ })).toBeDisabled(); await expect(chat(theo).getByText('Has not joined yet')).toHaveCount(1, { timeout: 15_000 }); await theo.shot('people'); await chat(theo).getByRole('button', { name: 'People' }).click()
    })
    const mara = await join_('mara-quinn', 4), all = [nadia, theo, priya, jonah, mara], took: number[] = []; await enter(mara)
    await step('everyone talks in a channel, and hears everyone else', async () => {
      for (const [i, c] of all.entries()) { const words = `Good morning from ${FIVE[i]![1]}`; await say(c, words); await expect(chat(c).getByText(words)).toBeVisible(); const at = Date.now(); await Promise.all(all.filter((x) => x !== c).map(async (x) => { await expect(chat(x).getByText(words)).toBeVisible({ timeout: 10_000 }); took.push(Date.now() - at) })) }
      console.log(`from one screen to another, against a stand-in for GitHub: ${Math.round(took.reduce((a, b) => a + b, 0) / took.length)} ms on average, ${Math.max(...took)} ms at most`); await priya.shot('channel')
      const line = chat(nadia).locator('.msg', { hasText: 'Good morning from Mara' }); await line.hover(); await line.getByRole('button', { name: 'heart' }).first().click(); await expect(chat(mara).locator('.msg', { hasText: 'Good morning from Mara' }).locator('.cheers')).toContainText('1', { timeout: 10_000 })
      await nadia.page.evaluate(() => { document.documentElement.dataset.theme = 'light' }); await nadia.shot('light'); await nadia.page.evaluate(() => { document.documentElement.dataset.theme = 'dark' })
    })
    await step('two talk privately, and nobody else can tell', async () => {
      await chat(nadia).getByRole('button', { name: 'People' }).click(); await chat(nadia).getByRole('button', { name: /Theo Lind/ }).last().click(); await expect(chat(nadia).getByText('Only the two of you can read this')).toBeVisible({ timeout: 10_000 }); await say(nadia, 'Your raise is approved')
      const badge = chat(theo).getByLabel('1 new'); await expect(badge).toBeVisible({ timeout: 20_000 }); await theo.shot('unread'); await chat(theo).locator('.rooms').getByRole('button', { name: /Nadia Osei/ }).click(); await expect(chat(theo).getByText('Your raise is approved')).toBeVisible(); await expect(badge).toHaveCount(0); await say(theo, 'Thank you'); await expect(chat(nadia).getByText('Thank you')).toBeVisible({ timeout: 10_000 }); await nadia.shot('private')
      expect(JSON.stringify(g.comments)).not.toMatch(/raise|Thank you/); for (const c of [priya, jonah, mara]) expect(JSON.stringify(await asks(c)<TeamState>('team', { near: true }))).not.toMatch(/raise|Thank you|private-/)
    })
    await step('one goes offline, keeps writing, and it all goes once on return', async () => {
      g.offline(true, 'priya-raman'); await expect(chat(priya).getByText('You are offline')).toBeVisible({ timeout: 15_000 }); await say(priya, 'Written on the train'); await say(priya, 'And a second one'); await expect(chat(priya).getByText('Waiting for the internet')).toHaveCount(2); await expect(chat(priya).getByText('Good morning from Theo Lind')).toBeVisible(); await priya.shot('offline')
      // Even closing the app in between loses nothing
      await priya.app.close(); const back = await start('priya-raman', 12); await enter(back); await expect(chat(back).getByText('Written on the train')).toBeVisible(); g.offline(false, 'priya-raman')
      await chat(jonah).getByRole('button', { name: '# general' }).click(); await expect(chat(jonah).getByText('And a second one')).toBeVisible({ timeout: 25_000 }); await expect(chat(back).getByText('You are offline')).toHaveCount(0, { timeout: 15_000 }); await expect(chat(back).locator('.unsent')).toHaveCount(0); expect(g.comments.filter((c) => /train|second one/.test(c.body))).toHaveLength(2)
    })
    await step('one is removed, and their chat closes', async () => {
      await asks(nadia)('orgShut', { login: 'jonah-vale' }); await expect(chat(jonah).getByText('The team chat is not open to you')).toBeVisible({ timeout: 15_000 }); await expect(jonah.page.locator('body')).not.toContainText('Good morning from'); await jonah.shot('removed'); expect(await asks(jonah)<TeamState>('team', { near: true })).toMatchObject({ status: 'none', channels: [], messages: [] })
      expect(g.repo('fernhill/fernhill-supply-knowledge-base-chat')!.people['jonah-vale']).toBeUndefined()
    })
    await step('someone from a second organization sees nothing, and neither does the first of theirs', async () => {
      g.have({ name: 'birch/birch-kb', by: 'sol-reyes' }); const data = join(w.dir, 'data-sol-reyes'); mkdirSync(data, { recursive: true }); writeFileSync(join(data, 'settings.json'), JSON.stringify({ setupDone: true, introSeen: true, tourSeen: true, lastSync: 'updated', repo: 'birch/birch-kb', folder: birch, company: 'Birch Heating', team: 'Birch Heating', name: 'Sol Reyes', initials: 'sr', github: '7+sol-reyes', path: { kind: 'owner', crew: 'team', seat: 'lead' } }))
      const sol = await start('sol-reyes', 15), call = asks(sol)
      await call('teamStart'); const own = await call<TeamState>('team', { near: true }), general = own.channels[0]!; expect(own.channels.map((c) => c.name)).toEqual(['general']); await call('teamPost', { channel: general.id, text: 'Birch only' })
      expect(await call('joinLook', { id })).toMatchObject({ state: 'none' }); expect(JSON.stringify(await call<TeamState>('team', { near: true }))).not.toMatch(/fernhill|Good morning|Nadia|Theo/i); await sol.page.waitForTimeout(2500)
      for (const c of [nadia, theo, mara]) expect(JSON.stringify(await asks(c)<TeamState>('team', { near: true }))).not.toMatch(/Birch|sol-reyes/)
    })
    for (const c of [nadia, theo, mara]) expect(c.errors).toEqual([])
  } finally { for (const c of open) await c.app.close().catch(() => {}); world.done(); other.done() }
})
