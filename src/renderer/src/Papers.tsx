import { useEffect, useRef, useState } from 'react'
import agreement from '../../../docs/beta-agreement.md?raw'
import privacy from '../../../docs/privacy-policy.md?raw'
import { IconButton } from './Icon'
import { Text } from './Text'

declare const __FEEDBACK__: string
declare const __MAKER__: string
const maker = typeof __MAKER__ === 'undefined' ? '' : __MAKER__, contact = typeof __FEEDBACK__ === 'undefined' ? '' : __FEEDBACK__
/** Who makes the app and where to write are settings of the build, so neither is written into the code. */
const whole = (t: string) => (maker ? t.replaceAll('{maker}', maker).replaceAll(`${maker}.`, maker.endsWith('.') ? maker : `${maker}.`) /* A name such as Inc. brings its own full stop */ : t.replace('Knowledge Base, made by {maker}. "We" means that company.', 'Knowledge Base. "We" means the company that makes it.').replace('{maker}', 'the company that makes the app')).replaceAll('{contact}', contact || 'us with the feedback button in the app').replace('[privacy policy](privacy-policy.md)', 'privacy policy')
const PAPERS = { privacy: { title: 'Privacy policy', text: whole(privacy) }, agreement: { title: 'Beta agreement', text: whole(agreement) } }
export type Paper = keyof typeof PAPERS
export const read = (paper: Paper) => void dispatchEvent(new CustomEvent('read-paper', { detail: paper }))

/** The two papers, readable from Settings and from the first step of setup, with nothing to open in a browser. */
export function Papers() {
  const [at, setAt] = useState<Paper | null>(null), box = useRef<HTMLDivElement>(null)
  useEffect(() => { const f = (e: Event) => setAt((e as CustomEvent<Paper>).detail); addEventListener('read-paper', f); return () => removeEventListener('read-paper', f) }, [])
  useEffect(() => {
    if (!at) return; const before = document.activeElement as HTMLElement | null; box.current?.focus(); box.current?.scrollTo(0, 0)
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); setAt(null) } }; addEventListener('keydown', key, true); return () => { removeEventListener('keydown', key, true); before?.focus?.() }
  }, [at])
  if (!at) return null
  const p = PAPERS[at]
  return <div className="reset" onMouseDown={(e) => { if (e.target === e.currentTarget) setAt(null) }}><div ref={box} tabIndex={-1} className="over legal" role="dialog" aria-modal="true" aria-label={p.title}><div className="shut"><IconButton name="close" label="Close" onClick={() => setAt(null)} /></div><Text>{p.text}</Text></div></div>
}
/** Said once, before anything is set up. */
export function Agree() { return <p className="agree">By continuing, you agree to the <button type="button" onClick={() => read('agreement')}>Beta agreement</button> and the <button type="button" onClick={() => read('privacy')}>privacy policy</button>.</p> }
