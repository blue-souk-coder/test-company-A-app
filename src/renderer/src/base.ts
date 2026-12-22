import { settle } from './night'

/** The Base: a house standing at the center of the map. Drawn as lines over the terrain, with the same camera. When the pulse leaves it, it turns into the house in the logo. */
export const BASE = { x: 0, z: -12, ground: 0.42 }
type P = [number, number, number]
const HALF = 0.72, DEEP = 1.02, WALL = 0.56, TOP = 1.26, FOOT = 0.13, OVER = 0.13
const LINE = '#EBCBA0'

export function base(c: CanvasRenderingContext2D, w: number, h: number, m: number[], eye: P, t: number, shown: number, night: number, /** Seconds since the pulse left */ since = -1) {
  if (shown <= 0) return
  const put = ([x, y, z]: P): [number, number] => { const X = BASE.x + x, Y = BASE.ground + y, Z = BASE.z + z, q = m[3]! * X + m[7]! * Y + m[11]! * Z + m[15]!; return [((m[0]! * X + m[4]! * Y + m[8]! * Z + m[12]!) / q * 0.5 + 0.5) * w, (0.5 - (m[1]! * X + m[5]! * Y + m[9]! * Z + m[13]!) / q * 0.5) * h] }
  const see: P = [eye[0] - BASE.x, eye[1] - BASE.ground, eye[2] - BASE.z]
  const path = (points: P[], close = true) => { c.beginPath(); points.forEach((p, i) => { const [x, y] = put(p); if (i) c.lineTo(x, y); else c.moveTo(x, y) }); if (close) c.closePath() }
  const faces = (points: P[]) => { const [a, b, d] = points as [P, P, P], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as P, v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]] as P; return (u[1] * v[2] - u[2] * v[1]) * (see[0] - a[0]) + (u[2] * v[0] - u[0] * v[2]) * (see[1] - a[1]) + (u[0] * v[1] - u[1] * v[0]) * (see[2] - a[2]) > 0 }
  // 0 when seen from the front, 1 when seen from straight above
  const steep = Math.min(1, Math.max(0, (see[1] / Math.hypot(...see) - 0.45) / 0.45)), above = steep * steep * (3 - 2 * steep), warm = Math.max(night, 0.75 * above)
  const [lx] = put([-HALF, 0, DEEP]), [rx] = put([HALF, 0, DEEP]), size = Math.abs(rx - lx), thick = Math.min(2.4, Math.max(1, size / 62))
  const face = (points: P[], fill: string | CanvasGradient, edge = 0.5, width = 0.6) => { if (!faces(points)) return false; path(points); c.globalAlpha = shown; c.fillStyle = fill; c.fill(); c.globalAlpha = shown * edge; c.strokeStyle = LINE; c.lineWidth = thick * width; c.stroke(); return true }
  c.save(); c.lineJoin = 'round'; c.lineCap = 'round'

  // Warm light on the ground and the water
  const [gx, gy] = put([0, 0.42, DEEP]), halo = c.createRadialGradient(gx, gy, 0, gx, gy, size * 1.7)
  halo.addColorStop(0, 'rgba(242,181,101,.30)'); halo.addColorStop(0.45, 'rgba(242,181,101,.09)'); halo.addColorStop(1, 'rgba(242,181,101,0)')
  c.globalAlpha = warm * shown; c.fillStyle = halo; // It spreads over the water, and rises only a little into the sky, which stays blue
  c.fillRect(gx - size * 1.7, gy, size * 3.4, size * 1.7); c.save(); c.translate(0, gy); c.scale(1, 0.5); c.translate(0, -gy); c.fillRect(gx - size * 1.7, gy - size * 1.7, size * 3.4, size * 1.7); c.restore()
  c.strokeStyle = '#F6C988'
  for (let i = 0; i < 15; i++) { const z = 3.1 + i * 0.27, half = (0.2 + i * 0.022) * (0.72 + 0.28 * Math.sin(t * 0.9 + i * 1.9)), off = 0.07 * Math.sin(t * 0.6 + i * 2.3); c.globalAlpha = night * shown * 0.5 * (1 - i / 15) ** 1.3; c.lineWidth = thick * 0.75; path([[off - half, -BASE.ground, z], [off + half, -BASE.ground, z]], false); c.stroke() }

  // The pulse lifts the walls into sand, and the sand comes to rest as the house in the logo
  const logo = shown, k = Math.min(1, Math.max(0, since / 1.3)), [hx, hy] = put([0, 0.03, DEEP + 0.2]); shown *= 1 - k * k * (3 - 2 * k)
  const turned = () => { const z = size / 505; c.save(); c.translate(hx, hy); c.scale(z, z); c.translate(-512, -783); settle(c, since, logo); c.restore() }
  if (shown < 0.004) { turned(); c.restore(); c.globalAlpha = 1; return }

  // Two broad steps with soft corners
  const ring = (x: number, z: number, y: number, r: number): P[] => [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([sx, sz], q) => Array.from({ length: 7 }, (_, i) => { const a = (q + i / 6) * Math.PI / 2; return [sx! * (x - r) + r * Math.cos(a), y, sz! * (z - r) + r * Math.sin(a)] as P }))
  for (const [grow, low, high] of [[0.32, 0, FOOT / 2], [0.18, FOOT / 2, FOOT]] as const) {
    for (let i = 0; i <= 4; i++) { path(ring(HALF + grow, DEEP + grow, low + (high - low) * i / 4, 0.16)); c.globalAlpha = shown; c.fillStyle = i < 4 ? '#1D1815' : '#161311'; c.fill(); if (i % 4 === 0) { c.globalAlpha = shown * (i ? 0.7 - 0.3 * above : 0.55 * (1 - above)); c.strokeStyle = LINE; c.lineWidth = thick * 0.55; c.stroke() } }
  }
  // Light from the doorway falls across the steps
  const [sx, sy] = put([0, FOOT, DEEP]), spill = c.createRadialGradient(sx, sy, 0, sx, sy, size * 0.6)
  spill.addColorStop(0, 'rgba(246,201,136,.55)'); spill.addColorStop(1, 'rgba(246,201,136,0)')
  path([[-0.17, FOOT, DEEP], [0.17, FOOT, DEEP], [0.5, FOOT, DEEP + 0.5], [-0.5, FOOT, DEEP + 0.5]]); c.globalAlpha = shown * warm * 0.8; c.fillStyle = spill; c.fill()
  const y0 = FOOT, y1 = FOOT + WALL, y2 = FOOT + TOP
  face([[HALF, y0, DEEP], [HALF, y0, -DEEP], [HALF, y1, -DEEP], [HALF, y1, DEEP]], '#12100E'); face([[-HALF, y0, -DEEP], [-HALF, y0, DEEP], [-HALF, y1, DEEP], [-HALF, y1, -DEEP]], '#12100E')

  const front: P[] = [[-HALF, y0, DEEP], [HALF, y0, DEEP], [HALF, y1, DEEP], [0, y2, DEEP], [-HALF, y1, DEEP]]
  const [, ft] = put([0, y2, DEEP]), [, fb] = put([0, y0, DEEP])
  if (faces(front)) {
    const wall = c.createLinearGradient(0, ft, 0, fb); wall.addColorStop(0, '#15120F'); wall.addColorStop(1, `rgb(${22 + 26 * night},${18 + 15 * night},${14 + 6 * night})`)
    face(front, wall, 0)
    // The walls carry contour lines too
    c.strokeStyle = LINE; c.lineWidth = thick * 0.38
    for (let i = 1; i < 14; i++) { const y = y0 + i * 0.09, half = y < y1 ? HALF : HALF * (y2 - y) / (y2 - y1); if (half < 0.06) break; c.globalAlpha = shown * 0.2; path([[-half, y, DEEP], [half, y, DEEP]], false); c.stroke() }
    // As in the logo: two pages meet at the spine, one in light and one in shade, and part into a tall doorway
    path([[0, y0, DEEP], [HALF, y0, DEEP], [HALF, y1, DEEP], [0, y2, DEEP]]); c.globalAlpha = shown * 0.34; c.fillStyle = '#080706'; c.fill()
    const TALL = 0.7, arch = Array.from({ length: 13 }, (_, i): P => [0.135 * (1 - (i / 12) ** 1.9), y0 + TALL * i / 12, DEEP]), door: P[] = [...arch, ...arch.slice(0, -1).reverse().map(([x, y, z]): P => [-x, y, z])]
    path([[0, y0 + TALL, DEEP], [0, y2, DEEP]], false); c.globalAlpha = shown * 0.5; c.strokeStyle = LINE; c.lineWidth = thick * 0.5; c.stroke()
    const [dx, dy] = put([0, y0 + 0.26, DEEP]), [, d0] = put([0, y0 + TALL, DEEP]), glow = c.createRadialGradient(dx, dy, 0, dx, dy, size * 0.62)
    glow.addColorStop(0, 'rgba(242,181,101,.55)'); glow.addColorStop(1, 'rgba(242,181,101,0)'); path(front); c.save(); c.clip(); c.globalAlpha = shown * night; c.fillStyle = glow; c.fillRect(dx - size, dy - size, size * 2, size * 2); c.restore()
    const lit = c.createLinearGradient(0, d0, 0, fb); lit.addColorStop(0, '#FFF3DC'); lit.addColorStop(1, '#F2B565')
    path(door); c.globalAlpha = shown * (0.35 + 0.65 * night); c.fillStyle = lit; c.fill()
  }
  if (see[2] > 0) { c.globalAlpha = shown; c.strokeStyle = LINE; c.lineWidth = thick * 2; for (const x of [-HALF, HALF]) { path([[x, y0, DEEP], [x, y1, DEEP]], false); c.stroke() } }
  // Roof: two slopes drawn in fine lines, one catching the light, with a lit ridge and the bold line from the logo
  const slope = (TOP - WALL) / HALF, ex = HALF + 0.1, ey = y1 - 0.1 * slope, z1 = DEEP + OVER, z0 = -DEEP - OVER, up = 0.05
  for (const side of [1, -1]) {
    const corners: P[] = [[side * ex, ey + up, side * z1], [side * ex, ey + up, -side * z1], [0, y2 + up, -side * z1], [0, y2 + up, side * z1]]
    if (!faces(corners)) continue
    const [ax, ay] = put([0, y2 + up, 0]), [bx, by] = put([side * ex, ey + up, 0]), tone = c.createLinearGradient(ax, ay, bx, by)
    tone.addColorStop(0, side < 0 ? '#3A2F25' : '#241D18'); tone.addColorStop(1, side < 0 ? '#1C1713' : '#120F0D')
    path(corners); c.globalAlpha = shown; c.fillStyle = tone; c.fill(); c.strokeStyle = LINE; c.lineWidth = thick * 0.5; c.globalAlpha = shown * 0.65; c.stroke()
    c.lineWidth = thick * 0.32
    for (let i = 1; i < 12; i++) { const k = i / 12, x = side * ex * k, y = y2 + up - (y2 - ey) * k; c.globalAlpha = shown * (side < 0 ? 0.5 : 0.32) * (1 - 0.55 * k); path([[x, y, z1], [x, y, z0]], false); c.stroke() }
  }
  if (above > 0) for (const [width, alpha, tint] of [[9, 0.1, '#F2B565'], [4.5, 0.2, '#F2B565'], [1.3, 1, '#FFE9C6']] as const) { c.globalAlpha = shown * above * alpha; c.strokeStyle = tint; c.lineWidth = thick * width; path([[0, y2 + up, z1 - 0.02], [0, y2 + up, z0 + 0.02]], false); c.stroke() }
  if (see[2] > 0) { c.globalAlpha = shown; c.strokeStyle = '#F6E3C8'; c.lineWidth = thick * (2.3 - 1.5 * above); path([[-ex, ey + up / 2, z1], [0, y2 + up / 2, z1], [ex, ey + up / 2, z1]], false); c.stroke() }
  if (since > 0) turned()
  c.restore(); c.globalAlpha = 1
}
