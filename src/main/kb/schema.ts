/**
 * Checks settings against a company's own rules file (JSON Schema, 2020-12), in our own code.
 * It says things in the same words as the checker GitHub runs, so a person never sees two answers to one question.
 */
export type Rules = boolean | { [k: string]: unknown }
export type Fault = { path: (string | number)[]; message: string }
type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v), has = (o: Obj, k: string) => Object.prototype.hasOwnProperty.call(o, k), size = (s: string) => [...s].length

/** The way Python writes a value down. */
export function shown(v: unknown): string {
  if (v === null || v === undefined) return 'None'
  if (v === true) return 'True'; if (v === false) return 'False'
  if (typeof v === 'number' && !Number.isFinite(v)) return Number.isNaN(v) ? 'nan' : v > 0 ? 'inf' : '-inf'
  if (typeof v === 'string') { const q = v.includes("'") && !v.includes('"') ? '"' : "'"; return q + v.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t').replaceAll(q, `\\${q}`) + q }
  if (Array.isArray(v)) return `[${v.map(shown).join(', ')}]`
  if (isObj(v)) return `{${Object.entries(v).map(([k, x]) => `${shown(k)}: ${shown(x)}`).join(', ')}}`
  return String(v)
}
const kinds: Record<string, (v: unknown) => boolean> = { string: (v) => typeof v === 'string', boolean: (v) => typeof v === 'boolean', null: (v) => v === null, array: Array.isArray, object: isObj, number: (v) => typeof v === 'number', integer: (v) => typeof v === 'number' && Number.isInteger(v) }
export function same(a: unknown, b: unknown): boolean {
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i]))
  if (isObj(a)) return isObj(b) && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => has(b, k) && same(a[k], b[k]))
  return a === b
}
const made = new Map<string, RegExp | null>()
/** A pattern this app cannot read is left for GitHub, instead of being guessed at. */
function matches(pattern: string, text: string): boolean {
  if (!made.has(pattern)) { let r: RegExp | null = null; for (const f of ['u', '']) { try { r = new RegExp(pattern, f); break } catch { /* Not in this form */ } } made.set(pattern, r) }
  return made.get(pattern)?.test(text) ?? true
}
function follow(root: Rules, ref: string): Rules | null {
  if (!ref.startsWith('#')) return null
  let at: unknown = root
  for (const p of ref.slice(1).split('/').slice(1)) { const k = decodeURIComponent(p).replace(/~1/g, '/').replace(/~0/g, '~'); if ((!isObj(at) && !Array.isArray(at)) || !has(at as Obj, k)) return null; at = (at as Obj)[k] }
  return at as Rules
}

export function faultsIn(value: unknown, rules: Rules, root: Rules = rules, path: Fault['path'] = [], deep = 0): Fault[] {
  if (rules === true || deep > 60) return []
  if (rules === false) return [{ path, message: `False schema does not allow ${shown(value)}` }]
  if (!isObj(rules)) return []
  const out: Fault[] = [], say = (message: string) => { out.push({ path, message }) }, into = (v: unknown, r: unknown, ...more: Fault['path']) => faultsIn(v, r as Rules, root, [...path, ...more], deep + 1), fits = (v: unknown, r: unknown) => !into(v, r).length
  const wide = isObj(value) ? value : null, long = Array.isArray(value) ? value : null, words = typeof value === 'string' ? value : null, sum = typeof value === 'number' ? value : null
  for (const [k, r] of Object.entries(rules)) {
    const n = r as number
    if (k === '$ref') { const to = follow(root, r as string); if (to !== null) out.push(...into(value, to)) }
    else if (k === 'type') { const all = Array.isArray(r) ? r as string[] : [r as string]; if (!all.some((t) => kinds[t]?.(value) ?? true)) say(`${shown(value)} is not of type ${all.map(shown).join(', ')}`) }
    else if (k === 'enum') { if (!(r as unknown[]).some((x) => same(x, value))) say(`${shown(value)} is not one of ${shown(r)}`) }
    else if (k === 'const') { if (!same(r, value)) say(`${shown(r)} was expected`) }
    else if (k === 'pattern') { if (words !== null && !matches(r as string, words)) say(`${shown(value)} does not match ${shown(r)}`) }
    else if (k === 'minLength') { if (words !== null && size(words) < n) say(`${shown(value)} ${n === 1 ? 'should be non-empty' : 'is too short'}`) }
    else if (k === 'maxLength') { if (words !== null && size(words) > n) say(`${shown(value)} ${n === 0 ? 'is expected to be empty' : 'is too long'}`) }
    else if (k === 'minItems') { if (long && long.length < n) say(`${shown(value)} ${n === 1 ? 'should be non-empty' : 'is too short'}`) }
    else if (k === 'maxItems') { if (long && long.length > n) say(`${shown(value)} ${n === 0 ? 'is expected to be empty' : 'is too long'}`) }
    else if (k === 'uniqueItems') { if (r && long && long.some((x, i) => long.slice(0, i).some((y) => same(x, y)))) say(`${shown(value)} has non-unique elements`) }
    else if (k === 'minimum') { if (sum !== null && sum < n) say(`${shown(value)} is less than the minimum of ${n}`) }
    else if (k === 'maximum') { if (sum !== null && sum > n) say(`${shown(value)} is greater than the maximum of ${n}`) }
    else if (k === 'exclusiveMinimum') { if (sum !== null && sum <= n) say(`${shown(value)} is less than or equal to the minimum of ${n}`) }
    else if (k === 'exclusiveMaximum') { if (sum !== null && sum >= n) say(`${shown(value)} is greater than or equal to the maximum of ${n}`) }
    else if (k === 'multipleOf') { if (sum !== null && !Number.isInteger(sum / n)) say(`${shown(value)} is not a multiple of ${n}`) }
    else if (k === 'minProperties') { if (wide && Object.keys(wide).length < n) say(`${shown(value)} ${n === 1 ? 'should be non-empty' : 'does not have enough properties'}`) }
    else if (k === 'maxProperties') { if (wide && Object.keys(wide).length > n) say(`${shown(value)} ${n === 0 ? 'is expected to be empty' : 'has too many properties'}`) }
    else if (k === 'required') { if (wide) for (const x of r as string[]) if (!has(wide, x)) say(`${shown(x)} is a required property`) }
    else if (k === 'dependentRequired') { if (wide) for (const [x, need] of Object.entries(r as Record<string, string[]>)) if (has(wide, x)) for (const y of need) if (!has(wide, y)) say(`${shown(y)} is a dependency of ${shown(x)}`) }
    else if (k === 'dependentSchemas') { if (wide) for (const [x, s] of Object.entries(r as Obj)) if (has(wide, x)) out.push(...into(value, s)) }
    else if (k === 'properties') { if (wide) for (const [x, s] of Object.entries(r as Obj)) if (has(wide, x)) out.push(...into(wide[x], s, x)) }
    else if (k === 'patternProperties') { if (wide) for (const [p, s] of Object.entries(r as Obj)) for (const [x, v] of Object.entries(wide)) if (matches(p, x)) out.push(...into(v, s, x)) }
    else if (k === 'propertyNames') { if (wide) for (const x of Object.keys(wide)) out.push(...into(x, r)) }
    else if (k === 'additionalProperties') {
      if (!wide) continue
      const known = isObj(rules.properties) ? rules.properties : {}, ways = Object.keys(isObj(rules.patternProperties) ? rules.patternProperties : {}), extra = Object.keys(wide).filter((x) => !has(known, x) && !ways.some((p) => matches(p, x)))
      if (isObj(r)) for (const x of extra) out.push(...into(wide[x], r, x))
      else if (r === false && extra.length) say(ways.length ? `${extra.map(shown).sort().join(', ')} ${extra.length === 1 ? 'does' : 'do'} not match any of the regexes: ${ways.map(shown).sort().join(', ')}` : `Additional properties are not allowed (${[...extra].sort().map(shown).join(', ')} ${extra.length === 1 ? 'was' : 'were'} unexpected)`)
    }
    else if (k === 'prefixItems') { if (long) (r as unknown[]).slice(0, long.length).forEach((s, i) => out.push(...into(long[i], s, i))) }
    else if (k === 'items') {
      if (!long) continue
      const from = Array.isArray(rules.prefixItems) ? rules.prefixItems.length : 0, extra = long.length - from
      if (r === false) { if (extra > 0) say(from ? `Expected at most ${from} item${from === 1 ? '' : 's'} but found ${extra} extra` : `Expected at most 0 items but found ${extra} extra`) } else long.slice(from).forEach((x, i) => out.push(...into(x, r, from + i)))
    }
    else if (k === 'contains') { if (long && rules.minContains !== 0 && !long.some((x) => fits(x, r))) say(`${shown(value)} does not contain items matching the given schema`) }
    else if (k === 'allOf') for (const s of r as unknown[]) out.push(...into(value, s))
    else if (k === 'anyOf') { if (!(r as unknown[]).some((s) => fits(value, s))) say(`${shown(value)} is not valid under any of the given schemas`) }
    else if (k === 'oneOf') { const right = (r as unknown[]).filter((s) => fits(value, s)); if (!right.length) say(`${shown(value)} is not valid under any of the given schemas`); else if (right.length > 1) say(`${shown(value)} is valid under each of ${[...right.slice(1), right[0]].map(shown).join(', ')}`) }
    else if (k === 'not') { if (fits(value, r)) say(`${shown(value)} should not be valid under ${shown(r)}`) }
    else if (k === 'if') { const next = fits(value, r) ? rules.then : rules.else; if (next !== undefined) out.push(...into(value, next)) }
  }
  return out
}
export const inWords = (f: Fault) => `${f.path.length ? `${f.path.join('.')}: ` : ''}${f.message}`
