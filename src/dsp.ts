import { ALGS, RATE_BEATS, mk, newArp, newSeq, type Arp, type FxName, type Patch, type Seq } from './patch';

const TS = 4096, SIN = new Float32Array(TS + 1);
for (let i = 0; i <= TS; i++) SIN[i] = Math.sin((i / TS) * 2 * Math.PI);
/** Sine of a phase measured in turns. */
const sin = (p: number) => { p = (p - Math.floor(p)) * TS; const i = p | 0; return SIN[i] + (SIN[i + 1] - SIN[i]) * (p - i); };
const LOW = [0, 5, 9, 13, 17, 20, 23, 25, 27, 29, 31, 33, 35, 37, 39, 41, 42, 43, 45, 46];
export const units = (l: number) => (l >= 20 ? 28 + l : LOW[l | 0]);
const MAXO = 127 / 8;
/** Envelope speed in octaves (6 dB steps) per second. */
export const rateOct = (r: number, extra = 0) => 0.0468 * Math.pow(2, Math.min(63, ((r * 41) >> 6) + extra) / 4);
const EXP = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 14, 16, 19, 23, 27, 33, 39, 47, 56, 66, 80, 94, 110, 126, 142, 158, 174, 190, 206, 222, 238, 250];
const curve = (g: number, d: number, c: number) => {
  const s = c === 0 || c === 3 ? (g * d * 329) / 4096 : (EXP[Math.min(g, 32)] * d * 329) / 32768;
  return c < 2 ? -s : s;
};
const PMS = [0, 10, 20, 33, 55, 92, 153, 255], AMS = [0, 0.26, 0.43, 1];
export const lfoHz = (s: number) => (s <= 65 ? 0.0625 + s * 0.17 : 11.1 + (s - 65) * 1.1);
const CTL = 16;

class Voice {
  note = 0; vel = 1; gate = false; active = false; age = 0; pitch = 60; t = 0;
  ph = new Float64Array(6); inc = new Float64Array(6); e = new Float32Array(6); st = new Uint8Array(6);
  amp = new Float32Array(6); d = new Float32Array(6); o = new Float32Array(6); out = new Float32Array(6); fb1 = 0; fb2 = 0; pe = 50; ps = 0; g = 1; gd = false;
}

class Line {
  b: Float32Array; i = 0;
  constructor(n: number) { this.b = new Float32Array(Math.ceil(n) + 2); }
  push(x: number) { this.b[this.i] = x; this.i = (this.i + 1) % this.b.length; }
  read(d: number) { const n = this.b.length; let p = this.i - d; while (p < 0) p += n; const a = p | 0, f = p - a; return this.b[a % n] * (1 - f) + this.b[(a + 1) % n] * f; }
}

export class Synth {
  p: Patch = mk('init', 1, 0, [{ out: 99 }]);
  arp: Arp = newArp();
  seq: Seq = newSeq(); private bar = 0;
  v = Array.from({ length: 12 }, () => new Voice());
  onStep: (i: number) => void = () => {};
  private clock = 0; private lfoPh = 0; private sh = 0; private lfo = 0; private last = 60; private stack: number[] = [];
  private held: { n: number; v: number }[] = []; private phys = new Set<number>(); private ai = -1; private next = 0; private cur = -1; private offAt = 0; private si = -1; private count = 0;
  // effects state
  private f = new Float32Array(4); private cut = 5000; private tone = [0, 0];
  private ch: Line[]; private chPh = 0; private ap = new Float32Array(12); private phPh = 0; private pf = [0, 0];
  private dl: Line[]; private dt = 0; private rv: Line[]; private rl = new Float32Array(4);
  private mods: number[][] = []; private isC: boolean[] = []; private fbF = 5; private fbT = 5;

  constructor(public sr: number) {
    this.ch = [new Line(sr * 0.05), new Line(sr * 0.05)]; this.dl = [new Line(sr * 1.1), new Line(sr * 1.1)];
    this.rv = [0.12, 0.12, 0.12, 0.12].map(s => new Line(sr * s)); this.wire();
  }
  private wire() {
    const a = ALGS[this.p.alg - 1];
    this.mods = Array.from({ length: 6 }, (_, i) => a.m.filter(m => m[1] === i + 1).map(m => m[0] - 1));
    this.isC = Array.from({ length: 6 }, (_, i) => a.c.includes(i + 1)); this.fbF = a.f[0] - 1; this.fbT = a.f[1] - 1;
  }
  handle(m: any) {
    switch (m.t) {
      case 'patch': this.p = m.patch; this.wire(); for (const v of this.v) if (v.active) this.levels(v); break;
      case 'on': this.keyOn(m.n, m.v ?? 0.8); break;
      case 'off': this.keyOff(m.n); break;
      case 'arp': { const was = this.arp; this.arp = m.arp; if (was.on !== m.arp.on || (was.latch && !m.arp.latch)) { this.stopCur(); this.held = m.arp.on ? this.held.filter(h => this.phys.has(h.n)) : []; this.ai = -1; } break; }
      case 'seq': { const was = this.seq.playing; this.seq = m.seq; if (m.seq.playing && !was) { this.si = -1; this.bar = 0; this.next = this.clock; this.count = 0; } if (!m.seq.playing && was) { this.stopCur(); this.onStep(-1); } break; }
      case 'panic': this.held = []; this.phys.clear(); this.stack = []; this.cur = -1; for (const v of this.v) v.active = false; break;
    }
  }
  private keyOn(n: number, vel: number) {
    if (this.arp.on) {
      if (this.arp.latch && this.phys.size === 0) this.held = [];
      this.phys.add(n);
      if (!this.held.length) { this.next = this.clock; this.ai = -1; this.count = 0; }
      if (!this.held.some(h => h.n === n)) this.held.push({ n, v: vel });
    } else this.noteOn(n, vel);
  }
  private keyOff(n: number) {
    this.phys.delete(n);
    if (this.arp.on) { if (!this.arp.latch) this.held = this.held.filter(h => h.n !== n); } else this.noteOff(n);
  }
  private stopCur() { if (this.cur >= 0) { this.noteOff(this.cur); this.cur = -1; } }
  noteOn(n: number, vel: number) {
    let v: Voice | undefined;
    if (this.p.mono) {
      this.stack = this.stack.filter(x => x !== n); this.stack.push(n); v = this.v[0];
      for (let i = 1; i < 12; i++) this.v[i].gate = false;
      if (v.active && v.gate) { v.note = n; this.levels(v); this.last = n; return; }
    } else v = this.v.find(x => !x.active) ?? [...this.v].sort((a, b) => +a.gate - +b.gate || a.age - b.age)[0];
    const fresh = !v.active;
    v.pitch = this.p.glide > 0 ? this.last : n; this.last = n;
    v.note = n; v.vel = vel; v.gate = true; v.age = ++this.count + this.clock; v.t = 0; v.ps = 0; v.pe = this.p.pit.l[3]; v.active = true; v.gd = false; if (this.p.env?.on && this.p.env.v === 2) { if (fresh) v.g = 0; } else v.g = 1;
    for (let i = 0; i < 6; i++) { v.st[i] = 0; if (fresh) { v.e[i] = units(this.p.ops[i].l[3]) / 8; v.amp[i] = 0; } if (this.p.oscSync || fresh) v.ph[i] = 0; }
    if (fresh) v.fb1 = v.fb2 = 0;
    if (this.p.lfo.sync) this.lfoPh = 0;
    this.levels(v);
  }
  noteOff(n: number) {
    if (this.p.mono) {
      this.stack = this.stack.filter(x => x !== n);
      const v = this.v[0], back = this.stack[this.stack.length - 1];
      if (back !== undefined) { v.note = back; this.last = back; this.levels(v); return; }
    }
    for (const v of this.v) if (v.active && v.gate && v.note === n) { v.gate = false; v.st.fill(3); v.ps = 3; }
  }
  /** Each operator's fixed level for this note: output level, velocity, keyboard scaling. */
  private levels(v: Voice) {
    for (let i = 0; i < 6; i++) {
      const o = this.p.ops[i];
      if (!o.on || o.out === 0) { v.o[i] = -99; continue; }
      const off = v.note + this.p.transpose - o.bp - 17;
      const k = off >= 0 ? (o.rd ? curve(((off + 1) / 3) | 0, o.rd, o.rc) : 0) : (o.ld ? curve(((1 - off) / 3) | 0, o.ld, o.lc) : 0);
      v.o[i] = (Math.min(127, units(o.out) + k) - 127 + o.vel * 3 * Math.log2(Math.max(0.05, v.vel) / 0.8)) / 8;
    }
  }
  private control(v: Voice, dt: number) {
    const p = this.p; v.t += dt;
    const g = p.glide > 0 ? 1 - Math.exp(-dt / (0.004 * Math.pow(1.05, p.glide))) : 1;
    v.pitch += (v.note - v.pitch) * g;
    // pitch envelope: level 50 is in tune, the ends are four octaves away
    const pt = p.pit.l[v.ps], ps = 6 * Math.pow(2, p.pit.r[v.ps] / 9) * dt;
    if (Math.abs(pt - v.pe) <= ps) { v.pe = pt; if (v.ps < 2 && v.gate) v.ps++; } else v.pe += pt > v.pe ? ps : -ps;
    const del = p.lfo.delay ? Math.min(1, Math.max(0, v.t / (p.lfo.delay * 0.03) - 0.5) * 2) : 1;
    const semi = this.lfo * del * (p.lfo.pmd / 99) * (PMS[p.lfo.pms] / 255) * 12 + (v.pe - 50) * 0.96;
    const f0 = 440 * Math.pow(2, (v.pitch + p.transpose - 69 + semi) / 12);
    if (p.env?.on && p.env.v === 2) {
      // Fitted to V15 by ear and meter: sustain 0% still leaves about a tenth of the level.
      const E = p.env, T = v.gate ? (v.gd ? 0.005 + (1.2 * E.d) / 100 : 0.005 + 0.6 * Math.pow(E.a / 100, 1.5)) : 0.005 + 1.6 * Math.pow(E.r / 100, 1.3);
      const tg = v.gate ? 0.1 + 0.9 * Math.pow(E.s / 100, 0.6) : 0;
      if (v.gate && !v.gd) { v.g += dt / T; if (v.g >= 1) { v.g = 1; v.gd = true; } } else v.g += (tg - v.g) * (1 - Math.exp((-3 * dt) / T));
    } else v.g = 1;
    let alive = false;
    for (let i = 0; i < 6; i++) {
      const o = p.ops[i], tgt = units(o.l[v.st[i]]) / 8;
      let s = rateOct(o.r[v.st[i]], o.rs ? ((o.rs * Math.max(0, v.note / 3 - 7)) / 8) | 0 : 0) * dt;
      if (tgt > v.e[i]) { v.e[i] = Math.max(v.e[i], Math.min(tgt, 6.7)); s *= 17 - v.e[i]; if ((v.e[i] += s) >= tgt) { v.e[i] = tgt; if (v.st[i] < 2) v.st[i]++; } }
      else if ((v.e[i] -= s) <= tgt) { v.e[i] = tgt; if (v.st[i] < 2) v.st[i]++; }
      const am = o.ams ? AMS[o.ams] * (p.lfo.amd / 99) * del * (1 - this.lfo) * 4 : 0;
      const lv = v.e[i] - MAXO + v.o[i] - am, a = v.e[i] < 0.1 || lv < -14 ? 0 : Math.pow(2, lv);
      v.d[i] = (a - v.amp[i]) / CTL;
      if (this.isC[i] && (v.gate || a > 0.0002 || v.amp[i] > 0.0002)) alive = true;
      const hz = o.fixed ? Math.pow(10, (o.coarse & 3) + o.fine / 100) * Math.pow(2, semi / 12) : f0 * (o.coarse || 0.5) * (1 + o.fine / 100);
      v.inc[i] = Math.min(0.49, (hz * Math.pow(2, ((o.detune - 7) * 1.2) / 1200)) / this.sr);
    }
    if (!alive || (!v.gate && v.g < 0.001)) v.active = false;
  }
  private tick() {
    const len = (bpm: number, rate: number) => (this.sr * 60 * RATE_BEATS[rate]) / bpm;
    const sw = (s: number, i: number) => (i % 2 === 0 ? s : 100 - s) / 50;
    if (this.cur >= 0 && this.clock >= this.offAt) this.stopCur();
    if (this.seq.playing) {
      if (this.clock < this.next) return;
      this.stopCur(); if (++this.si >= this.seq.len) { this.si = 0; this.bar = (this.bar + 1) % this.seq.chain; } this.onStep(this.si);
      const L = len(this.seq.bpm, this.seq.rate) * sw(this.seq.swing, this.si), q = this.seq.pats[(this.seq.pat + this.bar) % 16][this.si], n = q === null ? null : q + this.seq.tr;
      if (n !== null) { this.noteOn(n, 0.8); this.cur = n; this.offAt = this.clock + (L * this.seq.gate) / 100; }
      this.next += L;
    } else if (this.arp.on && this.held.length) {
      if (this.clock < this.next) return;
      this.stopCur();
      const a = this.arp, notes: { n: number; v: number }[] = [];
      const base = a.mode === 5 || a.mode === 6 ? this.held : [...this.held].sort((x, y) => x.n - y.n);
      for (let k = 0; k < a.oct; k++) for (const h of base) notes.push({ n: h.n + 12 * k, v: h.v });
      let list = notes;
      if (a.mode === 1) list = notes.reverse();
      if (a.mode === 2) list = [...notes, ...[...notes].reverse()];
      if (a.mode === 3 && notes.length > 2) list = [...notes, ...notes.slice(1, -1).reverse()];
      this.ai = this.ai + 1;
      const L = len(a.bpm, a.rate) * sw(a.swing, this.ai);
      if (a.mode === 6) { const oc = 12 * (this.ai % a.oct); for (const h of this.held) this.noteOn(h.n + oc, h.v); this.rep = this.held.map(h => h.n + oc); this.repOff = this.clock + (L * a.gate) / 100; }
      else { const h = a.mode === 4 ? list[(Math.random() * list.length) | 0] : list[this.ai % list.length]; this.noteOn(h.n, h.v); this.cur = h.n; this.offAt = this.clock + (L * a.gate) / 100; }
      this.next += L;
    }
  }
  private rep: number[] = []; private repOff = 0;
  render(L: Float32Array, R: Float32Array) {
    const N = L.length; L.fill(0);
    for (let s = 0; s < N; s += CTL) {
      const n = Math.min(CTL, N - s), dt = n / this.sr;
      if (this.rep.length && this.clock >= this.repOff) { this.rep.forEach(x => this.noteOff(x)); this.rep = []; }
      this.tick();
      this.lfoPh += lfoHz(this.p.lfo.speed) * dt;
      if (this.lfoPh >= 1) { this.lfoPh -= Math.floor(this.lfoPh); this.sh = Math.random() * 2 - 1; }
      const x = this.lfoPh;
      this.lfo = [1 - 4 * Math.abs(x - 0.5), 1 - 2 * x, 2 * x - 1, x < 0.5 ? 1 : -1, sin(x), this.sh][this.p.lfo.wave];
      const fbs = this.p.fb ? Math.pow(2, this.p.fb - 7) * 0.5 : 0;
      for (const v of this.v) {
        if (!v.active) continue;
        this.control(v, dt);
        const { ph, inc, amp, d, out } = v;
        for (let k = 0; k < n; k++) {
          let mix = 0;
          for (let i = 5; i >= 0; i--) {
            let pm = 0; const m = this.mods[i];
            for (let j = 0; j < m.length; j++) pm += out[m[j]];
            pm *= 2.08; // full-level modulator: about 13 radians
            if (i === this.fbT) pm += (v.fb1 + v.fb2) * 0.5 * fbs;
            amp[i] += d[i]; const y = amp[i] < 1e-5 ? 0 : sin(ph[i] + pm) * amp[i];
            out[i] = y; ph[i] += inc[i]; if (ph[i] >= 1) ph[i] -= 1;
            if (this.isC[i]) mix += y;
          }
          v.fb2 = v.fb1; v.fb1 = out[this.fbF];
          L[s + k] += mix * 0.17 * v.g;
        }
      }
      this.clock += n;
    }
    for (let i = 0; i < N; i++) L[i] += 1e-9; // keeps effect tails out of the very small numbers that slow a CPU down
    R.set(L);
    for (const f of this.p.fx.order) if (this.p.fx[f].on) this.fx(f, L, R, N);
    for (let i = 0; i < N; i++) { L[i] = Math.tanh(L[i] * 1.3); R[i] = Math.tanh(R[i] * 1.3); }
  }
  private fx(name: FxName, L: Float32Array, R: Float32Array, N: number) {
    const X = this.p.fx, sr = this.sr, B = [L, R];
    if (name === 'filter') {
      const t = 100 * Math.pow(200, X.filter.cutoff / 100), q = 1 / (0.6 + X.filter.q * 0.09);
      for (let i = 0; i < N; i++) {
        this.cut += (t - this.cut) * 0.002; const g = Math.tan(Math.PI * Math.min(0.45, this.cut / sr)), h = 1 / (1 + g * (g + q));
        for (let c = 0; c < 2; c++) {
          const x = B[c][i], a = this.f[c * 2], b = this.f[c * 2 + 1], hp = (x - (g + q) * a - b) * h, bp = g * hp + a, lp = g * bp + b;
          this.f[c * 2] = g * hp + bp; this.f[c * 2 + 1] = g * bp + lp; B[c][i] = X.filter.type === 0 ? lp : X.filter.type === 1 ? bp : hp;
        }
      }
    } else if (name === 'distortion') {
      const g = 1 + Math.pow(X.distortion.gain / 100, 2) * 60, k = 1 - Math.exp((-2 * Math.PI * 300 * Math.pow(40, X.distortion.tone / 100)) / sr), l = X.distortion.level / 100 * 0.6;
      for (let c = 0; c < 2; c++) for (let i = 0; i < N; i++) { this.tone[c] += (Math.tanh(B[c][i] * g) - this.tone[c]) * k; B[c][i] = this.tone[c] * l; }
    } else if (name === 'chorus') {
      const inc = (0.1 + X.chorus.freq * 0.05) / sr, dp = X.chorus.depth * 0.00005 * sr, m = X.chorus.mix / 100;
      for (let i = 0; i < N; i++) {
        this.chPh += inc; if (this.chPh > 1) this.chPh -= 1;
        for (let c = 0; c < 2; c++) { const x = B[c][i]; this.ch[c].push(x); B[c][i] = x * (1 - m * 0.4) + this.ch[c].read(0.012 * sr + dp * (1 + sin(this.chPh + c * 0.25))) * m; }
      }
    } else if (name === 'phaser') {
      const inc = (0.05 + X.phaser.freq * 0.04) / sr, m = X.phaser.mix / 100;
      for (let i = 0; i < N; i++) {
        this.phPh += inc; if (this.phPh > 1) this.phPh -= 1;
        for (let c = 0; c < 2; c++) {
          const fr = 300 * Math.pow(2, (X.phaser.depth / 100) * 4 * (0.5 + 0.5 * sin(this.phPh + c * 0.15))), t = Math.tan((Math.PI * fr) / sr), a = (t - 1) / (t + 1);
          let y = B[c][i] + this.pf[c] * 0.4;
          for (let k = 0; k < 6; k++) { const s = c * 6 + k, z = a * y + this.ap[s]; this.ap[s] = y - a * z; y = z; }
          this.pf[c] = y; B[c][i] = B[c][i] * (1 - m * 0.5) + y * m * 0.7;
        }
      }
    } else if (name === 'delay') {
      const t = (0.06 + (X.delay.rate / 100) * 0.9) * sr, m = X.delay.mix / 100, fb = (X.delay.decay / 100) * 0.92; if (!this.dt) this.dt = t;
      for (let i = 0; i < N; i++) {
        this.dt += (t - this.dt) * 0.0003; const a = this.dl[0].read(this.dt), b = this.dl[1].read(this.dt);
        this.dl[0].push((L[i] + R[i]) * 0.5 + b * fb); this.dl[1].push(a * fb); L[i] += a * m; R[i] += b * m;
      }
    } else {
      const sc = [0.55, 1, 0.8][X.reverb.type], dm = [0.45, 0.3, 0.75][X.reverb.type], T = [0.0297, 0.0371, 0.0411, 0.0533].map(x => x * 1.9 * sc * sr);
      const g = 0.6 + (X.reverb.decay / 100) * 0.37, m = X.reverb.mix / 100;
      for (let i = 0; i < N; i++) {
        let a = this.rv[0].read(T[0]), b = this.rv[1].read(T[1]), c = this.rv[2].read(T[2]), d = this.rv[3].read(T[3]);
        a = this.rl[0] += (a - this.rl[0]) * dm; b = this.rl[1] += (b - this.rl[1]) * dm; c = this.rl[2] += (c - this.rl[2]) * dm; d = this.rl[3] += (d - this.rl[3]) * dm;
        const h = g * 0.5, x = L[i], y = R[i];
        this.rv[0].push(x + (a + b + c + d) * h); this.rv[1].push(y + (a - b + c - d) * h); this.rv[2].push(x + (a + b - c - d) * h); this.rv[3].push(y + (a - b - c + d) * h);
        L[i] = x * (1 - m * 0.4) + (a + c) * m * 0.8; R[i] = y * (1 - m * 0.4) + (b + d) * m * 0.8;
      }
    }
  }
}
