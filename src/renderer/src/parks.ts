import { circle, clamp, cut, limb, noise, rand, smooth, soft, span, stage, stiff, within, type Runs } from './pen'

/** National parks and a cottage. What each is about stands at the lower left, where the drawing is clearest, and only quiet land runs on to the right. */
export type Stage = ReturnType<typeof stage>
const line = (x0: number, x1: number, y: (x: number) => number, step = 9): number[] => Array.from({ length: Math.ceil((x1 - x0) / step) + 1 }, (_, i) => { const x = Math.min(x1, x0 + i * step); return [x, y(x)] }).flat()
/** The height of a skyline given by a few points, with the small breaks rock has. */
const skyline = (p: number[], rough: number, k: number) => (x: number) => { let i = 0; while (i < p.length - 4 && x > p[i + 2]!) i += 2; const t = clamp((x - p[i]!) / (p[i + 2]! - p[i]!)); return p[i + 1]! + (p[i + 3]! - p[i + 1]!) * t + rough * (noise(x / 17, k) + 0.5 * noise(x / 6, k + 3) - 0.75) }
const under = (top: number[], foot: number) => [...top, top[top.length - 2]!, foot, top[0]!, foot]
/** A wall of rock: its skyline, and under every drop in it a few upright breaks and the ledge the drop stands on. */
export function rock(s: Stage, pts: number[], foot: number, { rough = 7, k = 1, fine = 1, beds = [] as number[] } = {}) {
  const x0 = pts[0]!, x1 = pts[pts.length - 2]!, sky = skyline(pts, rough, k), top = line(x0, x1, sky, 6), lines: Runs = []
  for (let i = 0; i < pts.length - 2; i += 2) {
    const ax = pts[i]!, ay = pts[i + 1]!, bx = pts[i + 2]!, by = pts[i + 3]!, h = Math.abs(by - ay), w = bx - ax, inn = by > ay ? -1 : 1, hx = by > ay ? ax : bx, lx = by > ay ? bx : ax, hy = Math.min(ay, by), ly = Math.max(ay, by), n = h > 0.9 * w && h > 22 ? 2 + Math.round(fine * (1 + 2.4 * rand(i, k))) : 0; let room = 0; while (room < 90 && sky(hx + inn * (room + 6)) < (hy + ly) / 2) room += 6
    for (let q = 1; q <= n; q++) { const out = q * 9 + 7 * rand(q, i + k), o = inn * out; if (out > room * 0.5) break; const a = hy + h * 0.5 * rand(q, i + k + 1), b = ly - h * 0.12 * q * rand(q, i + k + 2) + 6; lines.push(Array.from({ length: 6 }, (_, j) => { const t = j / 5, y = a + (b - a) * t; return [hx + (lx - hx) * (y - hy) / h * 0.72 + o + 5 * (noise(t * 3, q + i) - 0.5), y] }).flat()) }
    if (n) { const long = 34 + 86 * rand(i, k + 5) * fine; lines.push(...cut([line(Math.min(lx, lx + inn * long), Math.max(lx, lx + inn * long), (x) => ly + 5 * (noise(x / 15, i + k) - 0.5) - 0.05 * inn * (x - lx), 6)], (x) => noise(x / 34, i + k) > 0.2)) }
  }
  beds.forEach((y, i) => lines.push(...cut([line(x0, x1, (x) => y + 7 * (noise(x / 44, i + k) - 0.5) + 3 * (noise(x / 11, i + k + 9) - 0.5), 8)], (x) => noise(x / 70 + i * 3.7, k + i) > 0.44)))
  s.add([top, ...cut(lines, (x, y) => x > x0 && x < x1 && y > sky(x) + 6 && y < foot)], under(top, foot))
}
/** A fir, drooping a little at every branch. */
export function pine(s: Stage, x: number, y: number, h: number, k: number) {
  const n = Math.max(6, Math.round(h / 17)), side = (f: number) => span(0, 1, n).slice(1).flatMap((t, i) => { const v = y - h * (1 - 0.93 * t ** 0.94), w = h * 0.2 * t ** 0.8 * (0.8 + 0.4 * rand(i, k + f)); return [x + f * w, v + h * 0.012, x + f * w * 0.42, v - h * 0.006] }), left = side(-1), right = side(1), back: number[] = []; for (let i = right.length - 2; i >= 0; i -= 2) back.push(right[i]!, right[i + 1]!)
  const shape = [x, y - h, ...left, ...back, x, y - h], low = y - h * 0.075
  s.add([stiff(shape), [x - h * 0.014, low, x - h * 0.014, y], [x + h * 0.014, low, x + h * 0.014, y], ...span(0.22, 0.86, Math.max(3, n >> 1)).flatMap((t, i) => { const v = y - h * (1 - 0.93 * t), w = h * 0.085 * t * (0.7 + 0.6 * rand(i, k)); return [[x - w, v + h * 0.03, x, v, x + w * 0.9, v + h * 0.026]] })], shape, [x - h * 0.014, low, x + h * 0.014, low, x + h * 0.014, y, x - h * 0.014, y])
}
/** A leafy tree or a low bush: one line of round clumps, and a few more inside it. */
function bush(s: Stage, x: number, y: number, r: number, k: number, trunk = 0) {
  const cy = y - trunk - r * 0.62, n = 8, puffs = (R: number, a0: number, a1: number, m: number) => { const c = Array.from({ length: m + 1 }, (_, i) => { const a = a0 + (a1 - a0) * (i + (i && i < m ? 0.5 * (rand(i, k) - 0.5) : 0)) / m; return [x + Math.cos(a) * R, cy + Math.sin(a) * R * 0.74] as const }); return c.slice(1).flatMap(([bx, by], i) => { const [ax, ay] = c[i]!, h = Math.hypot(bx - ax, by - ay) / 2, t = Math.atan2(by - ay, bx - ax); return span(0, 1, 9).flatMap((q) => { const u = -Math.cos(q * Math.PI) * h, v = -Math.sin(q * Math.PI) * h * 0.72; return [(ax + bx) / 2 + u * Math.cos(t) - v * Math.sin(t), (ay + by) / 2 + u * Math.sin(t) + v * Math.cos(t)] }) }) }
  const shape = puffs(r * 0.86, 0.4 + rand(k, 1), 0.4 + rand(k, 1) + Math.PI * 2, n)
  s.add([shape, puffs(r * 0.5, Math.PI * 1.12, Math.PI * 1.72, 2), ...(r > 26 ? [puffs(r * 0.44, Math.PI * 1.9, Math.PI * 2.3, 2)] : [])], shape)
  if (trunk) s.add([[x - r * 0.07, cy + r * 0.5, x - r * 0.11, y], [x + r * 0.07, cy + r * 0.5, x + r * 0.11, y]])
}

/** The Watchman above the Virgin River */
export const zion = () => {
  const s = stage(), foot = 1420
  const mid = (t: number) => 492 - 214 * t + 104 * Math.sin(t * 6.4 + 0.1) * (0.5 + 0.5 * t), wide = (t: number) => 5 + 78 * t ** 1.5, Y = (t: number) => foot + 200 * t ** 1.25, ts = span(0, 1, 60)
  const bank = (f: number) => ts.flatMap((t) => [mid(t) + f * wide(t) * (1 + 0.1 * noise(t * 9, f + 4)), Y(t)]), left = bank(-1), right = bank(1), back: number[] = []; for (let i = right.length - 2; i >= 0; i -= 2) back.push(right[i]!, right[i + 1]!)
  const water = [...left, ...back], flow = [-0.62, -0.3, 0.02, 0.34, 0.66].flatMap((f, i) => cut([bank(f)], (_, y) => y > foot + 26 + 14 * (i % 2) && noise(y / 21, i * 5) > 0.36))
  for (const [x, y, r, t] of [[60, 1606, 46, 14], [16, 1590, 40, 12], [112, 1596, 34, 10], [150, 1520, 30, 12], [116, 1512, 26, 8], [600, 1570, 42, 14], [650, 1586, 50, 16], [556, 1580, 34, 10], [448, 1486, 23, 8], [70, 1478, 28, 10], [38, 1484, 24, 8], [840, 1572, 46, 14], [890, 1580, 38, 12], [610, 1474, 24, 8], [650, 1478, 30, 8], [250, 1448, 17, 5], [274, 1446, 13, 4], [330, 1440, 13, 4], [546, 1440, 16, 5], [570, 1442, 13, 4], [900, 1480, 30, 8], [1040, 1536, 40, 12]] as const) if (!within(water, x, y)) bush(s, x, y, r, x, t)
  s.add([left, right, ...flow]); s.add([line(-20, 1320, (x) => foot + 14 * noise(x / 90, 2))], [-20, foot + 6, 1320, foot + 6, 1320, 1700, -20, 1700])
  // The wall at the edge of the window, the Watchman, then the canyon beyond it
  rock(s, [-20, 1060, 40, 1066, 58, 1120, 84, 1136, 98, 1230, 122, 1256, 134, 1330, 168, 1372, 196, 1424], 1440, { k: 5, beds: [1172, 1300, 1386] })
  rock(s, [96, 1424, 150, 1330, 182, 1306, 196, 1236, 216, 1212, 228, 1130, 244, 1096, 252, 1010, 268, 962, 282, 940, 298, 958, 306, 1008, 326, 1030, 338, 1094, 366, 1116, 380, 1178, 412, 1202, 428, 1270, 470, 1296, 500, 1356, 560, 1424], 1440, { rough: 9, k: 11, fine: 1.5, beds: [1052, 1140, 1232, 1312, 1352, 1390] })
  rock(s, [470, 1424, 520, 1330, 560, 1306, 578, 1214, 610, 1190, 640, 1196, 660, 1140, 720, 1128, 780, 1136, 800, 1170, 850, 1180, 880, 1130, 960, 1112, 1080, 1118, 1320, 1104], 1440, { k: 21, fine: 1.3, beds: [1226, 1318, 1372] })
  rock(s, [-20, 1210, 60, 1190, 130, 1176, 180, 1190, 230, 1160, 400, 1168, 440, 1200, 500, 1192, 560, 1240, 700, 1230], 1440, { k: 31, beds: [1226] })
  return s.runs
}

/** Half Dome over the valley */
export const yosemite = () => {
  const s = stage()
  for (const [x, y, h] of [[34, 1640, 330], [116, 1650, 226], [172, 1660, 300], [250, 1662, 190], [318, 1668, 236], [408, 1664, 170], [474, 1672, 214], [566, 1668, 160], [640, 1676, 206], [740, 1670, 166], [826, 1680, 204], [930, 1676, 160], [1020, 1680, 190], [1120, 1680, 150]] as const) pine(s, x, y, h, x)
  for (let i = 0; i < 40; i++) { const x = -10 + i * 33 + 13 * rand(i, 2); pine(s, x, 1508 + 12 * rand(i, 5) - 8 * Math.sin(x / 130), 46 + 34 * rand(i, 6), i + 40) }
  s.add([line(-20, 1320, (x) => 1500 + 8 * Math.sin(x / 130))], [-20, 1502, 1320, 1502, 1320, 1700, -20, 1700])
  // The sheer face at the left, the round back at the right, and the brow between them
  const front = [150, 1348, 158, 1290, 170, 1226, 176, 1160, 186, 1100, 192, 1054, 206, 1016, 226, 994], back = [226, 994, 262, 978, 304, 976, 346, 988, 386, 1014, 420, 1052, 450, 1104, 472, 1164, 490, 1226, 516, 1286, 552, 1340], edge = soft([226, 994, 236, 1030, 238, 1082, 254, 1140, 262, 1202, 288, 1262, 304, 1340]), dome = [...soft(front), ...soft(back)], whole = [...dome, 552, 1500, 150, 1500], brow = (y: number) => { let i = 0; while (i < edge.length - 4 && edge[i + 3]! < y) i += 2; return edge[i]! }
  // The stone peels away in shells, so its curves run with its own outline
  const shells = [0.93, 0.83, 0.71, 0.57, 0.41].flatMap((f, i) => cut([soft(back.map((v, q) => q % 2 ? 1370 + (v - 1370) * f : 318 + (v - 318) * f))], (x, y) => x > brow(y) + 12 + 40 * noise(i * 3.1) && y < 1344 && noise(x / 36 + y / 47, i * 7) > 0.27))
  const seams = Array.from({ length: 10 }, (_, i) => { const t = (i + 0.8) / 11, a = 1030 + 70 * rand(i, 3), b = a + 90 + 170 * rand(i, 4); return Array.from({ length: 10 }, (_, q) => { const y = a + (b - a) * q / 9, l = 206 - 56 * clamp((y - 1016) / 330) ** 0.8, r = brow(y); return [l + (r - l) * t + 4 * (noise(q * 0.6, i) - 0.5), y] }).flat() })
  const step = rock
  step(s, [-20, 1364, 60, 1350, 120, 1322, 186, 1312, 240, 1332, 330, 1340, 430, 1326, 500, 1306, 530, 1340, 610, 1352, 660, 1376, 760, 1362, 780, 1392, 880, 1398, 1000, 1374, 1320, 1400], 1520, { rough: 9, k: 6, beds: [1392, 1436] })
  s.add([dome, edge, ...shells, ...cut(seams, (x, y) => within(whole, x, y))], whole)
  // A fall at the right of the dome, then the high country
  const fall = [[-5, 0], [5, 0], [-1.5, 6], [2, 14]].map(([d, y]) => Array.from({ length: 16 }, (_, i) => [668 + d! + 3 * noise(i * 0.7, d! + 6) + d! * i * 0.06, 1216 + y! + i * 9.4]).flat()); s.add(fall, [662, 1212, 674, 1212, 680, 1360, 656, 1360])
  step(s, [470, 1330, 500, 1250, 560, 1236, 590, 1190, 620, 1184, 640, 1212, 696, 1210, 716, 1150, 740, 1112, 770, 1108, 786, 1160, 800, 1212, 860, 1226, 880, 1270, 960, 1282, 1000, 1240, 1080, 1236, 1100, 1290, 1320, 1300], 1520, { rough: 8, k: 14, fine: 1.8, beds: [1300, 1346] })
  step(s, [-20, 1120, 30, 1112, 52, 1130, 66, 1200, 96, 1216, 112, 1280, 160, 1300, 200, 1330], 1520, { rough: 7, k: 25, fine: 1.6, beds: [1240, 1310] })
  step(s, [380, 1150, 470, 1130, 520, 1096, 560, 1110, 640, 1080, 700, 1104, 800, 1090, 900, 1120, 1320, 1130], 1520, { rough: 9, k: 27, fine: 0.6 })
  return s.runs
}

/** Delicate Arch on its bowl of stone */
export const arches = () => {
  const s = stage(), X = 262, F = 1436, Z = 4.05, on = (p: number[]) => p.map((v, i) => i % 2 ? F - v * Z : X + v * Z)
  const outer = soft(on([-39, -3, -37, 6, -33, 14, -36, 24, -33, 34, -32, 42, -35, 52, -36, 64, -33, 76, -25, 87, -13, 94, 0, 97, 12, 99, 24, 93, 32, 81, 34, 68, 32, 56, 37, 45, 35, 33, 39, 21, 37, 10, 42, -3]), false, 5), inner = soft(on([21, -3, 22, 10, 24, 22, 20, 34, 23, 45, 21, 57, 17, 69, 8, 78, -3, 81, -14, 77, -21, 67, -24, 55, -24, 46, -26, 38, -23, 28, -23, 18, -20, 8, -22, -3]), false, 5), arch = [...outer, ...inner]
  const slab = (x: number) => F + 4 + 16 * Math.sin(x / 150 + 2.4) + 58 * smooth(430, 760, x) - 36 * smooth(120, -20, x)
  // Bare rock, swept into curves
  const stones = [line(-20, 1320, slab), ...span(0.09, 1, 11).map((t, k) => line(-20, 1320, (x) => slab(x) + 190 * t ** 1.25 + (26 * Math.sin(x / 210 + k * 0.34) + 9 * noise(x / 90, k)) * t))]
  s.add(stones.flatMap((r, k) => k ? cut([r], (x) => noise(x / 120 + k * 2.3, k) > 0.24) : [r]), [...line(-20, 1320, slab), 1320, 1720, -20, 1720])
  s.add([outer, inner, ...[8, 13, 25, 30, 36, 48, 53, 63, 70, 77, 84, 90].map((h, i) => line(X - 180, X + 180, (x) => F - h * Z + 3.5 * Math.sin(x / 33 + i) + 0.0011 * (x - X) ** 2 * (h > 66 ? 1.4 : 0.15), 6)).flatMap((r, i) => cut([r], (x, y) => within(arch, x, y) && noise(x / 26, i) > 0.22)), ...[[-29, 5, 22], [31, 8, 26], [28, 48, 62], [12, 84, 93]].map(([x, a, b], i) => Array.from({ length: 7 }, (_, q) => [X + x! * Z + 5 * noise(q * 0.8, i), F - (a! + (b! - a!) * q / 6) * Z]).flat())], arch)
  for (const [x, y, r] of [[560, 1510, 22], [604, 1520, 15], [78, 1424, 16], [820, 1540, 22]] as const) bush(s, x, y, r, x)
  rock(s, [-20, 1300, 60, 1290, 92, 1296, 104, 1336, 150, 1344, 200, 1372], 1500, { k: 3, beds: [1352] })
  rock(s, [430, 1380, 470, 1350, 484, 1300, 560, 1292, 640, 1296, 654, 1336, 700, 1348, 740, 1392, 1320, 1400], 1560, { k: 8, fine: 1.4, beds: [1364, 1400] })
  rock(s, [-20, 1366, 260, 1360, 420, 1352, 800, 1350, 820, 1310, 960, 1304, 976, 1346, 1320, 1350], 1560, { k: 12, rough: 4 })
  // The La Sal mountains, seen through it as well as beside it
  rock(s, [-20, 1262, 70, 1232, 120, 1246, 190, 1204, 236, 1180, 262, 1194, 300, 1166, 330, 1190, 380, 1222, 450, 1196, 500, 1224, 600, 1240, 700, 1216, 800, 1250, 1320, 1270], 1560, { rough: 9, k: 17 })
  s.add([circle(472, 1030, 32), circle(472, 1030, 41), circle(472, 1030, 53)])
  return s.runs
}

/** Steps of cliff and slope, one butte behind another, to the far rim */
export const canyon = () => {
  const s = stage(), STEPS = [[0, 0], [3, 22], [25, 34], [29, 66], [66, 82], [70, 116], [114, 134], [119, 174], [182, 196], [188, 236], [286, 264], [293, 306], [410, 340], [418, 390], [560, 424], [566, 476]] as const
  const butte = (x: number, y: number, z: number, cap: number, k: number, foot: number) => {
    const half = (f: number) => { let out = cap; return STEPS.flatMap(([w, d], i) => { out += (w - (STEPS[i - 1]?.[0] ?? 0)) * z * (0.45 + 1.1 * rand(i, k + f)); return [x + f * out, y + d * z + (i > 1 ? 9 * z * (rand(i, k + f + 5) - 0.5) : 4 * f * (rand(k, 3) - 0.5))] }) }, l = half(-1), r = half(1), left: number[] = []; for (let i = l.length - 2; i >= 0; i -= 2) left.push(l[i]!, l[i + 1]!)
    const shape = [...left, ...r], solid = [...shape, r[r.length - 2]!, foot, l[l.length - 2]!, foot], lines: Runs = [stiff(shape)]
    // Every bed wraps in and out of the side canyons, and the cliffs carry short upright strokes
    STEPS.slice(1).forEach(([, d], i) => { const Y = y + d * z, bay = (v: number) => z * (13 * Math.abs(Math.sin(v / (37 * z) + k + 2.6 * noise(v / 80, k) + i * 0.09)) + 7 * noise(v / 19, i)); lines.push(line(x - cap - 610 * z, x + cap + 610 * z, (v) => Y - 8 * z + bay(v), 6)); if (!(i % 2)) for (let v = x - cap - 610 * z; v < x + cap + 610 * z; v += 11 + 9 * rand(Math.round(v), k)) { const h = (d - STEPS[i]![1]) * z; if (rand(Math.round(v), k + 2) > 0.3) lines.push([v, Y - h + bay(v) + 1, v + 1, Y - h * (0.15 + 0.5 * rand(Math.round(v), 7)) + bay(v)]) } })
    s.add([lines[0]!, ...cut(lines.slice(1), (a, b) => within(solid, a, b))], solid)
  }
  // The rim you stand on, with one old juniper
  const rim = [-20, 1476, 60, 1470, 128, 1478, 176, 1488, 190, 1520, 236, 1530, 252, 1566, 306, 1578, 326, 1612, 400, 1640], bole = limb([96, 1482, 92, 1440, 108, 1404, 96, 1366, 112, 1336], 9, 3), bough = [limb([104, 1408, 130, 1386, 160, 1380], 5, 2), limb([97, 1384, 70, 1362, 52, 1358], 4.5, 2)]
  for (const [x, y, r] of [[112, 1360, 38], [154, 1374, 30], [72, 1366, 31], [186, 1398, 22], [38, 1384, 22], [132, 1332, 27], [92, 1334, 25]] as const) bush(s, x, y, r, x)
  s.add([bole, ...bough, soft([92, 1476, 90, 1442, 104, 1406, 96, 1372]), soft([98, 1470, 97, 1444, 110, 1412])], bole, ...bough)
  rock(s, rim, 1720, { beds: [1512, 1560], k: 4, rough: 6, fine: 1.4 })
  butte(360, 1150, 0.96, 30, 3, 1720); butte(690, 1296, 0.84, 74, 8, 1720); butte(130, 1216, 0.7, 56, 13, 1720); butte(1010, 1240, 0.86, 70, 17, 1720); butte(540, 1150, 0.6, 26, 23, 1720); butte(850, 1130, 0.6, 90, 29, 1720)
  // The far rim, almost level
  rock(s, [-20, 1092, 200, 1086, 420, 1090, 640, 1082, 660, 1096, 900, 1090, 1320, 1094], 1720, { beds: [1102, 1114, 1134, 1150, 1184], k: 33, rough: 4 })
  s.add([circle(392, 1000, 36), circle(392, 1000, 46)])
  return cut(s.runs, (x) => x < 1330)
}

/** A cottage with a vine climbing its trellis, and a creek that goes under a small stone bridge */
export const cottage = () => {
  const s = stage(), G = 1492, leaf = (x: number, y: number, a: number, r: number): Runs => [[0, 1, 2, 3, 4, 5, 6, 7, 8].flatMap((i) => { const t = i / 8, w = Math.sin(t * Math.PI) ** 0.75 * r * 0.36; return [x + Math.cos(a) * r * t - Math.sin(a) * w, y + Math.sin(a) * r * t + Math.cos(a) * w] }).concat([7, 6, 5, 4, 3, 2, 1, 0].flatMap((i) => { const t = i / 8, w = Math.sin(t * Math.PI) ** 0.75 * r * 0.36; return [x + Math.cos(a) * r * t + Math.sin(a) * w, y + Math.sin(a) * r * t - Math.cos(a) * w] })), [x, y, x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7]]
  const rose = (x: number, y: number, r: number, k: number) => { const ring = (q: number, n: number) => Array.from({ length: 25 }, (_, i) => { const a = i / 24 * Math.PI * 2; return [x + Math.cos(a) * r * q * (1 + 0.09 * Math.cos(n * a + k)), y + Math.sin(a) * r * q * (1 + 0.09 * Math.cos(n * a + k))] }).flat(); s.add([ring(1, 5), ring(0.62, 4), ring(0.27, 3)], ring(1, 5)) }
  const green = (x: number, y: number, a: number, r: number) => { const l = leaf(x, y, a, r); s.add(l, l[0]!) }
  // Tall flowers along the front
  for (let k = -1; k < 34; k++) { const x = -6 + k * 44 + 16 * rand(k, 1), h = (74 + 62 * rand(k, 2)) * (x > 330 ? 0.72 : 1); if (x > 640 && x < 900) continue; const y = 1612, tx = x + 16 * (rand(k, 3) - 0.5), stem = soft([x, y, x + (tx - x) * 0.2, y - h * 0.5, tx, y - h]), kind = (k + 3) % 3
    if (kind === 0) rose(tx, y - h, 13, k); else if (kind === 1) for (let m = 0; m < 7; m++) { const v = y - h + m * 8.5, r = 4 + m * 0.75; for (const f of [-1, 1]) { const c = circle(tx + f * r * 0.9 - (tx - x) * m * 0.02, v, r, 12); s.add([c], c) } } else { for (let m = 0; m < 9; m++) green(tx + Math.cos(m / 9 * 6.283) * 4, y - h + Math.sin(m / 9 * 6.283) * 4, m / 9 * 6.283, 13); s.add([circle(tx, y - h, 4, 12)]) }
    for (let m = 0; m < 3; m++) green(x + (tx - x) * 0.2 * (m + 1) / 2, y - h * (0.2 + 0.2 * m), -Math.PI / 2 + (m % 2 ? 1 : -1) * 0.85, 22); s.add([stem]) }
  // The trellis on the gable, and what climbs it
  const L = 104, W = 112, T = 1268, vines = [[L + 20, G, L + 34, 1440, L + 14, 1392, L + 46, 1340, L + 30, 1290, L + 60, 1240, L + 54, 1190, L + 92, 1140, L + 118, 1092], [L + 88, G, L + 76, 1430, L + 98, 1374, L + 70, 1320, L + 96, 1262, L + 84, 1206, L + 128, 1176, L + 178, 1180, L + 224, 1206], [L + 54, G, L + 58, 1446, L + 40, 1400, L + 66, 1350]].map((v) => soft(v, false, 9))
  vines.forEach((v, k) => { const n = v.length / 2; for (let i = 4; i < n - 1; i += 2) { const x = v[i * 2]!, y = v[i * 2 + 1]!, a = Math.atan2(v[i * 2 + 3]! - y, v[i * 2 + 2]! - x), f = i % 4 ? 1 : -1; if (i % 10 === 4 && y < G - 40) rose(x + Math.cos(a + f * 1.4) * 15, y + Math.sin(a + f * 1.4) * 15, 10 + 3 * rand(i, k), i); green(x, y, a + f * (0.7 + 0.5 * rand(i, k)), 19 + 8 * rand(i, k + 4)) } })
  s.add(vines.flatMap((v) => [v, v.map((q, i) => i % 2 ? q : q + 3)]))
  const slat = (x0: number, y0: number, x1: number, y1: number, w = 2.6) => { const r = Math.hypot(x1 - x0, y1 - y0), a = -(y1 - y0) / r * w, b = (x1 - x0) / r * w, p = [x0 + a, y0 + b, x1 + a, y1 + b, x1 - a, y1 - b, x0 - a, y0 - b, x0 + a, y0 + b]; s.add([stiff(p)], p) }
  for (const x of [0, 0.25, 0.5, 0.75, 1]) slat(L + W * x, G, L + W * x, T - 26 * Math.sin(x * Math.PI) - 4, x % 1 ? 2.2 : 3.4); for (let y = T + 18; y < G - 10; y += 38) slat(L - 7, y, L + W + 7, y, 2.2); s.add([soft([L, T, L + W / 2, T - 32, L + W, T])])
  // Two bushes, the path, then the house
  bush(s, 40, G + 24, 46, 3); bush(s, 262, G + 14, 30, 8); bush(s, 446, G + 14, 32, 12); bush(s, 636, G + 12, 40, 15)
  const box = (x: number, y: number, w: number, h: number) => [x, y, x + w, y, x + w, y + h, x, y + h, x, y], pane = (x: number, y: number, w: number, h: number) => { const p = box(x, y, w, h); s.add([stiff(p), stiff(box(x + 4, y + 4, w - 8, h - 8)), [x + w / 2, y + 4, x + w / 2, y + h - 4], [x + 4, y + h / 3, x + w - 4, y + h / 3], [x + 4, y + h * 2 / 3, x + w - 4, y + h * 2 / 3], stiff(box(x - 5, y + h, w + 10, 6))], p, box(x - 5, y + h, w + 10, 6)) }
  const thatch = (edge: number[], from: number[], n: number, k: number) => { const m = edge.length / 2; s.add([stiff([...edge, ...from]), ...Array.from({ length: n }, (_, i) => { const t = (i + 0.5) / n, a = Math.round(t * (m - 1)), x0 = edge[a * 2]!, y0 = edge[a * 2 + 1]!, f = from.length / 2, q = (1 - t) * (f - 1), j = Math.min(f - 2, Math.floor(q)), u = q - j, x1 = from[j * 2]! + (from[j * 2 + 2]! - from[j * 2]!) * u, y1 = from[j * 2 + 1]! + (from[j * 2 + 3]! - from[j * 2 + 1]!) * u, c = 0.1 + 0.3 * rand(i, k), d = c + 0.2 + 0.4 * rand(i, k + 1); return [x0 + (x1 - x0) * c, y0 + (y1 - y0) * c, x0 + (x1 - x0) * d, y0 + (y1 - y0) * d] })], [...edge, ...from]) }
  // Stone, here and there
  const stones = (x0: number, x1: number, y0: number, y1: number, k: number): Runs => Array.from({ length: 34 }, (_, i) => { const x = x0 + (x1 - x0 - 26) * rand(i, k), y = y0 + 13 * Math.floor((y1 - y0) / 13 * rand(i, k + 1)); return rand(i, k + 2) > 0.45 ? stiff([x, y, x + 22, y, x + 22, y + 11]) : [x, y, x + 16 + 14 * rand(i, k + 3), y] })
  const gable = [86, G, 86, 1240, 206, 1076, 326, 1240, 326, G]
  pane(236, 1318, 58, 76); pane(182, 1140, 48, 52)
  const verge = [60, 1262, 206, 1058, 352, 1262, 334, 1272, 206, 1092, 78, 1272, 60, 1262]; s.add([stiff(verge), ...[0.12, 0.26, 0.4, 0.55, 0.7, 0.85].flatMap((t) => [[60 + 146 * t + 3, 1262 - 204 * t + 5, 78 + 128 * t - 2, 1272 - 180 * t - 4], [352 - 146 * t - 3, 1262 - 204 * t + 5, 334 - 128 * t + 2, 1272 - 180 * t - 4]])], verge)
  s.add([stiff(gable), ...cut(stones(90, 322, 1250, G - 8, 5), (x) => x > 90 && x < 322)], gable)
  // The long side of the house, its door and windows
  const door = [382, G, 382, 1366, 392, 1346, 409, 1338, 426, 1346, 436, 1366, 436, G], porch = [364, 1338, 409, 1304, 454, 1338, 409, 1322, 364, 1338]; s.add([stiff(porch)], porch); s.add([stiff(door), [396, 1352, 396, G], [409, 1342, 409, G], [422, 1352, 422, G], circle(428, 1424, 3, 10)], door)
  pane(486, 1350, 70, 74); pane(588, 1350, 50, 74)
  const eave = line(300, 676, (x) => 1296 - 34 * Math.exp(-(((x - 520) / 46) ** 2)) + 3 * Math.sin(x / 19), 8); pane(494, 1226, 52, 46)
  const lid = [464, 1268, 474, 1216, 520, 1190, 566, 1216, 576, 1268, 556, 1272, 548, 1224, 520, 1212, 492, 1224, 484, 1272, 464, 1268]; s.add([soft(lid, false, 4)], soft(lid, false, 4))
  s.add([stiff([326, 1290, 326, G, 654, G, 654, 1290]), ...stones(332, 648, 1306, G - 8, 21)], box(326, 1290, 328, G - 1290))
  thatch(eave, [676, 1290, 640, 1128, 260, 1128, 300, 1290], 46, 31)
  const stack = [566, 1140, 566, 1052, 560, 1052, 560, 1042, 612, 1042, 612, 1052, 606, 1052, 606, 1140]; s.add([stiff(stack), [560, 1052, 612, 1052], [566, 1072, 584, 1072], [588, 1092, 606, 1092], stiff([574, 1042, 574, 1026, 586, 1026, 586, 1042]), stiff([590, 1042, 590, 1022, 601, 1022, 601, 1042])], stack)
  s.add([0, 1, 2].map((i) => soft([582 + i * 8, 1014 - i * 6, 592 + i * 9, 990, 580 + i * 8, 962 - i * 9, 598 + i * 11, 930 - i * 12, 590 + i * 12, 900 - i * 14])))
  // The creek and its bridge
  const arc = (x: number, y: number, r: number, h: number) => span(0, Math.PI, 22).flatMap((a) => [x - Math.cos(a) * r, y - Math.sin(a) * h]), deck = arc(860, 1482, 176, 84), low = arc(860, 1486, 82, 56), wall = [...deck, 1036, 1500, 942, 1500, ...arc(860, 1486, -82, 56), 778, 1500, 684, 1500]
  const creek = (t: number, f: number) => { const w = 22 + 52 * t; return [860 - 150 * t ** 1.4 + 30 * Math.sin(t * 5) + f * w, 1486 + 130 * t] }
  s.add([deck, low, arc(860, 1482, 164, 72), ...span(0.14, Math.PI - 0.14, 15).map((a) => [860 - Math.cos(a) * 84, 1486 - Math.sin(a) * 58, 860 - Math.cos(a) * 102, 1486 - Math.sin(a) * 74]), ...cut(stones(690, 1030, 1420, 1494, 41), (x, y) => within(wall, x, y))], wall)
  s.add([-1, 1].map((f) => span(0, 1, 26).flatMap((t) => creek(t, f)))); s.add([-0.6, -0.2, 0.25, 0.62].flatMap((f, i) => cut([span(0, 1, 40).flatMap((t) => creek(t, f))], (_, y) => noise(y / 17, i * 4) > 0.42)))
  bush(s, 1070, 1500, 40, 41); bush(s, 1130, 1510, 52, 43)
  s.add([line(-60, 1520, (x) => G - 4 + 8 * noise(x / 120, 3))], [-60, G, 1520, G, 1520, 1700, -60, 1700])
  // Trees and downs behind
  bush(s, 10, G - 30, 92, 51, 60); bush(s, 724, G - 40, 74, 53, 50); bush(s, 800, G - 60, 58, 54, 40); bush(s, 1010, G - 40, 70, 55, 40)
  s.add([line(-60, 1520, (x) => 1392 - 34 * Math.sin(x / 210 + 0.6), 12)], [...line(-60, 1520, (x) => 1392 - 34 * Math.sin(x / 210 + 0.6), 12), 1520, 1700, -60, 1700]); s.add([line(-60, 1520, (x) => 1332 - 40 * Math.sin(x / 260 + 2.4), 12)])
  // A little smaller, so the house stands clear of the words in the middle of the window
  return s.runs.map((r) => r.map((v, i) => i % 2 ? 1600 - (1600 - v) * 0.86 : 24 + v * 0.86))
}
