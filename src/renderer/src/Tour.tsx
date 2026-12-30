import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { CHIEF, named } from '../../shared/chief'
import { alone, firstAsks } from '../../shared/path'
import { Icon, type IconName } from './Icon'
import { Sheet } from './Panels'
import { lookFor, Seal } from './Seal'
import { PhonePair } from './Settings'
import { useStore } from './store'
import { held, PC, WINDOWS } from '../../shared/computer'

type Step = { at?: string; title: string; body: string; show?: ReactNode; mac?: true; pair?: true }
const Sample = ({ icon, title, note, children }: { icon: IconName; title: string; note: string; children?: ReactNode }) => <div className="card sample" aria-hidden="true"><div className="card-top"><span className="paper"><Icon name={icon} size={19} /></span><span className="grow"><strong>{title}</strong><small>{note}</small></span></div>{children}</div>
const STEPS: Step[] = [
  { at: 'chief', title: `Start with ${CHIEF.name}`, body: `${CHIEF.name} knows your whole business. Bring any question, any time. Your daily brief waits here too.` },
  { at: 'spaces', title: 'Your workspaces', body: 'One for each kind of work, already set up for you. Step into one when you know what you are working on.' },
  { at: 'composer', title: 'Say it in your own words', body: 'Write the way you would to a colleague. Answers link to the files they came from, so you can check anything important.', show: <div className="says" aria-hidden="true"><span>What did we decide about pricing?</span><span>Write a one-page summary for the team.</span></div> },
  { at: 'waiting', title: 'Nothing is saved without you', body: 'Drafts wait here for your yes. Read one, then approve, edit or reject it. Only then is it saved.', show: <Sample icon="edit" title="November cost report" note="Ready for you to approve" /> },
  { at: 'commit', title: 'Commit: from chat to company', body: 'When something is finished, say yes and it travels up here. The button fills while the commit is drafted, then turns green and counts what is ready.', show: <div className="ways" aria-hidden="true"><div><Icon name="down" size={17} /><span><strong>Want the newest?</strong><small>Get the latest brings in everything that has been committed.</small></span></div><div className="up"><Icon name="down" size={17} /><span><strong>Ready to share?</strong><small>Commit all at once, or open each draft to approve, edit or reject it.</small></span></div></div>, mac: true },
  { at: 'team', title: 'Your team is one click away', body: 'Your latest chats rest in this corner. Open all chats to reach everyone.', mac: true },
  { title: 'On your iPhone too', body: 'Use your Mac and your iPhone at the same time. What you do on one shows up on the other. You can connect it now, or later in Settings, under iPhone.', mac: true, pair: true },
  { title: 'That is all you need', body: 'Settings makes it yours, and Help answers the rest. Bring ' + CHIEF.name + ' your first question.' }
]

/** A frame around the target that never runs off the screen. */
const ring = (r: DOMRect) => { const left = Math.max(3, r.left - 7), top = Math.max(3, r.top - 7); return { left, top, width: Math.min(innerWidth - 3, r.right + 7) - left, height: Math.min(innerHeight - 3, r.bottom + 7) - top } }

/** The phone keeps both behind one button at the top. */
const PHONE: Record<string, Partial<Step>> = { spaces: { at: 'chief', body: 'Tap here to switch to a workspace. There is one for each kind of work, already set up for you.' } }

/** The person at the other end, for an owner and an assistant. */
const NEAR: Record<string, Partial<Step>> = { assistant: { title: 'Your assistant is one click away' }, helper: { title: 'The owner is one click away' } }

/** Points at the real screen, one thing at a time. */
export function Tour({ onDone, offer, onStop }: { onDone: () => void; offer?: boolean; onStop?: (at: string) => void }) {
  const { phone, send, s, go, show } = useStore(), steps = phone ? STEPS.filter((x) => !x.mac).map((x) => ({ ...x, ...PHONE[x.at ?? ''] })) : STEPS.filter((x) => (x.at !== 'team' || !alone(s.settings.path)) && !(x.pair && WINDOWS)).map((x) => (x.at === 'team' && s.settings.path.kind === 'owner' ? { ...x, ...NEAR[s.settings.path.crew] } : x))
  const [n, setN] = useState(offer ? -1 : 0), asking = n < 0, [hole, setHole] = useState<DOMRect | null>(null), card = useRef<HTMLDivElement>(null), [size, setSize] = useState({ w: 380, h: 260 })
  const step = steps[Math.max(0, n)]!, last = n === steps.length - 1
  useEffect(() => { show(null); go(null) }, [])
  useEffect(() => { onStop?.(n < 0 ? '' : step.at ?? '') }, [n])
  useLayoutEffect(() => {
    const measure = () => { const r = step.at && n >= 0 ? document.querySelector(`[data-tour="${step.at}"]`)?.getBoundingClientRect() : null; setHole(r && r.width && r.height ? r : null); if (card.current) setSize({ w: card.current.offsetWidth, h: card.current.offsetHeight }) }
    measure(); card.current?.focus({ preventScroll: true })
    const t = setTimeout(measure, 380), grown = new ResizeObserver(measure); if (card.current) grown.observe(card.current)
    addEventListener('resize', measure)
    return () => { clearTimeout(t); grown.disconnect(); removeEventListener('resize', measure) }
  }, [n, step.at])
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDone(); else if (e.key === 'ArrowRight' && !last) setN(n + 1); else if (e.key === 'ArrowLeft' && n > 0) setN(n - 1)
      else if (e.key === 'Tab') { const all = [...(card.current?.querySelectorAll<HTMLElement>('button') ?? [])], a = document.activeElement, i = all.indexOf(a as HTMLElement); e.preventDefault(); all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length]?.focus() }
      else if (held(e)) e.stopPropagation()
    }
    addEventListener('keydown', keys, true); return () => removeEventListener('keydown', keys, true)
  }, [n, last, onDone])
  const W = innerWidth, H = innerHeight, gap = 18, fit = (v: number, max: number) => Math.max(16, Math.min(v, max - 16))
  let left = (W - size.w) / 2, top = (H - size.h) / 2
  if (hole) {
    if (!phone && hole.right < W * 0.35) { left = hole.right + gap; top = fit(hole.top + hole.height / 2 - size.h / 2, H - size.h) }
    else { left = fit(hole.left + hole.width / 2 - size.w / 2, W - size.w); top = hole.top > H / 2 ? hole.top - size.h - gap : hole.bottom + gap }
  }
  if (asking) return <div className="tour asking" role="dialog" aria-modal="true" aria-label="Tour"><div className="spot none" />
    <div ref={card} tabIndex={-1} className="tour-card offer-tour"><Seal look={lookFor(s.settings.looks, null)} size={84} /><h2>Shall I show you around?</h2><p>{['', '', '', '', '', 'Five', 'Six', 'Seven', 'Eight'][steps.length]} quick stops, about a minute. Or start now, and find the tour in Help whenever you like.</p><div className="actions"><button className="secondary" onClick={onDone}>Start working</button><button className="primary" onClick={() => setN(0)}>Show me around</button></div></div></div>
  return <div className="tour" role="dialog" aria-modal="true" aria-label="Tour">
    <div className={hole ? 'spot' : 'spot none'} style={hole ? ring(hole) : undefined} />
    <div ref={card} tabIndex={-1} className={step.pair ? 'tour-card wider' : 'tour-card'} style={{ left, top }}><div key={n} className="tour-in"><p className="meta" aria-live="polite">{n + 1} of {steps.length}</p><h2>{step.title}</h2><p>{step.body}</p>{step.show}{step.pair && <div className="stack pair-here"><PhonePair /></div>}
      {last && (s.hasKey ? <div className="ideas left">{(s.settings.path.kind ? firstAsks(s.settings.path) : ['What is in our Knowledge Base?', 'What can you help me with?', 'Help me write down a decision']).map((q) => <button key={q} onClick={() => { onDone(); void send(q) }}>{q}</button>)}</div> : <p className="help">Connect Claude in Settings on your Mac first. Then you can ask your first question.</p>)}</div>
      <div className="stops" aria-hidden="true">{steps.map((x, i) => <i key={x.title} className={i <= n ? 'on' : ''} />)}</div>
      <div className="actions">{n > 0 && <button className="quiet" onClick={() => setN(n - 1)}>Back</button>}{!last && <button className="quiet" onClick={onDone}>Skip</button>}<span className="grow" /><button className="primary" onClick={() => (last ? onDone() : setN(n + 1))}>{last ? 'Finish' : 'Next'}</button></div></div>
  </div>
}

const TOPICS: [string, string][] = [
  [`Who is ${CHIEF.name}?`, `${CHIEF.name} is your ${CHIEF.title}: an AI assistant who reads your Knowledge Base, answers from it, and prepares work for you to approve. Change how ${CHIEF.name} looks in Settings, under Appearance.`],
  ['What should I ask first?', 'Try "What is in our Knowledge Base?" or describe something you need written. Say who it is for and how long it should be.'],
  ['How do I save something?', 'When an answer is finished, a question rises above the message box. Choose Yes, draft it. To do it sooner or later, press the small Commit icon on the left. Everything new in the chat is read and turned into drafts, as many as it needs, while you carry on. The Commit button turns green and counts each draft that is ready. Open it to commit them all, or to read, edit, approve or reject them one by one.'],
  ['What does Commit do?', 'It works both ways. Get the latest brings in what your team has saved. Share your work holds every draft that is ready for you, plus anything finished in this chat that you have not drafted yet. Build commits looks through your recent chats, finished documents and team chat, compares them with the Knowledge Base, and drafts what is new. You read each draft and approve the ones you want. Private chats are left out unless you choose them.'],
  ['How soon do I see what others save?', 'Within about a minute, while the app is open. To check right now, choose Commit, then Get the latest. What you approve goes out right away. If you are offline, it is sent when you are back.'],
  ['What is the daily brief?', `${CHIEF.name} writes it each morning at 7. It opens with your schedule and the emails that need you, if you have connected Google Calendar and Gmail. Then comes what is urgent, what is new in the Knowledge Base, your open items, what is ahead, and ideas for the day. Your ${PC} needs to be on with the app open. If it was not, the brief is written when you are back. Change the time in Settings.`],
  ['Can I bring in a PDF or Word file?', 'Yes. Choose the paper clip beside the message box, or drop the file there. Then say what you want done with it. The words are read and the original stays where it is.'],
  ['My books are in a spreadsheet. Can it use them?', 'Yes. Add an Excel or CSV file, or a file from your bank, Quicken or QuickBooks, with the paper clip or under Settings, Connections. You are told what it looks like and what it could become, such as a monthly profit and loss. The app does the adding up, so the sums are exact. Your file is never changed, and card and account numbers are shortened to their last four digits before anything is sent to Claude.'],
  ['My bank or app is not in the list. What now?', 'Search for it under Settings, Connections. If it cannot be signed in to, the steps to bring a file from it are there. Nearly every bank and program can save its records as a spreadsheet.'],
  ['Can I use work from another AI tool?', 'Yes. Paste it in and say "keep this". It is checked, put in the right place, and waits for your approval.'],
  WINDOWS ? ['Can I talk instead of type?', 'Yes, with what Windows already has. Click in the box, hold the Windows key and press H, and speak. Windows turns your voice into words, and asks about the microphone itself.'] :
  ['Can I talk instead of type?', 'Yes. Choose Dictate, or the small microphone in a text box, and speak. Your words appear as you say them. Choose it again, or press Escape, to stop. Your Mac asks once whether the app may use the microphone. Your voice is turned into words on this Mac, and is not recorded. On an iPhone, use the microphone on the keyboard.'],
  ['Can it change something without me?', 'No. It can only write drafts. Saving always takes your approval.'],
  ['The answer is wrong. What now?', 'Say what is wrong and ask it to check the file. If the file itself is out of date, ask it to draft a correction, then approve that.'],
  ['Where did my earlier chats go?', 'Each space reopens on the conversation you left there. New chat starts a blank one, and the clock in the side menu lists them all. If you ran setup again, the old setup is in Settings, Workspaces, under Earlier setups.'],
  ['Where are the icons at the side?', 'Choose Menu at the bottom of the side menu. The icons rise up, and go back down when you choose it again. In a small window they cover your workspaces until you pick one.'],
  ['How do I make another workspace?', 'Choose the plus sign in the sidebar and describe your work. You get recommendations, and choose the ones you want.'],
  WINDOWS ? ['Can I use it on my iPhone?', 'Not with a Windows computer yet. For now, the iPhone goes with a Mac.'] :
  ['How do I use it on my iPhone?', 'Open Settings, then iPhone, and choose Connect an iPhone. Join the same Wi-Fi as your Mac, point the iPhone camera at the code, and tap the link. Then tap Share and Add to Home Screen to keep it like an app. You can use both at the same time. Your Mac needs to be awake with this app open.'],
  ['Can it see my email or bank?', 'Only if you connect them in Settings, under Connections. It can read them and never send, change or pay for anything. You choose which workspaces can use each one.'],
  ['Who can read team chat?', 'Channels are read by everyone in the chat. A message to one person is locked, so only the two of you can read it.'],
  ['Can I change how I said I use it?', 'Yes. Open Settings, then You. New chats and briefs follow it from then on. Your workspaces and files stay as they are.'],
  ['Can I change a workspace later?', 'Yes, all of it. Open the workspace and choose Workspace settings. Change its name, description, documents and rules, or have the description written again.'],
  ['Who can see my work?', `Chats and your own workspaces stay on your ${PC}. What you ask is sent to Claude to be answered. Saved files are seen by everyone with access to the Knowledge Base.`],
  ['What if I lose the internet?', 'You can still search and read. Asking questions and saving wait until you are back.']
]
const WORDS: [string, string][] = [['Knowledge Base', 'All the files your company has agreed to keep.'], [named(), 'The AI assistant you talk to. It reads the Knowledge Base before it answers.'], ['Workspace', 'A place for one kind of work, with its own rules.'], ['Draft', 'A file that has been written but not saved.'], ['Commit', 'A saved change to the Knowledge Base, with your name on it.'], ['Approve', 'Your yes. It saves the draft for everyone.'], ['GitHub', 'The service where the files are stored, with every earlier version.']]
/** What each of the two asks first. */
const START: Record<string, [string, string][]> = {
  owner: [['I just took over. Where do I begin?', `Ask "What should I ask the previous owner?" while that person can still answer. If this Knowledge Base was made during setup, it has a handover checklist under Operations. Fill in one row at a time, or say what you found and let ${CHIEF.name} draft the change.`], ['Can it tell me which taxes and licenses apply?', 'It can keep the list, the dates and your questions, and show what the records say. An accountant or a lawyer decides what applies to your business.']],
  runs: [['I already know this business. Where do I begin?', `With what only you know. Ask "Write down how we do something" and explain one job the way you would to a new person. ${CHIEF.name} turns it into a file you can approve.`], ['Can it tell me which taxes and licenses apply?', 'It can keep the list, the dates and your questions, and show what the records say. An accountant or a lawyer decides what applies to your business.']],
  solo: [['It is only me. What is this for?', `Keeping what you would otherwise hold in your head: what you promised, what you are owed, and what is due. Tell ${CHIEF.name} what happened today, and approve the file it drafts.`], ['Can I bring other people in later?', 'Yes. Invite them to your Knowledge Base on GitHub, then open Settings, You, and change how you use it.']],
  team: [['How do we work without more meetings?', `Have ${CHIEF.name} write a handoff for what you did today, and commit it. A teammate elsewhere can ask what changed while they were away, and carry on from there.`]]
}
export function Help({ onTour }: { onTour: () => void }) {
  const { s } = useStore()
  return <Sheet title="Help"><button className="secondary full" onClick={onTour}>Take the tour</button><h3>Common questions</h3><div className="faq">{[...(START[s.settings.path.kind === 'owner' && s.settings.path.runs ? 'runs' : s.settings.path.kind] ?? []), ...TOPICS.filter(([q]) => s.settings.path.kind !== 'solo' || q !== 'Who can read team chat?')].map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div><h3>Words you will see</h3><dl>{WORDS.map(([w, m]) => <div key={w}><dt>{w}</dt><dd>{m}</dd></div>)}</dl></Sheet>
}
