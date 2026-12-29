/**
 * An Organization ID, such as FERN-14SC-0PJ6. The first word is only there to be recognized. The rest is the number GitHub gave the
 * organization's Knowledge Base, with one letter that catches typing mistakes. It opens nothing: GitHub still decides who may come in.
 */
const A = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', mul = (a: number, b: number) => { let r = 0; for (; b; b >>= 1) { if (b & 1) r ^= a; a <<= 1; if (a & 32) a ^= 37 } return r }
const POW = [1]; for (let i = 1; i < 8; i++) POW.push(mul(POW[i - 1]!, 2))
const check = (d: number[]) => d.reduce((s, x, i) => s ^ mul(x, POW[i + 1]!), 0)
const WORD = (name: string) => name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toUpperCase().match(/[A-Z]{2,}/g)?.find((w) => w !== 'THE')?.slice(0, 8) ?? 'KB'

export function toId(number: number, name: string): string {
  let v = BigInt(number); const d: number[] = []; for (let i = 0; i < 7; i++) { d.push(Number(v & 31n)); v >>= 5n }
  if (v || number < 1) throw new Error('That number cannot be written as an ID')
  const s = [...d].reverse().map((x) => A[x]).join('') + A[check(d)]; return `${WORD(name)}-${s.slice(0, 4)}-${s.slice(4)}`
}
/** The number inside an ID, or null when it was not typed right. Small letters, spaces, and O for 0 or I for 1 are all fine. */
export function fromId(typed: string): number | null {
  const s = typed.toUpperCase().replace(/[^0-9A-Z]/g, ''); if (s.length < 8 || s.length > 16) return null
  const v = [...s.slice(-8).replace(/O/g, '0').replace(/[IL]/g, '1')].map((c) => A.indexOf(c)), d = v.slice(0, 7).reverse(); if (v.includes(-1) || check(d) !== v[7]) return null
  return Number(d.reduceRight((r, x) => r * 32n + BigInt(x), 0n)) || null
}
/** The same ID, written the way it was given out. */
export const tidy = (typed: string) => { const s = typed.toUpperCase().replace(/[^0-9A-Z]/g, ''), n = s.slice(-8).replace(/O/g, '0').replace(/[IL]/g, '1'), word = s.slice(0, -8); return `${word && `${word}-`}${n.slice(0, 4)}-${n.slice(4)}` }
