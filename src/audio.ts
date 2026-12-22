import { Synth } from './dsp';
import { clone, mk, newArp, newSeq, PRESETS, type Arp, type Patch, type Seq } from './patch';
import { useSyncExternalStore } from 'react';
declare const __WORKLET__: string;

export interface State { patch: Patch; arp: Arp; seq: Seq; step: number; down: number[]; running: boolean; octave: number; rec: number; midi: string; fixedVel: number }
export let state: State = {
  patch: clone(PRESETS[0]),
  arp: newArp(),
  seq: newSeq(),
  step: -1, down: [], running: false, octave: 0, rec: -1, midi: '', fixedVel: 0,
};
const subs = new Set<() => void>();
const set = (s: Partial<State>) => { state = { ...state, ...s }; subs.forEach(f => f()); };
const sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const useStore = <T,>(sel: (s: State) => T): T => useSyncExternalStore(sub, () => sel(state));

let ctx: AudioContext | null = null, post: (m: any) => void = () => {}, starting: Promise<void> | null = null, ready = false;
export let analyser: AnalyserNode | null = null;
let vol: GainNode | null = null, volume = 1;
export const setVolume = (v: number) => { volume = v; if (vol) vol.gain.value = v; };

const HINTS = ['interactive', 'balanced', 'playback'] as const;
const stored = () => { try { return Math.min(2, Math.max(0, +(localStorage.getItem('fm1lab.sound') ?? 0) || 0)); } catch { return 0; } };
let smooth = typeof localStorage === 'undefined' ? 0 : stored();
export const hint = () => HINTS[smooth];
export const getSmooth = () => smooth;
/** A bigger audio buffer: less crackle, more delay. Takes effect from the next note. */
export function setSmooth(v: number) {
  smooth = v; try { localStorage.setItem('fm1lab.sound', `${v}`); } catch { /* private mode */ }
  panic(); const old = ctx; ctx = null; starting = null; ready = false; analyser = null; vol = null; post = () => {}; if (old) { old.onstatechange = null; void old.close(); }
}

/** Must first be called from a tap: browsers keep audio off until then. */
export function start(): Promise<void> {
  if (ctx) { if (ctx.state !== 'running') void ctx.resume(); return starting!; }
  try { (navigator as any).audioSession.type = 'playback'; } catch { /* older browsers */ }
  const C = window.AudioContext ?? (window as any).webkitAudioContext;
  const c: AudioContext = ctx = new C({ latencyHint: hint() });
  void c.resume();
  c.onstatechange = () => set({ running: c.state === 'running' });
  const an = analyser = c.createAnalyser(); an.fftSize = 4096; an.smoothingTimeConstant = 0.6; vol = c.createGain(); vol.gain.value = volume; an.connect(vol); vol.connect(c.destination);
  const onStep = (i: number) => set({ step: i });
  starting = (async () => {
    try {
      const url = URL.createObjectURL(new Blob([__WORKLET__], { type: 'text/javascript' }));
      await c.audioWorklet.addModule(url);
      const n = new AudioWorkletNode(c, 'fm1', { numberOfInputs: 0, outputChannelCount: [2] });
      n.port.onmessage = e => onStep(e.data); n.connect(an); post = m => n.port.postMessage(m);
    } catch {
      const s = new Synth(c.sampleRate), n = c.createScriptProcessor(1024, 0, 2);
      s.onStep = onStep; n.onaudioprocess = e => s.render(e.outputBuffer.getChannelData(0), e.outputBuffer.getChannelData(1));
      n.connect(an); (window as any).__node = n; post = m => s.handle(m);
    }
    post({ t: 'patch', patch: state.patch }); post({ t: 'arp', arp: state.arp }); post({ t: 'seq', seq: state.seq });
    ready = true; set({ running: c.state === 'running' });
  })();
  return starting;
}
export const setPatch = (p: Patch) => { set({ patch: p }); post({ t: 'patch', patch: p }); };
export function edit(path: string, v: any) {
  const p = clone(state.patch); let o: any = p; const k = path.split('.');
  k.slice(0, -1).forEach(x => (o = o[x])); o[k[k.length - 1]] = v; setPatch(p);
}
export const get = (p: Patch, path: string): any => path.split('.').reduce((o: any, k) => o[k], p);
export const setArp = (a: Partial<Arp>) => { const arp = { ...state.arp, ...a }; set({ arp }); post({ t: 'arp', arp }); };
export const setSeq = (a: Partial<Seq>) => { const seq = { ...state.seq, ...a }; if (a.steps) seq.pats = seq.pats.map((p, i) => (i === seq.pat ? a.steps! : p)); else if (a.pat !== undefined) seq.steps = seq.pats[seq.pat]; set({ seq }); post({ t: 'seq', seq }); };
export const setOctave = (octave: number) => set({ octave: Math.max(-3, Math.min(3, octave)) });
/** The FM-1's keys all play at one set velocity. 0 uses where you touch the key. */
export const setFixedVel = (fixedVel: number) => set({ fixedVel });
export const setRec = (rec: number) => set({ rec });
export function noteOn(n: number, v = 0.8) {
  if (state.fixedVel) v = state.fixedVel / 127;
  // Send the note before touching the screen, so drawing never delays the sound.
  if (ready && ctx?.state === 'running') post({ t: 'on', n, v }); else void start().then(() => { if (state.down.includes(n)) post({ t: 'on', n, v }); });
  if (!state.down.includes(n)) set({ down: [...state.down, n] });
  if (state.rec >= 0) { const steps = [...state.seq.steps]; steps[state.rec] = n; const nx = state.rec + 1; set({ rec: nx >= state.seq.len ? -1 : nx }); setSeq({ steps }); }
}
export function noteOff(n: number) { post({ t: 'off', n }); set({ down: state.down.filter(x => x !== n) }); }
/** What the device reports for the time between the app and your ears, in ms. */
export const delay = () => { const c = ctx as any; return c && ready ? Math.round(((c.baseLatency || 0) + (c.outputLatency || 0)) * 1000) : null; };
let timers: number[] = [];
export function stopRiff() { timers.forEach(clearTimeout); timers = []; [...state.down].forEach(noteOff); }
export function panic() { stopRiff(); setSeq({ playing: false }); setArp({ on: false, latch: false }); setRec(-1); post({ t: 'panic' }); }
/** Notes as [midi, start seconds, length seconds, velocity]. */
export type Riff = [number, number, number, number?][];
export const RIFFS: Record<string, Riff> = {
  note: [[60, 0, 1.6]], low: [[36, 0, 1.6]], short: [[60, 0, 0.12], [60, 0.7, 0.12], [60, 1.4, 0.8]],
  chord: [[57, 0, 1.8], [60, 0, 1.8], [64, 0, 1.8], [67, 0, 1.8]],
  bass: [[45, 0, 0.2], [45, 0.3, 0.15], [57, 0.6, 0.12], [43, 0.9, 0.2], [48, 1.2, 0.5]],
  tune: [[64, 0, 0.28], [67, 0.3, 0.28], [72, 0.6, 0.28], [71, 0.9, 0.28], [67, 1.2, 0.9]],
  vel: [[60, 0, 0.45, 0.2], [60, 0.5, 0.45, 0.45], [60, 1, 0.45, 0.75], [60, 1.5, 0.9, 1]],
  span: [[36, 0, 0.6], [48, 0.65, 0.6], [60, 1.3, 0.6], [72, 1.95, 0.6], [84, 2.6, 0.9]],
};
export async function playRiff(r: Riff) {
  stopRiff(); await start();
  for (const [n, t, d, v] of r) { timers.push(window.setTimeout(() => noteOn(n, v), t * 1000), window.setTimeout(() => noteOff(n), (t + d) * 1000)); }
}
export async function connectMidi() {
  try {
    const m = await (navigator as any).requestMIDIAccess();
    const bind = () => {
      const ins = [...m.inputs.values()] as any[];
      ins.forEach(i => { i.onmidimessage = (e: any) => { const [s, n, v] = e.data, k = s & 0xf0; if (k === 0x90 && v) noteOn(n, v / 127); else if (k === 0x80 || k === 0x90) noteOff(n); }; });
      set({ midi: ins.length ? 'Playing from ' + ins.map(i => i.name).join(', ') : 'No MIDI device found. Plug one in and it will appear here.' });
    };
    m.onstatechange = bind; bind(); void start();
  } catch { set({ midi: 'This browser can’t use MIDI. Chrome on Android or a computer can.' }); }
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.hidden) stopRiff(); else if (ctx && ctx.state !== 'running') void ctx.resume(); });
export const blank = () => mk('Init', 1, 0, [{ out: 99 }]);
