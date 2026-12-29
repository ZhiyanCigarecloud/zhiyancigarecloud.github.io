import {useEffect} from 'react';

export default function useReadingPosition(readingKey?:string) {
  useEffect(() => {
    const path = location.pathname;
    const key = readingKey ? 'museum:reading:/collection/'+readingKey : 'museum:reading:' + path.replace(/\/$/, '');
    let fraction = 0;
    try { fraction = Number(localStorage.getItem(key)); } catch { return; }
    const range = () => document.documentElement.scrollHeight - innerHeight;
    let pending: number | undefined;
    let current: number | undefined;
    let cancelled = false;
    const cancel = () => { cancelled = true; };
    function save() {
      clearTimeout(pending);
      if (current === undefined) return;
      try {
        if (current <= 0 || current >= 1) localStorage.removeItem(key);
        else localStorage.setItem(key, String(current));
      } catch { /* Reading works with storage disabled. */ }
    }
    function track() {
      if (location.pathname !== path || range() <= 0 || document.querySelector('dialog[open]')) return;
      current = scrollY < 60 ? 0 : scrollY >= range() - 20 ? 1 : scrollY / range();
      clearTimeout(pending);
      pending = window.setTimeout(save, 300);
    }
    function visibility() {
      if (document.hidden) save();
    }
    const inputs = ['wheel','pointerdown','touchstart','keydown'];
    inputs.forEach(name => window.addEventListener(name,cancel,{passive:true}));
    const frame = requestAnimationFrame(() => {
      window.addEventListener('scroll', track, {passive:true});
      if (location.hash || !(fraction > 0 && fraction < 1)) return;
      void document.fonts.ready.then(() => {
        if (!cancelled && location.pathname === path && !location.hash && scrollY < 2 && range() > 0) {
          window.scrollTo({top:Math.round(range()*fraction),behavior:'instant'});
        }
      });
    });
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      cancel();
      cancelAnimationFrame(frame);
      inputs.forEach(name => window.removeEventListener(name,cancel));
      window.removeEventListener('scroll', track);
      window.removeEventListener('pagehide', save);
      document.removeEventListener('visibilitychange', visibility);
      save();
    };
  }, [readingKey]);
}
