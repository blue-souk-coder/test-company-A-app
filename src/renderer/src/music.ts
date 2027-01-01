import app from './music/app.opus'
import bed from './music/bed.opus'
import story from './music/story.opus'

/** Music, very quietly. Nothing is loaded until it is wanted, and all of it is let go when it stops. */
export type Track = 'bed' | 'story' | 'app'
const FILES = { app, bed, story }, LOUD = { app: 0.5, bed: 1, story: 1 }, RATE = 24_000 /* Nothing in it is higher than this can hold, and it takes half the memory */
/** When the story settles into the same notes the bed begins with, so one becomes the other on the beat. */
const SETTLES = 16 * 6 * 60 / 104
type On = { track: Track; from: number; at: number; gain: GainNode; source: AudioBufferSourceNode }
let desk: AudioContext | null = null, all: GainNode | null = null, volume = 0.6, on: On | null = null, wanted: Track | null = null, turn = 0, closing = 0
const held = new Map<Track, Promise<AudioBuffer>>(), hushed = new Set<string>()

const ramp = (g: GainNode, to: number, s: number) => { const t = desk!.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(to, t + Math.max(0.02, s)) }
const level = () => (hushed.size ? 0 : volume ** 2)
const say = () => { document.documentElement.dataset.music = on && !hushed.size ? on.track : '' }
function open() {
  clearTimeout(closing); if (desk) return desk
  desk = new AudioContext({ sampleRate: RATE, latencyHint: 'playback' }); all = desk.createGain(); all.gain.value = level(); all.connect(desk.destination); if (hushed.size) void desk.suspend(); return desk
}
const load = (t: Track) => { let b = held.get(t); if (!b) { const d = open(); held.set(t, b = fetch(FILES[t]).then((r) => r.arrayBuffer()).then((x) => d.decodeAudioData(x))); b.catch(() => held.delete(t)) } return b }
const leave = (o: On, s: number) => { ramp(o.gain, 0, s); o.source.stop(desk!.currentTime + s + 0.05) }

/** Starts a cut, or moves to another. `from` is asked once the cut is ready, so a slow start still lands in the right place. Music that will not play is never worth a message. */
async function play(track: Track, from: () => number = () => 0, fade = 2) {
  const mine = ++turn; wanted = track
  try {
    const d = open(), b = await load(track); if (mine !== turn || d !== desk) return
    const source = d.createBufferSource(), gain = d.createGain(), at = Math.max(0, from()); source.buffer = b; source.loop = track !== 'story'; gain.gain.value = 0; source.connect(gain).connect(all!)
    if (on) leave(on, fade); source.start(0, source.loop ? at % b.duration : Math.min(at, b.duration)); on = { track, from: at, at: d.currentTime, gain, source }; ramp(gain, LOUD[track], fade); say()
    for (const k of held.keys()) if (k !== track && track === 'app') held.delete(k)
  } catch { if (mine === turn) wanted = null }
}
/** The quiet loop, or the whole piece, unless it is already on. */
export const loop = (track: 'bed' | 'app', fade = 3) => { if (wanted !== track) void play(track, on?.track === 'story' && track === 'bed' ? where : undefined, fade) }
const where = () => (on ? Math.max(0, on.from + desk!.currentTime - on.at - SETTLES) : 0)
/** Keeps the music with the story's own clock: somebody who skips ahead is followed there. */
export function follow(clock: () => number) {
  if (wanted !== 'story') return void play('story', clock, 1.5)
  if (on?.track === 'story' && !hushed.size && Math.abs(on.from + desk!.currentTime - on.at - clock()) > 1.2) void play('story', clock, 0.5)
}
/** Has the story ready before it is needed. */
export const ready = () => { void load('bed').catch(() => {}); void load('story').catch(() => {}) }
export function stop(fade = 3) {
  turn++; wanted = null; if (!desk) return; const d = desk; if (on) leave(on, fade); on = null; say(); clearTimeout(closing)
  closing = window.setTimeout(() => { if (desk !== d || wanted) return; desk = all = null; held.clear(); void d.close() }, fade * 1000 + 200)
}
export function loud(v: number) { volume = v; if (desk) ramp(all!, level(), 0.1) }
/** Silence for a reason, such as dictating or an app nobody is looking at. It carries on where it was when the last reason goes. */
export function hush(why: string, yes: boolean) {
  const was = hushed.size; if (yes) hushed.add(why); else hushed.delete(why); if (!desk || !was === !hushed.size) return
  say(); const d = desk; if (!hushed.size) { void d.resume(); ramp(all!, level(), 1) } else { ramp(all!, 0, 0.4); setTimeout(() => { if (hushed.size && desk === d) void d.suspend() }, 450) }
}
