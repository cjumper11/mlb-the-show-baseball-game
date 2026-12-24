// Learns the steady part of a player's timing error: screen, mouse or habit, the same every swing. Scatter is left alone, so bad timing still costs.
import { clamp } from './constants.js';

const KEEP = 12, NEED = 5; // swings remembered, and swings before anything changes
const REACH = 0.13;        // anything further off was a guess, not a timing error
const SHARE = 0.7, LIMIT = 0.045;

export function createTiming() {
  let raw = [];
  const t = {
    offset: 0, // seconds, + = this player clicks late
    /** err: seconds as judged for the swing just made, with the current offset already taken off. */
    learn(err) {
      const e = err + t.offset;
      if (Math.abs(e) > REACH) return;
      raw.push(e); if (raw.length > KEEP) raw.shift();
      settle();
    },
    /** Whole milliseconds, for saving. */
    save: () => raw.map((e) => Math.round(e * 1000)),
    load(ms) { raw = (Array.isArray(ms) ? ms : []).map((v) => (v === '' ? NaN : Number(v))).filter((v) => Number.isFinite(v) && Math.abs(v) <= REACH * 1000).slice(-KEEP).map((v) => v / 1000); settle(); },
  };
  function settle() {
    if (raw.length < NEED) { t.offset = 0; return; }
    const s = [...raw].sort((a, b) => a - b), m = s.length >> 1;
    t.offset = clamp((s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) * SHARE, -LIMIT, LIMIT);
  }
  return t;
}
