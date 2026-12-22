/** The night the second opening and setup share: a soft sky, a few stars, and the map from the opening, very quiet. Also the logo. */
const rand = (i: number, k: number) => { const s = Math.sin(i * 91.7 + k * 271.3) * 43758.5453; return s - Math.floor(s) }

/** `lift` moves the map's center, `done` (0 to 1) brightens its rings one after another. */
export function sky(c: CanvasRenderingContext2D, w: number, h: number, t: number, lift = 0.41, done = 0, lines = 1) {
  c.clearRect(0, 0, w, h)
  for (let i = 0; i < 90; i++) { const r = 0.4 + rand(i, 3) ** 3 * 0.95; c.globalAlpha = (0.12 + 0.5 * rand(i, 4)) * (0.72 + 0.28 * Math.sin(t * (0.4 + rand(i, 5)) + i)); c.fillStyle = '#DCE6F5'; c.beginPath(); c.arc(rand(i, 1) * w, rand(i, 2) ** 1.3 * h * 0.9, r, 0, 7); c.fill() }
  const u = Math.min(h * 0.6, w * 0.36), cx = w / 2, cy = h * lift; c.lineWidth = 0.8; c.strokeStyle = '#8FB4E3'
  if (lines) for (let k = 0; k < 12; k++) {
    c.globalAlpha = 0.1 * (1 - k / 13) * (1 + 1.3 * Math.min(1, Math.max(0, done * 12 - k))); c.beginPath()
    for (let n = 0; n <= 100; n++) { const a = n / 100 * Math.PI * 2, d = 1 + 0.07 * Math.sin(2 * a + 0.8 + t * 0.06 + k * 0.1) + 0.05 * Math.sin(3 * a - t * 0.05 + k * 0.2), R = u * (0.62 + k * 0.2) * d, x = cx + Math.cos(a) * R * (h > w ? 1 : 1.35), y = cy + Math.sin(a) * R * 0.85; if (n) c.lineTo(x, y); else c.moveTo(x, y) }
    c.stroke()
  }
  c.globalAlpha = 1
}

/** The icon's own shape and the faint map inside it. Kept in step with scripts/icon.mjs. */
export const TILE = () => (tile ??= new Path2D((() => { const a = 100, b = 924, r = 185.4, k = [1.52866498, 1.08849296, 0.86840694, 0.63149379, 0.07491139, 0.37282383, 0.16905956].map((v) => v * r) as [number, number, number, number, number, number, number], corner = (f: (x: number, y: number) => number[]) => { const p = (x: number, y: number) => f(x, y).map((v) => v.toFixed(2)).join(' '); return `L${p(k[0], 0)}C${p(k[1], 0)} ${p(k[2], 0)} ${p(k[3], k[4])}C${p(k[5], k[6])} ${p(k[6], k[5])} ${p(k[4], k[3])}C${p(0, k[2])} ${p(0, k[1])} ${p(0, k[0])}` }; return `M512 100${corner((x, y) => [b - x, a + y])}${corner((x, y) => [b - y, b - x])}${corner((x, y) => [a + x, b - y])}${corner((x, y) => [a + y, a + x])}Z` })()))
export const RINGS = () => (rings ??= Array.from({ length: 7 }, (_, k) => { const p = new Path2D(); for (let i = 0; i <= 72; i++) { const a = i / 72 * Math.PI * 2, r = (330 + k * 62) * (1 + 0.05 * Math.sin(2 * a + 0.8 + k * 0.12) + 0.035 * Math.sin(3 * a - 1 + k * 0.17)); p[i ? 'lineTo' : 'moveTo'](512 + Math.cos(a) * r * 1.08, 520 + Math.sin(a) * r * 0.94) } p.closePath(); return p }))
let tile: Path2D | null = null, rings: Path2D[] | null = null
let mark: { page: Path2D; door: Path2D; paint: (c: CanvasRenderingContext2D) => Record<'lit' | 'shade' | 'door' | 'tile' | 'halo', CanvasGradient> } | null = null
/** The logo, exactly as scripts/icon.mjs draws it. */
export const MARK = () => (mark ??= {
  page: new Path2D('M512 240C444 312 344 372 268 414Q230 436 230 480V628Q230 672 274 676C356 684 420 704 466 752C466 642 479 560 512 484Z'),
  door: new Path2D('M512 484C479 560 466 642 466 752Q512 786 558 752C558 642 545 560 512 484Z'),
  paint: (c) => { const line = (x1: number, y1: number, x2: number, y2: number, a: string, b: string) => { const g = c.createLinearGradient(x1, y1, x2, y2); g.addColorStop(0, a); g.addColorStop(1, b); return g }, halo = c.createRadialGradient(512, 600, 0, 512, 600, 320); halo.addColorStop(0, 'rgba(242,181,101,.3)'); halo.addColorStop(1, 'rgba(242,181,101,0)'); return { lit: line(250, 290, 520, 730, '#FAE6C8', '#C79A65'), shade: line(504, 280, 264, 700, '#B98A57', '#84603A'), door: line(0, 484, 0, 770, '#FFFBF3', '#F8C27A'), tile: line(347, 100, 677, 924, '#1A2D4C', '#050912'), halo } }
})
