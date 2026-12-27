import { _electron, expect, test, type Page } from '@playwright/test'
import { existsSync, mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { FINISHES, GROUNDS, TINTS } from '../src/shared/types'
import { CHIEF } from '../src/shared/chief'
import { fakeClaude, fakeGitHub, makeWorld } from './world'
import { openMenu, pastCrew } from './crew'

// Every scene and screen, measured at the window sizes people use: centered where it should be, inside the window, nothing cut off, nothing on top of anything else.
const SHOTS = resolve(process.env.SHOTS ?? 'test-results/shots')
mkdirSync(SHOTS, { recursive: true })
test.describe.configure({ mode: 'parallel' })
const SIZES = { small: [860, 620], usual: [1320, 860], tall: [900, 1240], low: [1500, 640], large: [2200, 1240] } as const
const ANSWER = `Carrier B is the better choice for West Coast orders, and the switch pays for itself by March. The numbers come from [the carrier review](operations/shipping-carriers.md), last updated in December.

## What changes

- **Delivery time.** Two days faster on average, because the pickup point is closer.
- **Cost.** About $1.40 less for each standard order. [The price list](operations/shipping-carriers.md) has every service.
- **Returns.** The same as today, so nothing changes for customers.

| Service | Now | Carrier B | Saved |
| --- | --- | --- | --- |
| Standard | $9.80 | $8.40 | 14% |
| Express | $21.00 | $18.50 | 12% |

## How to start

1. Confirm pickup times with Carrier B by January 5.
2. Move West Coast orders on January 11.
3. Compare the first two weeks with December before moving the rest.

> We agreed to keep Carrier A for heavy pieces until spring.

Jordan has the first step. Shall I draft the message to Carrier B?`

/** What is wrong with the screen as it stands, in words. */
const faults = (page: Page, middle: string[], scrolls: boolean) => page.evaluate(([middle, scrolls]) => {
  const out: string[] = [], W = innerWidth, H = innerHeight, seen = (e: Element) => { const b = e.getBoundingClientRect(); return b.width > 1 && b.height > 1 && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) }
  const inked = (e: Element) => { const r = document.createRange(); r.selectNodeContents(e); const stop = e.querySelector('.stop'); if (stop) r.setEndBefore(stop) /* It hangs outside the line, so the words themselves are centered */; const b = [...r.getClientRects()].filter((x) => x.width > 0.5 && x.height > 1); return b.length ? { l: Math.min(...b.map((x) => x.left)), r: Math.max(...b.map((x) => x.right)), t: Math.min(...b.map((x) => x.top)), b: Math.max(...b.map((x) => x.bottom)) } : null }
  const name = (e: Element) => `${e.tagName.toLowerCase()}.${e.className && typeof e.className === 'string' ? e.className : ''} "${(e.textContent ?? '').trim().slice(0, 30)}"`
  if (document.documentElement.scrollWidth > W + 1) out.push(`the window scrolls sideways by ${document.documentElement.scrollWidth - W}`)
  for (const s of middle) for (const e of document.querySelectorAll(s)) { if (!seen(e)) continue; const i = inked(e); if (!i) continue; const home = e.closest('.page') ?? document.documentElement, p = home.getBoundingClientRect(), off = (i.l + i.r) / 2 - (p.left + p.width / 2); if (Math.abs(off) > 1.6) out.push(`${name(e)} is ${off.toFixed(1)} off center`) }
  const words = [...document.querySelectorAll('h1,h2,h3,p,li,button,label,small,strong')].filter((e) => seen(e) && !e.closest('[aria-hidden=true],.rail nav,.spaces-list'))
  for (const e of words) {
    const i = inked(e); if (!i) continue
    if (i.l < -1 || i.r > W + 1) out.push(`${name(e)} runs past the side`)
    if (!scrolls && (i.t < -1 || i.b > H + 1)) out.push(`${name(e)} runs past the ${i.t < 0 ? 'top' : 'bottom'} by ${Math.round(Math.max(-i.t, i.b - H))}`)
    const c = getComputedStyle(e); if (e.scrollWidth > e.clientWidth + 2 && c.overflowX !== 'visible' && c.textOverflow !== 'ellipsis' && !/auto|scroll/.test(c.overflowX) && c.display !== 'inline') out.push(`${name(e)} is cut off`)
    // One line of words sits in the middle of its button
    if (e.tagName === 'BUTTON' && !e.querySelector('small,strong,p') && /center/.test(c.textAlign + c.justifyContent + c.justifyItems) && !e.querySelector('svg,canvas,i,b')) { const b = e.getBoundingClientRect(), x = (i.l + i.r) / 2 - (b.left + b.width / 2), y = (i.t + i.b) / 2 - (b.top + b.height / 2); if (Math.abs(x) > 1.6 || Math.abs(y) > 2) out.push(`${name(e)}: words ${x.toFixed(1)}, ${y.toFixed(1)} off the middle of the button`) }
  }
  // Words over words
  const flat = words.filter((e) => /^(H1|H2|H3|P|BUTTON)$/.test(e.tagName) && !e.closest('.scroll,.sheet,.setup-mid') && !words.some((o) => o !== e && o.contains(e))).map((e) => ({ e, i: inked(e)! })).filter((x) => x.i)
  for (const [n, a] of flat.entries()) for (const b of flat.slice(n + 1)) if (a.i.l < b.i.r - 2 && b.i.l < a.i.r - 2 && a.i.t < b.i.b - 3 && b.i.t < a.i.b - 3) out.push(`${name(a.e)} touches ${name(b.e)}`)
  const said = document.querySelector('.story-words')?.getBoundingClientRect(), foot = document.querySelector('.story-dots button')?.getBoundingClientRect(); if (said && foot && foot.top + foot.height / 2 - said.bottom < 14) out.push(`the words come within ${Math.round(foot.top + foot.height / 2 - said.bottom)} of the dots`)
  return [...new Set(out)]
}, [middle, scrolls] as const)

for (const [size, [width, height]] of Object.entries(SIZES)) test(`every screen fits and is centered: ${size}, ${width} by ${height}`, async () => {
  const n = Object.keys(SIZES).indexOf(size), w = makeWorld({ shared: false }), github = await fakeGitHub(), claude = await fakeClaude((body) => [{ type: 'text', text: JSON.stringify(body.messages.at(-1)).includes('Build commits') ? 'Nothing yet.' : ANSWER }])
  const app = await _electron.launch({ args: ['.', '--use-mock-keychain'], env: { ...process.env, TCA_TEST_DATA: w.data, TCA_TEST_CLAUDE: claude.url, TCA_TEST_PORT: String(Number(process.env.TCA_TEST_PORT ?? 47898) + 20 + n * 2) } as Record<string, string> })
  const wrong: string[] = []
  try {
    const mac = await app.firstWindow(), cdp = await mac.context().newCDPSession(mac), at = (a: number, b: number) => cdp.send('Emulation.setDeviceMetricsOverride', { width: a, height: b, deviceScaleFactor: 1, mobile: false }); await mac.waitForLoadState('load')
    await expect.poll(async () => { await at(width, height); await mac.waitForTimeout(150); return mac.evaluate(() => [innerWidth, innerHeight, document.querySelector('.intro canvas')?.clientWidth]) }, { timeout: 15_000 }).toEqual([width, height, width])
    const look = async (name: string, middle: string[], wait = 1300, scrolls = false) => { await mac.waitForTimeout(wait); if (name !== 'resized' && (await mac.evaluate(() => `${innerWidth},${innerHeight}`)) !== `${width},${height}`) { await at(width, height); await mac.waitForTimeout(900) /* The pretend size can be dropped when the window itself wakes up */ } if (name !== 'resized') expect(await mac.evaluate(() => [innerWidth, innerHeight]), `${name} is really shown at this size`).toEqual([width, height]); wrong.push(...(await faults(mac, middle, scrolls)).map((f) => `${name}: ${f}`)); await mac.screenshot({ path: join(SHOTS, `l-${size}-${name}.png`) }) }
    const call = (m: string, p?: unknown) => mac.evaluate(async ([m, p]) => { const r = await (window as any).bridge.call(m, p); if (r?.error) throw new Error(`${m}: ${r.error}`); return r.value }, [m, p] as const)
    const next = mac.getByRole('button', { name: 'Next' }), story = ['.story-words h1', '.story-words p', '.story-foot']
    // The opening
    await mac.locator('.intro:not(.unseen)').waitFor({ state: 'attached', timeout: 20_000 }); await look('cover', ['.cover h1', '.cover button'], 700, true); await mac.getByRole('button', { name: 'Open', exact: true }).click()
    const go = mac.getByRole('button', { name: 'Continue' }); await go.waitFor({ timeout: 25_000 }); await look('opening', ['.intro-words h1', '.intro-foot button'], 1500); await go.click()
    // Straight to each scene. The scenes also move on by themselves, so pressing Next here could skip one on a busy Mac
    const dots = mac.locator('.story-dots button'); for (let i = 1; i <= 8; i++) { await expect(dots.nth(i - 1), `scene ${i} is the one on screen`).toHaveClass('now'); await look(`story-${i}`, story, i === 1 || i === 2 ? 4600 : i === 5 ? 5600 : i === 8 ? 6700 : 1500); if (i < 8) await dots.nth(i).click(); else await next.click() }
    await look('meet', ['.chief-says h1', '.chief-says>p', '.chief-says>button'], 2600, true); if (width <= 900) await expect(mac.locator('.seat'), 'the portrait is whole').toBeInViewport({ ratio: 1 }); await expect(mac.getByRole('button', { name: 'Get started' })).toBeInViewport({ ratio: 1 }); await mac.getByRole('button', { name: 'Get started' }).click(); await look('lead-in', ['.chief-says h1', '.chief-says>p'], 1900)
    // Setup
    const set = ['.setup-card .heading h1', '.setup-card .heading .lead', '.setup .step']; await mac.getByText('Step 1 of 7').waitFor(); await look('setup-who', set, 1200, true); await mac.getByRole('button', { name: /^I\u2019m taking over a business/ }).click(); await look('setup-who-owner', [...set, '#who-part'], 900, true); await mac.getByRole('button', { name: /^I\u2019m part of an asynchronous start-up/ }).click(); await mac.getByRole('button', { name: 'Marketing' }).click(); await look('setup-who-team', [...set, '#who-part'], 900, true); await expect(mac.getByRole('button', { name: 'Continue' }), 'both questions and the way on fit in one view').toBeInViewport({ ratio: 1 }); await mac.getByRole('button', { name: 'Continue' }).click(); await mac.getByText('Step 2 of 7').waitFor(); await mac.getByLabel('Your name').fill('Casey Lane'); await mac.getByLabel('Your company').fill('Acme Goods'); await look('setup-1', set, 1200, true); await mac.getByRole('button', { name: 'Continue' }).click(); const clear = async (what: string) => expect(await mac.evaluate(() => { const go = [...document.querySelectorAll('.setup button')].find((b) => b.textContent === 'Continue')!.getBoundingClientRect(), last = document.querySelector('.instead')!.getBoundingClientRect(); return go.top >= last.bottom && go.bottom <= innerHeight }), `${what}: Continue is in view, and covers nothing`).toBe(true); set[1] = height > 800 ? set[1]! : set[0]!; await look('setup-2', set, 1200, true); await clear('people'); await mac.getByRole('tab', { name: 'Hair' }).click(); await look('setup-2-hair', set, 700, true); await clear('hair'); await mac.getByRole('tab', { name: 'Accessories' }).click(); await mac.getByRole('button', { name: 'Details' }).click(); await look('setup-2-details', set, 700, true); await clear('details'); await mac.getByRole('button', { name: 'Use a symbol instead' }).click(); await look('setup-2-symbols', set, 700, true); await clear('symbols'); set[1] = '.setup-card .heading .lead'; await mac.getByRole('button', { name: 'Use a person instead' }).click()
    await mac.getByRole('button', { name: 'Continue' }).click(); await mac.getByText('Signed in to GitHub as').waitFor({ timeout: 30_000 }); await mac.getByLabel("Your company's GitHub link").fill('github.com/acme/test-company-A-KB'); await mac.getByText('Found it').waitFor({ timeout: 20_000 }); await look('setup-3', set, 900, true); await mac.getByRole('button', { name: 'Continue' }).click()
    await mac.getByText('Step 5 of 7').waitFor(); await look('setup-4', set, 1200, true); await mac.getByRole('button', { name: 'Do this later' }).click(); await mac.getByText('Step 6 of 7').waitFor(); await look('setup-5', [...set, '.assure'], 1200, true); await mac.getByText('For advanced technical teams').click(); await look('setup-5-technical', set, 700, true)
    // The app, with a few workspaces
    await call('connect', { repo: 'acme/test-company-A-KB' }); await call('setKey', { key: 'an-ordinary-stand-in-key' })
    await call('addMine', { workspaces: ['Investor Relations', 'Client Proposals', 'Finance'].map((name, i) => ({ name, purpose: 'Your monthly update, ready to review before it is due.', symbol: ['chart', 'book', 'compass'][i], stone: ['tide', 'moss', 'heather'][i], members: ['Casey Lane'], reads: ['finance/'], always: [], never: [], notes: '', save_prompts: 'when-finished', recurring: [] })) }); await call('update', { setupDone: true, introSeen: true, tourSeen: true })
    await mac.reload(); await mac.getByText(/, Casey/).waitFor(); const page = ['.hello h1', '.hello>p', '.hello .ideas', '.bar strong', '.bar h1']; await look('home', page, 1100, true)
    await mac.getByRole('button', { name: 'Investor Relations workspace' }).click(); await look('workspace', page, 900, true)
    await mac.getByRole('textbox', { name: 'Message' }).fill('Should we move West Coast orders to Carrier B?'); await mac.keyboard.press('Enter'); await mac.getByText('Jordan has the first step').waitFor({ timeout: 30_000 }); await look('answer-end', [], 1200, true); await mac.evaluate(() => document.querySelector('.scroll')!.scrollTo(0, 0)); await look('answer', [], 600, true)
    // The words, the card and the box to write in share one middle line
    const lines = await mac.evaluate(() => ['.talk', '.composer', '.ask', '.to-end button'].flatMap((s) => { const e = document.querySelector(s); if (!e) return []; const b = e.getBoundingClientRect(); return [[s, b.left + b.width / 2] as const] })); for (const [s, x] of lines) if (Math.abs(x - lines[0]![1]) > 1.6) wrong.push(`answer: ${s} is ${(x - lines[0]![1]).toFixed(1)} off the middle of the words`)
    await mac.getByRole('button', { name: 'Switch to Light Mode' }).click().catch(() => mac.getByRole('button', { name: 'Menu' }).click().then(() => mac.getByRole('button', { name: 'Switch to Light Mode' }).click())); await look('answer-light', [], 900, true); await call('update', { theme: 'dark' }).catch(() => undefined)
    // The window changes size while the app is open, and everything follows
    await at(1100, 760); await look('resized', [], 700, true); await at(width, height)
    await mac.getByRole('button', { name: 'Commit', exact: true }).click(); await look('commit', [], 900, true); await mac.keyboard.press('Escape')
    // The opening once more, to its end
    await call('update', { introSeen: false }); await mac.reload(); await mac.getByRole('button', { name: 'Exit', exact: true }).waitFor({ timeout: 15_000 }); await look('replay', ['.intro-foot button'], 9000); await next.waitFor({ timeout: 25_000 }); await look('replay-story', story, 1500); for (let i = 0; i < 8; i++) { await next.click(); await mac.waitForTimeout(120) } await look('replay-end', ['.the-end h1', '.the-end button'], 3600)
    expect(wrong.join('\n')).toBe('')
  } finally { await app.close(); claude.close(); github.close(); w.done() }
})

test('every app color can be read in dark and light, and the sand takes the color chosen', async () => {
  const w = makeWorld({ shared: false }), claude = await fakeClaude((body) => [{ type: 'text', text: JSON.stringify(body.messages.at(-1)).includes('Build commits') ? 'Nothing yet.' : ANSWER }]), app = await _electron.launch({ args: ['.', '--use-mock-keychain'], env: { ...process.env, TCA_TEST_DATA: w.data, TCA_TEST_CLAUDE: claude.url, TCA_TEST_PORT: String(Number(process.env.TCA_TEST_PORT ?? 47898) + 34) } as Record<string, string> })
  try {
    const mac = await app.firstWindow(), shot = async (name: string, wait = 500) => { await mac.waitForTimeout(wait); await mac.screenshot({ path: join(SHOTS, `c-${name}.png`) }) }
    const call = (m: string, p?: unknown) => mac.evaluate(async ([m, p]) => { const r = await (window as any).bridge.call(m, p); if (r?.error) throw new Error(`${m}: ${r.error}`); return r.value }, [m, p] as const)
    await call('connect', { repo: 'acme/test-company-A-KB' }); await call('setKey', { key: 'an-ordinary-stand-in-key' }); await call('update', { name: 'Casey Lane', initials: 'cl', setupDone: true, introSeen: true, tourSeen: true }); await mac.reload()
    await mac.getByRole('textbox', { name: 'Message' }).fill('Should we move to Carrier B?'); await mac.keyboard.press('Enter'); await mac.getByText('Jordan has the first step').waitFor({ timeout: 30_000 }); await mac.evaluate(() => document.querySelector('.scroll')!.scrollTo(0, 0))
    const weak: string[] = []
    for (const theme of ['dark', 'light']) for (const ground of GROUNDS) {
      await call('update', { theme, ground }); await expect(mac.locator('html')).toHaveAttribute('data-ground', ground); await expect(mac.locator('html')).toHaveAttribute('data-theme', theme)
      weak.push(...await mac.evaluate(() => {
        const css = getComputedStyle(document.documentElement), lum = (name: string) => { const c = css.getPropertyValue(name).trim(), h = c.length === 4 ? [...c.slice(1)].map((x) => x + x).join('') : c.slice(1), [r, g, b] = [0, 2, 4].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }) as [number, number, number]; return 0.2126 * r + 0.7152 * g + 0.0722 * b }
        return ([['--ink', '--sheet', 7], ['--soft', '--sheet', 7], ['--muted', '--sheet', 4.5], ['--muted', '--raised', 4.5], ['--accent', '--sheet', 4.5], ['--btn-ink', '--btn', 7]] as const).flatMap(([a, b, least]) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number], ratio = (x + 0.05) / (y + 0.05); return ratio < least ? [`${document.documentElement.dataset.theme} ${document.documentElement.dataset.ground}: ${a} on ${b} is ${ratio.toFixed(1)}`] : [] })
      })); if (theme === 'dark' || ['midnight', 'forest', 'rose', 'charcoal', 'silver'].includes(ground)) await shot(`${theme}-${ground}`, 260)
    }
    // The words in a bubble stay white in dark and black in light, whichever app color, bubble color and finish are put together
    for (const theme of ['dark', 'light']) for (const ground of GROUNDS) weak.push(...await mac.evaluate(([theme, ground, tints, finishes]) => {
      const root = document.documentElement, was = { ...root.dataset }, out: string[] = [], el = document.createElement('div'); el.className = 'mine'; el.textContent = 'x'; document.querySelector('.page')!.append(el); Object.assign(root.dataset, { theme, ground })
      const read = (c: string) => { const n = c.match(/-?[\d.]+(?:e-?\d+)?/g)!.map(Number), k = c.startsWith('color(') ? 1 : 255; return [n[0]! / k, n[1]! / k, n[2]! / k, n[3] ?? 1] }, on = (top: number[], under: number[]) => [0, 1, 2].map((i) => top[i]! * top[3]! + under[i]! * (1 - top[3]!)), lum = (v: number[]) => { const [r, g, b] = v.map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b! }
      for (const tint of tints) for (const finish of finishes) { Object.assign(root.dataset, { tint, finish }); const css = getComputedStyle(el), page = read(getComputedStyle(document.querySelector('.page')!).backgroundColor), text = lum(read(css.color).slice(0, 3)), under = on(read(css.backgroundColor), page)
        if (theme === 'dark' && !(tint === 'white' && finish !== 'clear') ? text < 0.85 : text > 0.02) out.push(`${theme} ${ground}: the words are neither white nor black`)
        for (const c of css.backgroundImage.match(/(?:rgba?|color)\([^)]*\)/g)!) { const back = lum(on(read(c), under)), r = (Math.max(back, text) + 0.05) / (Math.min(back, text) + 0.05); if (r < 4.5) out.push(`${theme} ${ground}, ${tint} ${finish} bubble: ${r.toFixed(1)}`) } }
      el.remove(); Object.assign(root.dataset, was); return out
    }, [theme, ground, [...TINTS], [...FINISHES]] as const))
    expect(weak).toEqual([])
    for (const ground of ['black', 'charcoal', 'midnight'] as const) for (const finish of FINISHES) { await call('update', { theme: 'dark', ground, bubbles: { tint: 'white', finish, shape: 'round', float: true } }); await mac.evaluate(() => document.querySelector('.scroll')!.scrollTo(0, 0)); await shot(`white-${ground}-${finish}`, 350) } await call('update', { theme: 'light', ground: 'silver' }); await shot('white-light', 350); await call('update', { bubbles: { tint: 'ocean', finish: 'frosted', shape: 'round', float: true } })
    // Chosen in Settings, and still there after the app opens again
    await call('update', { theme: 'dark', ground: 'midnight' }); const menu = mac.locator('.menu-button'); if (await menu.getAttribute('aria-expanded') === 'false') await menu.click(); await expect(menu).toHaveAttribute('aria-expanded', 'true'); await mac.getByRole('button', { name: 'Settings', exact: true }).click(); await mac.getByRole('tab', { name: 'Appearance' }).click(); await shot('settings'); await mac.getByText('Chat icons', { exact: true }).scrollIntoViewIfNeeded(); await shot('icons-dark', 1900); await call('update', { theme: 'light' }); await shot('icons-light', 1200); await call('update', { theme: 'dark' }); await mac.getByRole('button', { name: 'Plum app color' }).click(); await mac.getByRole('button', { name: 'Platinum-Silver' }).scrollIntoViewIfNeeded(); await shot('settings-sand', 1500); await mac.getByRole('button', { name: 'Platinum-Silver' }).click(); await expect(mac.locator('html')).toHaveAttribute('data-sand', 'platinum'); await shot('settings-platinum', 700); for (const [name, id] of [['Moonstone White', 'white'], ['Burnished Bronze', 'bronze'], ['Platinum-Silver', 'platinum']] as const) { await mac.getByRole('button', { name }).click(); await expect(mac.locator('html')).toHaveAttribute('data-sand', id); await shot(`settings-${id}`, 700) }
    await mac.reload(); await expect(mac.locator('html')).toHaveAttribute('data-ground', 'plum'); await expect(mac.locator('html')).toHaveAttribute('data-sand', 'platinum'); await call('update', { ground: 'midnight', sand: 'gold' })
    // The card turns to golden sand
    await mac.getByRole('textbox', { name: 'Message' }).fill('And the returns?'); await mac.keyboard.press('Enter'); await mac.getByText('Jordan has the first step').last().waitFor({ timeout: 30_000 }); await mac.waitForTimeout(2500); await mac.evaluate(() => { const b = document.querySelector('.scroll')!; b.scrollTo(0, 0) }); await mac.getByRole('button', { name: 'Yes, draft it' }).or(mac.getByRole('button', { name: 'Commit this session' })).first().click(); for (const [i, wait] of [250, 550, 500, 450].entries()) await shot(`gold-${i + 1}`, wait)
  } finally { await app.close(); claude.close(); w.done() }
})

test('a Mac with tools missing, connections, and changing the Claude key', async () => {
  const w = makeWorld({ shared: false }), github = await fakeGitHub(), claude = await fakeClaude((b) => pastCrew(700)(b) ?? [{ type: 'text', text: 'Hello.' }]), start = (extra: Record<string, string>, port: number) => _electron.launch({ args: ['.', '--use-mock-keychain'], env: { ...process.env, TCA_TEST_DATA: w.data, TCA_TEST_CLAUDE: claude.url, TCA_TEST_GITHUB: github.url, TCA_TEST_PORT: String(Number(process.env.TCA_TEST_PORT ?? 47898) + port), ...extra } as Record<string, string> })
  const call = (mac: Page, m: string, p?: unknown) => mac.evaluate(async ([m, p]) => { const r = await (window as any).bridge.call(m, p); if (r?.error) throw new Error(`${m}: ${r.error}`); return r.value }, [m, p] as const), shot = async (mac: Page, name: string, wait = 900) => { await mac.waitForTimeout(wait); await mac.screenshot({ path: join(SHOTS, `n-${name}.png`) }) }
  let app = await start({ TCA_TEST_PATH: '/usr/bin:/bin' }, 41)
  try {
    let mac = await app.firstWindow(); await call(mac, 'update', { introSeen: true, name: 'Casey Lane', initials: 'cl', team: 'Acme' }); await mac.reload()
    expect((await call(mac, 'state')).googleReady, 'a copy built with the file from Google can sign in, and only such a copy').toBe(existsSync('google-client.json'))
    await mac.getByRole('button', { name: /^I\u2019m part of an asynchronous start-up/ }).click(); await mac.getByRole('button', { name: 'Operations' }).click(); await mac.getByRole('button', { name: 'Continue' }).click(); await mac.getByText('Step 2 of 7').waitFor(); await mac.getByRole('button', { name: 'Continue' }).click(); await mac.getByText('Step 3 of 7').waitFor(); await mac.getByRole('button', { name: 'Continue' }).click()
    await expect(mac.getByRole('button', { name: 'Download GitHub helper' })).toBeVisible({ timeout: 30_000 }); await expect(mac.getByText('Terminal')).toHaveCount(0); await shot(mac, 'missing')
    await app.close(); app = await start({ TCA_TEST_NO_GOOGLE: '1' }, 42); mac = await app.firstWindow(); await call(mac, 'connect', { repo: 'acme/test-company-A-KB' }); await call(mac, 'visibility', { isPublic: true, sure: true }); await call(mac, 'setKey', { key: 'an-ordinary-stand-in-key', owner: 'company' }); await call(mac, 'update', { setupDone: true, introSeen: true, tourSeen: true }); await mac.reload()
    await openMenu(mac); await mac.getByRole('button', { name: 'Settings', exact: true }).click(); await mac.getByRole('tab', { name: 'Connections' }).click(); await shot(mac, 'connections'); await mac.getByText('For advanced technical teams').click(); await expect(mac.getByRole('button', { name: /^MCP server/ })).toBeVisible(); await shot(mac, 'connections-technical')
    // Google: what someone sees when this copy cannot sign in yet, and what everyone else sees
    await mac.getByText('More apps').click(); await expect(mac.getByRole('button', { name: /^Klaviyo/ })).toBeVisible(); await shot(mac, 'connections-more'); await mac.getByRole('button', { name: /^Gmail/ }).click(); await expect(mac.getByRole('button', { name: 'Choose the file from Google' })).toBeVisible(); await mac.getByText('How to introduce it').click(); await shot(mac, 'google-introduce'); await mac.getByRole('button', { name: 'Not now' }).click()
    await call(mac, 'googleClient', { file: JSON.stringify({ installed: { client_id: '1-stand.apps.googleusercontent.com', client_secret: 'stand-in' } }) }); await mac.getByRole('button', { name: /^Google Meet notes/ }).click(); await expect(mac.getByRole('button', { name: 'Sign in with Google' })).toBeEnabled(); await mac.getByRole('button', { name: /^Google Calendar/ }).click(); await shot(mac, 'google-sign-in'); await mac.getByRole('button', { name: 'Cancel' }).click()
    // Something connected later is matched to the workspaces there are, by name when Claude cannot answer, and brings a morning update with it
    const blank = { symbol: 'rocket', stone: 'tide', members: ['everyone'], reads: ['operations/'], always: [], never: [], recurring: [], save_prompts: 'when-finished', notes: '' }; await call(mac, 'addMine', { workspaces: [{ ...blank, name: 'Project Health', purpose: 'Follow every project.' }, { ...blank, name: 'Call Prep', purpose: 'Be ready for each call.', symbol: 'phone', stone: 'moss' }] })
    await mac.getByRole('button', { name: /^GitHub/ }).click(); await mac.getByRole('button', { name: 'Check and connect' }).click(); await expect(mac.getByRole('heading', { name: 'Where this belongs' })).toBeVisible({ timeout: 20_000 }); await expect(mac.locator('.places .offer')).toHaveAttribute('aria-pressed', 'true'); await expect(mac.locator('.places .chips').getByRole('button', { name: 'Call Prep' })).toHaveAttribute('aria-pressed', 'false'); await shot(mac, 'places')
    const open = mac.getByRole('checkbox', { name: /could be public|becomes public/ }); if (await open.count()) await open.check(); await mac.getByRole('button', { name: 'Use this' }).click(); await expect(mac.getByRole('heading', { name: 'Where this belongs' })).toHaveCount(0, { timeout: 20_000 }); expect((await call(mac, 'state')).connections[0].workspaces).toEqual(['my-project-health']); expect((await call(mac, 'state')).settings.pulls['my-project-health'].on).toBe(true)
    // Asking again keeps what the person placed by hand
    await call(mac, 'connectionAssign', { id: (await call(mac, 'state')).connections[0].id, workspaces: ['my-call-prep'] }); await mac.locator('.tile-top').first().click(); await mac.getByRole('button', { name: 'Recommend where it belongs' }).click(); await expect(mac.locator('.places .chips').getByRole('button', { name: 'Call Prep' })).toHaveAttribute('aria-pressed', 'true'); await expect(mac.locator('.places .offer')).toHaveAttribute('aria-pressed', 'true'); await mac.getByRole('checkbox', { name: /could be public|becomes public/ }).check(); await mac.getByRole('button', { name: 'Use this' }).click(); await expect(mac.getByRole('heading', { name: 'Where this belongs' })).toHaveCount(0, { timeout: 20_000 }); expect((await call(mac, 'state')).connections[0].workspaces.sort()).toEqual(['my-call-prep', 'my-project-health'])
    // The past, brought in later from Settings, watched, and turned down
    await mac.getByRole('button', { name: 'Bring it in' }).scrollIntoViewIfNeeded(); const sure = mac.locator('.history-start').getByRole('checkbox'); if (await sure.count()) { await expect(mac.getByRole('button', { name: 'Bring it in' })).toBeDisabled(); await sure.check() } await shot(mac, 'history-start'); await mac.getByRole('button', { name: 'Bring it in' }).click()
    await expect(mac.getByRole('heading', { name: 'Reading your history' })).toBeVisible({ timeout: 20_000 }); await expect(mac.locator('.counts b').first()).toBeVisible({ timeout: 20_000 }); await shot(mac, 'history-reading', 200); await mac.getByRole('button', { name: 'Close', exact: true }).click(); await mac.getByRole('button', { name: CHIEF.name, exact: true }).first().click().catch(() => undefined); await expect(mac.locator('.brief', { hasText: /history|order|files|source/i }).first()).toBeVisible(); await shot(mac, 'history-home', 200)
    await expect(mac.getByText('Your history is ready')).toBeVisible({ timeout: 60_000 }); await shot(mac, 'history-home-ready', 300); await mac.getByText('Your history is ready').click(); await expect(mac.getByRole('heading', { name: 'Here is what we found' })).toBeVisible(); await shot(mac, 'history-found'); await mac.getByRole('button', { name: 'Turn it all down' }).click(); await shot(mac, 'history-down', 300); await mac.getByRole('button', { name: 'Yes, turn it down' }).click(); await expect(mac.getByText('Your history is ready')).toHaveCount(0); expect((await call(mac, 'state')).past).toBe(null)
    await openMenu(mac); await mac.getByRole('button', { name: 'Settings', exact: true }).click()
    await mac.getByRole('tab', { name: 'Workspaces' }).click(); await mac.locator('.sheet .row').filter({ hasText: 'Project Health' }).click(); await shot(mac, 'space-top'); await mac.getByRole('button', { name: 'Megaphone' }).click(); await shot(mac, 'space-symbols'); await mac.getByRole('tab', { name: 'Recurring tasks' }).click(); await expect(mac.getByRole('checkbox', { name: 'Bring in what is new' })).toBeChecked(); await shot(mac, 'space-morning'); await mac.getByRole('button', { name: 'Save', exact: true }).click(); expect((await call(mac, 'state')).workspaces.find((x: { id: string }) => x.id === 'my-project-health').symbol).toBe('megaphone')
    await mac.getByRole('button', { name: 'Close', exact: true }).click(); await mac.getByRole('button', { name: 'Project Health workspace' }).click(); await expect(mac.getByText('Your morning update is ready')).toBeVisible({ timeout: 20_000 }); await expect(mac.getByText('Connected to GitHub')).toBeVisible(); await shot(mac, 'space-home')
    await openMenu(mac); await mac.getByRole('button', { name: 'Settings', exact: true }).click()
    await mac.getByRole('tab', { name: 'Claude' }).click(); await expect(mac.getByText('Your company\u2019s key', { exact: true })).toBeVisible(); await shot(mac, 'key'); await mac.getByRole('button', { name: 'Change key' }).click(); await mac.getByRole('button', { name: 'My own key' }).click(); await shot(mac, 'key-change')
    await mac.getByLabel('Your Own Claude API Key').fill('this-key-is-the-wrong-one'); await mac.getByRole('button', { name: 'Check and store it' }).click(); await expect(mac.getByText('was not accepted')).toBeVisible(); expect((await call(mac, 'state')).hasKey).toBe(true)
    await mac.getByLabel('Your Own Claude API Key').fill('another-ordinary-stand-in-key'); await mac.getByRole('button', { name: 'Check and store it' }).click(); await expect(mac.getByText('Your own key', { exact: true })).toBeVisible()
    await mac.getByRole('button', { name: 'Delete', exact: true }).click(); await shot(mac, 'key-delete', 400); await mac.getByRole('button', { name: 'Yes, delete it' }).click(); await expect(mac.getByRole('button', { name: 'Check and store it' })).toBeVisible()
  } finally { await app.close(); claude.close(); github.close(); w.done() }
})
