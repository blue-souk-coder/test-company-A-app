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

let mark: { house: Path2D; door: Path2D } | null = null
/** The logo, exactly as scripts/icon.mjs draws it: one line for the walls and roof, and a lit doorway. */
export const MARK = () => (mark ??= { house: new Path2D('M404 764H318Q274 764 274 721V474Q274 450 294 433L481 267Q512 241 543 267L730 433Q750 450 750 474V721Q750 764 706 764H620'), door: new Path2D('M512 435C468 560 442 668 442 783H582C582 668 556 560 512 435Z') })
/** The sand the house is made of: the walls and roof, then the doorway. scripts/icon.mjs lays the same grains. */
type Sand = { house: Path2D; door: Path2D; each: [x: number, y: number, lean: number, half: number, door: boolean][] }
let sand: Sand | null = null
export const GRAINS = () => (sand ??= (() => { const c = document.createElement('canvas').getContext('2d')!, m = MARK(), out: Sand = { house: new Path2D(), door: new Path2D(), each: [] }, r = (i: number, k: number) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s) }; c.lineCap = c.lineJoin = 'round'
  // Thick in the middle, with a few loose grains at the edges
  for (let k = 0, n = 0; n < 9000 && k < 120000; k++) { const x = 240 + r(k, 21) * 544, y = 215 + r(k, 22) * 580; c.lineWidth = r(k, 25) < 0.8 ? 32 : r(k, 25) < 0.96 ? 42 : 54; const p = c.isPointInPath(m.door, x, y) ? out.door : c.isPointInStroke(m.house, x, y) ? out.house : null; if (!p) continue; const a = r(k, 23) * Math.PI, l = 0.8 + 2 * r(k, 24); p.moveTo(x - Math.cos(a) * l, y - Math.sin(a) * l); p.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); out.each.push([x, y, a, l, p === out.door]); n++ } return out })())
/** Draws it in white gold sand, with nothing behind it. `open` is how far the light in the doorway has come up. */
export function home(c: CanvasRenderingContext2D, a: number, open = 1) {
  const { house, door } = MARK(), g = GRAINS(), line = (x1: number, y1: number, x2: number, y2: number, from: string, to: string) => { const g = c.createLinearGradient(x1, y1, x2, y2); g.addColorStop(0, from); g.addColorStop(1, to); return g }, gold = line(290, 240, 740, 780, '#FFFDF5', '#DECBA3'), light = line(0, 435, 0, 783, '#FFFFFF', '#F0DCB2')
  c.lineCap = c.lineJoin = 'round'; c.strokeStyle = gold; c.globalAlpha = a * 0.26; c.lineWidth = 32; c.stroke(house); c.globalAlpha = a; c.lineWidth = 3; c.stroke(g.house)
  c.globalAlpha = a * open * 0.34; c.fillStyle = light; c.fill(door); c.globalAlpha = a * (0.35 + 0.65 * open); c.strokeStyle = light; c.stroke(g.door)
}
/** The same house, coming together out of loose sand. `since` counts from the moment the pulse leaves; it is whole after about three seconds. */
export function settle(c: CanvasRenderingContext2D, since: number, a: number) {
  if (since <= 0) return
  if (since > 3) return home(c, a)
  const r = (i: number, k: number) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s) }, soft = (x: number) => { const v = Math.min(1, Math.max(0, x)); return v * v * (3 - 2 * v) }, paths = Array.from({ length: 8 }, () => new Path2D())
  GRAINS().each.forEach(([x, y, lean, half, door], i) => {
    const calm = soft((since - 0.1 - 0.9 * r(i, 31)) / 1.9); if (calm < 0.02) return
    const away = 1 - calm, turn = r(i, 32) * 6.283 + away * 1.6, far = away * away * (40 + 190 * r(i, 33)), X = x + Math.cos(turn) * far, Y = y + Math.sin(turn) * far * 0.7 - away * away * 40, tilt = lean + away * 4 * (r(i, 34) - 0.5), p = paths[(door ? 4 : 0) + Math.min(3, Math.floor(calm * 4))]!
    p.moveTo(X - Math.cos(tilt) * half, Y - Math.sin(tilt) * half); p.lineTo(X + Math.cos(tilt) * half, Y + Math.sin(tilt) * half)
  })
  const whole = soft((since - 1.9) / 0.6), loose = 1 - soft((since - 2.5) / 0.5); c.lineCap = 'round'; c.lineWidth = 3; paths.forEach((p, k) => { c.globalAlpha = a * loose * [0.2, 0.45, 0.72, 0.95][k % 4]!; c.strokeStyle = k < 4 ? '#F0E6D0' : '#F8EACB'; c.stroke(p) }); if (whole) home(c, a * whole)
}
