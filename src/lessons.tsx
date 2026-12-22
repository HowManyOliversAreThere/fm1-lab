import React, { useEffect, useState, type ReactNode } from 'react';
import { mk, PRESETS, opRatio, type Op, type Patch } from './patch';
import { edit, playRiff, RIFFS, setArp, setPatch, setSeq, stopRiff, useStore, type State } from './audio';
import { AlgoDiagram, Car, EnvGraph, Mod, P, Pick, Play, Slider, ratioText } from './ui';
import { ArpPanel, FxPanel, LfoPanel, SeqPanel } from './panels';

export interface Lesson {
  id: string; title: string; gist: string; patch: Patch; riff?: string; body: ReactNode; controls: ReactNode;
  demos?: { label: string; patch: Patch; riff?: string }[]; tasks: { text: string; ok: (s: State) => boolean }[];
  fm1: ReactNode; quiz: { q: string; o: string[]; a: number; why: string };
}
const S: Partial<Op> = { r: [94, 99, 99, 72] }; // smooth on and off
const two = (name: string, m: Partial<Op>, c: Partial<Op> = {}, x = {}, fb = 0) => mk(name, 1, fb, [{ ...S, out: 99, ...c }, { ...S, ...m }], x);
const ratio = (_: number, p: Patch) => ratioText(p.ops[1]);
const Two = () => { const p = useStore(s => s.patch); return <AlgoDiagram alg={p.alg} ops={p.ops} quiet={p.fb === 0} />; };
const Env = ({ i }: { i: number }) => { const p = useStore(s => s.patch); return <EnvGraph op={p.ops[i]} tone={i === 0 ? 'c' : 'm'} />; };
const EnvSliders = ({ i }: { i: number }) => <>
  <Env i={i} /><P path={`ops.${i}.r.0`} label="Attack speed (rate 1)" /><P path={`ops.${i}.r.1`} label="Decay speed (rate 2)" />
  <P path={`ops.${i}.l.1`} label="Level it decays to (level 2)" /><P path={`ops.${i}.r.2`} label="Second decay speed (rate 3)" />
  <P path={`ops.${i}.l.2`} label="Sustain (level 3)" /><P path={`ops.${i}.r.3`} label="Release speed (rate 4)" /></>;
const AlgoPick = () => { const p = useStore(s => s.patch); return <><AlgoDiagram alg={p.alg} ops={p.ops} /><P path="alg" label="Algorithm" min={1} max={32} /></>; };

const stack = (alg: number) => mk('Same operators', alg, 3, [1, 1, 1, 2, 1, 3].map((c, i) => ({ ...S, out: [95, 66, 90, 62, 86, 60][i], coarse: c })));
const epBase = (n: number) => { const p = JSON.parse(JSON.stringify(PRESETS[0])) as Patch; p.fx.chorus.on = n > 3; p.fx.reverb.on = n > 3; if (n < 2) p.ops[3].out = p.ops[5].out = 0; if (n < 3) p.ops[1].out = 0; if (n < 1) p.ops.forEach((o, i) => { o.r = [99, 99, 99, 80]; o.l = [99, 99, 99, 0]; if (i > 0) o.out = 0; }); return p; };

export const LESSONS: Lesson[] = [
  {
    id: 'harmonics', title: 'What makes a sound', gist: 'Pitch, loudness and timbre', riff: 'note',
    patch: mk('Sine stack', 32, 0, [1, 2, 3, 4, 5, 6].map((c, i) => ({ ...S, coarse: c, out: i ? 0 : 92 }))),
    body: <><p>A synthesizer makes a wave and lets you control three things: how fast it repeats (<b>pitch</b>), how big it is (<b>loudness</b>) and what shape it is (<b>timbre</b>, the thing that makes a flute and a violin differ on the same note).</p>
      <p>The plainest shape is a sine wave. Every steady musical tone can be built by stacking sines at 2×, 3×, 4× the note’s frequency. Those are <b>harmonics</b>. The white line above is the wave, and each yellow peak is one harmonic.</p></>,
    controls: [1, 2, 3, 4, 5, 6].map(i => <P key={i} path={`ops.${i - 1}.out`} label={i === 1 ? 'The note itself (×1)' : `Harmonic ×${i}`} />),
    demos: [
      { label: 'Pure sine', patch: mk('Sine', 32, 0, [{ ...S, out: 92 }, ...[2, 3, 4, 5, 6].map(c => ({ ...S, coarse: c }))]) },
      { label: 'Hollow', patch: mk('Odd harmonics', 32, 0, [1, 2, 3, 4, 5, 6].map((c, i) => ({ ...S, coarse: c, out: [92, 0, 79, 0, 73, 0][i] }))) },
      { label: 'Bright', patch: mk('All harmonics', 32, 0, [1, 2, 3, 4, 5, 6].map((c, i) => ({ ...S, coarse: c, out: [90, 86, 84, 82, 80, 79][i] }))) },
    ],
    tasks: [{ text: 'Raise only ×3 and ×5 for a hollow, clarinet-like tone', ok: s => s.patch.ops[2].out > 60 && s.patch.ops[4].out > 50 && s.patch.ops[1].out < 30 && s.patch.ops[3].out < 30 && s.patch.ops[5].out < 30 }, { text: 'Bring in all six for a brassy tone', ok: s => s.patch.ops.every(o => o.out > 60) }],
    fm1: <p>Turn <b>ALGORITHM</b> to 32. All six operators now go straight to the output, so the FM-1 behaves like this page: six sines, one level each.</p>,
    quiz: { q: 'Two instruments play the same note at the same volume. What makes them sound different?', o: ['Their pitch', 'Their mix of harmonics', 'Their loudness'], a: 1, why: 'The mix of harmonics, and how it changes over time, is timbre.' },
  },
  {
    id: 'fm', title: 'One wave bends another', gist: 'Carriers and modulators', patch: two('Two operators', { out: 0 }),
    body: <><p>Six sines only get you six harmonics. FM is a shortcut to dozens: use one sine to rapidly push another’s timing back and forth.</p>
      <p>An <b>operator</b> is a sine wave with its own volume control. The one you hear is the <Car />. The one doing the pushing is the <Mod />, and you never hear it directly: you only hear what it does to the carrier.</p>
      <p>So a modulator’s level isn’t a volume. It’s a <b>brightness</b> control.</p></>,
    controls: <><Two /><P path="ops.1.out" label={<>Modulator level (brightness)</>} /><P path="ops.0.out" label="Carrier level (volume)" /></>,
    demos: [{ label: 'No modulation', patch: two('Two operators', { out: 0 }) }, { label: 'A little', patch: two('Two operators', { out: 68 }) }, { label: 'A lot', patch: two('Two operators', { out: 90 }) }],
    tasks: [{ text: 'Turn the modulator past 75 and watch the yellow peaks multiply', ok: s => s.patch.ops[1].out > 75 }, { text: 'Turn the carrier down to 0. The modulator is still running, but you hear nothing', ok: s => s.patch.ops[0].out < 3 && s.patch.ops[1].out > 20 }],
    fm1: <ol><li>Press <b>EDIT</b>. The labelled keys start blinking.</li><li>Press the <b>OP2</b> key, which opens page 1 of 6.</li><li>Turn <b>KNOB4</b> (Out Level) while holding a note.</li></ol>,
    quiz: { q: 'You want a preset to sound less harsh. What do you turn down?', o: ['A carrier’s level', 'A modulator’s level', 'The master volume'], a: 1, why: 'Modulator level sets brightness. Carrier level only sets volume.' },
  },
  {
    id: 'ratio', title: 'Ratio picks the character', gist: 'Musical or metallic', patch: two('Ratio', { out: 78, coarse: 1 }),
    body: <><p>Level decides <i>how many</i> new frequencies appear. The <b>ratio</b> between modulator and carrier decides <i>where</i> they land.</p>
      <p>Whole-number ratios land on harmonics, so the result sounds like a pitched instrument. In-between ratios land in the gaps, and you hear bells, metal and clang.</p>
      <p>On the FM-1, <b>coarse</b> sets the whole number (0 means ×0.5) and <b>fine</b> adds up to 99% on top.</p></>,
    controls: <><Two /><P path="ops.1.coarse" label="Modulator coarse" max={31} show={ratio} /><P path="ops.1.fine" label="Modulator fine" show={(v, p) => `+${v}% (${ratioText(p.ops[1])})`} /><P path="ops.1.out" label="Modulator level" /></>,
    demos: [
      { label: '×1 full', patch: two('Ratio 1', { out: 78, coarse: 1 }) }, { label: '×2 hollow', patch: two('Ratio 2', { out: 78, coarse: 2 }) },
      { label: '×3.5 bell', patch: two('Ratio 3.5', { out: 78, coarse: 3, fine: 17 }, { r: [96, 34, 24, 34], l: [99, 70, 0, 0] }) }, { label: '×14 tine', patch: two('Ratio 14', { out: 62, coarse: 14 }, { r: [96, 34, 24, 40], l: [99, 70, 0, 0] }) },
    ],
    tasks: [{ text: 'Set ×2: every second harmonic vanishes', ok: s => Math.abs(opRatio(s.patch.ops[1]) - 2) < 0.01 }, { text: 'Find a clangy ratio between whole numbers', ok: s => { const r = opRatio(s.patch.ops[1]) % 1; return r > 0.15 && r < 0.85 && s.patch.ops[1].coarse > 0; } }],
    fm1: <p>In <b>EDIT</b>, pick an operator. Page 1 has Detune, Freq Coarse, Freq Fine and Out Level. On page 4, <b>Osc Mode</b> can switch from Ratio to Fixed, which ignores the key you play and suits drums.</p>,
    quiz: { q: 'Which modulator ratio gives a bell?', o: ['×1', '×2', '×3.5'], a: 2, why: 'In-between ratios produce frequencies that don’t line up with the note’s harmonics, which is how struck metal behaves.' },
  },
  {
    id: 'env', title: 'Shape the volume', gist: 'Envelopes on a carrier', riff: 'note', patch: two('Envelope', { out: 66 }, { r: [80, 45, 40, 50], l: [99, 85, 75, 0] }),
    body: <><p>A piano hits and fades. A string swells. That outline is an <b>envelope</b>, which runs each time you press a key. Most synths use four stages: <b>attack</b>, <b>decay</b>, <b>sustain</b>, <b>release</b> (ADSR).</p>
      <p>The FM-1 inherits the DX7’s version: four rates and four levels. It travels to level 1 at rate 1, then level 2, then holds at level 3 until you let go, when it heads to level 4.</p>
      <p>Watch out: these are <b>rates, not times</b>. Higher is faster, so a slow swell needs a <i>low</i> rate 1.</p></>,
    controls: <EnvSliders i={0} />,
    demos: [
      { label: 'Pluck', patch: two('Pluck', { out: 66 }, { r: [98, 48, 35, 50], l: [99, 70, 0, 0] }) }, { label: 'Organ', patch: two('Organ', { out: 66 }, { r: [99, 99, 99, 85], l: [99, 99, 99, 0] }) },
      { label: 'Swell', patch: two('Swell', { out: 66 }, { r: [32, 50, 50, 38], l: [99, 95, 92, 0] }) },
    ],
    tasks: [{ text: 'Make a pluck: fast attack, sustain at 0', ok: s => s.patch.ops[0].r[0] > 85 && s.patch.ops[0].l[2] < 8 && s.patch.ops[0].r[1] > 30 }, { text: 'Make a slow swell with a long tail', ok: s => s.patch.ops[0].r[0] < 42 && s.patch.ops[0].r[3] < 45 }],
    fm1: <><p>In <b>EDIT</b>, each operator’s page 2 is rates 1–4 and page 3 is levels 1–4.</p><p>There’s also an <b>ENV</b> button: a simple whole-sound ADSR in percentages (the printed manual says 0–8). It’s off until you press ENV. With everything at 0% the sound nearly vanishes, so <b>raise Sustain first</b>.</p></>,
    quiz: { q: 'Your pad starts too abruptly. What do you change on the carrier?', o: ['Raise rate 1', 'Lower rate 1', 'Raise level 4'], a: 1, why: 'Rates are speeds. Lowering rate 1 makes the attack slower.' },
  },
  {
    id: 'modenv', title: 'Shape the brightness', gist: 'Envelopes on a modulator', riff: 'tune',
    patch: two('Moving brightness', { out: 84, r: [99, 48, 40, 50], l: [99, 60, 0, 0] }, { r: [97, 35, 28, 50], l: [99, 85, 0, 0] }),
    body: <><p>Here is where FM comes alive. A modulator’s level is brightness, so an envelope on the <Mod /> makes brightness <b>change during the note</b>.</p>
      <p>Real struck and plucked things start bright and mellow quickly. Make the modulator decay faster than the <Car /> and a flat buzz turns into something you’d swear was hit.</p></>,
    controls: <EnvSliders i={1} />,
    demos: [
      { label: 'Flat (dull)', patch: two('Flat', { out: 84 }, { r: [97, 35, 28, 50], l: [99, 85, 0, 0] }) }, { label: 'Struck', patch: two('Struck', { out: 84, r: [99, 58, 42, 50], l: [99, 45, 0, 0] }, { r: [97, 35, 28, 50], l: [99, 85, 0, 0] }) },
      { label: 'Brass bloom', patch: two('Bloom', { out: 80, r: [52, 40, 40, 60], l: [99, 85, 82, 0] }, { r: [70, 50, 50, 62], l: [99, 94, 92, 0] }) },
    ],
    tasks: [{ text: 'Make the brightness vanish almost at once (rate 2 above 70, level 2 below 30)', ok: s => s.patch.ops[1].r[1] > 70 && s.patch.ops[1].l[1] < 30 }, { text: 'Make it open slowly like brass (rate 1 below 55, sustain above 60)', ok: s => s.patch.ops[1].r[0] < 55 && s.patch.ops[1].l[2] > 60 }],
    fm1: <p>Try this on a factory electric piano: <b>EDIT</b>, then <b>OP2</b>, and raise rate 2 on page 2. The ping gets shorter while the note stays the same length. Long-press an operator key to mute it and hear what it contributes.</p>,
    quiz: { q: 'What makes an FM note sound struck?', o: ['A modulator that fades quickly', 'A louder carrier', 'More reverb'], a: 0, why: 'A burst of brightness that dies away mimics a hammer or pick.' },
  },
  {
    id: 'velocity', title: 'Play harder, sound brighter', gist: 'Velocity', riff: 'vel',
    patch: two('Velocity', { out: 82, vel: 5, r: [99, 50, 36, 50], l: [99, 70, 0, 0] }, { vel: 2, r: [97, 35, 28, 50], l: [99, 85, 0, 0] }),
    body: <><p><b>Velocity</b> is how hard you hit a key. Acoustic instruments get louder <i>and brighter</i> when played hard, so good FM patches respond to velocity on the modulators too.</p><p>On this page’s keyboard, touch near the bottom of a key for hard and near the top for soft.</p></>,
    controls: <><P path="ops.1.vel" label="Modulator sensitivity (brightness)" max={7} /><P path="ops.0.vel" label="Carrier sensitivity (volume)" max={7} /></>,
    demos: [{ label: 'Neither', patch: two('No velocity', { out: 82, r: [99, 50, 36, 50], l: [99, 70, 0, 0] }, { r: [97, 35, 28, 50], l: [99, 85, 0, 0] }), riff: 'vel' }, { label: 'Volume only', patch: two('Volume only', { out: 82, r: [99, 50, 36, 50], l: [99, 70, 0, 0] }, { vel: 5, r: [97, 35, 28, 50], l: [99, 85, 0, 0] }), riff: 'vel' }, { label: 'Both', patch: two('Both', { out: 82, vel: 6, r: [99, 50, 36, 50], l: [99, 70, 0, 0] }, { vel: 3, r: [97, 35, 28, 50], l: [99, 85, 0, 0] }), riff: 'vel' }],
    tasks: [{ text: 'Set the modulator to 7 and the carrier to 0: only the tone changes', ok: s => s.patch.ops[1].vel === 7 && s.patch.ops[0].vel === 0 }],
    fm1: <p>Velocity sensitivity sits on an operator’s sensitivity page in <b>EDIT</b> (page 4). The FM-1’s own keys all play at one velocity, set by <b>Velocity</b> on page 2 of <b>GLO</b>. To play with feeling, drive the FM-1 from a velocity-sensitive MIDI keyboard over USB-C, Bluetooth or the 3.5 mm MIDI input. MIDI velocity arrived with firmware v15.</p>,
    quiz: { q: 'You want hard hits to sound brighter, not just louder. Where does velocity go?', o: ['Carriers', 'Modulators', 'The reverb'], a: 1, why: 'Modulator level is brightness, so velocity there controls tone.' },
  },
  {
    id: 'feedback', title: 'Feedback', gist: 'From sine to saw to noise', patch: mk('Feedback', 32, 0, [{}, {}, {}, {}, {}, { ...S, out: 95 }]),
    body: <><p>One operator in each algorithm can modulate <i>itself</i>. That’s <b>feedback</b>, from 0 to 7.</p><p>In the middle it bends a sine into a buzzy sawtooth, the raw material of strings and brass. Right at the top it breaks up into noise, which is handy for breath, hi-hats and snares.</p></>,
    controls: <><Two /><P path="fb" label="Feedback" max={7} /><P path="ops.5.out" label="Operator 6 level" /></>,
    demos: [0, 4, 6, 7].map(f => ({ label: `${f}`, patch: mk('Feedback ' + f, 32, f, [{}, {}, {}, {}, {}, { ...S, out: 95 }]) })),
    tasks: [{ text: 'Step from 0 to 7 while holding a note and watch the wave lean over', ok: s => s.patch.fb === 7 }],
    fm1: <p>In <b>EDIT</b>, press the <b>GLO</b> key. Algorithm, Feedback, Osc Sync and Transpose are together there. Which operator gets the feedback depends on the algorithm.</p>,
    quiz: { q: 'What does feedback at 7 give you?', o: ['A purer sine', 'Noise and grit', 'An echo'], a: 1, why: 'The operator disturbs itself so strongly that it stops repeating cleanly.' },
  },
  {
    id: 'algorithms', title: 'The 32 algorithms', gist: 'Same operators, new wiring', patch: stack(5), riff: 'chord',
    body: <><p>An <b>algorithm</b> is a wiring diagram for the six operators. Round ones along the bottom are <Car>carriers</Car>. Square ones above are <Mod>modulators</Mod>. The dashed line is feedback.</p>
      <p>Read it like this: <b>tall stacks</b> are complex and aggressive, <b>several short stacks</b> are layered (electric pianos), and <b>a wide bottom row</b> is additive (organs).</p><p>Only the wiring changes below. The operator settings stay the same.</p></>,
    controls: <AlgoPick />,
    demos: [{ label: '1 tall stack', patch: stack(1) }, { label: '5 three pairs', patch: stack(5) }, { label: '16 all on one', patch: stack(16) }, { label: '22 one feeds three', patch: stack(22) }, { label: '32 no FM', patch: stack(32) }],
    tasks: [{ text: 'Find an algorithm with exactly one carrier', ok: s => [16, 17, 18].includes(s.patch.alg) }, { text: 'Find the one with no modulators at all', ok: s => s.patch.alg === 32 }],
    fm1: <p>Turn the <b>ALGORITHM</b> knob on any preset. The screen draws the same kind of diagram. Expect surprises: when a modulator becomes a carrier, a setting that meant brightness suddenly means volume.</p>,
    quiz: { q: 'Which layout suits a layered electric piano?', o: ['Three separate pairs', 'One tall stack', 'Six carriers'], a: 0, why: 'Each pair makes one part of the sound: body, warmth and the tine.' },
  },
  {
    id: 'lfo', title: 'Slow wobbles', gist: 'The LFO', riff: 'note', patch: two('LFO', { out: 76, ams: 3, r: [94, 99, 99, 60] }, { r: [90, 99, 99, 60] }, { lfo: { wave: 4, speed: 32, pmd: 0, amd: 0, pms: 3 } }),
    body: <><p>A <b>low-frequency oscillator</b> is a wave too slow to hear, used to move something else. The result depends on where you point it:</p>
      <ul><li>at pitch, it’s <b>vibrato</b></li><li>at a <Car />’s level, it’s <b>tremolo</b></li><li>at a <Mod />’s level, the tone opens and closes, like a <b>wah</b></li></ul></>,
    controls: <LfoPanel ops={[0, 1]} />,
    demos: [
      { label: 'Vibrato', patch: two('Vibrato', { out: 76 }, {}, { lfo: { wave: 4, speed: 33, pmd: 30, pms: 3 } }) }, { label: 'Tremolo', patch: two('Tremolo', { out: 70 }, { ams: 3 }, { lfo: { wave: 4, speed: 34, amd: 45 } }) },
      { label: 'Wah', patch: two('Wah', { out: 84, ams: 3 }, {}, { lfo: { wave: 4, speed: 12, amd: 70 } }) }, { label: 'Robot', patch: two('Robot', { out: 80 }, {}, { lfo: { wave: 5, speed: 48, pmd: 80, pms: 7 } }) },
    ],
    tasks: [{ text: 'Make a gentle vibrato (pitch depth between 10 and 40, no level depth)', ok: s => { const l = s.patch.lfo; return l.pmd >= 10 && l.pmd <= 40 && l.amd < 5 && l.pms > 1; } }, { text: 'Make a wah: level depth above 40 on the modulator only', ok: s => s.patch.lfo.amd > 40 && s.patch.ops[1].ams > 0 && s.patch.ops[0].ams === 0 }],
    fm1: <p>Press <b>LFO</b>. Page 1 is Wave, Speed, PMD (pitch depth) and AMD (level depth). Page 2 is Delay, Pitch Sens, LFO Sync and Osc Sync. If AMD seems to do nothing, raise the amplitude sensitivity of an operator in <b>EDIT</b>. Pitch depth likewise needs Pitch Sens above 0.</p>,
    quiz: { q: 'You raise AMD but hear no change. Why?', o: ['The LFO is broken', 'No operator’s amplitude sensitivity is raised', 'The algorithm is wrong'], a: 1, why: 'AMD is only the amount on offer. Each operator chooses how much of it to accept.' },
  },
  {
    id: 'voices', title: 'Mono, poly and glide', gist: 'How notes share voices', riff: 'tune', patch: { ...PRESETS[7], mono: true, glide: 45 },
    body: <><p><b>Poly</b> plays many notes at once, for chords. <b>Mono</b> plays one at a time, and overlapping notes run into each other without restarting the envelope, which is what you want for leads and basses.</p><p><b>Glide</b> (portamento) slides the pitch between notes. <b>Detune</b> nudges operators slightly apart so they drift against each other and sound thicker.</p></>,
    controls: <><Voice /><P path="glide" label="Glide" /><P path="ops.0.detune" label="Operator 1 detune" max={14} show={v => (v - 7 > 0 ? '+' : '') + (v - 7)} /><P path="ops.2.detune" label="Operator 3 detune" max={14} show={v => (v - 7 > 0 ? '+' : '') + (v - 7)} /></>,
    tasks: [{ text: 'In mono with glide above 50, hold one key and tap another', ok: s => s.patch.mono && s.patch.glide > 50 && s.down.length > 1 }, { text: 'Set the detunes at least 8 apart', ok: s => Math.abs(s.patch.ops[0].detune - s.patch.ops[2].detune) >= 8 }],
    fm1: <p>In <b>EDIT</b>, the <b>MONO</b> and <b>POLY</b> keys switch modes. Launch firmware gives 12 voices and v15 added glide. Firmware v16 shares 20 voices across 8 parts, each with its own preset. Detune is on an operator’s page 1, and 0 is in tune.</p>,
    quiz: { q: 'Which mode for a slidey bassline?', o: ['Poly', 'Mono with glide'], a: 1, why: 'Mono lets each note slide into the next instead of overlapping.' },
  },
  {
    id: 'effects', title: 'Filter and effects', gist: 'Processing the finished sound', riff: 'tune', patch: { ...mk('Bright saw', 32, 6, [{ ...S, out: 0 }, {}, {}, {}, {}, { ...S, out: 95 }]), fx: { ...PRESETS[9].fx, filter: { on: true, type: 0, cutoff: 45, q: 40 } } },
    body: <><p>Effects run after the operators, on the whole sound. The <b>filter</b> is worth knowing well, because on most other synths it’s the main tone control: start bright and carve away. That’s <b>subtractive</b> synthesis, the opposite of FM.</p>
      <p><b>Cutoff</b> sets where the carving starts, and <b>Q</b> (resonance) makes a peak there. <b>Order matters:</b> distortion before reverb is a guitar amp in a hall, and the other way round is a wrecked hall.</p></>,
    controls: <FxPanel />,
    tasks: [{ text: 'Sweep a low-pass from below 20 to above 70 on a held note (finish high)', ok: s => s.patch.fx.filter.on && s.patch.fx.filter.type === 0 && s.patch.fx.filter.cutoff > 70 }, { text: 'Turn on distortion and reverb, then put reverb first', ok: s => s.patch.fx.distortion.on && s.patch.fx.reverb.on && s.patch.fx.order.indexOf('reverb') < s.patch.fx.order.indexOf('distortion') }],
    fm1: <><p>Press <b>FX</b>. <b>SELECT</b> moves between the six effects, knobs 1–3 change them and <b>knob 4</b> switches one on or off.</p><p>To reorder, press <b>SEL</b> to grab an effect, turn SELECT to move it, then press SEL again. From v16, effects live in a shared library, not inside each preset.</p></>,
    quiz: { q: 'What does a low-pass filter remove?', o: ['Low frequencies', 'High frequencies', 'Quiet notes'], a: 1, why: 'It lets the lows pass and cuts the highs, so things get darker.' },
  },
  {
    id: 'arp', title: 'Arpeggiator', gist: 'Chords into patterns', patch: { ...PRESETS[6] },
    body: <><p>Hold a chord and the <b>arpeggiator</b> plays its notes one at a time, in time. It’s the fastest way to get something musical out of three fingers.</p><p>Short <b>gate</b> is staccato, long gate is smooth. <b>Swing</b> delays every second note. <b>Latch</b> keeps going after you let go.</p></>,
    controls: <ArpPanel />,
    tasks: [{ text: 'Hold a chord with latch on, then let go', ok: s => s.arp.on && s.arp.latch }, { text: 'Spread it over 2 or more octaves with some swing', ok: s => s.arp.on && s.arp.oct > 1 && s.arp.swing > 54 }],
    fm1: <p>Press <b>ARP</b> and hold a chord. Page 1 is Mode, Octave, Rate and Tempo. Page 2 is Gate, Swing, Latch and Sync. The arpeggiator and sequencer can’t run together, so if ARP won’t open, turn SEQ off first.</p>,
    quiz: { q: 'Inclusive or Exclusive: which one repeats the top and bottom notes?', o: ['Inclusive', 'Exclusive'], a: 0, why: 'Both go up and down. Inclusive plays the end notes twice at each turn, and Exclusive doesn’t.' },
  },
  {
    id: 'seq', title: 'Sequencer', gist: 'Sixteen steps in a loop', patch: { ...PRESETS[1] },
    body: <><p>A <b>step sequencer</b> loops a row of slots, each holding a note or a rest. You don’t need to play in time: press Record, then play notes one by one and each drops into the next step.</p><p>Leave gaps. Rests are what turn a string of notes into a groove.</p></>,
    controls: <SeqPanel />,
    tasks: [{ text: 'Record at least 6 steps', ok: s => s.seq.steps.filter(x => x !== null).length >= 6 }, { text: 'Clear a step or two for rests, then press Play', ok: s => s.seq.playing && s.seq.steps.some(x => x === null) && s.seq.steps.some(x => x !== null) }, { text: 'While it plays, change the feedback or tempo', ok: s => s.seq.playing && (s.seq.bpm !== 120 || s.patch.fb !== 6) }],
    fm1: <ol><li>Make sure ARP is off, then press <b>SEQ</b>. It starts running at once, and the white keys light up as the 16 steps.</li><li>Press <b>REC</b> and play notes. Each fills the next step.</li><li>Press REC again to stop recording, then use <b>PLAY/STOP</b>.</li><li>On page 1, <b>Step</b> sets the length and <b>Chain</b> plays several patterns in a row. Page 2 has Voice, Rate, Tempo and Gate. Page 3 has Swing, Sync and Transpose. They’re locked while it’s stopped, so press PLAY to change them.</li><li>Hold <b>SAVE</b> to keep it (on v16, choose Pattern).</li></ol>,
    quiz: { q: 'Do you need good timing to record steps?', o: ['Yes', 'No'], a: 1, why: 'Each note goes to the next step whenever you play it. The tempo comes from the sequencer.' },
  },
  {
    id: 'epiano', title: 'Build an electric piano', gist: 'Everything together', riff: 'chord', patch: epBase(0),
    body: <><p>The most famous FM sound, in five moves. Tap each stage in order and listen to what it adds.</p>
      <ol><li><b>Sine.</b> One <Car />, no shape.</li><li><b>Body.</b> Three carriers with piano-like envelopes, slightly detuned.</li><li><b>Warmth.</b> <Mod>Modulators</Mod> at ×1 that brighten with velocity.</li><li><b>Tine.</b> Operator 2 at ×14 with a quick decay: the “ting” of the hammer.</li><li><b>Air.</b> Chorus and reverb.</li></ol></>,
    controls: <><Two /><P path="ops.1.out" label="Tine level (operator 2)" /><P path="ops.1.r.1" label="Tine decay speed" /><P path="ops.1.coarse" label="Tine ratio" max={31} show={ratio} /><P path="ops.3.out" label="Warmth (operator 4)" /></>,
    demos: ['1 Sine', '2 Body', '3 Warmth', '4 Tine', '5 Air'].map((label, i) => ({ label, patch: epBase(i), riff: 'chord' })),
    tasks: [{ text: 'Get to stage 5', ok: s => s.patch.name === 'Tine piano' && s.patch.fx.chorus.on && s.patch.ops[1].out > 0 }, { text: 'From there, make a music box: tine level above 72', ok: s => s.patch.ops[1].out > 72 && s.patch.ops[3].out > 0 }],
    fm1: <p>Start from any FM-1 electric piano and long-press each <b>OP</b> key in EDIT to mute it. Work out which pair is body, which is warmth and which is tine, then change only the tine. When you like it, hold <b>SAVE</b>, because unsaved edits are lost at power-off.</p>,
    quiz: { q: 'What makes the “ting” at the start of the note?', o: ['A loud carrier', 'A high-ratio modulator that fades fast', 'Reverb'], a: 1, why: 'The high ratio puts the energy far above the note, and the quick envelope makes it a strike.' },
  },
];
function Voice() { const m = useStore(s => s.patch.mono); return <Pick label="Voice mode" value={m ? 1 : 0} options={['Poly', 'Mono']} on={v => edit('mono', !!v)} />; }

export function LessonView({ l, n, done, mark, next }: { l: Lesson; n: number; done: string[]; mark: (id: string) => void; next: () => void }) {
  const s = useStore(x => x), [ans, setAns] = useState(-1), [touched, setTouched] = useState(false), [demo, setDemo] = useState(-1);
  useEffect(() => { setPatch(JSON.parse(JSON.stringify(l.patch))); setAns(-1); setTouched(false); setDemo(-1); setArp({ on: l.id === 'arp', latch: false }); setSeq({ playing: false }); scrollTo(0, 0); return () => { stopRiff(); setArp({ on: false }); setSeq({ playing: false }); }; }, [l.id]);
  useEffect(() => { if (touched) l.tasks.forEach((t, i) => { if (!done.includes(`${l.id}.${i}`) && t.ok(s)) mark(`${l.id}.${i}`); }); }, [s, touched]);
  return <article onPointerDownCapture={() => setTouched(true)} onKeyDownCapture={() => setTouched(true)}>
    <p className="count">Lesson {n + 1} of {LESSONS.length}</p><h1>{l.title}</h1>
    <div className="prose">{l.body}</div>
    <section className="bench">
      {l.demos && <><h2>Listen to the difference</h2><div className="demos">{l.demos.map((d, i) => <button key={d.label} aria-pressed={demo === i} onClick={() => { setDemo(i); setPatch(JSON.parse(JSON.stringify(d.patch))); void playRiff(RIFFS[d.riff ?? l.riff ?? 'note']); }}>{d.label}</button>)}</div></>}
      <h2>Change it yourself</h2>{l.controls}
      {l.id !== 'arp' && l.id !== 'seq' && <Play riff={l.riff}>Play it</Play>}
    </section>
    <h2>Try this</h2>
    <ul className="tasks">{l.tasks.map((t, i) => <li key={i} className={done.includes(`${l.id}.${i}`) ? 'ok' : ''}>{t.text}{done.includes(`${l.id}.${i}`) && <span className="sr"> (done)</span>}</li>)}</ul>
    <section className="unit"><h2>On your FM-1</h2>{l.fm1}<a className="next cta" href={`#fm1/${l.id}`}>Try it on the FM-1</a></section>
    <h2>Quick check</h2><p>{l.quiz.q}</p>
    <div className="quiz">{l.quiz.o.map((o, i) => <button key={o} className={ans < 0 ? '' : i === l.quiz.a ? 'right' : i === ans ? 'wrong' : ''} onClick={() => { setAns(i); if (i === l.quiz.a) mark(l.id); }}>{o}</button>)}</div>
    <p role="status">{ans >= 0 && <><b>{ans === l.quiz.a ? 'Right.' : 'Not quite.'}</b> {l.quiz.why}</>}</p>
    <button className="next" onClick={next}>{n + 1 < LESSONS.length ? `Next: ${LESSONS[n + 1].title}` : 'Test your ears'}</button>
  </article>;
}

const rnd = <T,>(a: T[]) => a[(Math.random() * a.length) | 0];
/** Hear a hidden sound, then match it by ear. */
export function EarGame() {
  const make = (lv: number) => ({ coarse: rnd(lv ? [0, 1, 2, 3, 4, 5, 7, 9] : [1, 2, 3, 5]), out: rnd(lv ? [55, 65, 72, 78, 84, 90] : [60, 75, 88]), decay: lv > 1 ? rnd([20, 45, 70]) : 0 });
  const [lv, setLv] = useState(0), [t, setT] = useState(() => make(0)), [g, setG] = useState({ coarse: 1, out: 40, decay: 0 }), [res, setRes] = useState<null | { ok: boolean; msg: string }>(null), [wins, setWins] = useState(0);
  const build = (x: typeof t) => two('Mystery', { out: x.out, coarse: x.coarse, ...(x.decay ? { r: [99, x.decay, 99, 60], l: [99, 0, 0, 0] } : {}) });
  const hear = (x: typeof t) => { setPatch(build(x)); void playRiff(RIFFS.note); };
  useEffect(() => { setPatch(build(g)); }, []);
  const ch = (x: Partial<typeof t>) => { const n = { ...g, ...x }; setG(n); setRes(null); setPatch(build(n)); };
  const fresh = (l = lv) => { setT(make(l)); setG({ coarse: 1, out: 40, decay: l > 1 ? 45 : 0 }); setRes(null); };
  const check = () => {
    const h: string[] = []; if (g.coarse !== t.coarse) h.push(g.coarse < t.coarse ? 'the ratio is too low' : 'the ratio is too high');
    if (Math.abs(g.out - t.out) > 6) h.push(g.out < t.out ? 'it needs to be brighter' : 'it’s too bright'); if (t.decay && Math.abs(g.decay - t.decay) > 12) h.push(g.decay < t.decay ? 'the brightness should fade faster' : 'the brightness should fade slower');
    if (!h.length && !res?.ok) setWins(wins + 1);
    setRes(h.length ? { ok: false, msg: `Close, but ${h.join(', and ')}.` } : { ok: true, msg: `Matched: ratio ×${t.coarse || 0.5}, level ${t.out}${t.decay ? `, decay rate ${t.decay}` : ''}.` });
  };
  return <article><h1>Match the sound</h1><div className="prose"><p>A hidden two-operator sound. Compare it with yours and adjust until they’re the same. Watch the yellow peaks if your ears need help.</p></div>
    <Pick label="Difficulty" value={lv} options={['Easy', 'More ratios', 'With decay']} on={v => { setLv(v); fresh(v); }} />
    <div className="ab"><button className="play" onClick={() => hear(t)}>Hear the target</button><button className="play" onClick={() => hear(g)}>Hear yours</button></div>
    <Slider tone="m" label="Modulator ratio" value={g.coarse} max={9} show={`×${g.coarse || 0.5}`} on={v => ch({ coarse: v })} /><Slider tone="m" label="Modulator level" value={g.out} on={v => ch({ out: v })} />
    {lv > 1 && <Slider tone="m" label="Brightness decay speed" value={g.decay} min={1} on={v => ch({ decay: v })} />}
    <p role="status">{res?.msg}{wins > 0 && ` ${wins} matched so far.`}</p>
    <div className="ab"><button className="next" onClick={check}>Check my match</button><button className="next alt" onClick={() => fresh()}>New sound</button></div></article>;
}
