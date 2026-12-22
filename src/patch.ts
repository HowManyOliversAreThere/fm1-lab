export interface Op {
  r: number[]; l: number[]; out: number; coarse: number; fine: number; detune: number; fixed: boolean;
  vel: number; ams: number; rs: number; on: boolean; bp: number; ld: number; rd: number; lc: number; rc: number;
}
export type FxName = 'filter' | 'distortion' | 'chorus' | 'phaser' | 'delay' | 'reverb';
export interface Fx {
  order: FxName[];
  filter: { on: boolean; type: number; cutoff: number; q: number };
  distortion: { on: boolean; gain: number; tone: number; level: number };
  chorus: { on: boolean; freq: number; depth: number; mix: number };
  phaser: { on: boolean; freq: number; depth: number; mix: number };
  delay: { on: boolean; decay: number; rate: number; mix: number };
  reverb: { on: boolean; type: number; decay: number; mix: number };
}
export interface Patch {
  name: string; alg: number; fb: number; ops: Op[];
  lfo: { wave: number; speed: number; delay: number; pmd: number; amd: number; pms: number; sync: boolean };
  pit: { r: number[]; l: number[] }; oscSync: boolean; transpose: number; mono: boolean; glide: number; fx: Fx;
  /** The FM-1's quick whole-sound envelope, each stage 0-100%. v marks the percent format. */
  env?: { v: number; on: boolean; a: number; d: number; s: number; r: number };
}
export interface Arp { on: boolean; mode: number; oct: number; rate: number; bpm: number; gate: number; swing: number; latch: boolean }
/** steps is always the current pattern (pats[pat]). */
export interface Seq { playing: boolean; steps: (number | null)[]; pats: (number | null)[][]; pat: number; chain: number; len: number; tr: number; rate: number; bpm: number; gate: number; swing: number }

export const ARP_MODES = ['Up', 'Down', 'Inclusive', 'Exclusive', 'Random', 'Order', 'Repeat'];
export const RATES = ['1/1', '1/2', '1/4', '1/4T', '1/8', '1/8T', '1/16', '1/16T', '1/32', '1/32T'];
export const RATE_BEATS = [4, 2, 1, 2 / 3, 0.5, 1 / 3, 0.25, 1 / 6, 0.125, 1 / 12];
export const newSeq = (): Seq => ({ playing: false, steps: Array(16).fill(null), pats: Array.from({ length: 16 }, () => Array(16).fill(null)), pat: 0, chain: 1, len: 16, tr: 0, rate: 5, bpm: 120, gate: 80, swing: 50 });
export const newArp = (): Arp => ({ on: false, mode: 0, oct: 1, rate: 2, bpm: 120, gate: 80, swing: 50, latch: false });
export const WAVES = ['Triangle', 'Saw down', 'Saw up', 'Square', 'Sine', 'Sample & hold'];

/** The 32 classic algorithms: m = [modulator, target] pairs, c = carriers, f = [from, to] feedback. */
export interface Alg { m: [number, number][]; c: number[]; f: [number, number] }
const A = (m: string, c: string, f: string): Alg => ({
  m: m ? m.split(' ').map(x => [+x[0], +x[1]] as [number, number]) : [], c: [...c].map(Number), f: [+f[0], +f[1]],
});
export const ALGS: Alg[] = [
  A('21 65 54 43', '13', '66'), A('21 65 54 43', '13', '22'), A('32 21 65 54', '14', '66'), A('32 21 65 54', '14', '46'),
  A('21 43 65', '135', '66'), A('21 43 65', '135', '56'), A('21 43 53 65', '13', '66'), A('21 43 53 65', '13', '44'),
  A('21 43 53 65', '13', '22'), A('32 21 54 64', '14', '33'), A('32 21 54 64', '14', '66'), A('21 43 53 63', '13', '22'),
  A('21 43 53 63', '13', '66'), A('21 43 54 64', '13', '66'), A('21 43 54 64', '13', '22'), A('21 31 43 51 65', '1', '66'),
  A('21 31 43 51 65', '1', '22'), A('21 31 41 54 65', '1', '33'), A('32 21 64 65', '145', '66'), A('31 32 54 64', '124', '33'),
  A('31 32 64 65', '1245', '33'), A('21 63 64 65', '1345', '66'), A('32 64 65', '1245', '66'), A('63 64 65', '12345', '66'),
  A('64 65', '12345', '66'), A('32 54 64', '124', '66'), A('32 54 64', '124', '33'), A('21 54 43', '136', '55'),
  A('43 65', '1235', '66'), A('54 43', '1236', '55'), A('65', '12345', '66'), A('', '123456', '66'),
];

export const defOp = (o: Partial<Op> = {}): Op => ({
  r: [99, 99, 99, 80], l: [99, 99, 99, 0], out: 0, coarse: 1, fine: 0, detune: 7, fixed: false, vel: 0, ams: 0, rs: 0, on: true,
  bp: 39, ld: 0, rd: 0, lc: 0, rc: 0, ...o,
});
export const defFx = (): Fx => ({
  order: ['filter', 'distortion', 'chorus', 'phaser', 'delay', 'reverb'],
  filter: { on: false, type: 0, cutoff: 55, q: 30 }, distortion: { on: false, gain: 50, tone: 60, level: 60 },
  chorus: { on: false, freq: 25, depth: 45, mix: 50 }, phaser: { on: false, freq: 20, depth: 60, mix: 50 },
  delay: { on: false, decay: 40, rate: 45, mix: 30 }, reverb: { on: false, type: 1, decay: 60, mix: 30 },
});
type Extra = Partial<Omit<Patch, 'ops' | 'fx' | 'lfo'>> & { fx?: Partial<Fx>; lfo?: Partial<Patch['lfo']> };
export const mk = (name: string, alg: number, fb: number, ops: Partial<Op>[], x: Extra = {}): Patch => ({
  oscSync: true, transpose: 0, mono: false, glide: 0, pit: { r: [99, 99, 99, 99], l: [50, 50, 50, 50] }, ...x,
  name, alg, fb, ops: Array.from({ length: 6 }, (_, i) => defOp(ops[i])),
  lfo: { wave: 0, speed: 35, delay: 0, pmd: 0, amd: 0, pms: 3, sync: true, ...x.lfo }, fx: { ...defFx(), ...x.fx },
});
const R = (d: number, rel: number, type = 1) => ({ on: true, type, decay: d, mix: rel });
export const PRESETS: Patch[] = [
  mk('Tine piano', 5, 5, [
    { r: [96, 28, 24, 62], l: [99, 80, 0, 0], out: 97, vel: 2 }, { r: [97, 52, 38, 70], l: [99, 70, 0, 0], out: 60, coarse: 14, vel: 6, rs: 2 },
    { r: [95, 26, 22, 62], l: [99, 90, 0, 0], out: 97, detune: 6, vel: 2 }, { r: [95, 32, 24, 55], l: [99, 88, 0, 0], out: 74, vel: 5 },
    { r: [95, 24, 20, 62], l: [99, 90, 0, 0], out: 92, detune: 9 }, { r: [95, 34, 24, 55], l: [99, 85, 0, 0], out: 66, detune: 8, vel: 5 },
  ], { fx: { chorus: { on: true, freq: 22, depth: 35, mix: 40 }, reverb: R(50, 18) } }),
  mk('Rubber bass', 16, 6, [
    { r: [97, 40, 28, 70], l: [99, 90, 60, 0], out: 99 }, { r: [98, 55, 40, 70], l: [99, 72, 40, 0], out: 80, vel: 4 },
    { r: [99, 62, 45, 70], l: [99, 65, 20, 0], out: 72 }, {}, { r: [99, 72, 60, 70], l: [99, 50, 0, 0], out: 68, coarse: 3, vel: 3 }, {},
  ], { transpose: -12 }),
  mk('Glass bell', 5, 2, [
    { r: [96, 30, 20, 28], l: [99, 70, 0, 0], out: 95 }, { r: [96, 32, 22, 28], l: [99, 72, 0, 0], out: 74, coarse: 3, fine: 50, vel: 3 },
    { r: [96, 34, 24, 28], l: [99, 65, 0, 0], out: 86, coarse: 2 }, { r: [96, 45, 26, 28], l: [99, 60, 0, 0], out: 66, coarse: 7, fine: 3 },
    { r: [96, 24, 18, 28], l: [99, 80, 0, 0], out: 80, coarse: 0, detune: 9 }, { r: [96, 45, 30, 28], l: [99, 50, 0, 0], out: 55, coarse: 5, fine: 13 },
  ], { fx: { reverb: R(80, 38) } }),
  mk('Warm brass', 22, 6, [
    { r: [68, 40, 40, 62], l: [99, 92, 90, 0], out: 95, ams: 0 }, { r: [54, 40, 40, 60], l: [99, 86, 82, 0], out: 72, vel: 3 },
    { r: [70, 40, 40, 62], l: [99, 92, 90, 0], out: 90, detune: 5 }, { r: [70, 40, 40, 62], l: [99, 92, 90, 0], out: 90, detune: 9 },
    { r: [66, 40, 40, 62], l: [99, 92, 90, 0], out: 84, coarse: 0 }, { r: [50, 38, 40, 58], l: [99, 87, 84, 0], out: 76, vel: 4 },
  ], { lfo: { wave: 4, speed: 31, delay: 50, pmd: 14, pms: 2 }, fx: { reverb: R(50, 20) } }),
  mk('Drawbar organ', 32, 0, [
    { out: 92, coarse: 0 }, { out: 92, coarse: 1, fine: 50 }, { out: 94 }, { out: 82, coarse: 2 }, { out: 74, coarse: 3 }, { r: [99, 72, 99, 80], l: [99, 0, 0, 0], out: 86, coarse: 6 },
  ], { fx: { chorus: { on: true, freq: 60, depth: 40, mix: 55 }, reverb: R(35, 15, 0) } }),
  mk('Slow glass pad', 5, 3, [
    { r: [42, 40, 40, 38], l: [99, 92, 90, 0], out: 92, detune: 4 }, { r: [30, 26, 30, 35], l: [99, 80, 72, 0], out: 66, coarse: 2, ams: 2 },
    { r: [40, 40, 40, 38], l: [99, 92, 90, 0], out: 92, detune: 10 }, { r: [26, 26, 30, 35], l: [99, 78, 74, 0], out: 62, coarse: 1, ams: 2 },
    { r: [36, 40, 40, 36], l: [99, 90, 88, 0], out: 80, coarse: 2 }, { r: [28, 28, 30, 35], l: [99, 72, 60, 0], out: 56, coarse: 5 },
  ], { lfo: { wave: 4, speed: 4, amd: 60, pmd: 3, pms: 2, sync: false }, fx: { chorus: { on: true, freq: 15, depth: 60, mix: 50 }, reverb: R(90, 45) } }),
  mk('Marimba', 7, 0, [
    { r: [99, 50, 38, 55], l: [99, 60, 0, 0], out: 99 }, { r: [99, 76, 50, 60], l: [99, 0, 0, 0], out: 74, coarse: 4, vel: 4 },
    { r: [99, 64, 50, 60], l: [99, 0, 0, 0], out: 84, coarse: 4 }, { r: [99, 82, 60, 60], l: [99, 0, 0, 0], out: 70, coarse: 10 }, {}, {},
  ], { fx: { reverb: R(40, 22, 0) } }),
  mk('Feedback lead', 1, 7, [
    { r: [96, 50, 50, 70], l: [99, 95, 92, 0], out: 94 }, { r: [90, 45, 50, 70], l: [99, 85, 80, 0], out: 70 },
    { r: [96, 50, 50, 70], l: [99, 95, 92, 0], out: 90, detune: 11 }, { r: [92, 40, 40, 70], l: [99, 80, 75, 0], out: 68 }, { out: 60, l: [99, 85, 80, 0], r: [90, 40, 40, 70] }, { out: 66 },
  ], { mono: true, glide: 35, lfo: { wave: 4, speed: 34, delay: 45, pmd: 16, pms: 3 }, fx: { delay: { on: true, decay: 45, rate: 45, mix: 25 }, reverb: R(50, 18) } }),
  mk('Metal hit', 18, 7, [
    { r: [99, 58, 40, 50], l: [99, 45, 0, 0], out: 95 }, { r: [99, 60, 40, 50], l: [99, 60, 0, 0], out: 82, coarse: 3, fine: 67 }, { r: [99, 70, 40, 50], l: [99, 50, 0, 0], out: 78, coarse: 7, fine: 31 },
    { r: [99, 60, 40, 50], l: [99, 60, 0, 0], out: 80, coarse: 5, fine: 19 }, {}, {},
  ], { fx: { reverb: R(70, 30, 2) } }),
  mk('Kick drum', 5, 3, [
    { r: [99, 58, 45, 60], l: [99, 60, 0, 0], out: 99, coarse: 1, fine: 74, fixed: true }, { r: [99, 88, 60, 60], l: [99, 0, 0, 0], out: 70, coarse: 1 }, {}, {}, {}, {},
  ], { pit: { r: [99, 84, 99, 99], l: [99, 50, 50, 50] } }),
  mk('Plain sine', 1, 0, [{ out: 99, r: [90, 99, 99, 70] }]),
];
export const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

/* ---- DX7 SysEx: the FM-1 imports the same format ---- */
const ascii = (s: string) => Array.from({ length: 10 }, (_, i) => { const c = s.charCodeAt(i); return c >= 32 && c < 127 ? c : 32; });
const sum = (d: ArrayLike<number>) => { let s = 0; for (let i = 0; i < d.length; i++) s += d[i]; return (128 - (s & 127)) & 127; };
export function toSyx(p: Patch): Uint8Array {
  const d: number[] = [];
  for (let i = 5; i >= 0; i--) {
    const o = p.ops[i];
    d.push(...o.r, ...o.l, o.bp, o.ld, o.rd, o.lc, o.rc, o.rs, o.ams, o.vel, o.on ? o.out : 0, o.fixed ? 1 : 0, o.coarse, o.fine, o.detune);
  }
  d.push(...p.pit.r, ...p.pit.l, p.alg - 1, p.fb, p.oscSync ? 1 : 0, p.lfo.speed, p.lfo.delay, p.lfo.pmd, p.lfo.amd, p.lfo.sync ? 1 : 0, p.lfo.wave, p.lfo.pms, Math.max(0, Math.min(48, p.transpose + 24)), ...ascii(p.name));
  return new Uint8Array([0xf0, 0x43, 0, 0, 1, 0x1b, ...d, sum(d), 0xf7]);
}
export function fromSyx(b: Uint8Array): Patch[] {
  const name = (a: Uint8Array) => String.fromCharCode(...a).replace(/[^\x20-\x7e]/g, ' ').trim() || 'Untitled';
  const cl = (v: number, m: number) => Math.min(v, m);
  const out: Patch[] = [];
  const build = (ops: Partial<Op>[], g: number[], nm: string) => {
    out.push(mk(nm, cl(g[8], 31) + 1, cl(g[9], 7), ops, {
      pit: { r: g.slice(0, 4).map(v => cl(v, 99)), l: g.slice(4, 8).map(v => cl(v, 99)) }, oscSync: !!g[10], transpose: cl(g[18], 48) - 24,
      lfo: { speed: cl(g[11], 99), delay: cl(g[12], 99), pmd: cl(g[13], 99), amd: cl(g[14], 99), sync: !!g[15], wave: cl(g[16], 5), pms: cl(g[17], 7) },
    }));
  };
  const op = (e: number[], s: number[], q: number[]): Partial<Op> => ({
    r: e.slice(0, 4).map(v => cl(v, 99)), l: e.slice(4, 8).map(v => cl(v, 99)), bp: cl(s[0], 99), ld: cl(s[1], 99), rd: cl(s[2], 99), lc: s[3], rc: s[4],
    rs: q[0], ams: q[1], vel: q[2], out: cl(q[3], 99), fixed: !!q[4], coarse: q[5], fine: cl(q[6], 99), detune: cl(q[7], 14),
  });
  for (let i = 0; i + 6 < b.length; i++) {
    if (b[i] !== 0xf0 || b[i + 1] !== 0x43) continue;
    if (b[i + 3] === 0 && b.length >= i + 161) {
      const d = b.subarray(i + 6, i + 161), ops: Partial<Op>[] = [];
      for (let k = 0; k < 6; k++) { const o = [...d.subarray((5 - k) * 21, (5 - k) * 21 + 21)]; ops.push(op(o, o.slice(8, 13), o.slice(13))); }
      build(ops, [...d.subarray(126, 145)], name(d.subarray(145, 155))); i += 160;
    } else if (b[i + 3] === 9 && b.length >= i + 4102) {
      for (let v = 0; v < 32; v++) {
        const d = b.subarray(i + 6 + v * 128, i + 134 + v * 128), ops: Partial<Op>[] = [];
        for (let k = 0; k < 6; k++) {
          const o = [...d.subarray((5 - k) * 17, (5 - k) * 17 + 17)];
          ops.push(op(o, [o[8], o[9], o[10], o[11] & 3, (o[11] >> 2) & 3], [o[12] & 7, o[13] & 3, (o[13] >> 2) & 7, o[14], o[15] & 1, (o[15] >> 1) & 31, o[16], (o[12] >> 3) & 15]));
        }
        build(ops, [...d.subarray(102, 110), d[110] & 31, d[111] & 7, (d[111] >> 3) & 1, d[112], d[113], d[114], d[115], d[116] & 1, (d[116] >> 1) & 7, (d[116] >> 4) & 7, d[117]], name(d.subarray(118, 128)));
      }
      i += 4100;
    }
  }
  return out;
}
export const opRatio = (o: Op) => (o.coarse || 0.5) * (1 + o.fine / 100);
export const opHz = (o: Op) => Math.pow(10, (o.coarse & 3) + o.fine / 100);
