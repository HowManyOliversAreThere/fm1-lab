import React, { useEffect, useRef, type ReactNode } from 'react';
import { ALGS, opHz, opRatio, WAVES, type Op, type Patch } from './patch';
import { rateOct, units } from './dsp';
import { analyser, edit, getSmooth, setSmooth, get, noteOff, noteOn, playRiff, setOctave, start, useStore, RIFFS, state } from './audio';

export const Car = ({ children = 'carrier' }: { children?: ReactNode }) => <b className="car">{children}</b>;
export const Mod = ({ children = 'modulator' }: { children?: ReactNode }) => <b className="mod">{children}</b>;
export const isCarrier = (p: Patch, i: number) => ALGS[p.alg - 1].c.includes(i + 1);

export function Slider({ label, value, min = 0, max = 99, step = 1, show, tone, on }: { label: ReactNode; value: number; min?: number; max?: number; step?: number; show?: string; tone?: string; on: (v: number) => void }) {
  return <label className={'slider ' + (tone ?? '')} style={{ '--f': `${((value - min) / (max - min)) * 100}%` } as any}>
    <span>{label}</span><output>{show ?? value}</output>
    <input type="range" min={min} max={max} step={step} value={value} aria-valuetext={show} onChange={e => on(+e.target.value)} />
  </label>;
}
/** A slider bound to a place in the current patch, such as ops.1.out. */
export function P({ path, label, min, max, show, tone }: { path: string; label: ReactNode; min?: number; max?: number; show?: (v: number, p: Patch) => string; tone?: string }) {
  const patch = useStore(s => s.patch), v = get(patch, path), m = /^ops\.(\d)/.exec(path);
  return <Slider label={label} value={v} min={min} max={max} show={show?.(v, patch)} tone={tone ?? (m ? (isCarrier(patch, +m[1]) ? 'c' : 'm') : undefined)} on={x => edit(path, x)} />;
}
export function Pick({ label, value, options, on }: { label: string; value: number; options: string[]; on: (v: number) => void }) {
  return <fieldset className="pick"><legend>{label}</legend>{options.map((o, i) => <button key={o} aria-pressed={i === value} onClick={() => on(i)}>{o}</button>)}</fieldset>;
}
export const Toggle = ({ label, on, set }: { label: string; on: boolean; set: (b: boolean) => void }) =>
  <button className="toggle" role="switch" aria-checked={on} onClick={() => set(!on)}><i />{label}</button>;
export const Play = ({ riff = 'note', children }: { riff?: string; children: ReactNode }) => <button className="play" onClick={() => void playRiff(RIFFS[riff])}>{children}</button>;

export function SoundPick() {
  const [v, set] = React.useState(getSmooth());
  return <><Pick label="If the sound crackles" value={v} options={['Quickest', 'Smoother', 'Smoothest']} on={x => { setSmooth(x); set(x); }} /><p className="hint">Smoother settings add a little delay after each key press.</p></>;
}
export const ratioText = (o: Op) => (o.fixed ? `${opHz(o).toFixed(1)} Hz` : `×${+opRatio(o).toFixed(2)}`);

/** Oscilloscope on top, harmonics below. */
export function Scope() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!, g = cv.getContext('2d')!; let raf = 0, w = 0, h = 0;
    const buf = new Float32Array(4096), sp = new Uint8Array(2048);
    const size = () => { const r = devicePixelRatio || 1; w = cv.clientWidth; h = cv.clientHeight; cv.width = w * r; cv.height = h * r; g.setTransform(r, 0, 0, r, 0, 0); };
    const ro = new ResizeObserver(size); ro.observe(cv); size();
    const draw = () => {
      raf = requestAnimationFrame(draw); g.clearRect(0, 0, w, h);
      const top = h * 0.58, mid = top / 2;
      g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, mid); g.lineTo(w, mid); g.stroke();
      if (!analyser) return;
      analyser.getFloatTimeDomainData(buf); analyser.getByteFrequencyData(sp);
      const n = Math.min(...(state.down.length ? state.down : [60])), sr = analyser.context.sampleRate;
      const span = Math.min(2400, (sr / (440 * Math.pow(2, (n - 69 + state.patch.transpose) / 12))) * 3);
      let t0 = 0; for (let i = 1; i < 1600; i++) if (buf[i - 1] < 0 && buf[i] >= 0) { t0 = i; break; }
      g.strokeStyle = '#fff'; g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath();
      for (let x = 0; x <= w; x++) { const i = t0 + (x / w) * span, k = i | 0, y = mid - (buf[k] + ((buf[k + 1] ?? 0) - buf[k]) * (i - k)) * mid * 1.15; x ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
      const bars = Math.floor(w / 5); g.fillStyle = '#ffd34d';
      for (let b = 0; b < bars; b++) {
        const lo = 50 * Math.pow(200, b / bars), hi = 50 * Math.pow(200, (b + 1) / bars), k = (f: number) => (f / sr) * 4096; let m = 0;
        for (let i = Math.floor(k(lo)); i <= Math.max(Math.floor(k(lo)), Math.floor(k(hi))); i++) m = Math.max(m, sp[i] ?? 0);
        const bh = Math.max(1, (m / 255) * (h - top - 4)); g.fillRect(b * 5, h - bh, 3, bh);
      }
    };
    draw(); return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);
  return <canvas className="scope" ref={ref} role="img" aria-label="Live waveform above, frequency content below" />;
}

export function AlgoDiagram({ alg, ops, sel, onSel, small, quiet }: { alg: number; ops?: Op[]; sel?: number; onSel?: (i: number) => void; small?: boolean; quiet?: boolean }) {
  const a = ALGS[alg - 1], x: number[] = [], y: number[] = []; let next = 0;
  const tg = (o: number) => a.m.filter(m => m[0] === o).map(m => m[1]);
  const place = (o: number, d: number): number => {
    y[o] = d; const kids = a.m.filter(m => m[1] === o && Math.min(...tg(m[0])) === o).map(m => m[0]);
    if (!kids.length) return (x[o] = next++);
    const xs = kids.map(k => place(k, d + 1)); return (x[o] = xs.reduce((s, v) => s + v, 0) / xs.length);
  };
  a.c.forEach(c => place(c, 0));
  for (let o = 1; o <= 6; o++) { const t = tg(o); if (t.length > 1) x[o] = t.reduce((s, v) => s + x[v], 0) / t.length; }
  const D = Math.max(...y.slice(1)), S = 46, X = (o: number) => 26 + x[o] * S, Y = (o: number) => 24 + (D - y[o]) * S, W = Math.max(next * S + 14, 60), H = (D + 1) * S + 14, [ff, ft] = a.f;
  return <svg className={small ? 'algo small' : 'algo'} viewBox={`0 0 ${W} ${H}`} style={small ? undefined : { maxWidth: W * 1.25 }} role={onSel ? 'group' : 'img'} aria-label={`Algorithm ${alg}`}>
    {a.m.map(([f, t]) => <line key={`${f}${t}`} x1={X(f)} y1={Y(f)} x2={X(t)} y2={Y(t)} className="wire" />)}
    {a.c.map(c => <line key={c} x1={X(c)} y1={Y(c)} x2={X(c)} y2={H - 5} className="wire" />)}
    <line x1={X(a.c[0])} x2={Math.max(...a.c.map(X))} y1={H - 5} y2={H - 5} className="wire out" strokeLinecap="square" />
    {!quiet && <path className="fb" d={`M${X(ff)} ${Y(ff) + 19} h21 V${Y(ft) - 19} H${X(ft)}`} />}
    {[1, 2, 3, 4, 5, 6].map(o => {
      const off = ops && (ops[o - 1].out === 0 || !ops[o - 1].on);
      return <g key={o} className={`op ${a.c.includes(o) ? 'c' : 'm'} ${off ? 'off' : ''} ${sel === o - 1 ? 'sel' : ''}`} onClick={() => onSel?.(o - 1)}
        {...(onSel ? { role: 'button', tabIndex: 0, 'aria-label': `Operator ${o}, ${a.c.includes(o) ? 'carrier' : 'modulator'}`, 'aria-pressed': sel === o - 1, onKeyDown: (e: any) => { if (e.key === 'Enter') onSel(o - 1); } } : {})}>
        <rect x={X(o) - 15} y={Y(o) - 15} width="30" height="30" rx={a.c.includes(o) ? 15 : 4} /><text x={X(o)} y={Y(o) + 5.5}>{o}</text></g>;
    })}
  </svg>;
}

/** Loudness of one operator over time, computed with the engine's own envelope maths. */
export function EnvGraph({ op, tone }: { op: Op; tone: 'c' | 'm' }) {
  const lv = op.l.map(l => units(l) / 8), pts: [number, number][] = [[0, lv[3]]]; let t = 0, e = lv[3];
  const seg = (to: number, r: number, cap: number) => {
    const t0 = t, up = to > e; if (up) e = Math.max(e, Math.min(to, 6.7)); if (Math.abs(to - e) < 0.01) { e = to; pts.push([t, e]); return; }
    const dt = Math.max(0.002, Math.abs(to - e) / rateOct(r) / 60 / (up ? 5 : 1));
    for (let i = 0; i < 600 && t - t0 < cap; i++) { const s = rateOct(r) * dt * (up ? 17 - e : 1); t += dt; if (Math.abs(to - e) <= s) { e = to; pts.push([t, e]); break; } e += up ? s : -s; pts.push([t, e]); }
  };
  seg(lv[0], op.r[0], 2); seg(lv[1], op.r[1], 2); seg(lv[2], op.r[2], 2);
  const hold = Math.max(t + 0.25, 1); pts.push([hold, e]); t = hold; seg(lv[3], op.r[3], 2);
  const T = Math.max(t, 2), W = 320, H = 96, px = (a: number) => (a / T) * W, py = (v: number) => H - 4 - Math.pow(2, (v - 15.875) / 2.2) * (H - 12);
  return <svg className={'env ' + tone} viewBox={`0 0 ${W} ${H + 16}`} role="img" aria-label="Envelope shape">
    <path className="fill" d={`M0 ${H} ` + pts.map(p => `L${px(p[0]).toFixed(1)} ${py(p[1]).toFixed(1)}`).join(' ') + ` L${px(t)} ${H}Z`} />
    <line x1={px(hold)} x2={px(hold)} y1="0" y2={H} className="gate" /><text x={px(hold) - 4} y={H + 13} textAnchor="end">key held</text><text x={px(hold) + 4} y={H + 13}>released</text>
  </svg>;
}

const BLACK = [1, 3, 6, 8, 10], CODE = 'KeyA KeyW KeyS KeyE KeyD KeyF KeyT KeyG KeyY KeyH KeyU KeyJ KeyK KeyO KeyL KeyP Semicolon'.split(' ');
/** With fm, shows the FM-1's own 27 keys (F to G) and lets EDIT mode use the labelled ones. */
export function Keyboard({ fm }: { fm?: { labels: Record<number, string>; lit: (k: number, white: number) => boolean; hint?: number; pick: (k: number) => boolean; release: () => void } }) {
  const down = useStore(s => s.down), oct = useStore(s => s.octave), ref = useRef<HTMLDivElement>(null), ptr = useRef(new Map<number, number>());
  const [wide, setWide] = React.useState(innerWidth > 720);
  useEffect(() => { const f = () => setWide(innerWidth > 720); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
  useEffect(() => {
    const held = new Map<string, number>();
    const kd = (e: KeyboardEvent) => { const i = CODE.indexOf(e.code); if (i < 0 || e.repeat || e.metaKey || e.ctrlKey || (e.target as HTMLElement).matches('input[type=text]')) return; const n = 60 + state.octave * 12 + i; held.set(e.code, n); noteOn(n); };
    const ku = (e: KeyboardEvent) => { const n = held.get(e.code); if (n !== undefined) { held.delete(e.code); noteOff(n); } };
    addEventListener('keydown', kd); addEventListener('keyup', ku); return () => { removeEventListener('keydown', kd); removeEventListener('keyup', ku); };
  }, []);
  const base = (fm ? 53 : 60) + oct * 12, whites = fm || wide ? 16 : 10, keys: { n: number; b: boolean; w: number }[] = [];
  for (let n = base, w = 0; w < whites || BLACK.includes(n % 12); n++) { const b = BLACK.includes(n % 12); keys.push({ n, b, w }); if (!b) w++; if (w >= whites && !BLACK.includes((n + 1) % 12)) break; if (w >= whites) break; }
  const at = (e: React.PointerEvent) => { const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-n]') as HTMLElement | null; if (!el || !ref.current!.contains(el)) return null; const r = el.getBoundingClientRect(); return { n: +el.dataset.n!, v: 0.35 + 0.65 * Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) }; };
  const go = (e: React.PointerEvent) => { const k = at(e), was = ptr.current.get(e.pointerId); if (k?.n === was) return; if (was !== undefined) noteOff(was); if (k) { if (fm && was === undefined && e.type === 'pointerdown' && fm.pick(k.n - base)) return; ptr.current.set(e.pointerId, k.n); noteOn(k.n, k.v); } else ptr.current.delete(e.pointerId); };
  const up = (e: React.PointerEvent) => { fm?.release(); const n = ptr.current.get(e.pointerId); if (n !== undefined) { ptr.current.delete(e.pointerId); noteOff(n); } };
  return <div className={fm ? 'kbd fmk' : 'kbd'}>
    {!fm && <div className="oct"><button onClick={() => setOctave(oct - 1)} disabled={oct <= -3} aria-label="Octave down">OCT−</button><button onClick={() => setOctave(oct + 1)} disabled={oct >= 3} aria-label="Octave up">OCT+</button></div>}
    <div className="keys" ref={ref} onPointerDown={e => { e.preventDefault(); void start(); try { (e.target as Element).releasePointerCapture(e.pointerId); } catch { /* not captured */ } go(e); }} onPointerMove={e => { if (ptr.current.has(e.pointerId)) go(e); }} onPointerUp={up} onPointerCancel={up} onPointerLeave={up} onContextMenu={e => e.preventDefault()}>
      {keys.map(k => <div key={k.n} data-n={k.n} className={(k.b ? 'bk' : 'wk') + (down.includes(k.n) ? ' dn' : '') + (fm?.lit(k.n - base, k.b ? -1 : k.w) ? ' lit' : '') + (fm?.hint === k.n - base ? ' hint' : '')} style={{ left: `${((k.w - (k.b ? 0.31 : 0)) / whites) * 100}%`, width: `${((k.b ? 0.62 : 1) / whites) * 100}%` }}>{fm?.labels[k.n - base] && <em>{fm.labels[k.n - base]}</em>}{k.n % 12 === 0 && <span>C{k.n / 12 - 1}</span>}</div>)}
    </div>
  </div>;
}
export { WAVES };
