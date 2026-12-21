import nacl from 'tweetnacl'

/** Encrypts phone messages so nothing readable crosses the Wi-Fi. */
const enc = new TextEncoder(), dec = new TextDecoder()
export const toText = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
export const toBytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
export const newKey = () => nacl.randomBytes(32)

export function seal(value: unknown, key: Uint8Array): Uint8Array {
  const nonce = nacl.randomBytes(24)
  const box = nacl.secretbox(enc.encode(JSON.stringify(value)), nonce, key)
  const out = new Uint8Array(24 + box.length)
  out.set(nonce); out.set(box, 24)
  return out
}
export function unseal<T>(data: Uint8Array, key: Uint8Array): T | null {
  if (data.length < 41 || key.length !== 32) return null
  const open = nacl.secretbox.open(data.subarray(24), data.subarray(0, 24), key)
  try { return open ? (JSON.parse(dec.decode(open)) as T) : null } catch { return null }
}
