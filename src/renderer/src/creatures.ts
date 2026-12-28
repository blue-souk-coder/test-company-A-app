import { circle, limb, noise, put, rand, smooth, soft, span, stage } from './pen'
import { pine, rock, type Stage } from './parks'

/** Animals, each in its own quiet place. They stand at the left, where the drawing is clearest, and look into the page. */
const petal = (x: number, y: number, a: number, r: number, fat = 0.3, n = 8): number[] => { const side = (f: number) => span(0, 1, n + 1).map((t) => { const w = Math.sin(t * Math.PI) ** 0.8 * r * fat * f; return [x + Math.cos(a) * r * t - Math.sin(a) * w, y + Math.sin(a) * r * t + Math.cos(a) * w] }); return [...side(1), ...side(-1).reverse()].flat() }
const leaf = (s: Stage, x: number, y: number, a: number, r: number, fat = 0.26) => { const p = petal(x, y, a, r, fat); s.add([p, [x, y, x + Math.cos(a) * r * 0.75, y + Math.sin(a) * r * 0.75]], p) }
/** Grass: blades that lean and taper, thicker toward the front. */
const grass = (s: Stage, x0: number, x1: number, y: (x: number) => number, h: number, gap: number, k: number) => { for (let i = 0; x0 + i * gap < x1; i++) { const x = x0 + i * gap + gap * 0.8 * rand(i, k), H = h * (0.45 + 0.75 * rand(i, k + 1)), lean = H * 0.75 * (rand(i, k + 2) - 0.42), b = y(x), p = limb([x, b, x + lean * 0.22, b - H * 0.55, x + lean, b - H], h * 0.026, 0.2, 4); s.add([p], p) } }

/** A stag at one side of the meadow, listening. Drawn facing right, with its hoofs at 0. */
const STAG = {
  body: soft([-63, -92, -58, -99, -44, -103, -24, -101, -4, -98, 14, -100, 28, -106, 40, -117, 49, -131, 55, -145, 60, -156, 66, -162, 73, -161, 80, -156, 89, -150, 97, -146, 102, -142, 103, -138, 100, -134, 93, -132, 84, -133, 77, -136, 72, -137, 69, -129, 66, -117, 62, -105, 58, -94, 54, -84, 49, -75, 45, -66, 44, -54, 42.5, -43, 43.5, -36, 42, -22, 41.5, -11, 45, -5, 46.5, 0, 38, 0, 37.5, -8, 37, -22, 36, -35, 34.5, -42, 34, -50, 30, -60, 22, -65, 6, -64, -10, -66, -24, -70, -30, -63, -36, -54, -43, -46, -46, -37, -45.5, -24, -45, -11, -42, -5, -40, 0, -49, 0, -50, -8, -51.5, -22, -54, -35, -57, -43, -57, -52, -62, -64, -67, -76, -67, -86], true, 5),
  far: [soft([28, -70, 32, -56, 33, -44, 31, -36, 28, -22, 27, -10, 30, -4, 31, 0, 22.5, 0, 23, -8, 23, -22, 24, -36, 24, -46, 20, -64], false, 4), soft([-38, -66, -34, -52, -36, -42, -34, -30, -32, -12, -29, -4, -27, 0, -36, 0, -37, -8, -39, -22, -43, -36, -47, -44, -52, -56], false, 4)],
  ear: petal(62, -157, -2.5, 23, 0.24), ear2: petal(68, -161, -1.98, 17, 0.2),
  horns: [[64, -161, 57, -173, 52, -188, 54, -203, 63, -216, 75, -224], [60, -169, 70, -174, 78, -184, 80, -193], [53, -184, 64, -190, 71, -201, 72, -209], [54, -202, 46, -213, 43, -226], [61, -213, 60, -224, 64, -235]],
  tail: soft([-62, -94, -70, -90, -76, -80, -75, -70, -70, -74, -66, -80], true, 4),
  marks: [soft([-52, -98, -44, -88, -42, -76, -34, -64]), soft([24, -103, 17, -92, 17, -80, 24, -70]), soft([72, -137, 70, -145, 73, -150]), soft([-8, -96, -6, -88]), soft([-22, -98, -21, -90]), soft([60, -112, 54, -108]), soft([57, -122, 50, -119]), soft([51, -86, 45, -84]), soft([-60, -86, -61, -76, -58, -66]), soft([96, -135, 93, -137.5, 89, -138])]
}
/** A doe with her head down in the grass. */
const DOE = {
  body: soft([-60, -88, -54, -95, -38, -98, -14, -95, 8, -95, 26, -97, 38, -92, 48, -80, 58, -64, 66, -50, 73, -42, 78, -34, 84, -24, 90, -15, 92, -9, 88, -5, 81, -6, 73, -13, 66, -22, 60, -29, 54, -34, 48, -44, 43, -54, 40, -60, 40, -50, 38, -40, 38.5, -34, 37, -20, 37, -9, 41, -4, 42, 0, 33, 0, 32.5, -8, 32, -20, 31, -33, 30, -42, 28, -56, 16, -60, 0, -60, -14, -62, -24, -66, -30, -58, -36, -48, -42, -42, -44, -34, -43.5, -20, -43, -9, -40, -4, -38, 0, -47, 0, -48, -8, -49.5, -20, -52, -32, -55, -40, -55, -49, -60, -62, -64, -76], true, 5),
  far: [soft([24, -64, 26, -44, 24, -34, 21, -20, 21, -8, 24, -3, 25, 0, 16, 0, 17, -20, 18, -40, 14, -60], false, 4), soft([-34, -62, -31, -46, -31, -30, -29, -10, -25, 0, -34, 0, -36, -20, -41, -36, -48, -50], false, 4)],
  ear: petal(63, -52, -0.7, 20, 0.26), ear2: petal(60, -56, -1.35, 16, 0.22),
  tail: soft([-58, -90, -66, -86, -71, -76, -70, -67, -65, -71, -61, -77], true, 4),
  marks: [soft([-49, -94, -42, -84, -40, -72, -32, -61]), soft([24, -94, 17, -84, 19, -68]), soft([-57, -82, -58, -72, -55, -62]), soft([62, -28, 66, -36, 65, -42])]
}
function animal(s: Stage, a: typeof DOE & { horns?: number[][] }, x: number, y: number, z: number, face: number, eye: [number, number]) {
  const at = (p: number[]) => put(p, x, y, z, 0, face), one = (p: number[]) => { const q = at(p); s.add([q], q) }
  for (const p of [a.ear]) { const q = at(p); s.add([q, at([p[0]!, p[1]!, p[0]! * 0.35 + p[16]! * 0.65, p[1]! * 0.35 + p[17]! * 0.65])], q) }
  if (a.horns) { const r = a.horns.map((h, i) => at(limb(h, i ? 1.9 : 2.6, 0.5, 6))); r.forEach((q) => s.add([q], q)) }
  s.add([at(a.body), ...a.marks.map(at), ...[2.3, 1.1].map((r) => at(circle(...eye, r, 14))), at([38.2, -5, 45, -5]), at([-49.6, -5, -42.2, -5])], at(a.body)); one(a.tail); one(a.ear2); a.horns?.forEach((h, i) => { const q = put(limb(h, i ? 1.8 : 2.4, 0.5, 6), x + 9 * z * face, y + z, z * 0.95, 0.07 * face, face); s.add([q], q) }); a.far.forEach(one)
}
export const deer = () => {
  const s = stage(), F = 1500, land = (x: number) => F - 6 + 10 * Math.sin(x / 170 + 1) - 16 * smooth(500, 1000, x)
  // Flowers and long grass at the front
  for (let k = 0; k < 26; k++) { const x = 4 + k * 50 + 24 * rand(k, 1), h = 70 + 74 * rand(k, 2), tx = x + 26 * (rand(k, 3) - 0.5), y = 1612, kind = k % 3; if (x > 150 && x < 330 && h > 104) continue
    if (kind === 0) { const n = 11; for (let m = 0; m < n; m++) { const p = petal(tx + Math.cos(m / n * 6.283) * 5, y - h + Math.sin(m / n * 6.283) * 4, m / n * 6.283, 13, 0.2, 5); s.add([p], p) } s.add([circle(tx, y - h, 4.6, 12)]) }
    else if (kind === 1) for (let m = 0; m < 8; m++) for (const f of [-1, 1]) leaf(s, tx - (tx - x) * m * 0.03, y - h + m * 7, -Math.PI / 2 + f * 0.75, 11, 0.3)
    else { const p = soft([tx - 11, y - h - 9, tx - 9, y - h + 4, tx, y - h + 9, tx + 9, y - h + 4, tx + 11, y - h - 9, tx + 4, y - h - 4, tx, y - h - 11, tx - 4, y - h - 4], true, 4); s.add([p], p) }
    leaf(s, x + (tx - x) * 0.3, y - h * 0.3, -Math.PI / 2 + (k % 2 ? 0.7 : -0.7), 26, 0.16); s.add([soft([x, y, x + (tx - x) * 0.25, y - h * 0.5, tx, y - h + 6])]) }
  grass(s, -20, 1320, () => 1618, 96, 15, 3); grass(s, -20, 1320, (x) => land(x) + 34, 44, 17, 9)
  animal(s, STAG, 236, F, 2.02, 1, [79, -151]); animal(s, DOE, 610, F - 18, 1.5, -1, [71, -33.5])
  grass(s, -20, 1320, land, 26, 21, 14)
  s.add([line(land)], [...line(land), 1320, 1700, -20, 1700])
  // A line of trees, then low hills
  for (let i = 0; i < 46; i++) { const x = -10 + i * 29 + 12 * rand(i, 2); pine(s, x, 1424 - 12 * Math.sin(x / 190), 50 + 56 * rand(i, 6) * (0.6 + 0.6 * noise(i / 5, 2)), i) }
  const far = (y: number, h: number, w: number, k: number) => { const f = (x: number) => y - h * (0.5 + 0.5 * Math.sin(x / w + k)) - 12 * noise(x / 70, k); s.add([line(f)], [...line(f), 1320, 1700, -20, 1700]) }
  far(1410, 40, 210, 1.2); far(1350, 60, 250, 3.4); far(1290, 80, 230, 5.4)
  s.add([circle(482, 1040, 36), circle(482, 1040, 46)])
  return s.runs
}
const line = (y: (x: number) => number, step = 9): number[] => Array.from({ length: Math.ceil(1340 / step) + 1 }, (_, i) => { const x = Math.min(1320, -20 + i * step); return [x, y(x)] }).flat()

/** A flight feather: straight sides, a round end, and a quill. */
const feather = (x: number, y: number, a: number, r: number, w: number): [number[], number[]] => { const c = Math.cos(a), d = Math.sin(a), at = (u: number, v: number) => [x + c * u - d * v, y + d * u + c * v]; return [soft([at(0, -w * 0.4), at(r * 0.35, -w * 0.9), at(r * 0.8, -w * 0.86), at(r * 0.96, -w * 0.45), at(r, 0), at(r * 0.95, w * 0.5), at(r * 0.78, w * 0.9), at(r * 0.35, w * 0.9), at(0, w * 0.4)].flat(), true, 3), [...at(r * 0.1, 0), ...at(r * 0.9, 0)]] }
/** A bald eagle, wings wide, over a lake with firs on its shore */
export const eagle = () => {
  const s = stage(), X = 276, Y = 1204, Z = 1.3, turn = 0.54, at = (p: number[]) => put(p, X, Y, Z, turn), one = (shape: number[], ...lines: number[][]) => s.add([shape, ...lines].map(at), at(shape))
  // The head is turned to the right: white, with a hooked beak
  one(soft([11, -53, 18, -54, 26, -52, 31.5, -47.5, 32.5, -41, 28.5, -43.6, 22, -45, 13, -45.5], true, 5), soft([13, -47.5, 18, -47.6, 21, -46]))
  one(soft([-9, -26, -11, -38, -9, -49, -3, -57, 5, -59.5, 12, -56, 15, -50, 13.5, -44, 9.5, -39, 9, -30, 11, -24], false, 5), circle(7.4, -51.5, 2, 12), soft([3.6, -54.4, 8, -54.8, 12.4, -52.6]), [-8, -33, -5, -28], [-2, -34, 0, -28], [5, -34, 6, -28], [-9, -42, -6, -37], [0, -43, 2, -38])
  one(soft([-10, -27, -15, -16, -16, -2, -13, 14, -8, 28, -5, 38, 5, 38, 8, 28, 13, 14, 16, -2, 15, -16, 10, -27, 6, -24, 2, -28, -2, -24, -6, -28], true, 4), ...[[-8, -14], [0, -17], [8, -14], [-9, -3], [-1, -6], [7, -3], [-6, 8], [2, 5], [7, 10], [-3, 18], [3, 20]].map(([x, y]) => soft([x! - 3, y!, x!, y! + 3.4, x! + 3, y!])))
  for (const f of [-1, 1]) { const [a] = feather(f * 6, 32, Math.PI / 2 + f * 0.16, 14, 4); one(a) }
  for (const i of [0, -1, 1, -2, 2, -3, 3, -4, 4]) { const [a, q] = feather(i * 1.5, 34, Math.PI / 2 - i * 0.115, 47 - Math.abs(i) * 1.2, 4.7); one(a, q) }
  // Each wing from its front edge back: the arm, three rows of small feathers, then the long ones
  for (const f of [1, -1]) {
    const k = f > 0 ? 1 : 0.94, flip = (p: number[]) => p.map((v, i) => i % 2 ? v : v * f * k), arm = [11, -24, 36, -36, 66, -45, 94, -42, 114, -35], w = (p: [number[], number[]]) => one(flip(p[0]), flip(p[1])), along = (t: number) => { const i = Math.min(3, Math.floor(t * 4)), u = t * 4 - i; return [arm[i * 2]! + (arm[i * 2 + 2]! - arm[i * 2]!) * u, arm[i * 2 + 1]! + (arm[i * 2 + 3]! - arm[i * 2 + 1]!) * u] as const }
    one(flip(limb(arm, 5.4, 2.4, 6)))
    for (const [n, r, wide, down] of [[17, 13, 3.6, 0], [15, 23, 4, 2], [13, 34, 4.8, 3]] as const) for (let i = 0; i < n; i++) { const t = (i + 0.4) / n, [x, y] = along(t), a = Math.PI / 2 - 0.12 - 1.02 * t ** 2.2; w(feather(x, y + down, a, r * (1 - 0.12 * t), wide)) }
    for (let i = 0; i < 9; i++) { const t = i / 8, a = 0.02 + 1.2 * t; w(feather(110 - 40 * t, -36 - 6 * Math.sin(t * 2.6), a, 74 - 9 * t - 14 * (1 - t) ** 3, 4.6)) }
    for (let i = 0; i < 12; i++) { const t = i / 11; w(feather(68 - 54 * t, -38 + 18 * t, 1.28 + 0.3 * t, 63 - 6 * t - 3 * Math.sin(t * 9), 5)) }
  }
  // Firs, the lake, and the far shore
  for (const [x, h] of [[20, 214], [74, 158], [122, 250], [178, 140], [226, 186], [284, 118], [336, 146], [392, 98], [440, 120], [500, 84], [556, 100], [622, 72], [690, 86]] as const) pine(s, x, 1622 - 14 * noise(x / 40), h, x)
  const shore = (y: number, h: number, k: number) => (x: number) => y - h * noise(x / 130, k) - 3 * noise(x / 16, k)
  s.add(span(0, 1, 15).slice(1).flatMap((t, i) => { const y = 1428 + 190 * t ** 1.5; return Array.from({ length: 13 }, (_, q) => { const x = -30 + q * 106 + 70 * rand(q, i), r = (26 + 60 * rand(q, i + 5)) * (0.6 + t); return rand(q, i + 9) > 0.36 ? soft([x, y, x + r * 0.33, y - 2 - 3 * t, x + r * 0.66, y + 2 * t, x + r, y - 1]) : [] }).filter((r) => r.length) }))
  s.add([line(() => 1424)], [-20, 1424, 1320, 1424, 1320, 1700, -20, 1700])
  for (let i = 0; i < 52; i++) { const x = -14 + i * 26 + 10 * rand(i, 3); pine(s, x, 1424, 18 + 24 * rand(i, 4) * noise(i / 4, 8) + 8, i + 7) }
  const near = shore(1412, 44, 5); s.add([line(near)], [...line(near), 1320, 1700, -20, 1700])
  rock(s, [-20, 1300, 60, 1262, 110, 1284, 180, 1226, 230, 1262, 300, 1240, 380, 1300, 470, 1262, 540, 1206, 580, 1190, 626, 1230, 690, 1286, 760, 1250, 830, 1200, 880, 1224, 960, 1290, 1060, 1262, 1320, 1310], 1700, { rough: 9, k: 43 })
  return s.runs
}

/** A dogwood flower: four broad petals, each with a notch at its end */
const dogwood = (s: Stage, x: number, y: number, r: number, turn: number, k: number) => { const q = circle(x, y, r * 0.17, 14); s.add([q, ...[0, 1, 2, 3, 4].map((i) => circle(x + Math.cos(i * 1.257) * r * 0.075, y + Math.sin(i * 1.257) * r * 0.075, r * 0.045, 8))], q); for (let i = 0; i < 4; i++) { const p = put(soft([0, 0, 0.34, -0.3, 0.74, -0.42, 1, -0.24, 0.93, 0, 1, 0.24, 0.74, 0.42, 0.34, 0.3], true, 4), x, y, r * (i % 2 ? 0.92 : 1) * (0.94 + 0.12 * rand(i, k)), turn + i * Math.PI / 2); s.add([p, ...[-0.16, 0, 0.16].map((v) => put([0.28, v * 0.6, 0.74, v * 1.2], x, y, r, turn + i * Math.PI / 2))], p) } }
/** A cardinal resting on a dogwood branch */
export const cardinal = () => {
  const s = stage(), X = 256, Y = 1318, Z = 2.02, at = (p: number[]) => put(p, X, Y, Z), one = (shape: number[], ...lines: number[][]) => s.add([shape, ...lines].map(at), at(shape))
  // Feet first, then beak, mask, wing and body, and the tail behind the branch
  for (const x of [8, 24]) { one(limb([x - 3, 2, x + 2, -1.5, x + 6, 3, x + 6, 8], 1.8, 1.1, 4)); one(limb([x - 5, 3, x - 2, -0.5, x + 1, 4, x + 1, 9], 1.7, 1.1, 4)) }
  one(soft([44, -119, 50, -119, 56, -115.5, 61.5, -108.5, 57, -108.6, 51, -109.4, 45, -110], true, 5)); one(soft([45, -110, 51, -109.4, 58.5, -108.6, 55.5, -104, 50, -101.5, 44.5, -102.5], true, 5))
  one(soft([45.5, -122, 39, -123, 36, -118.5, 37.5, -112, 34, -105, 35, -95, 41, -88, 47, -91, 48.5, -98, 45, -108], true, 5), ...[[41, -118, 40, -112], [42.5, -106, 40.5, -98], [45, -101, 43.5, -94]])
  const body = soft([46, -121, 42, -128, 35, -138, 25, -150, 13, -162, 1, -171, 2.5, -161, 3, -151, 0, -141, -6, -132, -15, -120, -25, -104, -35, -86, -43, -68, -50, -49, -57, -31, -60, -16, -52, -8, -40, -4, -24, 0, -6, 2, 12, 0, 28, -8, 41, -21, 49, -38, 52, -56, 51, -72, 47, -86, 44, -92], true, 5), wing = soft([10, -92, 17, -80, 20, -64, 16, -46, 6, -30, -10, -14, -30, -1, -52, 9, -66, 15, -60, 2, -50, -18, -38, -42, -26, -64, -12, -84, 0, -94], true, 5)
  // The wing: rows of small feathers over long folded ones
  const scale = (x: number, y: number, r: number, a: number) => put(soft([-1, -0.35, -0.55, 0.45, 0, 0.72, 0.55, 0.45, 1, -0.35]), x, y, r, a)
  one(wing, ...[[2, -84], [10, -76], [-6, -76], [2, -68], [12, -64], [-13, -66], [-5, -59], [5, -54], [-21, -55], [-12, -49]].map(([x, y]) => scale(x!, y!, 5.4, 0.55)), ...[[14, -50, -8, -20, -36, 2], [6, -44, -14, -18, -42, 4], [-3, -40, -21, -16, -48, 5], [-13, -37, -29, -16, -54, 6], [-23, -36, -37, -16, -58, 5], [-32, -34, -46, -14, -60, 4]].map((p) => soft(p)))
  one(body, circle(30, -117, 3.4, 16), circle(30.4, -117.2, 1.9, 12), soft([14, -154, 18, -146, 20, -138]), soft([7, -160, 11, -149, 12, -140]), soft([24, -142, 26, -134]), ...[[34, -84], [40, -74], [31, -70], [42, -60], [33, -56], [41, -46], [31, -42], [34, -30], [24, -26], [22, -96], [26, -102], [16, -14]].map(([x, y]) => scale(x!, y!, 3.8, -0.1)), soft([-1, -128, -6, -116, -14, -102]), soft([5, -118, 0, -108]))
  // The branch, its twigs and flowers
  const bough = limb([-60, 1420, 40, 1398, 130, 1356, 220, 1338, 320, 1342, 420, 1322, 520, 1272, 620, 1248, 740, 1196], 15, 3, 9), twigs = [[430, 1318, 500, 1336, 566, 1380, 640, 1396, 700, 1430], [520, 1272, 560, 1220, 572, 1160, 610, 1106], [70, 1388, 90, 1450, 150, 1500, 176, 1560, 230, 1606], [640, 1242, 730, 1262, 800, 1250, 880, 1276], [30, 1402, 52, 1330, 40, 1262, 66, 1190], [120, 1476, 90, 1530, 40, 1560, 20, 1612], [566, 1380, 580, 1440, 560, 1500], [740, 1196, 830, 1170, 900, 1120]].map((p, i) => limb(p, i < 3 ? 6 : 4, 1.4, 7))
  const blooms = [[176, 1566, 42, 0.4], [72, 1176, 38, 0.1], [16, 1588, 36, 0.8], [96, 1452, 34, 0.6], [516, 1246, 44, 0.3], [612, 1094, 38, 0.7], [712, 1436, 42, 0.2], [566, 1404, 36, 0.9], [760, 1190, 40, 0.5], [890, 1284, 38, 0.1], [914, 1108, 38, 0.6], [556, 1516, 34, 0.35], [262, 1596, 34, 0.15], [30, 1300, 28, 0.5]] as const
  blooms.forEach(([x, y, r, a], i) => dogwood(s, x, y, r, a, i))
  s.add([bough, soft([-10, 1412, 60, 1394, 130, 1362]), soft([150, 1352, 220, 1343, 300, 1345]), soft([340, 1336, 410, 1322, 480, 1290]), soft([0, 1402, 40, 1392, 80, 1376])], bough)
  twigs.forEach((t) => s.add([t], t))
  for (const [x, y, a, r] of [[640, 1396, 0.9, 58], [690, 1424, -0.7, 50], [600, 1112, -2.4, 54], [574, 1168, -0.2, 50], [150, 1500, -0.5, 56], [200, 1590, 2.6, 52], [90, 1530, -2.6, 50], [44, 1270, -0.4, 50], [50, 1340, -2.8, 46], [800, 1250, 0.7, 54], [860, 1272, -0.9, 48], [840, 1166, 0.5, 52], [880, 1130, -1.9, 48], [576, 1440, 0.4, 50], [566, 1480, 2.7, 46], [680, 1220, -1.4, 50], [470, 1300, 1.2, 46], [230, 1606, -0.9, 50]] as const) { const p = petal(x, y, a, r, 0.27), q = (t: number, v: number) => [x + Math.cos(a) * r * t - Math.sin(a) * r * v, y + Math.sin(a) * r * t + Math.cos(a) * r * v]; s.add([p, [...q(0, 0), ...q(0.92, 0)], ...[0.25, 0.45, 0.65].flatMap((t) => [-1, 1].map((f) => soft([...q(t, 0), ...q(t + 0.12, f * 0.1), ...q(t + 0.24, f * 0.17 * (1.05 - t * 0.6))])))], p) }
  // The tail hangs behind the branch
  for (const [a, r] of [[0, 1], [-0.09, 0.97], [0.09, 0.98], [-0.17, 0.92], [0.18, 0.94]] as const) { const [f, q] = feather(-50, -14, 2.02 + a, 104 * r, 6.4); one(f, q) }
  return s.runs
}
