import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ARP_MODES, clone, newArp, newSeq, opRatio, PRESETS, RATES, WAVES, type FxName, type Patch } from './patch';
import { edit, get, panic, setArp, setOctave, setFixedVel, setPatch, blank, setRec, setSeq, setVolume, start, state, useStore, type State } from './audio';
import { AlgoDiagram, SoundPick, Keyboard, Scope, isCarrier } from './ui';
import { load, storeMine } from './panels';
import { LESSONS } from './lessons';
import { FmTabs } from './real';

/* What the panel is showing. Sound settings live in the shared patch. */
type Mode = 'HOME' | 'FX' | 'ENV' | 'LFO' | 'EDIT' | 'GLO' | 'ARP' | 'SEQ';
interface F { mode: Mode; page: number; sec: number; slot: number; grab: boolean; preset: number; msg: string; vol: number; seqOn: boolean; vel: number; back: Patch | null; hits: Record<string, number> }
const init = (): F => ({ mode: 'HOME', page: 0, sec: 0, slot: 0, grab: false, preset: 0, msg: '', vol: 80, seqOn: false, vel: 90, back: null, hits: {} });
let f = init(); const subs = new Set<() => void>();
const set = (x: Partial<F>) => { f = { ...f, ...x }; subs.forEach(s => s()); };
const useF = () => useSyncExternalStore(s => { subs.add(s); return () => { subs.delete(s); }; }, () => f);
let mt = 0; const say = (msg: string) => { set({ msg }); clearTimeout(mt); mt = window.setTimeout(() => set({ msg: '' }), 2200); };
const hit = (id: string) => set({ hits: { ...f.hits, [id]: (f.hits[id] ?? 0) + 1 } });

const PAGES: Record<Mode, number> = { HOME: 1, FX: 6, ENV: 1, LFO: 2, EDIT: 6, GLO: 2, ARP: 2, SEQ: 3 };
const pages = () => (f.mode === 'EDIT' ? (f.sec < 6 ? 6 : 2) : PAGES[f.mode]);
interface Par { l: string; v: string; turn: (d: number) => void; big?: boolean }
const cl = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const n = (path: string, l: string, min: number, max: number, show?: (v: number) => string): Par => { const v = get(state.patch, path); return { l, v: show ? show(v) : `${v}`, big: max - min > 40, turn: d => edit(path, cl(v + d, min, max)) }; };
const b = (path: string, l: string, t = ['Off', 'On']): Par => { const v = get(state.patch, path); return { l, v: t[+v], turn: d => edit(path, d > 0) }; };
const pc = (v: number) => `${v}%`;
const FXK: Record<FxName, [string, string][]> = { filter: [['type', 'Type'], ['cutoff', 'Cutoff'], ['q', 'Q']], reverb: [['type', 'Type'], ['decay', 'Decay'], ['mix', 'Mix']], delay: [['decay', 'Decay'], ['rate', 'Rate'], ['mix', 'Mix']], distortion: [['gain', 'Gain'], ['tone', 'Tone'], ['level', 'Level']], chorus: [['freq', 'Freq'], ['depth', 'Depth'], ['mix', 'Mix']], phaser: [['freq', 'Freq'], ['depth', 'Depth'], ['mix', 'Mix']] };
const NAMES: Record<string, string> = { filter: 'Filter', reverb: 'Reverb', delay: 'Delay', distortion: 'Distort', chorus: 'Chorus', phaser: 'Phaser' };

function params(): (Par | null)[] {
  const { mode, page, sec } = f, s = state, o = `ops.${sec}.`;
  const A = (k: 'mode' | 'oct' | 'rate' | 'bpm' | 'gate' | 'swing', l: string, a: number, z: number, sh = (v: number) => `${v}`): Par => ({ l, v: sh(s.arp[k]), big: z - a > 40, turn: d => setArp({ [k]: cl(s.arp[k] + d, a, z) }) });
  const Q = (k: 'rate' | 'bpm' | 'gate' | 'swing' | 'chain' | 'len' | 'tr' | 'pat', l: string, a: number, z: number, sh = (v: number) => `${v}`): Par => ({ l, v: sh(s.seq[k]), big: z - a > 40, turn: d => setSeq({ [k]: cl(s.seq[k] + d, a, z) }) });
  if (mode === 'FX') { const x = s.patch.fx.order[f.slot], p = `fx.${x}.`; return [...FXK[x].map(([k, l]) => (k === 'type' ? n(p + k, l, 0, 2, v => (x === 'filter' ? ['LP', 'BP', 'HP'] : ['Room', 'Hall', 'Plate'])[v]) : k === 'cutoff' ? n(p + k, l, 0, 100, v => { const h = 100 * Math.pow(200, v / 100); return h < 1000 ? `${Math.round(h)}` : `${(h / 1000).toFixed(1)}k`; }) : n(p + k, l, 0, 100, pc))), b(p + 'on', 'On/off')]; }
  if (mode === 'ENV') return [n('env.a', 'Attack', 0, 100, pc), n('env.d', 'Decay', 0, 100, pc), n('env.s', 'Sustain', 0, 100, pc), n('env.r', 'Release', 0, 100, pc)];
  if (mode === 'LFO') return page === 0 ? [n('lfo.wave', 'Wave', 0, 5, v => ['TRI', 'SAW−', 'SAW+', 'SQR', 'SINE', 'S&H'][v]), n('lfo.speed', 'Speed', 0, 99), n('lfo.pmd', 'PMD', 0, 99), n('lfo.amd', 'AMD', 0, 99)] : [n('lfo.delay', 'Delay', 0, 99), n('lfo.pms', 'PitchSens', 0, 7), b('lfo.sync', 'LFO Sync'), b('oscSync', 'Osc Sync')];
  if (mode === 'EDIT') {
    if (sec === 6) return [0, 1, 2, 3].map(i => (page === 0 ? n(`pit.r.${i}`, `Rate ${i + 1}`, 0, 99) : n(`pit.l.${i}`, `Level ${i + 1}`, 0, 99)));
    if (sec === 7 && page === 1) return [{ l: 'Init', v: 'Voice', turn: () => { setPatch(blank()); say('Voice cleared'); } }, { l: 'Rename', v: '—', turn: () => say('Rename in Lab, Save and share') }, { l: 'Copy', v: 'Voice', turn: () => say('Not in this simulator') }, null];
    if (sec === 7) return [n('alg', 'Algo', 1, 32), n('fb', 'Feedback', 0, 7), b('oscSync', 'Osc Sync'), n('transpose', 'Transp', -24, 24)];
    return [
      () => [n(o + 'detune', 'Detune', 0, 14, v => `${v - 7}`), n(o + 'coarse', 'Coarse', 0, 31), n(o + 'fine', 'Fine', 0, 99), n(o + 'out', 'Out Lvl', 0, 99)],
      () => [0, 1, 2, 3].map(i => n(`${o}r.${i}`, `Rate ${i + 1}`, 0, 99)), () => [0, 1, 2, 3].map(i => n(`${o}l.${i}`, `Level ${i + 1}`, 0, 99)),
      () => [n(o + 'ams', 'AmpSens', 0, 3), n(o + 'vel', 'KeyVel', 0, 7), b(o + 'fixed', 'OscMode', ['Ratio', 'Fixed']), null],
      () => [n(o + 'ld', 'L Depth', 0, 99), n(o + 'rd', 'R Depth', 0, 99), n(o + 'bp', 'Break Pt', 0, 99), null],
      () => { const c = ['−LIN', '−EXP', '+EXP', '+LIN']; return [n(o + 'lc', 'L Curve', 0, 3, v => c[v]), n(o + 'rc', 'R Curve', 0, 3, v => c[v]), n(o + 'rs', 'RateScl', 0, 7), null]; },
    ][page]();
  }
  const sync: Par = { l: 'Sync', v: 'Off', turn: () => say('No outside clock here') };
  if (mode === 'ARP') return page === 0 ? [A('mode', 'Mode', 0, 6, v => ARP_MODES[v].slice(0, 6)), A('oct', 'Octave', 1, 4), A('rate', 'Rate', 0, 9, v => RATES[v]), A('bpm', 'Tempo', 30, 300)] : [A('gate', 'Gate', 20, 100, pc), A('swing', 'Swing', 50, 75, pc), { l: 'Latch', v: s.arp.latch ? 'On' : 'Off', turn: d => setArp({ latch: d > 0 }) }, sync];
  if (mode === 'SEQ') return page === 0 ? [Q('pat', 'Pattern', 0, 15, v => `${v + 1}`), { l: 'Clear', v: '—', turn: () => { setSeq({ steps: Array(16).fill(null) }); setRec(-1); say('Pattern cleared'); } }, Q('chain', 'Chain', 1, 16), Q('len', 'Step', 1, 16)] : page === 1 ? [{ l: 'Voice', v: `${f.preset + 1}`, turn: d => { if (!f.back) set({ back: clone(state.patch) }); turnPreset(d); } }, Q('rate', 'Rate', 0, 9, v => RATES[v]), Q('bpm', 'Tempo', 30, 300), Q('gate', 'Gate', 20, 100, pc)] : [Q('swing', 'Swing', 50, 75, pc), sync, Q('tr', 'Transp', -24, 24), null];
  if (mode === 'GLO') { const no = () => say('Fixed in this simulator'); return page === 0 ? [{ l: 'Midi Chn', v: 'All', turn: no }, { l: 'Eff Chn', v: '2', turn: no }, { l: 'PitchUp', v: '12', turn: no }, { l: 'PitchDn', v: '-12', turn: no }] : [{ l: 'Reset', v: '—', turn: no }, { l: 'Velocity', v: `${f.vel}`, big: true, turn: d => { const vel = cl(f.vel + d, 1, 127); set({ vel }); setFixedVel(vel); } }, { l: 'Glide', v: 'Full', turn: no }, s.patch.mono ? n('glide', 'GlideVal', 0, 99) : { l: 'GlideVal', v: '—', turn: () => say('Glide needs MONO') }]; }
  return [null, null, null, null];
}

/** V15 locks the sequencer's settings while it is stopped. */
const seqLocked = () => f.mode === 'SEQ' && !state.seq.playing && state.rec < 0;
const ENVOFF = { v: 2, on: false, a: 0, d: 0, s: 0, r: 0 };
const envOf = (p: Patch) => ({ ...ENVOFF, ...(p.env?.v === 2 ? p.env : {}) });
function turnPreset(d: number) { const all = [...PRESETS, ...load()], preset = (f.preset + d + all.length * 9) % all.length; set({ preset }); setPatch(clone(all[preset])); }
function press(id: string) {
  hit(id); void start();
  const go = (mode: Mode) => set({ mode: f.mode === mode ? 'HOME' : mode, page: 0, grab: false });
  if (id === 'ENV') { edit('env', { ...envOf(state.patch), on: f.mode !== 'ENV' }); go('ENV'); }
  else if (id === 'FX' || id === 'LFO' || id === 'EDIT' || id === 'GLO') go(id);
  else if (id === 'SEL') { if (f.mode === 'FX') { set({ grab: !f.grab }); } else say('SEL works inside FX'); }
  else if (id === 'HOME') set({ mode: 'HOME', page: 0, grab: false });
  else if (id === 'ARP') { if (f.seqOn) return say('Disable SEQ to enter'); const on = !(state.arp.on && f.mode === 'ARP'); setArp({ on, latch: on && state.arp.latch }); set({ mode: on ? 'ARP' : 'HOME', page: 0 }); }
  else if (id === 'SEQ') { if (state.arp.on) return say('Disable ARP to enter'); const on = !(f.seqOn && f.mode === 'SEQ'); if (!on) { setSeq({ playing: false }); setRec(-1); if (f.back) setPatch(f.back); } else void start().then(() => { if (f.seqOn) setSeq({ playing: true }); }); set({ seqOn: on, back: null, mode: on ? 'SEQ' : 'HOME', page: 0 }); }
  else if (id === 'PLAY') { if (!f.seqOn) return say('Press SEQ first'); setRec(-1); const playing = !state.seq.playing; void start().then(() => setSeq({ playing })); }
  else if (id === 'REC') { if (!f.seqOn) return say('Press SEQ first'); if (state.rec >= 0) { setRec(-1); void start().then(() => setSeq({ playing: true })); } else { setSeq({ playing: false }); setRec(0); } }
}
function hold(id: string) {
  hit(id + '+');
  if (id === 'SAVE') { const p = clone(state.patch); if (PRESETS.some(x => x.name === p.name)) p.name = p.name.slice(0, 14) + ' *'; const m = [...load().filter(x => x.name !== p.name), p]; say(storeMine(m) ? 'Preset Saved' : 'Can’t save in this browser'); setPatch(p); set({ preset: PRESETS.length + m.length - 1 }); }
  else if (id === 'HOME') say('No Bluetooth here'); else if (id === 'PLAY') { panic(); set({ seqOn: false, mode: 'HOME' }); say('All notes off'); }
}
const held = new Set<string>();
function oct(d: number, down: boolean) {
  const id = d < 0 ? 'OCT-' : 'OCT+';
  if (!down) { held.delete(id); return; }
  held.add(id); hit(id); if (held.size === 2) { setOctave(0); edit('transpose', 0); say('Octave and transpose reset'); } else setOctave(state.octave + d);
}
function turn(id: string, d: number) {
  hit(id);
  if (id === 'MASTER') { const vol = cl(f.vol + d * 4, 0, 100); set({ vol }); setVolume(vol / 80); return; }
  if (id === 'PRESETS') { if (f.mode !== 'EDIT') set({ mode: 'HOME' }); turnPreset(d); return; }
  if (id === 'ALGORITHM') { if (held.size) { edit('transpose', cl(state.patch.transpose + d, -12, 12)); say(`Transpose ${state.patch.transpose}`); } else edit('alg', cl(state.patch.alg + d, 1, 32)); return; }
  if (id === 'SELECT') {
    if (f.mode === 'FX') { const slot = cl(f.slot + d, 0, 5); if (f.grab && slot !== f.slot) { const o = [...state.patch.fx.order], x = o.splice(f.slot, 1)[0]; o.splice(slot, 0, x); edit('fx.order', o); } set({ slot }); } else set({ page: cl(f.page + d, 0, pages() - 1) });
    return;
  }
  if (seqLocked()) return say('Press PLAY first');
  params()[+id[4] - 1]?.turn(d);
}

export function Knob({ id, hint, big, onTurn = turn }: { id: string; hint: boolean; big?: boolean; onTurn?: (id: string, d: number) => void }) {
  const [a, setA] = useState(0), p = useRef<{ x: number; y: number; acc: number } | null>(null);
  const go = (d: number) => { if (!d) return; setA(v => v + d * 14); onTurn(id, d); };
  return <div className={'knob' + (hint ? ' hint' : '')}><div role="spinbutton" tabIndex={0} aria-label={id} aria-valuenow={0} aria-valuetext={onTurn === turn && id.startsWith('KNOB') ? params()[+id[4] - 1]?.v ?? 'unused' : undefined}
    onPointerDown={e => { e.preventDefault(); if (onTurn === turn) void start(); e.currentTarget.setPointerCapture(e.pointerId); p.current = { x: e.clientX, y: e.clientY, acc: 0 }; }}
    onPointerMove={e => { const q = p.current; if (!q) return; const dx = e.clientX - q.x + (q.y - e.clientY); q.x = e.clientX; q.y = e.clientY; q.acc += dx; const per = big ? 3 : 13, k = Math.trunc(q.acc / per); q.acc -= k * per; go(k); }}
    onPointerUp={() => { p.current = null; }} onPointerCancel={() => { p.current = null; }} onKeyDown={e => { const d = ({ ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 } as any)[e.key]; if (d) { e.preventDefault(); go(d); } }}
    onWheel={e => go(e.deltaY < 0 ? 1 : -1)} style={{ transform: `rotate(${a}deg)` }}><i /></div><span>{id}</span></div>;
}
function Btn({ id, lit, hint, blink }: { id: string; lit?: boolean; hint: boolean; blink?: boolean }) {
  const t = useRef(0), long = useRef(false);
  return <button className={'fb' + (lit ? ' on' : '') + (blink ? ' blink' : '') + (hint ? ' hint' : '')} aria-label={id === 'PLAY' ? 'Play or stop' : id} aria-pressed={!!lit}
    onPointerDown={() => { long.current = false; clearTimeout(t.current); t.current = window.setTimeout(() => { long.current = true; hold(id); }, 600); }} onPointerUp={() => clearTimeout(t.current)} onPointerLeave={() => clearTimeout(t.current)}
    onClick={() => { if (!long.current) { if (id === 'SAVE') say('Hold SAVE to save'); else press(id); } long.current = false; }} onContextMenu={e => e.preventDefault()}>{id}</button>;
}
export const LABELS: Record<number, string> = { 1: 'OP1', 3: 'OP2', 5: 'OP3', 8: 'OP4', 10: 'OP5', 13: 'OP6', 15: 'PIT', 17: 'GLO', 20: 'MONO', 22: 'POLY' };
const SECK = [1, 3, 5, 8, 10, 13, 15, 17];

function Lcd() {
  const s = useStore(x => x), g = useF(), p = s.patch, ps = params();
  const o = g.sec < 6 ? p.ops[g.sec] : null, title = { HOME: p.name, FX: 'Effect chain', ENV: 'Envelope', LFO: 'LFO', EDIT: g.sec < 6 ? `OP${g.sec + 1} ${isCarrier(p, g.sec) ? 'carrier' : 'modulator'}` : g.sec === 6 ? 'Pitch envelope' : 'Voice settings', GLO: 'Global', ARP: 'Arpeggiator', SEQ: s.rec >= 0 ? 'Seq: recording' : s.seq.playing ? 'Seq: playing' : 'Sequencer' }[g.mode];
  return <div className="lcd" role="group" aria-label="Screen"><div className="lh"><b>{title}</b><span>{g.mode === 'HOME' ? `A${String(p.alg).padStart(2, '0')}` : pages() > 1 && g.mode !== 'FX' ? `${g.page + 1}/${pages()}` : ''}</span></div>
    <div className="lm">{g.msg ? <p className="lmsg">{g.msg}</p> : g.mode === 'HOME' ? <><Scope /><AlgoDiagram alg={p.alg} ops={p.ops} small /></> :
      g.mode === 'FX' ? <ol className="lfx">{p.fx.order.map((x, i) => <li key={x} className={(i === g.slot ? 'cur ' : '') + (g.grab && i === g.slot ? 'grab ' : '') + (p.fx[x].on ? 'lit' : '')}>{NAMES[x]}</li>)}</ol> :
        g.mode === 'SEQ' ? <div className="lseq">{s.seq.steps.slice(0, s.seq.len).map((v, i) => <i key={i} className={(v !== null ? 'full ' : '') + (i === s.step ? 'now ' : '') + (i === s.rec ? 'rec' : '')} />)}</div> :
          g.mode === 'LFO' ? <p className="lbig">{WAVES[p.lfo.wave]}</p> : g.mode === 'ARP' ? <p className="lbig">{ARP_MODES[s.arp.mode]}</p> : g.mode === 'ENV' ? <Adsr e={envOf(p)} /> :
            <><AlgoDiagram alg={p.alg} ops={p.ops} sel={g.mode === 'EDIT' && g.sec < 6 ? g.sec : undefined} small />{o && <p className="lr">{o.on ? `×${+opRatio(o).toFixed(2)}  out ${o.out}` : 'muted'}</p>}</>}</div>
    <div className={seqLocked() ? 'lp dim' : 'lp'}>{ps.map((x, i) => <div key={i}>{x && <><small>{x.l}</small><b>{x.v}</b></>}</div>)}</div></div>;
}
const Adsr = ({ e }: { e: typeof ENVOFF }) => { const a = 4 + e.a * 0.48, d = a + 4 + e.d * 0.48, y = 60 - e.s * 0.52, r = d + 36; return <svg viewBox="0 0 200 70" className="ladsr" aria-hidden="true"><path d={`M2 64L${a} 8L${d} ${y}H${r}L${r + 4 + e.r * 0.56} 64`} /></svg>; };

/* ---- guided runs, one per chapter ---- */
type Step = [text: string, hint: string, ok: (f: F, s: State) => boolean];
const E = (sec: number, page: number) => (x: F) => x.mode === 'EDIT' && x.sec === sec && x.page === page;
const op = (i: number): Step => [`Press the OP${i} key. The keyboard now picks what to edit.`, `K${SECK[i - 1]}`, x => x.mode === 'EDIT' && x.sec === i - 1 && !!x.hits[`K${SECK[i - 1]}`]];
const ed: Step = ['Press EDIT. The labelled keys light up.', 'EDIT', x => x.mode === 'EDIT'];
const pg = (sec: number, p: number, what: string): Step => [`Turn SELECT to page ${p + 1}: ${what}.`, 'SELECT', E(sec, p)];
export const GUIDES: Record<string, { patch?: Patch; steps: Step[] }> = {
  harmonics: { steps: [['Turn ALGORITHM to 32, if it isn’t there already. All six operators are carriers.', 'ALGORITHM', (_, s) => s.patch.alg === 32], ed, op(3), ['On page 1, turn KNOB4 (Out Lvl) above 70 to add the third harmonic. Play a white key.', 'KNOB4', (_, s) => s.patch.ops[2].out > 70]] },
  fm: { steps: [ed, op(2), ['On page 1, hold a white key and raise Out Lvl with KNOB4 past 80.', 'KNOB4', (_, s) => s.patch.ops[1].out > 80], ['Now bring it back below 60. Brightness, not volume.', 'KNOB4', (_, s) => s.patch.ops[1].out < 60]] },
  ratio: { steps: [ed, op(2), ['On page 1, turn KNOB2 (Coarse) to 3.', 'KNOB2', (_, s) => s.patch.ops[1].coarse === 3], ['Add Fine with KNOB3, somewhere past 15, and play a key. That’s the clang.', 'KNOB3', (_, s) => s.patch.ops[1].fine > 15]] },
  env: { steps: [['Press ENV, the quick envelope for the whole sound.', 'ENV', x => x.mode === 'ENV'], ['Play a key: it’s almost silent, because Sustain is 0%. Raise Sustain with KNOB3 past 80.', 'KNOB3', (_, s) => (s.patch.env?.s ?? 0) > 80], ['Raise Attack with KNOB1 past 70, then hold a key and hear it swell.', 'KNOB1', (_, s) => (s.patch.env?.a ?? 0) > 70], ed, op(1), pg(0, 1, 'envelope rates'), ['Lower Rate 4 with KNOB4 below 40 for a longer tail.', 'KNOB4', (_, s) => s.patch.ops[0].r[3] < 40]] },
  modenv: { steps: [ed, op(2), pg(1, 1, 'envelope rates'), ['Raise Rate 2 with KNOB2 above 70. The bright part gets shorter.', 'KNOB2', (_, s) => s.patch.ops[1].r[1] > 70], pg(1, 2, 'envelope levels'), ['Lower Level 2 with KNOB2 below 40. Play a few notes.', 'KNOB2', (_, s) => s.patch.ops[1].l[1] < 40], ['Hold the OP2 key to mute it and hear what it was adding.', 'K3', (_, s) => !s.patch.ops[1].on]] },
  velocity: { steps: [ed, op(2), pg(1, 3, 'sensitivities'), ['Turn KNOB2 (KeyVel) to 7.', 'KNOB2', (_, s) => s.patch.ops[1].vel === 7], ['The FM-1’s keys all play at one velocity. Press GLO to change it.', 'GLO', x => x.mode === 'GLO'], ['Turn SELECT to page 2.', 'SELECT', x => x.mode === 'GLO' && x.page === 1], ['Lower Velocity with KNOB2 below 40, then play. Softer hits are duller too.', 'KNOB2', x => x.vel < 40]] },
  feedback: { steps: [ed, ['Press the GLO key for the voice settings.', 'K17', x => x.mode === 'EDIT' && x.sec === 7], ['Turn KNOB2 (Feedback) up to 7 while holding a white key.', 'KNOB2', (_, s) => s.patch.fb === 7], ['Bring it back to 5 for a saw-like buzz.', 'KNOB2', (_, s) => s.patch.fb === 5]] },
  algorithms: { steps: [['Turn ALGORITHM to 16. Everything feeds one carrier.', 'ALGORITHM', (_, s) => s.patch.alg === 16], ['Now to 32: no FM at all.', 'ALGORITHM', (_, s) => s.patch.alg === 32], ['And back to 5, three neat pairs. Play a chord at each stop.', 'ALGORITHM', (_, s) => s.patch.alg === 5]] },
  lfo: { steps: [['Press LFO.', 'LFO', x => x.mode === 'LFO'], ['Raise PMD with KNOB3 past 20 and hold a key: vibrato.', 'KNOB3', (_, s) => s.patch.lfo.pmd > 20], ['Turn SELECT to page 2.', 'SELECT', x => x.mode === 'LFO' && x.page === 1], ['Raise PitchSens with KNOB2 to 6. Same depth, much wilder.', 'KNOB2', (_, s) => s.patch.lfo.pms >= 6]] },
  voices: { steps: [ed, ['Press the POLY key and play a chord.', 'K22', (x, s) => !s.patch.mono && !!x.hits.K22], ['Press the MONO key, then overlap two notes.', 'K20', (x, s) => s.patch.mono && !!x.hits.K20], op(1), ['On page 1, move Detune with KNOB1 to 3 or more.', 'KNOB1', (_, s) => s.patch.ops[0].detune >= 10]] },
  effects: { steps: [['Press FX. SELECT moves between effects.', 'FX', x => x.mode === 'FX'], ['Choose Filter with SELECT, then sweep the cutoff with KNOB2 past 5k.', 'KNOB2', (x, s) => x.mode === 'FX' && s.patch.fx.filter.cutoff > 74], ['Turn SELECT to Reverb.', 'SELECT', (x, s) => x.mode === 'FX' && s.patch.fx.order[x.slot] === 'reverb'], ['Turn KNOB4 to the right to switch it on.', 'KNOB4', (_, s) => s.patch.fx.reverb.on], ['Press SEL to grab it.', 'SEL', x => x.grab], ['Turn SELECT left to move Reverb to the front of the chain.', 'SELECT', (_, s) => s.patch.fx.order[0] === 'reverb'], ['Press SEL to let go.', 'SEL', x => !x.grab]] },
  arp: { steps: [['Press ARP, then hold a few keys.', 'ARP', (x, s) => x.mode === 'ARP' && s.arp.on], ['Pick another mode with KNOB1.', 'KNOB1', (_, s) => s.arp.mode > 0], ['Turn SELECT to page 2.', 'SELECT', x => x.mode === 'ARP' && x.page === 1], ['Turn on Latch with KNOB3, play a chord and let go.', 'KNOB3', (_, s) => s.arp.latch], ['Press ARP again to switch it off.', 'ARP', (_, s) => !s.arp.on]] },
  seq: { steps: [['Press SEQ. It starts running straight away, on an empty pattern.', 'SEQ', x => x.mode === 'SEQ'], ['Press REC. The first step is waiting.', 'REC', (_, s) => s.rec >= 0], ['Play at least four keys, in your own time.', '', (_, s) => s.seq.steps.filter(v => v !== null).length >= 4], ['Press REC again to stop recording. It starts playing.', 'REC', (_, s) => s.rec < 0 && s.seq.playing], ['Turn SELECT to page 2.', 'SELECT', x => x.mode === 'SEQ' && x.page === 1], ['Raise the tempo with KNOB3 past 140.', 'KNOB3', (_, s) => s.seq.bpm > 140], ['Press PLAY to stop.', 'PLAY', (_, s) => !s.seq.playing]] },
  epiano: { patch: PRESETS[0], steps: [ed, op(2), ['Hold the OP2 key to mute the tine. Play a chord without it.', 'K3', (_, s) => !s.patch.ops[1].on], ['Hold OP2 again to bring it back.', 'K3', (_, s) => s.patch.ops[1].on], ['On page 1, change Coarse with KNOB2 to 10 or less for a woodier tine.', 'KNOB2', (_, s) => s.patch.ops[1].coarse <= 10], ['Hold SAVE to keep your version.', 'SAVE', x => !!x.hits['SAVE+']]] },
};

export function Fm1({ guide }: { guide?: string }) {
  const g = useF(), s = useStore(x => x), les = LESSONS.find(l => l.id === guide), run = les && GUIDES[les.id], [i, setI] = useState(0), lp = useRef(0), li = LESSONS.findIndex(l => l.id === guide);
  useEffect(() => {
    f = init(); set({}); setI(0); setVolume(1); setArp(newArp()); setSeq(guide === 'seq' ? newSeq() : { playing: false }); setFixedVel(90); setRec(-1); setOctave(0);
    setPatch(clone(run?.patch ?? les?.patch ?? PRESETS[0]));
    return () => { panic(); setVolume(1); setOctave(0); setFixedVel(0); };
  }, [guide]);
  // Depends on the result, not the state: a playing sequencer changes state too often for the timer to finish.
  const met = !!run && i < run.steps.length && run.steps[i][2](g, s);
  useEffect(() => { if (met) { const t = setTimeout(() => setI(i + 1), 160); return () => clearTimeout(t); } }, [met, i]);
  const h = run && i < run.steps.length ? run.steps[i][1] : '', ps = params();
  const pick = (k: number) => {
    if (f.mode !== 'EDIT' || !LABELS[k]) return false;
    hit(`K${k}`); if (k === 20) { edit('mono', true); say('Mono'); } else if (k === 22) { edit('mono', false); say('Poly'); } else { const sec = SECK.indexOf(k); set({ sec, page: sec < 6 ? f.page : 0 }); clearTimeout(lp.current); if (sec < 6) lp.current = window.setTimeout(() => edit(`ops.${sec}.on`, !state.patch.ops[sec].on), 550); }
    return true;
  };
  const B = (id: string, lit?: boolean, blink?: boolean) => <Btn key={id} id={id} lit={lit} blink={blink} hint={h === id} />, K = (id: string, big?: boolean) => <Knob key={id} id={id} hint={h === id} big={big} />;
  return <article className="fmpage"><h1 className={run ? 'sr' : ''}>FM-1 simulator</h1>
    {run ? <div className="run" role="status"><b>{les.title}</b>{i < run.steps.length ? <><p>{run.steps[i][0]}</p><span>Step {i + 1} of {run.steps.length}</span></> : <><p>Done. That’s how it works on the real one.</p><p className="ab"><a className="next cta" href={li + 1 < LESSONS.length ? `#${LESSONS[li + 1].id}` : '#ears'}>{li + 1 < LESSONS.length ? 'Next chapter' : 'Test your ears'}</a><a className="next cta alt" href="#fm1">Free play</a></p></>}</div>
      : <><FmTabs /><p className="hint">Drag knobs up or right to turn them. Hold SAVE to save. In EDIT, the labelled keys choose operators.</p></>}
    <div className="fm1">
      <div className="fl">{K('MASTER', true)}{K('SELECT')}{K('PRESETS')}{K('ALGORITHM')}{[-1, 1].map(d => <button key={d} className={'fb' + (s.octave * d > 0 ? ' on' : '')} onPointerDown={() => oct(d, true)} onPointerUp={() => oct(d, false)} onPointerLeave={() => oct(d, false)} onKeyDown={e => { if (e.key === 'Enter') { oct(d, true); oct(d, false); } }}>{d < 0 ? 'OCT−' : 'OCT+'}</button>)}</div>
      <Lcd />
      <div className="fr"><div className="k4">{[1, 2, 3, 4].map(k => K(`KNOB${k}`, ps[k - 1]?.big))}</div>
        <div className="b6">{B('FX', g.mode === 'FX')}{B('SEL', g.grab)}{B('ENV', g.mode === 'ENV')}{B('LFO', g.mode === 'LFO')}{B('EDIT', g.mode === 'EDIT')}{B('GLO', g.mode === 'GLO')}{B('HOME')}{B('SAVE')}{B('ARP', s.arp.on)}{B('SEQ', g.seqOn)}{B('PLAY', s.seq.playing || s.rec >= 0)}{B('REC', s.rec >= 0, true)}</div></div>
    </div>
    {run ? <p className="hint"><a href={`#${guide}`}>Back to the lesson</a></p> : <p className="hint">This follows the manual’s buttons and pages, with this app’s own sounds. Screens and some parameter positions are simplified.</p>}
    <SoundPick />
    <Keyboard fm={{ labels: LABELS, lit: (k, w) => g.seqOn && g.mode !== 'EDIT' ? w >= 0 && w < s.seq.len && ((s.seq.steps[w] !== null) !== (w === s.step) || w === s.rec) : g.mode === 'EDIT' && !!LABELS[k] && (SECK[g.sec] === k || (k === 20 && s.patch.mono) || (k === 22 && !s.patch.mono)), hint: h[0] === 'K' && h[1] !== 'N' ? +h.slice(1) : undefined, pick, release: () => clearTimeout(lp.current) }} />
  </article>;
}
