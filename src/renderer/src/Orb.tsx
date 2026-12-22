import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import type { Orbs } from '../../shared/types'
import { circles, cross, rand } from './Pulse'

const seedOf = (s: string) => [...s].reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) >>> 0, 7)
const ease = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t) }
const FIGURES = [cross, circles]
/** The four soft corners that make a circle a pebble: how far across, then how far down, each pair meets. */
const lobes = (seed: number, form: Orbs['form']) => [1, 2, 3, 4].map((k) => (form === 'pebble' ? 41 + Math.round(rand(seed % 9973, k) * 18) : 50)) as [number, number, number, number]
/** Where each grain comes to rest. On glass it follows the very edge, thicker here and thinner there, as sand gathers. By itself it takes one of the two figures. */
function rest(look: Orbs['look'], seed: number, n: number, [a, b, c, d]: [number, number, number, number]) {
  const x = new Float32Array(n), y = new Float32Array(n), tone = new Uint8Array(n), r = (i: number, k: number) => rand(i + seed % 9973, k), turn = r(3, 1) * 6.28
  if (look === 'sand') { const f = FIGURES[seed % 2]!(n); for (let i = 0; i < n; i++) { x[i] = f[i * 2]! * 0.8; y[i] = f[i * 2 + 1]! * 0.8; tone[i] = Math.floor(r(i, 4) * 3) } return { x, y, tone } }
  for (let i = 0; i < n; i++) {
    const w = r(i, 5) * Math.PI * 2, C = Math.cos(w), Z = Math.sin(w), across = (Z < 0 ? a : b) / 50 - 1, down = (C < 0 ? c : d) / 50 - 1 // The same quarter ellipses the browser rounds the glass with
    const cx = Z < 0 ? across : 1 - (100 - b) / 50, cy = down, rx = C < 0 ? cx + 1 : 1 - cx, ry = Z < 0 ? cy + 1 : 1 - cy
    const band = 0.045 + 0.05 * (0.5 + 0.5 * Math.sin(w * 2 + turn)) * (0.6 + 0.4 * Math.sin(w * 3 - turn * 2)), deep = r(i, 7) > 0.97 ? band + r(i, 8) * 0.16 : r(i, 6) ** 1.7 * band, k = 0.985 - deep
    x[i] = cx + C * rx * k - cx * (1 - k); y[i] = cy + Z * ry * k - cy * (1 - k); tone[i] = Math.floor(r(i, 4) * 3)
  }
  return { x, y, tone }
}
/** A chat's round icon: clear glass edged in sand, glass alone, or sand alone. It settles once, and stirs when the pointer comes near. */
export function Orb({ name, look, tint, size = 62, still, children }: { name: string; look: Orbs; tint?: Record<string, string>; size?: number; /** Already settled, for places with many icons. */ still?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLCanvasElement>(null), seed = seedOf(name), own = look.tint === 'own'
  const [a, b, down, right] = lobes(seed, look.form), shape = `${a}% ${100 - a}% ${100 - b}% ${b}% / ${down}% ${right}% ${100 - right}% ${100 - down}%`
  useEffect(() => {
    const c = ref.current; if (!c || look.look === 'glass') return
    const S = size, fine = Math.min(1, 0.5 + size / 124), d = Math.min(2, devicePixelRatio || 1), g = c.getContext('2d')!, n = Math.round(1500 * Math.min(1, (size / 62) ** 1.35)), at = rest(look.look, seed, n, lobes(seed, look.form)), quiet = matchMedia('(prefers-reduced-motion: reduce)').matches, host = c.closest('button') ?? c; c.width = c.height = S * d
    let id = 0, begun = performance.now() - (quiet || still ? 9000 : 0), stirred = -9e9
    const draw = (now: number) => {
      const css = getComputedStyle(c), sand = (lit: string) => (css.getPropertyValue(`--rim${lit}`) || css.getPropertyValue(`--sand${lit}`)).trim(), main = sand(''), tones = [sand('-lit'), main, main], since = (now - begun) / 1000, stir = (now - stirred) / 1000, sway = stir < 1.6 ? Math.sin(stir * 5.2) * Math.exp(-stir * 2.2) : 0
      g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, S, S)
      for (let k = 0; k < 3; k++) {
        g.fillStyle = tones[k]!
        for (let i = 0; i < n; i++) {
          if (at.tone[i] !== k) continue
          const fall = ease((since - rand(i, 9) * 0.7) / 0.9), r0 = rand(i, 10) * 0.9, a0 = rand(i, 11) * 6.28, X = at.x[i]!, Y = at.y[i]!
          // On glass the grains run around the edge as they settle, and never cross the clear middle
          const run = look.look === 'sand' ? 0 : (1 - fall) * (0.4 + 0.9 * rand(i, 11)), c0 = Math.cos(run), s0 = Math.sin(run)
          const x = (run ? X * c0 - Y * s0 : look.look === 'sand' ? Math.cos(a0) * r0 + (X - Math.cos(a0) * r0) * fall : X) + sway * 0.05 * Math.sin(Y * 6 + i), y = (run ? X * s0 + Y * c0 : look.look === 'sand' ? Math.sin(a0) * r0 + (Y - Math.sin(a0) * r0) * fall : Y) + sway * X * (look.look === 'sand' ? 0.05 : 0.2)
          // A figure is quieter in the middle, where the letters are
          g.globalAlpha = (0.35 + 0.6 * rand(i, 12)) * fall * (look.look === 'sand' ? 1 - 0.62 * Math.exp(-((x / 0.5) ** 2 + (y / 0.27) ** 2)) : 1); const s = (0.7 + 0.5 * rand(i, 13)) * fine
          g.fillRect(S / 2 + x * S / 2, S / 2 + y * S / 2, s, s)
        }
      }
      if (since < 1.8 || stir < 1.8) id = requestAnimationFrame(draw); else id = 0
    }
    const again = () => { if (quiet) return; stirred = performance.now(); if (!id) id = requestAnimationFrame(draw) }, themed = new MutationObserver(() => { if (!id) id = requestAnimationFrame(draw) })
    id = requestAnimationFrame(draw); host.addEventListener('pointerenter', again); themed.observe(document.documentElement, { attributeFilter: ['data-theme', 'data-sand', 'data-ground'] })
    return () => { cancelAnimationFrame(id); host.removeEventListener('pointerenter', again); themed.disconnect() }
  }, [look.look, look.form, seed, own, size, still])
  return <i className={`orb of-${look.look}${size < 62 ? ' mini' : ''}${own ? ' pearl' : ''}${own && tint ? ' person' : ''}`} data-tint={own ? undefined : look.tint} aria-hidden="true" style={{ borderRadius: shape, ...(size < 62 ? { width: size, height: size, fontSize: size * (size < 26 ? 0.4 : 0.34) } : {}), ...(own && tint ? tint : {}) } as CSSProperties}>{look.look !== 'glass' && <canvas ref={ref} />}{children}</i>
}
