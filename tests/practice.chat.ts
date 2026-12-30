import { asks, computer, made, ready } from './company'
import { FERNHILL } from './hub'

const say = (...lines: string[]) => console.log(`\n${lines.join('\n')}`)
/**
 * The team chat and shared connections, by hand, with two people on one computer. GitHub and Claude are stand-ins, so nothing leaves the computer, and all of it is gone afterwards.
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
    const owners = g.orgs.fernhill!.people as Record<string, string>; let read = 0; watch = setInterval(() => { for (const c of g.comments.slice(read)) { read++; if (/^Theo goes offline\b/i.test(c.body)) { g.offline(true, 'theo-lind'); say('Theo is offline now.') } else if (/^Theo is back\b/i.test(c.body)) { g.offline(false, 'theo-lind'); say('Theo is online again.') } else if (/^Theo is an owner\b/i.test(c.body)) { owners['theo-lind'] = 'admin'; say('The made-up GitHub now calls Theo an owner. Press Check again.') } else if (/^Nadia is a member\b/i.test(c.body)) { owners['nadia-osei'] = 'member'; say('The made-up GitHub now calls Nadia a member. Press Check again.') } } }, 300)
    say('Two windows are open. Nadia Osei is on the left, and Theo Lind is on the right.', 'Press Team chat at the top right of each.', '', '1. Write to each other in General.', '2. Open People and press a name, to write privately.', '3. As Nadia, write in General: Theo goes offline', '   Then write something as Theo. It waits, and says so.', '4. As Nadia, write in General: Theo is back', '   What Theo wrote arrives, once.', '5. Share a made-up key. As Nadia, open Settings, Connections, For advanced technical teams, Custom API.', '   Name: Shop orders. Address: https://orders.example/v1. Key: made-up-orders-key', '6. As Nadia, open Settings, Organization, and share Shop orders with Priya alone.', '   Theo opens Settings, Connections, and sees nothing.', '7. As Nadia, press Change beside Shop orders, and add Theo. It arrives on the right by itself.', '   If you are asked whether to share with Theo\u2019s computer, press Share there too.', '8. As Nadia, press Check under Handing over, at the end of the same place.', '9. As Nadia, remove Theo there. Theo\u2019s chat closes, and you are told which key to replace.', '', 'Or, instead of 9, put Theo in charge:', '   As Nadia, press Swap under Changing administrators, choose Theo, and follow the steps in both windows.', '   Where a step happens on GitHub, write in General: Theo is an owner', '   and later: Nadia is a member', '   Those two sentences stand in for GitHub\u2019s website.', '', 'Close both windows when you are done.')
    if (drive) { await drive(nadia, theo); for (const c of all) await c.app.close().catch(() => {}) }
    await Promise.all(gone); say('That was all of it. Everything made here has been cleared away.')
  } finally { if (watch) clearInterval(watch); world.done() }
}
