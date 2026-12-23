import { useCallback, useEffect, useRef, useState } from 'react'
import type { RepoCheck, ToolCheck } from '../../shared/types'
import { Builder, type Drafted } from './Builder'
import { Connections } from './Connections'
import { busy as reading, Choose, Fair, History, type Months } from './History'
import { Icon } from './Icon'
import { Arrive, Launch, own } from './Launch'
import { PersonPicker } from './Person'
import { lookFor, Seal } from './Seal'
import { CardLook, KeyForm } from './Settings'
import { Halo } from './Story'
import { useStore } from './store'
import { Plate } from './Pulse'

const KEEP = -1, YOU = 0, LOOK = 1, HOME = 2, CLAUDE = 3, TOOLS = 4, PAST = 5, READY = 6, LAUNCH = 7, SHAPE = 8, ARRIVE = 9, GATHER = 10, STEPS = 6
const looksLikeRepo = (link: string) => /[\w-]+\/[\w.-]+/.test(link.replace(/^(https?:\/\/)?(www\.)?github\.com\/?/, ''))
const proper = (t: string) => t.trim().split(/\s+/).map((w) => (w === w.toLowerCase() ? w.charAt(0).toUpperCase() + w.slice(1) : w)).join(' ')

/** From "who are you" to the open app, in one piece. Whatever the app can check or do by itself, it does by itself, and only speaks up when it needs you. */
export function Setup() {
  const { s, api, act, steps, code, clearSteps, show } = useStore(), set = s.settings, seat = useRef<HTMLDivElement>(null), look = lookFor(set.looks, null)
  useEffect(() => { show(null) }, [show]) // Settings, where setup is run again, does not wait open underneath
  const had = set.before ? s.workspaces.filter((w) => w.mine).length + s.chats.length : 0, [at, setAt] = useState(had ? KEEP : YOU), [along, setAlong] = useState(true), [name, setName] = useState(set.name), [title, setTitle] = useState(set.title), [team, setTeam] = useState(set.team), [card, setCard] = useState(set.card), [seen, setSeen] = useState(false), [busy, setBusy] = useState(false)
  const [tools, setTools] = useState<ToolCheck[] | null>(null), [login, setLogin] = useState<string | null | undefined>(undefined), [link, setLink] = useState(set.repo && `github.com/${set.repo}`), [repo, setRepo] = useState<RepoCheck | null>(null), [mode, setMode] = useState<'join' | 'new'>('join'), [second, setSecond] = useState(''), [isPublic, setPublic] = useState(false), [built, setBuilt] = useState(false), [failed, setFailed] = useState<string | null>(null), [checked, setChecked] = useState(0), [silent, setSilent] = useState<string[]>([])
  const [past, setPast] = useState(false), [months, setMonths] = useState<Months>(12), [without, setWithout] = useState<string[]>([]), [sure, setSure] = useState(false), chosen = s.connections.filter((c) => !without.includes(c.id)), bring = past ? chosen : [], open = mode === 'new' ? isPublic : repo?.isPublic ?? null
  const drafted = useRef<Drafted | null>(null), [inner, setInner] = useState<(() => void) | null>(null), hear = useCallback((go: (() => void) | null) => setInner(() => go), [])
  const initials = name.trim().split(/\s+/).map((p) => p[0]).join('').replace(/[^A-Za-z]/g, '').slice(0, 3).toLowerCase() || set.initials, company = proper(team), repoName = `${company.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-knowledge-base`
  const check = () => { setTools(null); void act(async () => setTools(await api.tools())) }, missing = tools?.filter((t) => !t.ok) ?? [], ready = !!tools && !missing.length && !!login
  const work = (job: () => Promise<unknown>, then?: () => void) => { setBusy(true); void act(async () => { await job(); then?.() }).finally(() => setBusy(false)) }
  const who = async () => { const g = await api.github(); setLogin(g.login); if (g.company) setTeam((t) => t.trim() ? t : g.company) }
  useEffect(() => { void who().catch(() => setLogin(null)) }, [])
  useEffect(() => { if (at === HOME) { check(); void act(who) } }, [at])
  // The link is looked up as soon as it is pasted. It also settles how the company's name is spelled, for everyone who joins.
  useEffect(() => { setRepo(null); if (!ready || mode !== 'join' || !looksLikeRepo(link)) return; let live = true; const t = setTimeout(() => void act(async () => { const r = await api.checkRepo({ link }); if (live) { setRepo(r); if (r.company) setTeam(r.company) } }), 450); return () => { live = false; clearTimeout(t) } }, [link, ready, mode])
  // Everything the person chose happens here, in one go: GitHub, this Mac, then the tools. The figure on screen follows it.
  const launch = () => {
    const begun = steps.some((l) => l.id === 'save' && l.state === 'done'); clearSteps(); setFailed(null); setChecked(0); setSilent([]); setAt(LAUNCH)
    void (async () => {
      if (!built) { if (set.before) await api.setAside({ bring: along }); await api.update({ team: company }); await (mode === 'join' ? api.connect({ repo: repo!.repo }) : begun ? api.connect({ repo: `${login}/${repoName}` }) : api.createCompany({ company, repoName, founder: name.trim(), second: second.trim() || undefined, isPublic })); setBuilt(true) }
      for (const [i, c] of s.connections.entries()) { if (!await api.connectionCheck({ id: c.id })) setSilent((x) => [...x, c.name]); setChecked(i + 1) }
      if (bring.length && !s.past) void act(() => api.bringHistory({ ids: bring.map((c) => c.id), months, publicOk: sure }))
    })().catch((e: Error) => setFailed(e.message))
  }
  const did = (id: string) => steps.some((l) => l.id === id && (l.state === 'done' || l.state === 'note')), github = built || did(mode === 'join' ? 'protect' : 'repo'), parts = mode === 'join' ? ['folder', 'copy', 'checks', 'spaces'] : ['folder', 'name', 'checks', 'save', 'protect', 'copy', 'spaces']
  const goal = (built ? 2 + (s.connections.length ? checked / s.connections.length : 1) : github ? 1 + 0.9 * parts.filter(did).length / parts.length : 0) / 3
  const notes = [...steps.flatMap((l) => (l.state === 'note' && l.detail ? [l.detail] : [])), ...(silent.length ? [`${silent.join(', ')} did not answer. You can reconnect in Settings.`] : [])]
  // The app opens on a full Knowledge Base for anyone who waits a moment, and nobody has to
  const shaped = () => setAt(s.past && s.past.stage !== 'empty' ? GATHER : ARRIVE)
  const afterClaude = () => setAt(built ? SHAPE : TOOLS), canImport = s.connections.length > 0 && s.hasKey
  // One Back button, in one place, for every step that has a step before it. The launch itself cannot be taken back: it has already made things on GitHub and this Mac.
  const back = at === SHAPE ? inner : at === GATHER || (at === CLAUDE && built) ? () => setAt(SHAPE) : built ? null : at === YOU ? had ? () => setAt(KEEP) : null : at === PAST && past ? () => setPast(false) : at === READY ? () => setAt(canImport ? PAST : TOOLS) : at > YOU ? () => setAt(at - 1) : null
  const Head = ({ title, lead }: { title: string; lead: string }) => <div className="heading"><h1>{title}</h1><p className="lead">{lead}</p></div>
  // Every step begins at its top
  useEffect(() => { document.querySelector('.setup-mid')?.scrollTo(0, 0) }, [at, past])
  if (at === LAUNCH) return <main className="setup"><div className="drag" /><Launch work={{ goal, fresh: mode === 'new', tools: s.connections.length, failed, notes, importing: bring.length > 0 }} onRetry={launch} onBack={() => { setFailed(null); setAt(built ? READY : HOME) }} onDone={() => setAt(SHAPE)} /></main>
  if (at === ARRIVE) return <main className="setup"><div className="drag" /><Arrive chief={look} company={company} name={name.trim().split(/\s+/)[0] ?? ''} spaces={s.workspaces.slice(0, 5).map((w) => ({ id: w.id, name: w.name, look: lookFor(set.looks, w) }))} onDone={() => void act(() => api.update({ setupDone: true, introSeen: true }))} /></main>
  return (
    <main className={at === SHAPE || at === GATHER ? 'setup late' : 'setup'}><Halo seat={seat} done={at >= READY || built ? 1 : Math.max(0, at) / STEPS} /><div className="drag" />
      {back && <button type="button" className="step-back" disabled={busy} onClick={back}><Icon name="back" size={17} />Back</button>}
      <div className="setup-mid"><div className={at === LOOK || at === TOOLS || at === SHAPE || at === GATHER ? 'setup-one dense' : 'setup-one'}><div ref={seat} className="seat"><Seal look={look} size={132} /></div>
        <p className="step" role="status">{at >= YOU && at < STEPS && !built ? `Step ${at + 1} of ${STEPS}` : '\u00a0'}</p>
        <div key={at} className="setup-card">
          {at === KEEP && <div className="stack">{Head({ title: 'Bring your work history?', lead: `You have ${[s.chats.length && `${s.chats.length} chat${s.chats.length === 1 ? '' : 's'}`, s.workspaces.filter((w) => w.mine).length && `${s.workspaces.filter((w) => w.mine).length} workspaces of your own`].filter(Boolean).join(' and ')} here. Nothing is deleted, whichever you choose.` })}
            <div className="paths"><button onClick={() => { setAlong(true); setAt(YOU) }}><Icon name="history" size={24} /><strong>Yes, bring my chats</strong><small>They carry on in the new setup.</small></button><button onClick={() => { setAlong(false); setAt(YOU) }}><Icon name="layers" size={24} /><strong>No, start clean</strong><small>They wait in the archive. Bring them over any time.</small></button></div>
            <p className="help center">Your old workspaces go to Settings, Workspaces, Earlier setups. You can open them there, or bring them back. Team chat carries on with your company.</p>
            <div className="asides"><button onClick={() => void act(() => api.update({ setupDone: true }))}>Never mind, keep the setup I have</button></div></div>}
          {at === YOU && <form className="stack" onSubmit={(e) => { e.preventDefault(); if (name.trim() && initials) work(() => api.update({ name: name.trim(), initials, title: title.trim(), team: company, card }), () => { setTeam(company); setAt(LOOK) }) }}>{Head({ title: 'First, you', lead: 'So your Chief of Staff and your team know who they are working with.' })}
            <input className="field" autoFocus placeholder="Your name" aria-label="Your name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /><div className="pair"><input className="field" value={title} maxLength={60} placeholder="Your title" aria-label="Your title" onChange={(e) => setTitle(e.target.value)} /><input className="field" value={team} maxLength={60} placeholder="Your company" aria-label="Your company" onChange={(e) => setTeam(e.target.value)} onBlur={() => setTeam(proper(team))} /></div>
            <button className="primary big full" disabled={!name.trim() || !initials || busy}>Continue</button>
            <div className="asides"><button type="button" aria-expanded={seen} onClick={() => setSeen(!seen)}>What teammates see</button></div>{seen && <CardLook name={name} title={title} team={team} card={card} onCard={setCard} />}</form>}
          {at === LOOK && <div className="stack">{Head({ title: 'Now, your Chief of Staff', lead: 'Choose how they look. Only you see it, and you can change it whenever you like.' })}<PersonPicker look={look} onPick={(l) => void act(() => api.setLook({ workspace: 'chief', look: l }))} /><button className="primary big full keep" onClick={() => setAt(HOME)}>Continue</button></div>}

          {at === HOME && <div className="stack">{Head({ title: 'One home for everything', lead: ready ? mode === 'join' ? 'Paste the GitHub link your company gave you.' : 'We create it on GitHub for you when you launch.' : missing.length ? `Your Mac needs ${missing.length === 1 ? 'one more thing' : `${missing.length} more things`} first.` : login === null ? 'Your company keeps its files safe on GitHub. Sign in there once, and you are done.' : 'Checking that this Mac is ready.' })}
            {missing.map((t) => <div key={t.id} className="line"><span className="grow"><strong>{t.label}</strong><small>{t.detail}</small></span><button className="secondary" aria-label={`${t.get ? 'Download' : 'Install'} ${t.label}`} onClick={() => void act(() => (t.get ? api.openExternal({ url: t.get }) : api.installGit()))}>{t.get ? 'Download' : 'Install'}</button></div>)}{missing.length > 0 && <p className="help">Each one is free. Open what you download and follow its steps, then come back here.</p>}{missing.length > 0 && <button className="secondary full" onClick={check}>Check again</button>}
            {!missing.length && (!tools || login === undefined) && <div className="checking" role="status" aria-label="Checking"><Plate size={120} grains={1700} /></div>}
            {!missing.length && tools && login === null && (code ? <div className="code"><p>Type this code on the GitHub page</p><output>{code}</output><button className="primary big" onClick={() => { void navigator.clipboard.writeText(code); void act(() => api.openExternal({ url: 'https://github.com/login/device' })) }}>Copy it and open GitHub</button><p className="help">This page moves on by itself.</p></div> : <button className="primary big full" disabled={busy} onClick={() => work(async () => setLogin((await api.githubSignIn()).login))}>Sign in to GitHub</button>)}{!missing.length && tools && login === null && <div className="asides"><button type="button" onClick={() => void act(() => api.openExternal({ url: 'https://github.com/signup' }))}>New to GitHub? Create a free account</button></div>}
            {ready && <form className="stack" onSubmit={(e) => { e.preventDefault(); if (company.length > 1 && (mode === 'new' || repo?.ok)) setAt(CLAUDE) }}>
              {mode === 'join' ? <><input className="field" autoFocus spellCheck={false} placeholder="github.com/company/knowledge-base" aria-label="Your company's GitHub link" value={link} onChange={(e) => setLink(e.target.value)} /><p className={repo ? repo.ok ? 'found good' : 'found' : 'found wait'} role="status">{repo ? repo.message : looksLikeRepo(link) ? 'Looking' : `Signed in to GitHub as ${login}`}</p>{repo?.ok && <label className="named">Company name, spelled this way for everyone<input className="field" maxLength={60} value={team} onChange={(e) => setTeam(e.target.value)} /></label>}</>
                : <><input className="field" placeholder="Company name" aria-label="Company name" value={team} onChange={(e) => setTeam(e.target.value)} onBlur={() => setTeam(proper(team))} /><input className="field" placeholder="Co-founder's name, if there is one" aria-label="Co-founder's name" value={second} onChange={(e) => setSecond(e.target.value)} /><div className="set reads"><span><strong>Who can read it</strong><small>{isPublic ? 'Public. Anyone on the internet can read everything in it.' : 'Private. Only people you invite on GitHub can read it.'} You can change this later in Settings.</small></span><div className="set-do"><div className="seg" role="group" aria-label="Who can read it"><button type="button" aria-pressed={!isPublic} onClick={() => setPublic(false)}>Private</button><button type="button" aria-pressed={isPublic} onClick={() => setPublic(true)}>Public</button></div></div></div></>}
              <button className="primary big full" disabled={company.length < 2 || (mode === 'join' && !repo?.ok)}>Continue</button>
              <div className="asides"><button type="button" onClick={() => setMode(mode === 'join' ? 'new' : 'join')}>{mode === 'join' ? 'We do not have one yet' : 'We already have one'}</button></div></form>}</div>}
          {at === CLAUDE && <div className="stack">{Head({ title: 'The mind behind it', lead: 'Your Chief of Staff thinks with Claude. A key connects the two.' })}{s.hasKey ? <><p className="found good">Claude is connected.</p><button className="primary big full" onClick={afterClaude}>Continue</button></> : <><KeyForm onDone={afterClaude} /><div className="asides"><button onClick={afterClaude}>Do this later</button></div></>}</div>}
          {at === TOOLS && <div className="stack">{Head({ title: 'Where does the noise come from?', lead: 'Let\u2019s connect the apps you use for your work. You can skip this, and add them later in Settings.' })}<Connections setup /><button className="primary big full keep" onClick={() => setAt(canImport ? PAST : READY)}>{s.connections.length ? 'Continue' : 'Continue without tools'}</button></div>}
          {at === PAST && <div className="stack">{Head({ title: past ? 'How far back should we go?' : 'Start fresh, or bring your past?', lead: past ? 'We read it, keep what still matters, and show you the files before anything is saved.' : 'We are nearly ready to launch your Knowledge Base.' })}
            {!past ? <div className="paths"><button onClick={() => setPast(true)}><Icon name="history" size={24} /><strong>Bring your past</strong><small>Open it already knowing your people, decisions and plans.</small></button><button onClick={() => setAt(READY)}><Icon name="page" size={24} /><strong>Start fresh</strong><small>A clear map. It fills in as you work.</small></button></div>
              : <><Choose {...{ months, setMonths, without, setWithout }} />
                {open !== false && <label className="tick"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} /><span>{open ? 'Anyone on the internet can read this Knowledge Base. I understand that what I approve becomes public.' : 'I could not confirm this Knowledge Base is private. I understand that what I approve could be public.'}</span></label>}
                <button className="primary big full" disabled={!chosen.length || (open !== false && !sure)} onClick={() => setAt(READY)}>Continue</button><Fair months={months} /><div className="asides"><button onClick={() => { setPast(false); setAt(READY) }}>Start fresh instead</button></div></>}</div>}
          {at === READY && <div className="stack ready">{Head({ title: 'Ready when you are', lead: `${mode === 'new' ? `We create ${own(company)} ${isPublic ? 'public' : 'private'} Knowledge Base on GitHub, copy it to this Mac` : `We copy ${own(company)} Knowledge Base to this Mac`}${s.connections.length ? ' and connect your tools' : ' and set it up'}${bring.length ? `, then read ${months ? `${months} months` : 'all'} of history from ${bring.map((c) => c.name).join(', ')}` : ''}.` })}<button className="launcher" autoFocus onClick={launch}><i /><i /><i /><span>Launch</span></button></div>}
          {at === SHAPE && <Builder first memory={drafted} onBack={hear} onDone={shaped} onLater={shaped} onKey={() => setAt(CLAUDE)} />}
          {at === GATHER && <div className="stack gather"><History first onDone={() => setAt(ARRIVE)} /><button className={s.past?.stage === 'kept' ? 'primary big full' : 'secondary full'} onClick={() => setAt(ARRIVE)}>{s.past?.stage === 'kept' ? 'Open your Knowledge Base' : reading(s.past) ? 'Open the app now, and carry on in the background' : 'Look at it later'}</button></div>}
        </div>
      </div></div>
    </main>
  )
}
