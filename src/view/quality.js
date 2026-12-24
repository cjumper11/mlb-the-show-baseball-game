// Graphics level and automatic resolution. Auto only steps down while frames stay slow, and never during a pitch.
import { clamp, storage } from './util.js';

// shadows: map size per tower light. most: finest body mesh allowed (0 = close-up). fine: cloth and skin detail.
const LEVEL = {
  high: { cap: 2, shadows: [2048, 2048, 1024], most: 0, fine: 1, detail: 1, crowd: 1 },
  auto: { cap: 1.5, shadows: [2048, 1024], most: 0, fine: 1, detail: 1, crowd: 1 },
  lean: { cap: 1.25, shadows: [1024], most: 1, fine: 1, detail: 1, crowd: 0.8 }, // auto after stepping down, and where phones start
  low: { cap: 0.8, shadows: [], most: 1, fine: 0, detail: 0, crowd: 0.5 },
};

export function createQuality(renderer, { field, stadium, lighting, players }) {
  const small = window.matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
  let mode = storage.get('quality', 'auto'), ratio = 1, avg = 1 / 60, slow = 0, w = 1, h = 1, step = small ? 'lean' : 'auto', shown = '';
  if (!['auto', 'low', 'high'].includes(mode)) mode = 'auto';
  const level = () => LEVEL[mode === 'auto' ? step : mode];
  const cap = () => { const d = window.devicePixelRatio || 1; return mode === 'low' ? Math.min(d, 1.25) * 0.8 : Math.min(d, level().cap); };
  function apply() { renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); players.opts.height = h * ratio; }
  function detail() {
    const l = level(); if (l === shown) return; shown = l;
    field.setDetail(l.detail); stadium.setCrowd(l.crowd); lighting.setShadows(l.shadows);
    Object.assign(players.opts, { fine: l.fine, most: l.most, real: l.shadows.length > 0 }); players.prepare();
  }
  function reset() { ratio = cap(); avg = 1 / 60; slow = 0; apply(); detail(); }
  return {
    get mode() { return mode; }, get ratio() { return ratio; }, get step() { return mode === 'auto' ? step : mode; },
    set(m) { mode = m; storage.set('quality', m); step = small ? 'lean' : 'auto'; reset(); },
    resize(nw, nh) { w = nw; h = nh; const c = cap(); if (mode !== 'auto' || ratio > c) ratio = c; apply(); },
    init: reset,
    /** safe = false while a hitch would be noticed (ball on its way to the plate) */
    frame(dt, safe) {
      if (mode !== 'auto' || dt <= 0) return;
      avg += (Math.min(dt, 0.1) - avg) * 0.06;
      slow = avg > 0.0205 ? slow + dt : 0;
      if (slow <= 1.2 || !safe) return;
      slow = 0; avg = 1 / 60;
      // resolution first, then one shadow light and lighter bodies, then the bare minimum
      if (ratio > (step === 'auto' ? 0.9 : 0.62)) ratio = clamp(ratio * 0.84, 0.6, 2);
      else if (step === 'auto') step = 'lean'; else if (step === 'lean') { step = 'low'; ratio = Math.max(ratio, 0.7); } else return;
      apply(); detail();
    },
  };
}
