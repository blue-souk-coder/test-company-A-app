import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Icon, type IconName } from './Icon'
import { Sheet } from './Panels'
import { useStore } from './store'

type Step = { at?: string; title: string; body: string; show?: ReactNode; mac?: true }
const Sample = ({ icon, title, note, children }: { icon: IconName; title: string; note: string; children?: ReactNode }) => <div className="card sample" aria-hidden="true"><div className="card-top"><span className="paper"><Icon name={icon} size={19} /></span><span className="grow"><strong>{title}</strong><small>{note}</small></span></div>{children}</div>
const STEPS: Step[] = [
  { title: 'A short tour', body: 'This app holds what your company knows, and gives you a Chief of Staff who has read all of it. In about two minutes you will know how to ask, how to save, and where everything is. Nothing you press here can break anything.' },
  { at: 'chief', title: 'Your Chief of Staff', body: 'Start here when you are not sure where to go. You can ask about anything in the company. Your daily brief waits here each morning from 7.' },
  { at: 'spaces', title: 'Your workspaces', body: 'Each one is set up for a kind of work, with its own rules and its own finished documents. Choose one when you know what you are working on.' },
  { at: 'composer', title: 'Ask in your own words', body: 'Type the way you would write to a colleague. There are no commands to learn. If the answer is not right, say what to change.', show: <div className="says" aria-hidden="true"><span>What did we decide about pricing?</span><span>Write a one-page summary for the team.</span><span>Shorter, and start with the numbers.</span></div> },
  { title: 'Check where an answer came from', body: 'Answers link to the pages behind them. Open a link to read the original. If something is not written down anywhere, you should be told so. It can still make mistakes, so check anything important.', show: <div className="text sample-text" aria-hidden="true"><p>Express orders more than doubled, which is why shipping cost more. See <span className="source">Shipping carriers</span>.</p></div> },
  { title: 'Decide what to keep', body: 'When a document is finished, you are asked once whether to keep it. Choose Not now and it simply stays in your chat.', show: <Sample icon="page" title="November cost report" note="Finished"><div className="card-ask"><span>Shall I keep this in the Knowledge Base?</span></div></Sample> },
  { at: 'waiting', title: 'Nothing is saved without you', body: 'If you say yes, a draft waits here. Read it, then choose Approve and save. Only then does your team see it. You can also ask for changes, or set it aside.', show: <Sample icon="edit" title="Keep the November cost report" note="Ready for you to look over" /> },
  { at: 'past', title: 'Pick up where you left off', body: 'Every chat is kept here, on your Mac.' },
  { at: 'search', title: 'Find a page yourself', body: 'Search looks through every page in the Knowledge Base. A few words are enough.', mac: true },
  { at: 'settings', title: 'Make it fit you', body: 'Change how your Chief of Staff looks, set the time of your daily brief, connect your iPhone, or switch between dark and light.', mac: true },
  { at: 'help', title: 'Help is always here', body: 'Replay this tour or find a short answer whenever you need one.' },
  { title: 'Try it now', body: 'Choose a question to send, or close this and look around.' }
]

/** A frame around the target that never runs off the screen. */
const ring = (r: DOMRect) => { const left = Math.max(3, r.left - 7), top = Math.max(3, r.top - 7); return { left, top, width: Math.min(innerWidth - 3, r.right + 7) - left, height: Math.min(innerHeight - 3, r.bottom + 7) - top } }

/** The phone keeps both behind one button at the top. */
const PHONE: Record<string, Partial<Step>> = { spaces: { at: 'chief', body: 'Tap here to switch to a workspace. Each one is set up for a kind of work, with its own rules and its own finished documents.' }, help: { at: 'chief', body: 'Tap here and choose Help and tour whenever you need a short answer, or want to see this again.' } }

/** Points at the real screen, one thing at a time. */
export function Tour({ onDone }: { onDone: () => void }) {
  const { phone, send, s, go, show } = useStore(), steps = phone ? STEPS.filter((x) => !x.mac).map((x) => ({ ...x, ...PHONE[x.at ?? ''] })) : STEPS
  const [n, setN] = useState(0), [hole, setHole] = useState<DOMRect | null>(null), card = useRef<HTMLDivElement>(null), [size, setSize] = useState({ w: 380, h: 260 })
  const step = steps[n]!, last = n === steps.length - 1
  useEffect(() => { show(null); go(null) }, [])
  useLayoutEffect(() => {
    const measure = () => { const r = step.at ? document.querySelector(`[data-tour="${step.at}"]`)?.getBoundingClientRect() : null; setHole(r && r.width && r.height ? r : null); if (card.current) setSize({ w: card.current.offsetWidth, h: card.current.offsetHeight }) }
    measure(); card.current?.focus({ preventScroll: true })
    const t = setTimeout(measure, 380)
    addEventListener('resize', measure)
    return () => { clearTimeout(t); removeEventListener('resize', measure) }
  }, [n, step.at])
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDone(); else if (e.key === 'ArrowRight' && !last) setN(n + 1); else if (e.key === 'ArrowLeft' && n) setN(n - 1)
      else if (e.key === 'Tab') { const all = [...(card.current?.querySelectorAll<HTMLElement>('button') ?? [])], a = document.activeElement, i = all.indexOf(a as HTMLElement); e.preventDefault(); all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length]?.focus() }
      else if (e.metaKey) e.stopPropagation()
    }
    addEventListener('keydown', keys, true); return () => removeEventListener('keydown', keys, true)
  }, [n, last, onDone])
  const W = innerWidth, H = innerHeight, gap = 18, fit = (v: number, max: number) => Math.max(16, Math.min(v, max - 16))
  let left = (W - size.w) / 2, top = (H - size.h) / 2
  if (hole) {
    if (!phone && hole.right < W * 0.35) { left = hole.right + gap; top = fit(hole.top + hole.height / 2 - size.h / 2, H - size.h) }
    else { left = fit(hole.left + hole.width / 2 - size.w / 2, W - size.w); top = hole.top > H / 2 ? hole.top - size.h - gap : hole.bottom + gap }
  }
  return <div className="tour" role="dialog" aria-modal="true" aria-label="Tour">
    <div className={hole ? 'spot' : 'spot none'} style={hole ? ring(hole) : undefined} />
    <div ref={card} tabIndex={-1} className="tour-card" style={{ left, top }}><div key={n} className="tour-in"><p className="meta" aria-live="polite">{n + 1} of {steps.length}</p><h2>{step.title}</h2><p>{step.body}</p>{step.show}
      {last && (s.hasKey ? <div className="ideas left">{['What is in our Knowledge Base?', 'What can you help me with?', 'Help me write down a decision'].map((q) => <button key={q} onClick={() => { onDone(); void send(q) }}>{q}</button>)}</div> : <p className="help">Connect Claude in Settings on your Mac first. Then you can ask your first question.</p>)}</div>
      <div className="bar-line"><i style={{ width: `${((n + 1) / steps.length) * 100}%` }} /></div>
      <div className="actions">{n > 0 && <button className="quiet" onClick={() => setN(n - 1)}>Back</button>}{!last && <button className="quiet" onClick={onDone}>Skip</button>}<span className="grow" /><button className="primary" onClick={() => (last ? onDone() : setN(n + 1))}>{last ? 'Finish' : n ? 'Next' : 'Start'}</button></div></div>
  </div>
}

const TOPICS: [string, string][] = [
  ['What should I ask first?', 'Try "What is in our Knowledge Base?" or describe something you need written. Say who it is for and how long it should be.'],
  ['How do I save something?', 'Say "keep this" in the chat, or choose Yes, draft it under a finished document. Read the draft, then choose Approve and save.'],
  ['How soon do I see what others save?', 'Within about a minute, while the app is open. What you approve goes out right away. If you are offline, it is sent when you are back.'],
  ['What is the daily brief?', 'Each morning at 7 your Chief of Staff writes up yesterday: highlights, what is urgent, what is ahead, what you may be missing, and ideas for the day. Your Mac needs to be on with the app open. If it was not, the brief is written when you are back. Change the time in Settings.'],
  ['Can I talk instead of type?', 'Yes. Choose Dictate and speak. It uses the dictation built into your Mac, so your Mac may ask you to turn it on the first time. On an iPhone, use the microphone on the keyboard.'],
  ['Can it change something without me?', 'No. It can only write drafts. Saving always takes your approval.'],
  ['The answer is wrong. What now?', 'Say what is wrong and ask it to check the page. If the page itself is out of date, ask it to draft a correction, then approve that.'],
  ['How do I make another workspace?', 'Choose the plus sign in the sidebar and describe your work. You get recommendations, and go through each one before it is created.'],
  ['Can I change a workspace later?', 'Yes, all of it. Open the workspace and choose Workspace settings. Change its name, description, documents and rules, or have the description written again.'],
  ['Who can see my work?', 'Chats and your own workspaces stay on your Mac. What you ask is sent to Claude to be answered. Saved pages are seen by everyone with access to the Knowledge Base.'],
  ['What if I lose the internet?', 'You can still search and read. Asking questions and saving wait until you are back.']
]
const WORDS: [string, string][] = [['Knowledge Base', 'All the pages your company has agreed to keep.'], ['Chief of Staff', 'The AI assistant you talk to. It reads the Knowledge Base before it answers.'], ['Workspace', 'A place for one kind of work, with its own rules.'], ['Draft', 'A page that has been written but not saved.'], ['Approve', 'Your yes. It saves the draft for everyone.'], ['GitHub', 'The service where the pages are stored, with every earlier version.']]
export function Help({ onTour }: { onTour: () => void }) {
  return <Sheet title="Help"><button className="secondary full" onClick={onTour}>Take the tour</button><h3>Common questions</h3><div className="faq">{TOPICS.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div><h3>Words you will see</h3><dl>{WORDS.map(([w, m]) => <div key={w}><dt>{w}</dt><dd>{m}</dd></div>)}</dl></Sheet>
}
