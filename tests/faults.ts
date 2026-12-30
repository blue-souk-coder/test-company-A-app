import type { Page } from '@playwright/test'

/** What is wrong with the screen as it stands, in words. */
export const faults = (page: Page, middle: string[], scrolls: boolean) => page.evaluate(([middle, scrolls]) => {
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
  for (const [n, a] of flat.entries()) for (const b of flat.slice(n + 1)) if (a.e.closest('.care-card,.reset') === b.e.closest('.care-card,.reset') /* A card lies over the screen on purpose */ && ![a.e, b.e].some((e) => e.matches('.care-card form>.primary')) /* It stays in reach while its card scrolls */ && a.i.l < b.i.r - 2 && b.i.l < a.i.r - 2 && a.i.t < b.i.b - 3 && b.i.t < a.i.b - 3) out.push(`${name(a.e)} touches ${name(b.e)}`)
  const said = document.querySelector('.story-words')?.getBoundingClientRect(), foot = document.querySelector('.story-dots button')?.getBoundingClientRect(); if (said && foot && foot.top + foot.height / 2 - said.bottom < 14) out.push(`the words come within ${Math.round(foot.top + foot.height / 2 - said.bottom)} of the dots`)
  return [...new Set(out)]
}, [middle, scrolls] as const)
