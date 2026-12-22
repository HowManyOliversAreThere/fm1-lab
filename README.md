# FM-1 Lab

Interactive FM synthesis lessons for the M-VAVE FM-1. Installs as an app and runs offline.

- **Learn:** 14 lessons with live sound, checked exercises and the matching FM-1 buttons
- **FM-1:** a simulated FM-1 panel with a guided run for every lesson
- **Real firmware:** M-VAVE’s V15 firmware running on fm1-emu (see `fm1/README.md`)
- **Lab:** a six-operator synth with 32 algorithms, effects, arpeggiator, sequencer, and DX7 `.syx` import and export
- **Ears:** match a hidden sound
- **FM-1 guide:** controls and menus

## Build

`npm install`, then `npm run build`. TypeScript and React, bundled with esbuild. The built files (`app.js`, `style.css`, `sw.js`, `version.json`) are committed because GitHub Pages serves this folder directly from `main`.

`npm run check` type-checks. `npm run serve` serves it at http://localhost:8000.

`fm1-lab-single-file.html` is the whole app in one file, for use without a server.

The sound engine is original code based on the published behaviour of the DX7 family. This project isn't affiliated with M-VAVE or Yamaha.
