import { drafts } from './world'
import { expect, test } from '@playwright/test'
import { asks, computer, made, ready, step } from './company'
import { FERNHILL } from './hub'

type Seat = Awaited<ReturnType<typeof computer>>
const LONG = { timeout: 45_000 }
async function page(c: Seat, name: string) { await expect(async () => { if (!await c.page.getByRole('tab', { name }).isVisible()) await c.page.keyboard.press('ControlOrMeta+,'); await expect(c.page.getByRole('tab', { name })).toBeVisible({ timeout: 1000 }) }).toPass({ timeout: 20_000 }); await c.page.getByRole('tab', { name }).click() }
const top = (c: Seat) => c.page.locator('.settings .part').evaluate((e) => e.scrollTo(0, 0))
/** The second yes that a change of administrators asks for. */
async function approve(c: Seat) { const p = c.page; await expect(p.getByText('Look it over', { exact: true })).toBeVisible(LONG); const tick = p.locator('.review input[type=checkbox], [role=dialog] input[type=checkbox]').last(); if (await tick.isVisible().catch(() => false)) await tick.check(); await p.getByRole('button', { name: 'Approve and commit' }).click(); await expect.poll(async () => (await asks(c)<{ proposals: { status: string }[] }>('state')).proposals.some((x) => x.status !== 'saved' && x.status !== 'declined'), LONG).toBe(false).catch(async (e) => { console.log(await drafts(p)); await c.shot('not-saved'); throw e }) }

test('Theo takes over from Nadia, each on their own computer', async () => {
  const world = await made(structuredClone(FERNHILL.orgs)), { g } = world
  try {
    const id = await ready(world); const past = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString(); g.repo('fernhill/fernhill-supply-knowledge-base')!.saves = [{ login: 'nadia-osei', at: past(2) }, { login: 'theo-lind', at: past(24.1) }]
    const [nadia, theo] = await Promise.all([computer(world, 'nadia-osei', 34, true, 'swap'), computer(world, 'theo-lind', 35, true, 'swap')]), p = nadia.page, q = theo.page, owners = g.orgs.fernhill!.people as Record<string, string>
    try {
      const t = asks(theo), n = asks(nadia); await t('joinAccept', { id }); await t('joinEnter', { id }); await t('joinDone', { name: 'Theo Lind', title: 'Operations manager', area: 'operations' }); await t('update', { setupDone: true, introSeen: true, tourSeen: true })
      const c = await n<{ id: string }>('connectionAdd', { kind: 'api', name: 'Shop orders', workspaces: null, url: 'https://orders.example/v1', key: 'made-up-orders-key' }); await expect.poll(async () => (await n<{ shared: { can: string } }>('state')).shared.can, LONG).toBe('yes'); await n('shareSet', { id: c.id, all: false, to: ['priya-raman'], computers: [] })
      await step('Each sees that the other is here, and when they last committed', async () => {
        await page(nadia, 'Organization'); await expect(p.getByText('Online, committed yesterday')).toBeVisible(LONG); await p.getByText('Online, committed yesterday').scrollIntoViewIfNeeded(); await nadia.shot('here'); await p.keyboard.press('Escape')
        await q.getByRole('button', { name: /^Team chat/ }).first().click(); await q.getByRole('button', { name: 'People' }).click(); await expect(q.getByText('Online, committed 2 hours ago')).toBeVisible(LONG); await theo.shot('here'); await t('update', { theme: 'light' }); await theo.shot('here-light'); await t('update', { theme: 'dark' })
        await page(theo, 'You'); await q.getByRole('switch', { name: 'Show when I am online' }).click(); await theo.shot('hide'); await page(nadia, 'Organization'); await expect(p.getByText(/^Committed yesterday$/)).toBeVisible(LONG); await expect(p.getByText('Online, committed yesterday')).toHaveCount(0); await q.getByRole('switch', { name: 'Show when I am online' }).click(); await q.keyboard.press('Escape')
      })
      await step('Nadia begins', async () => {
        await page(nadia, 'Organization'); await p.getByRole('button', { name: 'Swap', exact: true }).click(LONG); await p.getByRole('group', { name: 'Who takes over' }).getByRole('button', { name: 'Theo Lind' }).click(LONG); await p.getByText('Until then, you stay in charge').scrollIntoViewIfNeeded(); await nadia.shot('begin'); await p.getByRole('button', { name: 'Begin', exact: true }).click(); await nadia.shot('review'); await approve(nadia)
        await page(nadia, 'You'); await page(nadia, 'Organization'); await expect(p.getByRole('button', { name: 'Give them' })).toBeVisible(LONG); await top(nadia); await nadia.shot('steps'); await p.getByRole('button', { name: 'Give them' }).click(); await expect(p.getByRole('button', { name: 'Give them' })).toHaveCount(0, LONG); owners['theo-lind'] = 'admin'; await p.getByRole('button', { name: 'Check again' }).first().click()
      })
      await step('Theo takes over', async () => {
        await expect(q.getByText('Nadia Osei is putting you in charge')).toBeVisible(LONG); await theo.shot('told'); await q.getByRole('button', { name: 'See the steps' }).click(); await expect(q.getByRole('button', { name: 'Take over' })).toBeEnabled(LONG); await top(theo); await theo.shot('steps'); await q.getByRole('button', { name: 'Take over' }).click(); await approve(theo)
        await page(theo, 'You'); await page(theo, 'Organization'); await expect(q.getByText('change nadia-osei from Owner to Member')).toBeVisible(LONG); await expect(q.getByRole('button', { name: 'Finish' })).toBeDisabled(); await top(theo); await theo.shot('last'); owners['nadia-osei'] = 'member'; await q.getByRole('button', { name: 'Check again' }).first().click(); await expect(q.getByRole('button', { name: 'Finish' })).toBeEnabled(LONG); await q.getByRole('button', { name: 'Finish' }).click()
        await expect(q.getByText('Theo Lind takes over from Nadia Osei')).toHaveCount(0, LONG); await theo.shot('after')
      })
      await step('Nadia is a member like everyone else', async () => { await page(nadia, 'You'); await page(nadia, 'Organization'); await expect(p.getByText('Administrators can change this. GitHub decides who is one.')).toBeVisible(LONG); await nadia.shot('member') })
      expect(g.repo('fernhill/fernhill-supply-knowledge-base')!.people).toMatchObject({ 'nadia-osei': 'push', 'theo-lind': 'admin' }); expect(nadia.errors).toEqual([]); expect(theo.errors).toEqual([])
    } finally { for (const c of [nadia, theo]) await c.app.close().catch(() => {}) }
  } finally { world.done() }
})
