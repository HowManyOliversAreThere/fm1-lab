import { Synth } from './dsp';
declare const sampleRate: number;
declare function registerProcessor(n: string, c: any): void;
declare const AudioWorkletProcessor: { new (): { port: MessagePort } };
registerProcessor('fm1', class extends AudioWorkletProcessor {
  s = new Synth(sampleRate);
  constructor() { super(); this.port.onmessage = e => this.s.handle(e.data); this.s.onStep = i => this.port.postMessage(i); }
  process(_: any, out: Float32Array[][]) { this.s.render(out[0][0], out[0][1] ?? new Float32Array(out[0][0].length)); return true; }
});
