import React, { useEffect, useState } from 'react';
import { delay } from './audio';
declare const __STANDALONE__: boolean;
const VERSION = '@@VERSION@@', BUILT = '@@BUILT@@';
type S = 'checking' | 'latest' | 'old' | 'updating' | 'stuck' | 'offline';
/** Compares this copy with the published one, and swaps it once the new one is fully saved. */
export function Version() {
  const [s, set] = useState<S>('checking'), [next, setNext] = useState('');
  const check = async () => {
    set('checking');
    try { const r = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' }); if (!r.ok) throw 0; const v = (await r.json()).version; setNext(v); set(v === VERSION ? 'latest' : 'old'); } catch { set('offline'); }
  };
  useEffect(() => { if (__STANDALONE__) return; void check(); const f = () => void check(); addEventListener('online', f); return () => removeEventListener('online', f); }, []);
  const update = async () => {
    set('updating');
    try {
      const reg = await navigator.serviceWorker.getRegistration(); await reg?.update();
      for (let i = 0; i < 40; i++) {
        const c = (await caches.keys()).includes(`fm1-lab-${next}`) && (await (await caches.open(`fm1-lab-${next}`)).match(new URL('./app.js', location.href).href));
        if (c && reg?.active && !reg.installing && !reg.waiting) { location.reload(); return; }
        await new Promise(r => setTimeout(r, 500));
      }
    } catch { /* falls through */ }
    set('stuck');
  };
  if (__STANDALONE__) return null;
  const ms = delay();
  return <div className="ver" role="status">
    {s === 'checking' && <p>Checking for updates.</p>}{s === 'latest' && <p><b>You have the latest version.</b></p>}
    {s === 'offline' && <p>You’re offline, so updates can’t be checked. This copy works as it is.</p>}
    {s === 'old' && <><p><b>There’s a newer version.</b> Update before you lose signal. It takes a few seconds and keeps your progress.</p><button className="play" onClick={() => void update()}>Update now</button></>}
    {s === 'updating' && <p>Downloading the new version. Stay connected.</p>}
    {s === 'stuck' && <><p><b>The update didn’t arrive.</b> Your current copy still works. Wait a minute and try again. If that fails while you’re online, close the app fully and open it twice.</p><button className="play" onClick={() => void update()}>Try again</button></>}
    <p className="hint">Version {VERSION.slice(0, 7)}, built {BUILT}. {s !== 'checking' && s !== 'updating' && <button className="link" onClick={() => void check()}>Check again</button>}</p>
    {ms !== null && ms > 0 && <p className="hint">Your device reports about {ms} ms of sound delay.{ms > 80 ? ' Bluetooth headphones are the usual cause. Wired ones or the phone’s speaker are much quicker.' : ''}</p>}
  </div>;
}
