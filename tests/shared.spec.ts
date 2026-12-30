import { expect, test } from '@playwright/test'
import { asks, computer, made, ready, step } from './company'
import { FERNHILL } from './hub'

test.describe.configure({ mode: 'parallel' })
type Seat = Awaited<ReturnType<typeof computer>>
const NOW = 20_000
async function page(c: Seat, name: string) { await expect(async () => { if (!await c.page.getByRole('tab', { name }).isVisible()) await c.page.keyboard.press('ControlOrMeta+,'); await expect(c.page.getByRole('tab', { name })).toBeVisible({ timeout: 1000 }) }).toPass({ timeout: NOW }); await c.page.getByRole('tab', { name }).click() }
/** Somebody accepts, and is in. */
async function joins(c: Seat, id: string, name: string, area: string) { const call = asks(c); await call('joinAccept', { id }); await call('joinEnter', { id }); await call('joinDone', { name, title: '', area }); await call('update', { setupDone: true, introSeen: true, tourSeen: true }) }
const end = (c: Seat, text: string) => c.page.getByText(text, { exact: false }).first().scrollIntoViewIfNeeded()

test('one key goes to one person, and not to the other', async () => {
  const world = await made(structuredClone(FERNHILL.orgs)), { g } = world
  try {
    const id = await ready(world), [nadia, theo, jonah] = await Promise.all([computer(world, 'nadia-osei', 30, true, 'shared'), computer(world, 'theo-lind', 31, true, 'shared'), computer(world, 'jonah-vale', 32, true, 'shared')]), all = [nadia, theo, jonah], p = nadia.page
    try {
      await step('Nadia connects something that works with a key', async () => {
        await page(nadia, 'Connections'); await p.getByText('For advanced technical teams').click(); await p.getByRole('button', { name: /^Custom API/ }).click(); await p.getByLabel('Name', { exact: true }).fill('Shop orders'); await p.getByLabel('Address').fill('https://orders.example/v1'); await p.getByLabel('API key, if it needs one').fill('made-up-orders-key'); await p.getByRole('button', { name: 'Check and connect' }).click()
        await expect.poll(async () => (await asks(nadia)<{ connections: { keyed?: boolean }[] }>('state')).connections[0]?.keyed).toBe(true)
      })
      await step('and shares it with Theo alone, before anyone has joined', async () => {
        await page(nadia, 'You'); await page(nadia, 'Organization'); await p.getByRole('button', { name: 'Share Shop orders' }).click({ timeout: NOW }); await expect(p.getByRole('button', { name: 'Share', exact: true })).toBeDisabled(); await end(nadia, 'Whoever gets it'); await nadia.shot('who')
        await p.getByRole('button', { name: 'Theo Lind', exact: true }).click(); await expect(p.getByText('Theo Lind has no computer here yet')).toBeVisible(); await nadia.shot('who-theo'); await p.getByRole('button', { name: 'Share', exact: true }).click(); await expect(p.getByText('Theo Lind. Shared by you.')).toBeVisible({ timeout: NOW }); await end(nadia, 'Theo Lind. Shared by you.'); await nadia.shot('shared')
      })
      await step('Theo joins, and waits', async () => {
        await joins(theo, id, 'Theo Lind', 'operations'); await joins(jonah, id, 'Jonah Vale', 'sales'); await page(theo, 'Connections'); await expect(theo.page.getByText('Waiting for Nadia Osei to share this. It arrives by itself.')).toBeVisible({ timeout: NOW }); await theo.shot('waiting'); await page(theo, 'Organization'); await expect(theo.page.getByText('This computer\u2019s code')).toBeVisible(); await theo.shot('code'); await page(theo, 'Connections')
      })
      await step('one click, and it arrives while he watches', async () => {
        await expect(p.getByText('Theo Lind joined. Share Shop orders?')).toBeVisible({ timeout: 40_000 }); await expect(p.getByText('Jonah Vale joined')).toHaveCount(0); await end(nadia, 'Theo Lind joined'); await nadia.shot('joined'); await p.keyboard.press('Escape'); await expect(p.getByText('Theo Lind is waiting for something you share.')).toBeVisible(); await nadia.shot('noticed'); await p.getByRole('button', { name: 'Look', exact: true }).click(); await p.getByRole('button', { name: 'Share', exact: true }).click(); await expect(p.getByText('Theo Lind joined. Share Shop orders?')).toHaveCount(0, { timeout: NOW })
        await expect(theo.page.getByText('Shared by Nadia Osei')).toBeVisible({ timeout: 40_000 }); await theo.page.getByText('Shared by Nadia Osei').click(); await expect(theo.page.getByText('Already connected. Nothing to do.')).toBeVisible(); await expect(theo.page.getByRole('button', { name: 'Disconnect' })).toHaveCount(0); await theo.shot('arrived')
        expect((await asks(jonah)<{ connections: unknown[]; shared: { waiting: unknown[] } }>('state'))).toMatchObject({ connections: [], shared: { waiting: [] } })
      })
      await step('Theo leaves, and the key is replaced', async () => {
        await p.getByRole('button', { name: 'Remove Theo Lind' }).click(); await expect(p.getByText('Then replace this key: Shop orders.')).toBeVisible(); await end(nadia, 'Then replace this key'); await nadia.shot('remove'); await p.getByRole('button', { name: 'Only stop sharing' }).click(); await expect(p.getByText('Replace this key. Theo Lind already had it.')).toBeVisible({ timeout: NOW })
        await expect(theo.page.getByText('Shared by Nadia Osei')).toHaveCount(0, { timeout: 40_000 }); await p.getByRole('button', { name: 'Replace the key' }).click(); await end(nadia, 'Cancel the old key'); await nadia.shot('replace'); await p.getByLabel('The new key').fill('made-up-orders-key-two'); await p.getByRole('button', { name: 'Replace it' }).click(); await expect(p.getByText('Theo Lind already had it')).toHaveCount(0, { timeout: NOW })
      })
      expect(JSON.stringify([g.comments, g.issues, g.log])).not.toContain('made-up-orders'); for (const c of all) expect(c.errors).toEqual([])
    } finally { for (const c of all) await c.app.close().catch(() => {}) }
  } finally { world.done() }
})

test('handing the organization over, until only its own people are left', async () => {
  const world = await made(structuredClone(FERNHILL.orgs)), { g } = world
  try {
    await ready(world); const kb = g.repo('fernhill/fernhill-supply-knowledge-base')!; for (const who of ['theo-lind', 'priya-raman']) g.enter(who); kb.people['sol-reyes'] = 'admin'; kb.asked.push({ id: 9000, to: 'mara-quinn', by: 'nadia-osei', level: 'push', at: new Date().toISOString() }); g.orgs.fernhill!.people['sol-reyes'] = 'admin'
    const nadia = await computer(world, 'nadia-osei', 33, true, 'handover'), p = nadia.page
    try {
      await page(nadia, 'Organization'); await p.getByRole('button', { name: 'Check', exact: true }).click({ timeout: NOW }); await expect(p.getByText('Not finished yet')).toBeVisible({ timeout: NOW }); await expect(p.getByText('Owns the organization, and is not on your list.')).toBeVisible(); await end(nadia, 'Not finished yet'); await nadia.shot('helper')
      // A check mark comes only from GitHub: first Sol stops owning it, then belongs to nothing
      g.orgs.fernhill!.people['priya-raman'] = 'admin'; g.orgs.fernhill!.people['sol-reyes'] = 'member'; await p.getByRole('button', { name: 'Check again' }).click(); await expect(p.getByText('Not on your list. Can still see and change everything.')).toBeVisible({ timeout: NOW }); await expect(p.getByText('Only your people can get in')).toHaveCount(0)
      delete (g.orgs.fernhill!.people as Record<string, string>)['sol-reyes']; await p.getByRole('button', { name: 'Check again' }).click(); await p.getByRole('button', { name: 'Remove sol-reyes' }).filter({ hasText: 'Remove' }).click({ timeout: NOW }); await expect(p.getByText('Only your people can get in')).toBeVisible({ timeout: NOW }); expect(kb.people['sol-reyes']).toBeUndefined(); await end(nadia, 'Only your people'); await nadia.shot('done'); await asks(nadia)('update', { theme: 'light' }); await nadia.shot('done-light'); expect(nadia.errors).toEqual([])
    } finally { await nadia.app.close() }
  } finally { world.done() }
})
