import { BASE, base } from './base'
import { CALL, constellations, settleStars } from './stars'
import { GRAINS } from './night'

/** A small coast in three dimensions, drawn only as contour lines. It opens as a flat map and tilts up to the horizon. */
const W = 30, D = 34, NX = 420, NZ = 460, NEAR = 3
const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s) }
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const noise = (x: number, y: number) => {
  const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j)
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v
}
const ridged = (x: number, y: number) => { let sum = 0, size = 0.68; for (let o = 0; o < 3; o++) { const n = 1 - Math.sqrt((2 * noise(x, y) - 1) ** 2 + 0.006); sum += n * n * size; size *= 0.3; x = x * 2.03 + 7.1; y = y * 2.03 + 3.7 } return sum }
/** Height above the sea. Mountains stand to the sides and far back, with open water down the middle. */
export function height(x: number, z: number) {
  const back = -z, side = Math.abs(x + 0.8 * Math.sin(back * 0.3))
  const land = smooth(-0.15, 1.1, (side - 3.1) / 3.4 + (back - 15) / 11 + 0.55 * (noise(x * 0.35 + 9, z * 0.35) - 0.5))
  const tall = smooth(2, 13, back) * (1.1 + 0.55 * smooth(3, 11, side))
  const open = land * (0.12 + 3.5 * tall * Math.pow(ridged(x * 0.19 + 3.3, z * 0.19 + 1.7), 1.5)) - (1 - land) * (0.35 + 1.1 * (1 - land) + 1.5 * noise(x * 0.36 + z * 0.17 + 20, z * 0.27 - x * 0.15 + 5))
  // Level ground at the center of the map, for the Base to stand on
  const dx = x - BASE.x, dz = z - BASE.z, a = Math.atan2(dz, dx), r = Math.hypot(dx, dz * 0.92) * (1 + 0.045 * Math.sin(2 * a + 0.6) + 0.03 * Math.sin(3 * a - 1)), here = smooth(3.1, 1.45, r)
  return open * (1 - here) + BASE.ground * here
}

const VERT = `attribute vec4 p; uniform mat4 m; uniform vec3 eye; uniform float t; varying float h; varying float light; varying float far; varying vec2 at;
void main(){ h = p.y; light = p.w; at = p.xz; vec3 q = p.xyz; q.y = .5 * (h + sqrt(h * h + .004)) + .018 * smoothstep(.05, .4, -h) * sin(p.x * 2.1 + t * .9) * sin(p.z * 1.7 - t * .7); far = distance(q, eye); gl_Position = m * vec4(q, 1.0); }`
const FRAG = `#extension GL_OES_standard_derivatives : enable
precision highp float; varying float h; varying float light; varying float far; varying vec2 at; uniform float t; uniform float open; uniform float tilt;
float line(float v, float wide){ float w = fwidth(v); float d = abs(fract(v - .5) - .5) / max(w, 1e-5); return (1.0 - smoothstep(wide * .5, wide * .5 + 1.0, d)) * (1.0 - smoothstep(.35, .9, w)); }
void main(){
  float r = length(at - vec2(0.0, -12.0)), seen = smoothstep(open, open - 2.5, r); if (seen <= 0.01) discard;
  float haze = mix(1.0, 1.0 - smoothstep(13.0, 34.0, far), tilt); vec3 ground = vec3(.047, .045, .043), col;
  if (h >= 0.0) { float v = h * 7.5, k = line(v, .8), big = line(v / 5.0, 1.9); float lit = mix(.62, .22 + 1.05 * light, tilt);
    col = ground + vec3(.034, .027, .020) * light * tilt; col = mix(col, vec3(.93, .77, .57), min(1.0, k * .42 + big * .75) * lit * (.25 + .75 * haze)); }
  else { float v = h * 5.0 + t * .10, k = line(v, 1.0) * (1.0 - .72 * tilt); float swell = at.y * 1.9 + .55 * sin(at.x * .55 + t * .32) + .3 * sin(at.x * 1.25 - t * .24 + at.y * .4) + t * .16; k = max(k, line(swell, 1.0) * tilt * smoothstep(.12, .6, -h)); float shore = 1.0 - smoothstep(0.0, .16, -h); float glint = .5 + .5 * sin(at.x * .8 + at.y * .5 + t * .35);
    col = mix(ground, vec3(.030, .041, .050), tilt); col = mix(col, vec3(.50, .66, .74), k * (.24 + .3 * glint) * (.3 + .7 * haze)); col = mix(col, vec3(.95, .82, .63), shore * line(h * 5.0, 1.6) * .8); }
  vec2 g = abs(fract(at / 2.5) - .5) * 2.5, gw = fwidth(at) * 1.1; float cross = max(step(1.25 - g.x, gw.x) * step(1.25 - g.y, .11), step(1.25 - g.y, gw.y) * step(1.25 - g.x, .11));
  col = mix(col, vec3(.86, .80, .70), cross * .5 * (1.0 - .8 * tilt));
  gl_FragColor = vec4(col * seen, seen); }`

type M = number[]
const mul = (a: M, b: M): M => Array.from({ length: 16 }, (_, i) => { const c = i >> 2, r = i & 3; return a[r]! * b[c * 4]! + a[r + 4]! * b[c * 4 + 1]! + a[r + 8]! * b[c * 4 + 2]! + a[r + 12]! * b[c * 4 + 3]! })
type V = [number, number, number]
const unit = (v: V): V => { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l] }, cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
function look(eye: V, to: V): M { const f = unit([eye[0] - to[0], eye[1] - to[1], eye[2] - to[2]]), s = unit(cross([0, 1, 0], f)), u = cross(f, s); return [s[0], u[0], f[0], 0, s[1], u[1], f[1], 0, s[2], u[2], f[2], 0, -dot(s, eye), -dot(u, eye), -dot(f, eye), 1] }

const ease = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * t * (t * (6 * t - 15) + 10) }

/** The flat map starts with the house a little below center, which leaves room for the words above it. */
const LOW = 1.7

export function coast(land: HTMLCanvasElement, sky: HTMLCanvasElement, over: HTMLCanvasElement): ((t: number) => void) | null {
  const gl = land.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true }), c = sky.getContext('2d'), front = over.getContext('2d')
  if (!gl || !c || !front || !gl.getExtension('OES_standard_derivatives') || !gl.getExtension('OES_element_index_uint')) return null
  const part = (kind: number, src: string) => { const s = gl.createShader(kind)!; gl.shaderSource(s, src); gl.compileShader(s); return s }
  const p = gl.createProgram()!; gl.attachShader(p, part(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, part(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null
  gl.useProgram(p)
  const points = new Float32Array((NX + 1) * (NZ + 1) * 4), faces = new Uint32Array(NX * NZ * 6)
  const X = (i: number) => (i / NX - 0.5) * W, Z = (j: number) => NEAR - (j / NZ) * D
  for (let j = 0, n = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) points.set([X(i), height(X(i), Z(j)), Z(j)], n++ * 4)
  const y = (i: number, j: number) => points[(Math.min(NZ, Math.max(0, j)) * (NX + 1) + Math.min(NX, Math.max(0, i))) * 4 + 1]!
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) { const s = unit([(y(i - 1, j) - y(i + 1, j)) / (2 * W / NX), 1, (y(i, j + 1) - y(i, j - 1)) / (2 * D / NZ)]); points[(j * (NX + 1) + i) * 4 + 3] = Math.max(0, dot(s, unit([-0.75, 0.55, 0.3]))) }
  for (let j = 0, n = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + NX + 1, H = (k: number) => points[k * 4 + 1]!; faces.set(Math.abs(H(a + 1) - H(b)) < Math.abs(H(a) - H(b + 1)) ? [a, a + 1, b, a + 1, b + 1, b] : [a, a + 1, b + 1, a, b + 1, b], n); n += 6 } // Each square is split along the slope, so shorelines stay smooth
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, faces, gl.STATIC_DRAW)
  const at = gl.getAttribLocation(p, 'p'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 4, gl.FLOAT, false, 0, 0); gl.enable(gl.DEPTH_TEST)
  const u = (n: string) => gl.getUniformLocation(p, n), U = { m: u('m'), eye: u('eye'), t: u('t'), open: u('open'), tilt: u('tilt') }
  const dust = Array.from({ length: 260 }, (_, i) => [hash(i, 1), hash(i, 2) * 0.62, 0.35 + hash(i, 3) * 0.9, hash(i, 4) * 6.3] as const)

  let fine = 1, before = 0, slow = 0, seen = 0
  settleStars(); GRAINS()
  return (t) => {
    // Slower computers and very large screens draw a little less finely instead of falling behind
    const now = performance.now(), gap = now - before; before = now
    if (t > 0.3 && gap < 120) { seen++; slow += gap; if (seen === 40) { if (slow / seen > 19.5 && fine > 0.55) fine *= 0.8; seen = slow = 0 } }
    const w = land.clientWidth, h = land.clientHeight, dpr = Math.min(devicePixelRatio, 2) * fine, tall = h > w
    if (!w || !h) return // Nothing to draw on yet, or any more
    for (const el of [land, sky, over]) if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(h * dpr) }
    const k = ease((t - 1.6) / 5.4), mix = (a: number, b: number) => a + (b - a) * k, near = ease((t - 6.2) / 5)
    const drift = Math.sin(t * 0.09) * 0.35 * k * (1 - near) // Ends at zero, so the house settles on the center line
    // Once the view has settled, it closes in on the Base and holds there
    const to2 = (a: number, b: number) => a + (b - a) * near
    const eye: V = [drift, to2(mix(15.5, 3.1), 1.8), to2(mix(-9.6 - LOW, 2.9), tall ? -1.2 : -1.9)], to: V = [drift * 0.3, to2(mix(0, 3.7), tall ? 2.1 : 2.55), mix(-12 - LOW, -14)]
    const f = 1 / Math.tan((tall ? 62 : 46) * Math.PI / 360), n = 0.1, z = 70
    gl.viewport(0, 0, land.width, land.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    const view = mul([f * h / w, 0, 0, 0, 0, f, 0, 0, 0, 0, (z + n) / (n - z), -1, 0, 0, 2 * z * n / (n - z), 0], look(eye, to))
    gl.uniformMatrix4fv(U.m, false, view)
    gl.uniform3f(U.eye, ...eye); gl.uniform1f(U.t, t); gl.uniform1f(U.open, ease((t + 0.6) / 5) * 34); gl.uniform1f(U.tilt, k)
    gl.drawElements(gl.TRIANGLES, faces.length, gl.UNSIGNED_INT, 0)

    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h); front.setTransform(dpr, 0, 0, dpr, 0, 0); front.clearRect(0, 0, w, h)
    base(front, w, h, view, eye, t, ease((t - 0.2) / 1.6), ease((t - 3.4) / 3), t - CALL)
    const night = ease((t - 4) / 3), rise = (1 - ease((t - 3) / 4.5)) * h * -0.5
    if (night <= 0) return
    // The rings and hour lines of a star chart, so the sky is part of the same map
    const px = w * 0.5, py = -h * 0.16 + rise, reach = Math.hypot(w, h) * 0.62
    c.strokeStyle = '#8FA9B8'; c.lineWidth = 0.7
    for (let i = 1; i < 9; i++) { c.globalAlpha = night * (i % 4 ? 0.09 : 0.17); c.beginPath(); c.arc(px, py, (i / 8) * reach * ease((t - 4.4 - i * 0.14) / 2.2), 0, 7); c.stroke() }
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2 + t * 0.0025; c.globalAlpha = night * 0.055; c.beginPath(); c.moveTo(px + Math.cos(a) * reach * 0.25, py + Math.sin(a) * reach * 0.25); c.lineTo(px + Math.cos(a) * reach, py + Math.sin(a) * reach); c.stroke() }
    for (const [x, sy, r, s] of dust) { c.globalAlpha = night * (0.28 + 0.3 * Math.sin(t * 0.8 + s) ** 2); c.fillStyle = '#E9E2D6'; c.beginPath(); c.arc(x * w, sy * h + rise, r * 0.8, 0, 7); c.fill() }
    const X = BASE.x, Y = BASE.ground + 0.65, Z = BASE.z, q = view[3]! * X + view[7]! * Y + view[11]! * Z + view[15]!
    constellations(c, w, h, t, night, rise, [((view[0]! * X + view[4]! * Y + view[8]! * Z + view[12]!) / q * 0.5 + 0.5) * w, (0.5 - (view[1]! * X + view[5]! * Y + view[9]! * Z + view[13]!) / q * 0.5) * h])
    c.globalAlpha = 1
  }
}
