/** Survey-map drawing: contour lines of any landscape, and the world. */
export type Peak = { x: number; y: number; h: number; r: number; name?: string }
export type Lines = { path: Path2D; level: number; bold: boolean; runs: number[][] }[]

/** Marching squares. Traces where a height field crosses each level, once, so drawing it later costs almost nothing. */
export function contours(f: (x: number, y: number) => number, [x0, y0, x1, y1]: [number, number, number, number], step: number, levels: number[]): Lines {
  const nx = Math.ceil((x1 - x0) / step), ny = Math.ceil((y1 - y0) / step), g = new Float32Array((nx + 1) * (ny + 1))
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) g[j * (nx + 1) + i] = f(x0 + i * step, y0 + j * step)
  return levels.map((level, n) => {
    const next = new Map<string, [string, number, number][]>(), key = (x: number, y: number) => `${Math.round(x * 1e4)},${Math.round(y * 1e4)}`, at = new Map<string, [number, number]>()
    const join = (a: [number, number], b: [number, number]) => { const p = key(...a), q = key(...b); if (p === q) return; at.set(p, a); at.set(q, b); (next.get(p) ?? next.set(p, []).get(p)!).push([q, 0, 0]); (next.get(q) ?? next.set(q, []).get(q)!).push([p, 0, 0]) }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const o = j * (nx + 1) + i, a = g[o]!, b = g[o + 1]!, c = g[o + nx + 2]!, d = g[o + nx + 1]!, X = x0 + i * step, Y = y0 + j * step, cut: [number, number][] = []
      if (a > level !== b > level) cut.push([X + step * (level - a) / (b - a), Y])
      if (b > level !== c > level) cut.push([X + step, Y + step * (level - b) / (c - b)])
      if (c > level !== d > level) cut.push([X + step * (level - d) / (c - d), Y + step])
      if (d > level !== a > level) cut.push([X, Y + step * (level - a) / (d - a)])
      if (cut.length === 2) join(cut[0]!, cut[1]!); else if (cut.length === 4) { join(cut[0]!, cut[1]!); join(cut[2]!, cut[3]!) }
    }
    // Walk the pieces into long lines and round their corners
    const path = new Path2D(), runs: number[][] = [], used = new Set<string>(), walk = (start: string) => { const line = [at.get(start)!]; let here = start; used.add(here); for (;;) { const to = next.get(here)!.find(([k]) => !used.has(k)); if (!to) break; here = to[0]; used.add(here); line.push(at.get(here)!) } return { line, closed: line.length > 3 && next.get(here)!.some(([k]) => k === start) } }
    const run = (k: string) => { const { line, closed } = walk(k); if (line.length < 4) return; runs.push([...line, ...(closed ? [line[0]!] : [])].flat()); const mid = (p: [number, number], q: [number, number]) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] as const, L = line.length; if (closed) { path.moveTo(...mid(line[L - 1]!, line[0]!)); for (let i = 0; i < L; i++) path.quadraticCurveTo(...line[i]!, ...mid(line[i]!, line[(i + 1) % L]!)); path.closePath() } else { path.moveTo(...line[0]!); for (let i = 1; i < L - 1; i++) path.quadraticCurveTo(...line[i]!, ...mid(line[i]!, line[i + 1]!)); path.lineTo(...line[L - 1]!) } }
    for (const [k, v] of next) if (v.length === 1 && !used.has(k)) run(k)
    for (const k of next.keys()) if (!used.has(k)) run(k)
    return { path, level, bold: n % 5 === 0, runs }
  })
}
/** Hills, with enough wander in them to look surveyed instead of drawn. */
export const land = (peaks: Peak[], rough = 1) => (x: number, y: number) => {
  const wx = x + rough * (0.045 * Math.sin(y * 5.3 + 1.2) + 0.024 * Math.sin(x * 9.1 + y * 7.7)), wy = y + rough * (0.045 * Math.sin(x * 4.7 + 0.4) + 0.024 * Math.sin(y * 10.3 - x * 6.1))
  let h = 0.05 * Math.sin(wx * 2.1 + 0.6) + 0.045 * Math.cos(wy * 2.9 + wx * 1.3); for (const p of peaks) { const d = ((wx - p.x) ** 2 + (wy - p.y) ** 2) / p.r ** 2; h += p.h * Math.exp(-d) } return h
}

// Coastlines as longitude, latitude. Simplified by hand: they only have to read as the world when drawn in dots.
const COASTS: number[][] = [
  [-168,66,-162,70,-156,71,-141,70,-128,70,-115,68,-108,68,-95,72,-94,69,-88,68,-81,69,-86,66,-94,61,-94,58,-88,56,-82,55,-80,51,-79,55,-77,58,-78,62,-70,61,-65,59,-61,56,-56,52,-60,50,-66,50,-65,48,-61,46,-66,44,-70,43,-70,41,-74,40,-76,37,-76,35,-81,31,-80,26,-82,28,-84,30,-89,30,-94,29,-97,27,-97,22,-94,18,-91,19,-87,21,-88,16,-83,15,-83,10,-79,9,-81,8,-85,10,-88,13,-94,16,-105,20,-107,24,-112,29,-114,31,-110,23,-115,29,-117,33,-121,35,-124,40,-124,47,-130,54,-140,60,-148,61,-153,58,-162,55,-158,58,-162,60,-166,62,-162,64],
  [-80,9,-75,11,-72,12,-63,10,-60,8,-52,5,-50,0,-44,-3,-35,-6,-35,-9,-39,-13,-39,-18,-42,-23,-48,-26,-49,-29,-53,-34,-58,-35,-57,-38,-62,-39,-65,-43,-66,-47,-69,-51,-68,-55,-73,-53,-75,-48,-73,-42,-73,-37,-71,-30,-70,-20,-76,-14,-81,-6,-80,-2,-77,4],
  [-73,78,-60,76,-54,70,-52,65,-44,60,-40,65,-24,70,-20,74,-20,80,-32,83,-60,82],
  [-9,43,-9,37,-6,37,-2,37,0,39,3,42,8,44,12,42,16,38,18,40,13,45,19,42,23,37,26,40,29,41,36,37,35,32,33,31,25,32,20,31,20,33,15,32,10,34,11,37,-2,35,-6,36,-10,31,-16,24,-17,15,-13,9,-8,5,3,6,9,4,9,-1,13,-8,12,-17,15,-27,18,-34,26,-34,32,-29,35,-24,35,-20,40,-15,39,-7,44,1,51,11,43,12,39,16,35,24,33,29,35,28,39,21,43,13,52,16,59,22,56,26,51,24,48,30,57,26,66,25,70,21,73,18,77,8,80,13,83,17,88,22,92,21,95,16,98,14,99,8,103,2,103,6,100,11,101,13,105,9,109,12,106,18,109,21,114,22,119,25,122,30,119,35,122,37,118,39,122,40,125,38,127,34,129,36,128,40,135,44,141,52,137,54,143,59,155,59,156,52,163,59,170,60,178,63,178,69,160,70,140,73,128,73,112,74,104,78,90,75,72,73,68,68,55,69,44,68,34,67,41,66,33,69,25,71,14,67,5,62,6,58,11,59,13,55,19,60,18,63,24,66,22,61,29,60,21,57,19,54,12,54,8,57,8,54,3,51,-4,48,-1,46,-2,43],
  [-5,50,1,51,2,53,-2,56,-2,58,-5,58,-5,55,-3,54,-5,52], [-10,52,-6,52,-6,55,-9,55], [-24,65,-14,64,-14,66,-22,66],
  [130,31,132,34,136,34,140,35,142,40,145,43,142,46,140,42,139,38,133,36], [43,-13,50,-15,47,-25,44,-24],
  [114,-22,122,-18,129,-15,136,-12,141,-17,142,-11,146,-19,153,-26,150,-37,144,-39,138,-35,131,-32,118,-35,115,-33], [131,-1,141,-3,150,-10,143,-9,138,-8],
  [95,5,104,-3,106,-6,100,-1], [106,-6,114,-8,114,-9,106,-8], [109,1,117,6,119,1,116,-4,110,-3], [119,1,125,1,121,-5], [120,18,122,18,126,7,122,8], [173,-35,178,-38,174,-42,168,-46,172,-41], [80,9,82,7,80,6], [-85,22,-74,20,-77,20]
]
const inside = (x: number, y: number, p: number[]) => { let on = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const xi = p[i]!, yi = p[i + 1]!, xj = p[j]!, yj = p[j + 1]!; if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) on = !on } return on }
let dots: { lon: number; lat: number; sun: number }[] | null = null
/** The land as dots, each knowing how high the sun stands over it at 02:14 in Lisbon on a December night. */
export const world = () => (dots ??= (() => { const out: { lon: number; lat: number; sun: number }[] = [], D = Math.PI / 180, sunLat = -23 * D
  for (let lat = 77, row = 0; lat >= -55; lat -= 2.2, row++) for (let lon = -169 + (row % 2) * 1.1; lon < 180; lon += 2.2) if (COASTS.some((p) => inside(lon, lat, p))) out.push({ lon, lat, sun: Math.sin(lat * D) * Math.sin(sunLat) + Math.cos(lat * D) * Math.cos(sunLat) * Math.cos((lon - 146.5) * D) })
  return out })())
