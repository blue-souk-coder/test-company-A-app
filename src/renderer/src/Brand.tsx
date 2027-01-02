import { useState } from 'react'
import { LOGO_MAX, logoSize } from '../../shared/org'
import type { AppState } from '../../shared/types'
import { useStore } from './store'

const WIDE = 384, TALL = 128, CREAM = '#FBF7EE', NIGHT = '#101A2E'
const board = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return [c, c.getContext('2d', { willReadFrequently: true })!] as const }
/** Any picture, made into a small one that reads well on dark and on light. It is drawn again from its colors, so nothing else that was in the file comes along. */
export async function asLogo(f: File): Promise<string> {
  if (f.size > 10 * 1024 * 1024) throw new Error(`${f.name} is too large. The limit is 10 MB.`)
  const url = await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(new Error(`${f.name} could not be read`)); r.readAsDataURL(f) }), img = new Image(); img.src = url
  try { await img.decode() } catch { throw new Error(`${f.name} is not a picture this app can read. Try a PNG or a JPG.`) }
  const iw = img.naturalWidth || 512, ih = img.naturalHeight || 512, k = Math.min(1024 / iw, 1024 / ih, img.naturalWidth && !/svg/.test(f.type) ? 1 : 1e3), [c, x] = board(iw * k, ih * k); x.drawImage(img, 0, 0, c.width, c.height)
  // What is around it is cut away, and what it is drawn in decides what it stands on
  const px = x.getImageData(0, 0, c.width, c.height).data; let l = c.width, t = c.height, r = -1, b = -1, clear = 0, light = 0, ink = 0
  for (let i = 3, n = 0; i < px.length; i += 4, n++) { const a = px[i]!; if (a < 12) { clear++; continue } const cx = n % c.width, cy = (n - cx) / c.width; if (cx < l) l = cx; if (cx > r) r = cx; if (cy < t) t = cy; if (cy > b) b = cy; ink += a; light += a * (0.299 * px[i - 3]! + 0.587 * px[i - 2]! + 0.114 * px[i - 1]!) }
  if (r < 0) throw new Error(`${f.name} is empty. Try another picture.`)
  const w = r - l + 1, h = b - t + 1, open = clear > c.width * c.height * 0.01, edge = open ? 0.1 : 0
  for (let s = 1; s > 0.2; s *= 0.82) {
    const z = Math.min(WIDE * (1 - edge) / w, TALL * (1 - 2 * edge) / h, 4) * s, pad = open ? h * z * 0.14 : 0, [d, y] = board(w * z + pad * 2, h * z + pad * 2)
    if (open) { y.fillStyle = light / ink > 150 ? NIGHT : CREAM; y.fillRect(0, 0, d.width, d.height) }
    y.imageSmoothingQuality = 'high'; y.drawImage(c, l, t, w, h, pad, pad, w * z, h * z); const out = d.toDataURL('image/png'); if (out.length <= LOGO_MAX && logoSize(out)) return out
  }
  throw new Error(`${f.name} has too much detail for a small logo. Try a simpler one.`)
}
export const Logo = ({ src, size }: { src: string; size: number }) => <img className="logo" src={src} alt="" style={{ height: size }} />
/** Whose Knowledge Base this is: the organization's, or else the company the person named. Somebody working alone names it only if they want to. */
export const house = (s: AppState) => { const { org } = s.org, set = s.settings, name = org?.name || set.team || (set.path.kind === 'solo' ? '' : set.company); return name ? { name, logo: org?.logo || set.logo || undefined } : null }
/** A wide logo already says the name, so it is not written twice. */
export function Brand({ name, logo }: { name: string; logo?: string | undefined }) {
  const at = logo ? logoSize(logo) : null, wide = !!at && at.w / at.h > 2.2
  return <span className="brand" role="img" aria-label={`${name}, Knowledge Base`}>{at && <Logo src={logo!} size={30} />}<span>{!wide && <strong>{name}</strong>}<small>Knowledge Base</small></span></span>
}
export function LogoPick({ value, onPick, note = 'Everyone who joins sees it.' }: { value: string; onPick: (v: string) => void; note?: string }) {
  const { act } = useStore(), [busy, setBusy] = useState(false)
  return <div className="logo-pick">{value ? <Logo src={value} size={44} /> : <span className="logo none" aria-hidden="true" />}<span className="grow"><strong>Logo</strong>{!value && <small>{note}</small>}</span>
    {value && <button type="button" className="quiet" onClick={() => onPick('')}>Remove</button>}
    <label className="secondary">{busy ? 'One moment' : value ? 'Change' : 'Choose a picture'}<input type="file" aria-label="Logo" accept="image/png,image/jpeg,image/webp,image/svg+xml" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setBusy(true); void act(async () => onPick(await asLogo(f))).finally(() => setBusy(false)) }} /></label></div>
}
