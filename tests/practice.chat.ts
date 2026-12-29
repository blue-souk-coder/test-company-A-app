import { asks, computer, made, ready } from './company'
import { FERNHILL } from './hub'

const say = (...lines: string[]) => console.log(`\n${lines.join('\n')}`)
/**
 * The team chat, by hand, with two people on one computer. GitHub and Claude are stand-ins, so nothing leaves the computer, and all of it is gone afterwards.
 * Two sentences in General do what a person cannot do to one window alone: take away its internet, and give it back.
 */
export async function chat(drive?: (nadia: Awaited<ReturnType<typeof computer>>, theo: Awaited<ReturnType<typeof computer>>) => Promise<void>) {
  say('A practice chat. Nothing here is real, and nothing leaves this computer.', 'Setting up a made-up organization. Two windows open in about 20 seconds.')
  const world = await made(structuredClone(FERNHILL.orgs)), { g } = world; let watch: ReturnType<typeof setInterval> | undefined
  try {
    const id = await ready(world); process.env.TCA_BY_HAND = '1'
    const nadia = await computer(world, 'nadia-osei', 20, true, 'practice'), theo = await computer(world, 'theo-lind', 21, true, 'practice'), call = asks(theo), all = [nadia, theo], gone = all.map((c) => new Promise<void>((ok) => c.app.once('close', () => ok())))
    await call('joinAccept', { id }); await call('joinEnter', { id }); await call('joinDone', { name: 'Theo Lind', title: 'Operations manager', area: 'operations' }); await call('update', { setupDone: true, introSeen: true, tourSeen: true })
    for (const [i, c] of all.entries()) { await c.app.evaluate(({ BrowserWindow, screen }, n) => { const a = screen.getPrimaryDisplay().workArea, w = BrowserWindow.getAllWindows()[0]!, width = Math.max(w.getMinimumSize()[0]!, Math.floor(a.width / 2)); w.setBounds({ x: n ? a.x + a.width - width : a.x, y: a.y, width, height: a.height }) }, i); c.page.once('close', () => void c.app.close().catch(() => {})) }
    let read = 0; watch = setInterval(() => { for (const c of g.comments.slice(read)) { read++; if (/^Theo goes offline\b/i.test(c.body)) { g.offline(true, 'theo-lind'); say('Theo is offline now.') } else if (/^Theo is back\b/i.test(c.body)) { g.offline(false, 'theo-lind'); say('Theo is online again.') } } }, 300)
    say('Two windows are open. Nadia Osei is on the left, and Theo Lind is on the right.', 'Press Team chat at the top right of each.', '', '1. Write to each other in General.', '2. Open People and press a name, to write privately.', '3. As Nadia, write in General: Theo goes offline', '   Then write something as Theo. It waits, and says so.', '4. As Nadia, write in General: Theo is back', '   What Theo wrote arrives, once.', '5. As Nadia, open Settings, Organization, and remove Theo. Theo\u2019s chat closes.', '', 'Close both windows when you are done.')
    if (drive) { await drive(nadia, theo); for (const c of all) await c.app.close().catch(() => {}) }
    await Promise.all(gone); say('That was all of it. Everything made here has been cleared away.')
  } finally { if (watch) clearInterval(watch); world.done() }
}
