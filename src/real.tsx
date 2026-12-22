import React, { useEffect, useRef, useState } from 'react';
import { hint, panic } from './audio';
import { SoundPick } from './ui';
import { Knob, LABELS } from './fm1';
import { LESSONS } from './lessons';
declare const __STANDALONE__: boolean;

/* M-VAVE's own V15 firmware on Joakim Eriksson's fm1-emu. The files are kept in their own cache, apart from the app. */
const CACHE = 'fm1-real-@@REAL@@', SAVE = './fm1/save', FILES = ['fm1_web.wasm', 'worklet.js', 'FM-1_015.fwsc'];
const url = (f: string) => new URL(`./fm1/${f}`, location.href.split('#')[0]).href;
async function file(f: string): Promise<Response> {
  const c = await caches.open(CACHE), had = await c.match(url(f)); if (had) return had;
  const r = await fetch(`${url(f)}?v=@@REAL@@`, { cache: 'reload' }); if (!r.ok) throw new Error('download');
  await c.put(url(f), r.clone()); return r;
}
export async function saveReal(): Promise<boolean> {
  if (__STANDALONE__) return false;
  try {
    await Promise.all(FILES.map(file));
    for (const k of await caches.keys()) if (k.startsWith('fm1-real-') && k !== CACHE) await caches.delete(k);
    return true;
  } catch { return false; }
}
const SECTOR = 4096;
/** Only the flash sectors that differ from a fresh unit, in the layout the emulator restores. */
function pack(base: Uint8Array, flash: Uint8Array) {
  const at: number[] = []; for (let o = 0; o < flash.length; o += SECTOR) for (let i = o; i < o + SECTOR; i++) if (base[i] !== flash[i]) { at.push(o); break; }
  const out = new Uint8Array(at.length * (SECTOR + 4)), v = new DataView(out.buffer);
  at.forEach((o, i) => { v.setUint32(i * (SECTOR + 4), o, true); out.set(flash.subarray(o, o + SECTOR), i * (SECTOR + 4) + 4); }); return out;
}
const ENC: Record<string, number> = { SELECT: 0, ALGORITHM: 1, KNOB1: 2, KNOB2: 3, KNOB3: 4, KNOB4: 5, PRESETS: 6 };
const BTN = ['OCT−', 'OCT+', 'FX', 'SEL', 'ENV', 'LFO', 'EDIT', 'GLO', 'HOME', 'SAVE', 'ARP', 'SEQ', 'PLAY', 'REC'];

export function Real() {
  const [st, setSt] = useState<'off' | 'boot' | 'on' | 'fail'>('off'), [msg, setMsg] = useState(''), [leds, setLeds] = useState<number[]>([]), [les, setLes] = useState(-1), [slow, setSlow] = useState(false);
  const cv = useRef<HTMLCanvasElement>(null), node = useRef<AudioWorkletNode | null>(null), ac = useRef<AudioContext | null>(null), ptr = useRef(new Map<number, number>()), pot = useRef(800), late = useRef(0);
  const send = (m: any) => node.current?.port.postMessage(m), key = (id: number, down: boolean) => send({ type: 'key', id, down });
  const off = () => { node.current?.disconnect(); node.current = null; void ac.current?.close(); ac.current = null; };
  useEffect(() => { panic(); return off; }, []);
  const boot = async (fresh = false) => {
    off(); setSt('boot'); setMsg('Loading'); setSlow(false); late.current = 0;
    try { (navigator as any).audioSession.type = 'playback'; } catch { /* older browsers */ }
    const c = ac.current = new AudioContext({ sampleRate: 44100, latencyHint: hint() }); void c.resume();
    try {
      const [wasm, js, pkg] = await Promise.all(FILES.map(file)), keep = await caches.open('fm1-save');
      if (fresh) await keep.delete(url('save'));
      const saved = await keep.match(url('save'));
      const u = URL.createObjectURL(new Blob([await js.text()], { type: 'text/javascript' })); await c.audioWorklet.addModule(u);
      if (ac.current !== c) return;
      const n = node.current = new AudioWorkletNode(c, 'fm1', { numberOfInputs: 0, outputChannelCount: [2] }); n.connect(c.destination);
      let base: Uint8Array | null = null; const img = new ImageData(240, 240), px = new Uint32Array(img.data.buffer);
      n.port.onmessage = e => {
        const m = e.data;
        if (m.type === 'error') { setSt('fail'); setMsg('The firmware stopped. Start it again, or use “Start fresh” if that keeps happening.'); }
        else if (m.type === 'booted') { base = m.base; send({ type: 'pot', value: pot.current }); setSt('on'); setMsg(''); }
        else if (m.type === 'snapshot' && m.flash && base) void keep.put(url('save'), new Response(pack(base, m.flash) as BodyInit));
        else if (m.type === 'frame') {
          if (m.lcd && cv.current) { for (let i = 0; i < 57600; i++) { const p = m.lcd[i], r = (p >> 11) * 255 / 31, g = ((p >> 5) & 63) * 255 / 63, b = (p & 31) * 255 / 31; px[i] = 0xff000000 | (b << 16) | (g << 8) | r; } cv.current.getContext('2d')!.putImageData(img, 0, 0); }
          setLeds(o => { const l = Array.from(m.leds as Float32Array, v => (v > 0.05 ? 1 : 0)); return l.every((v, i) => v === o[i]) ? o : l; });
          if (m.playing && m.frames) { const share = m.busy / ((m.quanta * m.frames * 1000) / c.sampleRate); late.current = late.current * 0.97 + share * 0.03; if (late.current > 0.95) setSlow(true); }
        }
      };
      const [w, p, s] = await Promise.all([wasm.arrayBuffer(), pkg.arrayBuffer(), saved?.arrayBuffer()]);
      n.port.postMessage({ type: 'boot', seq: 1, wasm: w, package: p, sectors: s ?? new ArrayBuffer(0), mhz: 100 }); await c.resume(); setMsg('Starting the firmware');
    } catch { setSt('fail'); setMsg('The firmware isn’t saved on this device yet. Connect to the internet and try again.'); off(); }
  };
  const turn = (id: string, d: number) => { if (id === 'MASTER') { pot.current = Math.max(0, Math.min(1023, pot.current + d * 30)); send({ type: 'pot', value: pot.current }); } else send({ type: 'enc', enc: ENC[id], clicks: d }); };
  const K = (id: string) => <Knob key={id} id={id} hint={false} big={id === 'MASTER'} onTurn={turn} />;
  const B = (i: number) => <button key={i} className={'fb' + (leds[i] ? ' on' : '')} onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); key(i, true); }} onPointerUp={() => key(i, false)} onPointerCancel={() => key(i, false)} onLostPointerCapture={() => key(i, false)} onKeyDown={e => { if (e.key === 'Enter' && !e.repeat) key(i, true); }} onKeyUp={e => { if (e.key === 'Enter') key(i, false); }} onContextMenu={e => e.preventDefault()}>{BTN[i]}</button>;
  const at = (e: React.PointerEvent) => { const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-k]') as HTMLElement | null; return el ? +el.dataset.k! : undefined; };
  const move = (e: React.PointerEvent) => { const k = at(e), was = ptr.current.get(e.pointerId); if (k === was) return; if (was !== undefined) key(14 + was, false); if (k !== undefined) { ptr.current.set(e.pointerId, k); key(14 + k, true); } else ptr.current.delete(e.pointerId); };
  const up = (e: React.PointerEvent) => { const k = ptr.current.get(e.pointerId); if (k !== undefined) { ptr.current.delete(e.pointerId); key(14 + k, false); } };
  let w = 0; const keys = Array.from({ length: 27 }, (_, k) => { const b = [1, 3, 6, 8, 10].includes((53 + k) % 12), x = { k, b, w }; if (!b) w++; return x; });
  if (__STANDALONE__) return <article><h1>Real firmware</h1><p>This part needs the installed app or the website.</p></article>;
  return <article className="fmpage"><h1 className="sr">FM-1 with M-VAVE’s firmware</h1><FmTabs real />
    {les >= 0 && <div className="run follow">{LESSONS[les].fm1}</div>}
    {slow && <p className="hint">This device can’t quite keep up, so the sound may crackle. The simulator is much lighter.</p>}
    <div className="fm1"><div className="fl">{K('MASTER')}{K('SELECT')}{K('PRESETS')}{K('ALGORITHM')}{B(0)}{B(1)}</div>
      <div className="lcd real"><canvas ref={cv} width={240} height={240} role="img" aria-label="FM-1 screen" />{st !== 'on' && <div className="cover">{msg && <p role="status">{msg}</p>}{st !== 'boot' && <button className="play" onClick={() => void boot()}>{st === 'fail' ? 'Try again' : 'Switch on'}</button>}</div>}</div>
      <div className="fr"><div className="k4">{['KNOB1', 'KNOB2', 'KNOB3', 'KNOB4'].map(K)}</div><div className="b6">{BTN.slice(2).map((_, i) => B(i + 2))}</div></div></div>
    <label className="name follows">Follow a chapter<select value={les} onChange={e => setLes(+e.target.value)}><option value={-1}>None</option>{LESSONS.map((l, i) => <option key={l.id} value={i}>{l.title}</option>)}</select></label>
    <p className="hint">This is M-VAVE’s V15 firmware, unmodified, running on Joakim Eriksson’s <a href="https://github.com/joakimeriksson/fm1-emu">fm1-emu</a>. Its first sounds are the emulator’s small starter bank. What you save with SAVE stays on this device.</p>
    <SoundPick /><p className="hint">Here, switch the FM-1 on again after changing this.</p>
    <button onClick={() => void boot()}>Switch off and on</button> <button onClick={() => { if (confirm('Erase the patches saved in this FM-1 and start fresh?')) void boot(true); }}>Start fresh</button>
    <div className="kbd fmk"><div className="keys" onPointerDown={e => { e.preventDefault(); try { (e.target as Element).releasePointerCapture(e.pointerId); } catch { /* not captured */ } move(e); }} onPointerMove={e => { if (ptr.current.has(e.pointerId)) move(e); }} onPointerUp={up} onPointerCancel={up} onPointerLeave={up} onContextMenu={e => e.preventDefault()}>
      {keys.map(x => <div key={x.k} data-k={x.k} className={(x.b ? 'bk' : 'wk') + (leds[14 + x.k] ? ' lit' : '')} style={{ left: `${((x.w - (x.b ? 0.31 : 0)) / 16) * 100}%`, width: `${((x.b ? 0.62 : 1) / 16) * 100}%` }}>{LABELS[x.k] && <em>{LABELS[x.k]}</em>}</div>)}</div></div>
  </article>;
}
export const FmTabs = ({ real }: { real?: boolean }) => <div className="row fmtabs"><a className={'cta' + (real ? ' alt' : '')} href="#fm1" aria-current={!real}>Guided simulator</a><a className={'cta' + (real ? '' : ' alt')} href="#real" aria-current={!!real}>Real firmware</a></div>;
