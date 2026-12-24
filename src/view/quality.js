// Graphics level and automatic resolution. Auto only steps down while frames stay slow, and never during a pitch.
import { clamp, storage } from './util.js';

export function createQuality(renderer, { field, stadium }) {
  let mode = storage.get('quality', 'auto'), ratio = 1, avg = 1 / 60, slow = 0, w = 1, h = 1;
  if (!['auto', 'low', 'high'].includes(mode)) mode = 'auto';
  const cap = () => { const d = window.devicePixelRatio || 1; return mode === 'low' ? Math.min(d, 1) * 0.8 : Math.min(d, mode === 'high' ? 2 : 1.5); };
  function apply() { renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); }
  function detail() { const low = mode === 'low' || (mode === 'auto' && ratio < 0.75); field.setDetail(low ? 0 : 1); stadium.setCrowd(low ? 0.5 : 1); }
  function reset() { ratio = cap(); avg = 1 / 60; slow = 0; apply(); detail(); }
  return {
    get mode() { return mode; }, get ratio() { return ratio; },
    set(m) { mode = m; storage.set('quality', m); reset(); },
    resize(nw, nh) { w = nw; h = nh; const c = cap(); if (mode !== 'auto' || ratio > c) ratio = c; apply(); },
    init: reset,
    /** safe = false while a hitch would be noticed (ball on its way to the plate) */
    frame(dt, safe) {
      if (mode !== 'auto' || dt <= 0) return;
      avg += (Math.min(dt, 0.1) - avg) * 0.06;
      slow = avg > 0.0205 ? slow + dt : 0;
      if (slow > 1.2 && safe && ratio > 0.55) { ratio = clamp(ratio * 0.84, 0.55, 2); slow = 0; avg = 1 / 60; apply(); detail(); }
    },
  };
}
