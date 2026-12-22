import { useEffect, useRef, useState } from 'react'
import type { RepoCheck, ToolCheck } from '../../shared/types'
import { Builder } from './Builder'
import { Connections } from './Connections'
import { Icon } from './Icon'
import { PersonPicker } from './Person'
import { lookFor, Seal } from './Seal'
import { CardLook, KeyForm, PhonePair } from './Settings'
import { Halo } from './Story'
import { useStore } from './store'

const STEPS = 4, READY = 4
const looksLikeRepo = (link: string) => /[\w-]+\/[\w.-]+/.test(link.replace(/^(https?:\/\/)?(www\.)?github\.com\/?/, ''))

/** Four short steps. Whatever the app can check or do by itself, it does by itself, and only speaks up when it needs you. */
export function Setup() {
  const { s, api, act, steps, code, clearSteps } = useStore(), set = s.settings, seat = useRef<HTMLDivElement>(null), look = lookFor(set.looks, null)
  const [at, setAt] = useState(0), [name, setName] = useState(set.name), [title, setTitle] = useState(set.title), [team, setTeam] = useState(set.team), [card, setCard] = useState(set.card), [more, setMore] = useState<'look' | 'card' | 'tools' | 'phone' | null>(null), [busy, setBusy] = useState(false), [started, setStarted] = useState<string[]>([])
  const [tools, setTools] = useState<ToolCheck[] | null>(null), [login, setLogin] = useState<string | null | undefined>(undefined), [link, setLink] = useState(set.repo && `github.com/${set.repo}`), [repo, setRepo] = useState<RepoCheck | null>(null), [mode, setMode] = useState<'join' | 'new'>('join'), [second, setSecond] = useState(''), [isPublic, setPublic] = useState(false), [run, setRun] = useState<'no' | 'going' | 'failed'>('no')
  const initials = set.initials || name.trim().split(/\s+/).map((p) => p[0]).join('').replace(/[^A-Za-z]/g, '').slice(0, 3).toLowerCase(), company = team.trim(), repoName = `${company.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-knowledge-base`
  const check = () => { setTools(null); void act(async () => setTools(await api.tools())) }, missing = tools?.filter((t) => !t.ok) ?? [], ready = !!tools && !missing.length && !!login
  const work = (job: () => Promise<unknown>, then?: () => void) => { setBusy(true); void act(async () => { await job(); then?.() }).finally(() => setBusy(false)) }
  useEffect(() => { if (at === 1) { check(); void act(async () => setLogin((await api.github()).login)) } setMore(null) }, [at])
  // The link is looked up as soon as it is pasted
  useEffect(() => { setRepo(null); if (!ready || mode !== 'join' || !looksLikeRepo(link)) return; let live = true; const t = setTimeout(() => void act(async () => { const r = await api.checkRepo({ link }); if (live) setRepo(r) }), 450); return () => { live = false; clearTimeout(t) } }, [link, ready, mode])
  const connect = () => { clearSteps(); setRun('going'); void act(async () => { await (mode === 'join' ? api.connect({ repo: repo!.repo }) : api.createCompany({ company, repoName, founder: name.trim(), second: second.trim() || undefined, isPublic })); return true }).then((ok) => { if (ok) { setRun('no'); setAt(s.hasKey ? 3 : 2) } else setRun('failed') }) }
  const step = steps.at(-1), notes = steps.filter((l) => l.state === 'note'), part = Math.min(0.96, steps.filter((l) => l.state !== 'working').length / (mode === 'join' ? 5 : 9)), toggle = (k: NonNullable<typeof more>) => setMore(more === k ? null : k)
  const Head = ({ title, lead }: { title: string; lead: string }) => <div className="heading"><h1>{title}</h1><p className="lead">{lead}</p></div>
  return (
    <main className="setup"><Halo seat={seat} done={Math.min(1, (at + (run === 'going' ? part : 0)) / STEPS)} /><div className="drag" />
      <div className="setup-mid"><div className={more ? 'setup-one open' : 'setup-one'}><div ref={seat} className="seat"><Seal look={look} size={132} /></div>
        <p className="step" role="status">{at < READY ? `Step ${at + 1} of ${STEPS}` : '\u00a0'}</p>
        <div key={at} className="setup-card">
          {at === 0 && <form className="stack" onSubmit={(e) => { e.preventDefault(); if (name.trim() && initials) work(() => api.update({ name: name.trim(), initials, title: title.trim(), team: company, card }), () => setAt(1)) }}>{Head({ title: more === 'look' ? 'Choose their look' : 'First, you', lead: more === 'look' ? 'Your Chief of Staff, the way you want them. Only you see it.' : 'So your Chief of Staff and your team know who they are working with.' })}
            {more !== 'look' && <><input className="field" autoFocus placeholder="Your name" aria-label="Your name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /><div className="pair"><input className="field" value={title} maxLength={60} placeholder="Your title" aria-label="Your title" onChange={(e) => setTitle(e.target.value)} /><input className="field" value={team} maxLength={60} placeholder="Your company" aria-label="Your company" onChange={(e) => setTeam(e.target.value)} /></div>
            <button className="primary big full" disabled={!name.trim() || !initials || busy}>Continue</button></>}
            {more !== 'look' && <div className="asides"><button type="button" onClick={() => toggle('look')}>Choose their look</button><button type="button" aria-expanded={more === 'card'} onClick={() => toggle('card')}>What teammates see</button></div>}
            {more === 'look' && <><PersonPicker look={look} onPick={(l) => void act(() => api.setLook({ workspace: 'chief', look: l }))} /><button type="button" className="primary big full" onClick={() => setMore(null)}>Done</button></>}{more === 'card' && <CardLook name={name} title={title} team={team} card={card} onCard={setCard} />}</form>}

          {at === 1 && run === 'no' && <div className="stack">{Head({ title: 'Your Knowledge Base', lead: ready ? mode === 'join' ? 'Paste the link your company gave you. The rest happens by itself.' : 'We create it on GitHub, privately, and set it up for you.' : login === null ? 'Your company keeps its pages safe on GitHub. Sign in there once, and you are done.' : 'Checking that this Mac is ready.' })}
            {missing.map((t) => <div key={t.id} className="line"><span className="grow"><strong>{t.label} is missing</strong><small>Paste this into Terminal: <code>{t.fix}</code></small></span><button className="quiet" onClick={() => void navigator.clipboard.writeText(t.fix!)}>Copy</button></div>)}{missing.length > 0 && <button className="secondary full" onClick={check}>Check again</button>}
            {!missing.length && (!tools || login === undefined) && <div className="surveying" aria-label="Checking"><i /><i /><i /></div>}
            {!missing.length && tools && login === null && (code ? <div className="code"><p>Type this code on the GitHub page</p><output>{code}</output><button className="primary big" onClick={() => { void navigator.clipboard.writeText(code); void act(() => api.openExternal({ url: 'https://github.com/login/device' })) }}>Copy it and open GitHub</button><p className="help">This page moves on by itself.</p></div> : <button className="primary big full" disabled={busy} onClick={() => work(async () => setLogin((await api.githubSignIn()).login))}>Sign in to GitHub</button>)}
            {ready && <form className="stack" onSubmit={(e) => { e.preventDefault(); if (mode === 'join' ? repo?.ok : company.length > 1) connect() }}>
              {mode === 'join' ? <><input className="field" autoFocus spellCheck={false} placeholder="github.com/company/knowledge-base" aria-label="Your company's GitHub link" value={link} onChange={(e) => setLink(e.target.value)} /><p className={repo ? repo.ok ? 'found good' : 'found' : 'found wait'} role="status">{repo ? repo.message : looksLikeRepo(link) ? 'Looking' : `Signed in to GitHub as ${login}`}</p></>
                : <><input className="field" placeholder="Company name" aria-label="Company name" value={team} onChange={(e) => setTeam(e.target.value)} /><input className="field" placeholder="Co-founder's name, if there is one" aria-label="Co-founder's name" value={second} onChange={(e) => setSecond(e.target.value)} /><label className="tick"><input type="checkbox" checked={isPublic} onChange={(e) => setPublic(e.target.checked)} /><span>Let anyone on the internet read it. Leave this off for real company information.</span></label></>}
              <button className="primary big full" disabled={mode === 'join' ? !repo?.ok : company.length < 2}>{mode === 'join' ? 'Connect' : 'Create it'}</button>
              <div className="asides"><button type="button" onClick={() => setMode(mode === 'join' ? 'new' : 'join')}>{mode === 'join' ? 'We do not have one yet' : 'We already have one'}</button></div></form>}</div>}
          {at === 1 && run !== 'no' && <div className="stack">{Head({ title: run === 'going' ? 'Bringing it home' : 'That did not finish', lead: run === 'going' ? 'Making your copy on this Mac. It stays up to date from now on.' : step?.detail ?? 'Something stopped it. Nothing was lost.' })}
            {run === 'going' ? <><div className="progress" role="progressbar" aria-valuenow={Math.round(part * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Getting ready"><i style={{ width: `${part * 100}%` }} /></div><p key={step?.label} className="found wait" role="status">{step?.label ?? 'Starting'}</p></> : <><button className="primary big full" onClick={connect}>Try again</button><div className="asides"><button onClick={() => setRun('no')}>Go back</button></div></>}</div>}

          {at === 2 && <div className="stack">{Head({ title: 'Connect Claude', lead: 'Your Chief of Staff thinks with Claude, on your company\'s own account.' })}<KeyForm onDone={() => setAt(3)} /><div className="asides"><button onClick={() => setAt(3)}>Do this later</button></div></div>}
          {at === 3 && <Builder first onDone={() => setAt(READY)} onLater={() => setAt(READY)} />}
          {at === READY && <div className="stack">{Head({ title: `You are all set, ${name.trim().split(/\s+/)[0] ?? ''}`, lead: 'Your first daily brief arrives tomorrow at 7, if this Mac is on with the app open.' })}
            {s.workspaces.length > 0 && <div className="spaces">{s.workspaces.map((w, i) => <div key={w.id} style={{ animationDelay: `${0.25 + i * 0.12}s` }}><Seal look={lookFor(set.looks, w)} size={52} /><span>{w.name}</span></div>)}</div>}{notes.map((l) => <p key={l.id} className="help center">{l.detail}</p>)}
            <button className="primary big full" autoFocus disabled={busy} onClick={() => work(() => api.update({ setupDone: true, introSeen: true }))}>Open Knowledge Base</button>
            <div className="asides"><button aria-expanded={more === 'tools'} onClick={() => toggle('tools')}>Connect your tools</button><button aria-expanded={more === 'phone'} onClick={() => toggle('phone')}>Add your iPhone</button></div>
            {more === 'tools' && <Connections setup started={started} onStarted={(id) => setStarted([...started, id])} />}{more === 'phone' && <PhonePair />}</div>}
        </div>
        {at > 0 && at < READY && run === 'no' && <button className="step-back" aria-label="Previous step" disabled={busy} onClick={() => setAt(at - 1)}><Icon name="back" size={18} /></button>}
      </div></div>
    </main>
  )
}
