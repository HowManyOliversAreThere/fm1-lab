import React from 'react';
import { Car, Mod } from './ui';
const T = ({ rows }: { rows: [string, string][] }) => <dl>{rows.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>;
export const Guide = () => <article><h1>FM-1 guide</h1>
  <div className="prose"><p>What each control does and where settings live, from M-VAVE’s manual and community guides. Firmware v16 (October 2026) moved a few things, which are marked below. The last GLO page shows your version.</p></div>
  <h2>I want it to…</h2>
  <T rows={[
    ['Sound softer or duller', 'EDIT, choose a modulator, page 1, lower Out Level.'], ['Sound more like a bell', 'EDIT, modulator, page 1, add some Freq Fine.'], ['Fade in slowly', 'ENV, raise Sustain, then Attack. Or EDIT, carrier, page 2, lower Rate 1.'],
    ['Ring on after I let go', 'ENV, raise Sustain, then Release. Or EDIT, carrier, page 2, lower Rate 4.'], ['Be thicker', 'EDIT, page 1, set Detune apart on two carriers. Or turn on chorus.'], ['Wobble', 'LFO, raise PMD with Pitch Sens above 0.'],
    ['Be grittier', 'EDIT, GLO, raise Feedback.'], ['Go back to normal pitch', 'Press OCT− and OCT+ together.'], ['Stop a stuck note', 'On v16, hold PLAY/STOP.'],
  ]} />
  <h2>Left side</h2>
  <T rows={[['MASTER', 'Volume.'], ['SELECT', 'Moves between pages, or between effects in FX.'], ['PRESETS', 'Steps through 128 sounds and loads each one as you turn, so save edits first.'], ['ALGORITHM', 'Picks 1–32. Hold OCT− or OCT+ while turning to transpose by up to 12 semitones.'], ['OCT− and OCT+', 'Shift up to 3 octaves. The light blinks slowly at 1, quickly at 2 and stays on at 3.']]} />
  <h2>Buttons</h2>
  <T rows={[
    ['FX', 'Six effects: filter, reverb, delay, distortion, chorus, phaser. Knobs 1–3 edit, knob 4 switches on or off.'], ['SEL', 'Inside FX, grabs an effect so SELECT can move it along the chain.'], ['ENV', 'Quick attack, decay, sustain and release for the whole sound, each 0–100%. Raise Sustain first, because 0% is nearly silent.'],
    ['LFO', 'Page 1: wave, speed, PMD, AMD. Page 2: delay, pitch sens, LFO sync, osc sync.'], ['EDIT', 'Operator editing. The labelled keys choose OP1–OP6, PIT, GLO, MONO or POLY. Long-press an operator to mute it.'], ['GLO', 'MIDI channels, pitch bend range, reset, key velocity and glide. Inside EDIT, the GLO key is algorithm, feedback, osc sync and transpose.'],
    ['HOME', 'Back to the oscilloscope. Hold for Bluetooth.'], ['SAVE', 'Hold to save. On v16 you choose ALL, Globe, Preset or Pattern.'], ['ARP and SEQ', 'One at a time: turn one off to open the other.'], ['PLAY/STOP and REC', 'Run and record the sequencer.'],
  ]} />
  <h2>Sequencer pages</h2>
  <T rows={[['Page 1', 'Pattern (16 of them), Clear, Chain, Step (length).'], ['Page 2', 'Voice (the sound it plays), Rate, Tempo, Gate.'], ['Page 3', 'Swing, Sync, Transpose.']]} />
  <h2>Pages inside EDIT, for each operator</h2>
  <p className="hint">This is the order in firmware V15. The printed manual lists them differently.</p>
  <T rows={[['Page 1', 'Detune, Freq Coarse, Freq Fine, Out Level.'], ['Page 2', 'Envelope rates 1–4. Higher is faster.'], ['Page 3', 'Envelope levels 1–4.'], ['Page 4', 'LFO and velocity sensitivity, Osc Mode.'], ['Pages 5 and 6', 'Keyboard scaling: how level and speed change up and down the keys.']]} />
  <h2>Changes in v16</h2>
  <ul><li>20 voices shared by 8 parts, up from 12 voices and one part.</li><li>Sequences up to 64 steps, with ratchets and an arrangement grid.</li><li>Effects live in a shared library of 128 instead of inside each preset.</li><li>Presets and whole banks can be exported.</li></ul>
  <h2>How this app differs from the hardware</h2>
  <ul><li>The sound engine is a fresh one that follows the DX7 design. Expect the same behaviour, not an identical sound.</li><li>Built-in sounds here are original, not the FM-1’s factory presets.</li><li>The simulator’s menus match firmware V15. Its effects and ENV timing are close, not exact, and Sync settings do nothing because there’s no outside clock.</li><li>For the exact behaviour, use Real firmware in the FM-1 tab.</li></ul>
  <h2>Words worth knowing</h2>
  <dl><div><dt>Operator</dt><dd>A sine wave with its own pitch ratio, level and envelope.</dd></div><div><dt><Car>Carrier</Car></dt><dd>An operator you hear. Its level is volume.</dd></div><div><dt><Mod>Modulator</Mod></dt><dd>An operator that shapes another. Its level is brightness.</dd></div><div><dt>Algorithm</dt><dd>Which operators modulate which.</dd></div><div><dt>Envelope</dt><dd>How something changes from key press to release.</dd></div><div><dt>LFO</dt><dd>A slow wave that moves other settings.</dd></div><div><dt>SysEx</dt><dd>The MIDI file format used to swap DX7 and FM-1 sounds.</dd></div></dl>
</article>;
