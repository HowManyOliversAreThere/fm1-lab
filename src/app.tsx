import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LESSONS, LessonView, EarGame } from './lessons';
import { Lab } from './panels';
import { Guide } from './guide';
import { Fm1 } from './fm1';
import { Version } from './update';
import { Real, saveReal } from './real';
import { AlgoDiagram, Keyboard, Scope, SoundPick } from './ui';
import { panic, state, useStore } from './audio';
declare const __STANDALONE__: boolean;
const KEY = 'fm1lab.done';

function useOffline() {
  const [s, set] = useState<'saving' | 'ready' | 'none'>(__STANDALONE__ ? 'ready' : 'serviceWorker' in navigator ? 'saving' : 'none');
  useEffect(() => {
    if (__STANDALONE__ || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then(async () => {
      const ok = (await Promise.all(['./', './app.js', './style.css'].map(u => caches.match(new URL(u, location.href).href)))).every(Boolean); set(ok ? 'ready' : 'none');
    }).catch(() => set('none'));
  }, []);
  return s;
}
function App() {
  const [hash, setHash] = useState(location.hash.slice(1)), off = useOffline(), patch = useStore(s => s.patch), [inst, setInst] = useState<any>(null), [real, setReal] = useState<boolean | null>(null);
  useEffect(() => { if (off === 'ready') void saveReal().then(setReal); }, [off]);
  const [done, setDone] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; } });
  useEffect(() => {
    const h = () => { setHash(location.hash.slice(1)); scrollTo(0, 0); }, b = (e: any) => { e.preventDefault(); setInst(e); };
    addEventListener('hashchange', h); addEventListener('beforeinstallprompt', b); return () => { removeEventListener('hashchange', h); removeEventListener('beforeinstallprompt', b); };
  }, []);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(done)); } catch { /* private mode */ } }, [done]);
  const mark = (id: string) => setDone(d => (d.includes(id) ? d : [...d, id])), li = LESSONS.findIndex(l => l.id === hash), playing = li >= 0 || hash === 'lab' || hash === 'ears';
  const installed = matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone;
  const full = (id: string) => done.includes(id) && LESSONS.find(l => l.id === id)!.tasks.every((_, i) => done.includes(`${id}.${i}`));
  return <>
    <nav aria-label="Main">{[['', 'Learn'], ['fm1', 'FM-1'], ['lab', 'Lab'], ['ears', 'Ears'], ['guide', 'Guide']].map(([h, t]) => <a key={h} href={'#' + h} aria-current={hash.split('/')[0] === h || (h === 'fm1' && hash === 'real') || (h === '' && li >= 0) ? 'page' : undefined}>{t}</a>)}<button onClick={panic} aria-label="Stop all sound">Stop</button></nav>
    {playing && <div className="screen"><Scope /></div>}
    <main className={playing || hash.startsWith('fm1') || hash === 'real' ? 'live' : ''}>
      {li >= 0 ? <LessonView l={LESSONS[li]} n={li} done={done} mark={mark} next={() => { location.hash = LESSONS[li + 1]?.id ?? 'ears'; }} /> : hash === 'real' ? <Real /> : hash.startsWith('fm1') ? <Fm1 guide={hash.split('/')[1]} /> : hash === 'lab' ? <Lab /> : hash === 'ears' ? <EarGame /> : hash === 'guide' ? <Guide /> :
        <article><div className="hero"><div><h1>Learn your FM-1 by ear</h1><p>Fourteen short lessons on how synths work, each with sounds to play with and a guided run on an M-VAVE FM-1 simulator.</p></div><AlgoDiagram alg={patch.alg} ops={patch.ops} /></div>
          <p className={'off ' + off} role="status">{off === 'ready' ? 'Ready offline. You can switch to flight mode.' : off === 'saving' ? 'Saving for offline use. Stay connected for a moment.' : 'Not saved for offline use in this browser. Reload while connected, or try Safari or Chrome.'}</p>
          {off === 'ready' && !__STANDALONE__ && <p className="hint">{real === null ? 'Saving the real FM-1 firmware too (about 5 MB, optional).' : real ? 'The real FM-1 firmware is saved offline as well.' : 'The real FM-1 firmware isn’t saved yet. Everything else works offline.'}</p>}
          <Version />
          {inst && <button className="next" onClick={() => { inst.prompt(); setInst(null); }}>Install the app</button>}
          {!installed && !inst && !__STANDALONE__ && <p className="hint">To install: on iPhone, tap Share, then Add to Home Screen. On Android, open the browser menu and tap Install app. Then open it once from the new icon while you’re still connected.</p>}
          <ol className="list">{LESSONS.map(l => <li key={l.id}><a href={'#' + l.id}><b>{l.title}</b><span>{l.gist}</span>{full(l.id) ? <em>Done</em> : done.some(d => d.startsWith(l.id)) ? <em>Started</em> : null}</a></li>)}</ol>
          <SoundPick />
          <p className="hint">Use headphones. Phone speakers can’t play the low notes.</p></article>}
    </main>
    {playing && <Keyboard />}
  </>;
}
createRoot(document.getElementById('root')!).render(<App />);
if ((globalThis as any).__TEST__) (globalThis as any).__state = () => state;
