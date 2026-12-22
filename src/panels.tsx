import React, { useRef, useState } from 'react';
import { ARP_MODES, clone, defOp, fromSyx, mk, PRESETS, RATES, toSyx, WAVES, type FxName, type Patch } from './patch';
import { blank, connectMidi, edit, setArp, setPatch, setRec, setSeq, useStore } from './audio';
import { AlgoDiagram, EnvGraph, P, Pick, Play, Slider, Toggle, isCarrier, ratioText } from './ui';

export function LfoPanel({ ops = [0, 1, 2, 3, 4, 5] }: { ops?: number[] }) {
  const p = useStore(s => s.patch);
  return <><Pick label="Wave" value={p.lfo.wave} options={WAVES} on={v => edit('lfo.wave', v)} />
    <P path="lfo.speed" label="Speed" /><P path="lfo.pmd" label="Pitch depth (PMD)" /><P path="lfo.pms" label="Pitch sensitivity" max={7} /><P path="lfo.amd" label="Level depth (AMD)" />
    {ops.map(i => <P key={i} path={`ops.${i}.ams`} max={3} label={`Operator ${i + 1} ${isCarrier(p, i) ? '(carrier)' : '(modulator)'} sensitivity`} />)}<P path="lfo.delay" label="Delay before it starts" /></>;
}
const FX: Record<FxName, [string, string][]> = {
  filter: [['cutoff', 'Cutoff'], ['q', 'Q (resonance)']], distortion: [['gain', 'Gain'], ['tone', 'Tone'], ['level', 'Level']], chorus: [['freq', 'Speed'], ['depth', 'Depth'], ['mix', 'Mix']],
  phaser: [['freq', 'Speed'], ['depth', 'Depth'], ['mix', 'Mix']], delay: [['decay', 'Decay (repeats)'], ['rate', 'Rate (gap)'], ['mix', 'Mix']], reverb: [['decay', 'Decay'], ['mix', 'Mix']],
};
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
export function FxPanel() {
  const fx = useStore(s => s.patch.fx), [sel, setSel] = useState<FxName>('filter'), i = fx.order.indexOf(sel);
  const move = (d: number) => { const o = [...fx.order];[o[i], o[i + d]] = [o[i + d], o[i]]; edit('fx.order', o); };
  return <><div className="chain" role="group" aria-label="Effect chain, in order">{fx.order.map(n => <button key={n} aria-pressed={n === sel} className={fx[n].on ? 'lit' : ''} onClick={() => setSel(n)}>{cap(n)}<span className="sr">{fx[n].on ? ' on' : ' off'}</span></button>)}</div>
    <div className="row"><Toggle label={`${cap(sel)} ${fx[sel].on ? 'on' : 'off'}`} on={fx[sel].on} set={b => edit(`fx.${sel}.on`, b)} /><button disabled={i === 0} onClick={() => move(-1)}>Move earlier</button><button disabled={i === 5} onClick={() => move(1)}>Move later</button></div>
    {sel === 'filter' && <Pick label="Type" value={fx.filter.type} options={['Low pass', 'Band pass', 'High pass']} on={v => edit('fx.filter.type', v)} />}
    {sel === 'reverb' && <Pick label="Type" value={fx.reverb.type} options={['Room', 'Hall', 'Plate']} on={v => edit('fx.reverb.type', v)} />}
    {FX[sel].map(([k, l]) => <P key={sel + k} path={`fx.${sel}.${k}`} label={l} max={100} show={k === 'cutoff' ? v => { const h = 100 * Math.pow(200, v / 100); return h < 1000 ? `${Math.round(h)} Hz` : `${(h / 1000).toFixed(1)} kHz`; } : v => `${v}%`} />)}</>;
}
export function ArpPanel() {
  const a = useStore(s => s.arp);
  return <><div className="row"><Toggle label={a.on ? 'Arpeggiator on' : 'Arpeggiator off'} on={a.on} set={on => { setSeq({ playing: false }); setArp({ on }); }} /><Toggle label="Latch" on={a.latch} set={latch => setArp({ latch })} /></div>
    <Pick label="Mode" value={a.mode} options={ARP_MODES} on={mode => setArp({ mode })} /><Pick label="Rate" value={a.rate} options={RATES} on={rate => setArp({ rate })} />
    <Slider label="Octaves" min={1} max={4} value={a.oct} on={oct => setArp({ oct })} /><Slider label="Tempo" min={30} max={300} value={a.bpm} show={`${a.bpm} BPM`} on={bpm => setArp({ bpm })} />
    <Slider label="Gate" min={20} max={100} value={a.gate} show={`${a.gate}%`} on={gate => setArp({ gate })} /><Slider label="Swing" min={50} max={75} value={a.swing} show={`${a.swing}%`} on={swing => setArp({ swing })} /></>;
}
const NN = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const RIFF = [48, null, 48, 60, null, 58, null, 48, 51, null, 51, 63, null, 46, 48, null];
export function SeqPanel() {
  const q = useStore(s => s.seq), step = useStore(s => s.step), rec = useStore(s => s.rec);
  return <><div className="steps">{q.steps.slice(0, q.len).map((n, i) => <button key={i} className={(n !== null ? 'full ' : '') + (i === step ? 'now ' : '') + (i === rec ? 'rec' : '')} aria-label={`Step ${i + 1}: ${n === null ? 'rest' : NN[n % 12] + (Math.floor(n / 12) - 1) + ', tap to clear'}`} onClick={() => (n === null || rec >= 0 ? setRec(i) : setSeq({ steps: q.steps.map((x, j) => (j === i ? null : x)) }))}>{n === null ? '' : NN[n % 12]}<small>{n === null ? '' : Math.floor(n / 12) - 1}</small></button>)}</div>
    <p className="hint">{rec >= 0 ? `Recording: play a key for step ${rec + 1}.` : 'Tap a filled step to clear it, or an empty one to record there.'}</p>
    <div className="row"><button className={rec >= 0 ? 'hot' : ''} aria-pressed={rec >= 0} onClick={() => setRec(rec >= 0 ? -1 : 0)}>{rec >= 0 ? 'Stop recording' : 'Record'}</button><Play2 /><button onClick={() => { setRec(-1); setSeq({ steps: Array(16).fill(null) }); }}>Clear</button><button onClick={() => { setRec(-1); setSeq({ steps: RIFF, rate: 6, len: 16 }); }}>Load a riff</button></div>
    <Slider label="Steps" min={1} max={16} value={q.len} on={len => setSeq({ len })} /><Pick label="Rate" value={q.rate} options={RATES} on={rate => setSeq({ rate })} /><Slider label="Tempo" min={30} max={300} value={q.bpm} show={`${q.bpm} BPM`} on={bpm => setSeq({ bpm })} /><Slider label="Gate" min={20} max={100} value={q.gate} show={`${q.gate}%`} on={gate => setSeq({ gate })} /><Slider label="Swing" min={50} max={75} value={q.swing} show={`${q.swing}%`} on={swing => setSeq({ swing })} /><P path="fb" label="Feedback (try it while playing)" max={7} /></>;
}
import { start } from './audio';
function Play2() { const p = useStore(s => s.seq.playing); return <button aria-pressed={p} onClick={() => { void start().then(() => { setArp({ on: false }); setRec(-1); setSeq({ playing: !p }); }); }}>{p ? 'Stop' : 'Play'}</button>; }

function OpPanel({ i }: { i: number }) {
  const p = useStore(s => s.patch), o = p.ops[i], b = `ops.${i}.`, c = isCarrier(p, i);
  return <><p className="hint">Operator {i + 1} is a <b className={c ? 'car' : 'mod'}>{c ? 'carrier' : 'modulator'}</b> here, so its level sets {c ? 'volume' : 'brightness'}. {ratioText(o)}</p>
    <div className="row"><Toggle label={o.on ? 'On' : 'Muted'} on={o.on} set={x => edit(b + 'on', x)} /><Toggle label="Fixed frequency" on={o.fixed} set={x => edit(b + 'fixed', x)} /></div>
    <P path={b + 'out'} label="Output level" /><P path={b + 'coarse'} label="Freq coarse" max={31} show={(v, q) => (q.ops[i].fixed ? ratioText(q.ops[i]) : `×${v || 0.5}`)} /><P path={b + 'fine'} label="Freq fine" show={v => `+${v}%`} /><P path={b + 'detune'} label="Detune" max={14} show={v => (v > 7 ? '+' : '') + (v - 7)} />
    <EnvGraph op={o} tone={c ? 'c' : 'm'} />
    <div className="pairs">{[0, 1, 2, 3].map(k => <React.Fragment key={k}><P path={`${b}r.${k}`} label={`Rate ${k + 1}`} /><P path={`${b}l.${k}`} label={`Level ${k + 1}`} /></React.Fragment>)}</div>
    <P path={b + 'vel'} label="Velocity sensitivity" max={7} /><P path={b + 'ams'} label="LFO level sensitivity" max={3} /><P path={b + 'rs'} label="Rate scaling (high notes shorter)" max={7} /></>;
}
const save = (d: BlobPart, name: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([d], { type: 'application/octet-stream' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
const KEY = 'fm1lab.mine';
export const storeMine = (m: Patch[]) => { try { localStorage.setItem(KEY, JSON.stringify(m)); return true; } catch { return false; } };
export const load = (): Patch[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; } };
export function Lab() {
  const p = useStore(s => s.patch), midi = useStore(s => s.midi), [tab, setTab] = useState('OP'), [op, setOp] = useState(0), [mine, setMine] = useState<Patch[]>(load), [msg, setMsg] = useState(''), file = useRef<HTMLInputElement>(null);
  const store = (m: Patch[]) => { setMine(m); try { localStorage.setItem(KEY, JSON.stringify(m)); } catch { setMsg('This browser won’t keep saved sounds. Export them instead.'); } };
  const all = [...PRESETS, ...mine], at = all.findIndex(x => x.name === p.name);
  const surprise = () => {
    const r = (a: number, b: number) => a + ((Math.random() * (b - a + 1)) | 0), alg = r(1, 32), q = mk('Surprise', alg, r(0, 6), []);
    q.ops = q.ops.map((_, i) => { const c = isCarrier(q, i), d = Math.random() < 0.6; return defOp({ out: c ? r(84, 97) : r(45, 80), coarse: [0, 1, 1, 1, 2, 2, 3, 4, 5, 7, 9, 14][r(0, 11)], fine: Math.random() < 0.15 ? r(1, 99) : 0, detune: r(4, 10), r: [r(55, 99), r(25, 60), r(20, 50), r(40, 70)], l: [99, r(60, 95), d ? 0 : r(50, 90), 0], vel: r(0, 5) }); });
    q.fx.reverb.on = true; setPatch(q);
  };
  const TABS: Record<string, string> = { OP: 'Operators', LFO: 'LFO', PIT: 'Pitch envelope', FX: 'Effects', ARP: 'Arpeggiator', SEQ: 'Sequencer', FILE: 'Save and share' };
  return <article><h1>Lab</h1>
    <div className="row wrap"><label className="sel"><span className="sr">Sound</span><select value={at} onChange={e => setPatch(clone(all[+e.target.value]))}>{at < 0 && <option value={-1}>{p.name}</option>}{all.map((x, i) => <option key={i} value={i}>{x.name}</option>)}</select></label><button onClick={() => setPatch(blank())}>Start blank</button><button onClick={surprise}>Surprise me</button></div>
    <div className="top"><AlgoDiagram alg={p.alg} ops={p.ops} sel={tab === 'OP' ? op : undefined} onSel={i => { setOp(i); setTab('OP'); }} /><div><P path="alg" label="Algorithm" min={1} max={32} /><P path="fb" label="Feedback" max={7} /><P path="transpose" label="Transpose" min={-24} max={24} show={v => (v > 0 ? '+' : '') + v} /><P path="glide" label="Glide" /><Toggle label="Mono" on={p.mono} set={b => edit('mono', b)} /></div></div>
    <div className="tabs" role="group" aria-label="Lab sections">{Object.keys(TABS).map(t => <button key={t} aria-pressed={t === tab} onClick={() => setTab(t)}>{TABS[t]}</button>)}</div>
    {tab === 'OP' && <OpPanel i={op} />}{tab === 'LFO' && <LfoPanel />}{tab === 'FX' && <FxPanel />}{tab === 'ARP' && <ArpPanel />}{tab === 'SEQ' && <SeqPanel />}
    {tab === 'PIT' && <><p className="hint">Bends the pitch as each note starts and ends. Level 50 is in tune. Great for drums and lasers.</p><div className="pairs">{[0, 1, 2, 3].map(k => <React.Fragment key={k}><P path={`pit.r.${k}`} label={`Rate ${k + 1}`} /><P path={`pit.l.${k}`} label={`Level ${k + 1}`} /></React.Fragment>)}</div></>}
    {tab === 'FILE' && <><label className="name">Name (10 characters fit on the FM-1)<input type="text" maxLength={16} value={p.name} onChange={e => edit('name', e.target.value)} /></label>
      <div className="row wrap"><button onClick={() => { store([...mine.filter(m => m.name !== p.name), clone(p)]); setMsg(`Saved ${p.name} on this device.`); }}>Save on this device</button><button onClick={() => { save(toSyx(p) as BlobPart, `${p.name.trim().replace(/\W+/g, '-') || 'voice'}.syx`); setMsg('Exported as a DX7 voice. Effects, mono and glide aren’t part of that format.'); }}>Export .syx</button><button onClick={() => file.current!.click()}>Import .syx</button><button onClick={() => void connectMidi()}>Connect MIDI</button></div>
      <input ref={file} type="file" hidden onChange={async e => { const f = e.target.files?.[0]; if (!f) return; const v = fromSyx(new Uint8Array(await f.arrayBuffer())); if (v.length) { store([...mine.filter(m => !v.some(x => x.name === m.name)), ...v]); setPatch(clone(v[0])); setMsg(`Imported ${v.length} ${v.length === 1 ? 'voice' : 'voices'}. Find them at the end of the sound list.`); } else setMsg('No DX7 voices found in that file. Choose a .syx file with a single voice or a 32-voice bank.'); e.target.value = ''; }} />
      <p role="status">{msg}</p>{midi && <p role="status">{midi}</p>}
      <p className="hint">The FM-1 reads the same DX7 SysEx format, so sounds you make here can move to the hardware, and DX7 banks open here.</p></>}
    <div className="row wrap"><Play>Note</Play><Play riff="chord">Chord</Play><Play riff="bass">Bass</Play><Play riff="tune">Tune</Play><Play riff="span">Low to high</Play></div></article>;
}
