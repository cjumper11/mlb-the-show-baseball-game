import { PITCH_TYPES, ZONE, clamp, inZone } from './constants.js';
import { heatAt, hotZones } from './scout.js';

// Usage multipliers in PITCH_TYPES order. Behind: come in with the fastball. Two strikes: put-away offspeed.
const COUNT_MIX = { even: [1, 1, 1, 1], ahead: [0.65, 1.6, 1.5, 1.1], behind: [1.7, 0.3, 0.6, 0.9] };

/** CPU pitch choice: type and intended location, driven by the count and the pitcher's own repertoire. */
export function choosePitch({ state, pitcher, batter, profile, rng, last }) {
  const { balls, strikes } = state;
  const ahead = strikes === 2 && balls < 3, behind = balls === 3 || (balls === 2 && strikes === 0);
  const w = COUNT_MIX[behind ? 'behind' : ahead ? 'ahead' : 'even'];
  const type = rng.weighted(PITCH_TYPES.map(({ id }, i) =>
    [id, pitcher.mix[i] * w[i] * (last?.type === id && id !== 'fastball' ? 0.55 : 1)]));
  if (rng.chance(profile.middle)) return { type, aimX: rng.range(-0.4, 0.4), aimY: rng.range(2, 3) };

  const away = batter.hand === 'R' ? 1 : -1; // outside corner for this batter
  const glove = pitcher.hand === 'R' ? 1 : -1; // breaking balls finish glove side, changeups arm side
  const waste = (ahead ? 0.7 : behind ? 0.36 : 0.6) * profile.waste;
  if (rng.chance(waste)) {
    const off = rng.range(0.15, 0.55);
    if (type === 'fastball') {
      return rng.chance(0.55) ? { type, aimX: rng.range(-0.6, 0.6), aimY: ZONE.top + off }
        : { type, aimX: away * (ZONE.right + off), aimY: rng.range(1.7, 3) };
    }
    if (type === 'slider') return { type, aimX: glove * (ZONE.right + off), aimY: rng.range(1.3, 2.2) };
    return { type, aimX: (type === 'changeup' ? -glove : glove) * rng.range(0, 0.7), aimY: ZONE.bottom - off };
  }
  const edge = behind ? profile.nibble * 0.6 : profile.nibble;
  const low = type !== 'fastball' || rng.chance(0.5);
  return {
    type,
    aimX: (rng.chance(0.65) ? away : -away) * rng.range(0.15, 0.3 + 0.45 * edge),
    aimY: low ? rng.range(ZONE.bottom + 0.2, 2.5) : rng.range(2.5, ZONE.top - 0.2),
  };
}

/** 0..1: how strongly the recent sequence telegraphed this type and spot. */
export function familiarity(history, pitch) {
  const weights = [0.4, 0.3, 0.2, 0.1];
  let f = 0;
  for (let i = 0; i < 4 && i < history.length; i++) {
    const h = history[history.length - 1 - i];
    if (h.type !== pitch.type) continue;
    const near = Math.max(0, 1 - Math.hypot(h.x - pitch.plateX, h.y - pitch.plateY) / 1.1);
    f += weights[i] * (0.35 + 0.65 * near);
  }
  return f;
}

/** 0..1 for each pitch type: how much the hitter has seen it lately, wherever it went. Shown to the user on the mound. */
export function hitterReads(history) {
  const weights = [0.4, 0.3, 0.2, 0.1], out = {};
  for (const { id } of PITCH_TYPES) out[id] = 0;
  for (let i = 0; i < 4 && i < history.length; i++) out[history[history.length - 1 - i].type] += weights[i];
  return out;
}

/** 0..1: how well the last pitch set this one up, by a change of speed and of location. */
export function setup(history, pitch) {
  const last = history[history.length - 1];
  if (!last) return 0.45;
  const speed = Math.min(1, Math.abs(last.mph - pitch.mph) / 13), place = Math.min(1, Math.hypot(last.x - pitch.plateX, last.y - pitch.plateY) / 1.7);
  return 0.5 * speed + 0.5 * place;
}

/** CPU batter's plan for a pitch: null (take) or {kind, err, dx, dy}. */
export function planSwing({ state, pitch, history, batter, profile, rng }) {
  const { plateX: x, plateY: y, type } = pitch;
  const { balls, strikes } = state;
  const known = familiarity(history, pitch);
  const breaking = type === 'curveball' || type === 'slider';
  let p;
  if (inZone(x, y)) {
    const centre = 1 - Math.max(Math.abs(x) / 0.83, Math.abs(y - 2.5));
    p = 0.55 + 0.22 * centre + 0.14 * known + profile.zoneSwing + (strikes === 2 ? 0.27 : 0) - (balls + strikes === 0 ? 0.12 : 0);
    if (balls === 3 && strikes === 0) p = 0.12;
  } else {
    const out = Math.max(Math.abs(x) - ZONE.right, ZONE.bottom - y, y - ZONE.top);
    p = (0.46 + (strikes === 2 ? 0.2 : 0) + (breaking ? 0.08 : 0) + 0.22 * Math.max(0, setup(history, pitch) - 0.45) - balls * 0.05 - known * 0.15) * profile.chase * Math.exp(-out / 0.45);
    if (balls === 3 && strikes < 2) p *= 0.5;
  }
  if (!rng.chance(clamp(p, 0, 0.97))) return null;

  // Speed changes pull the timing off; repetition sharpens everything.
  const recent = history.slice(-3);
  const expected = recent.length ? recent.reduce((s, h) => s + h.mph, 0) / recent.length : 90;
  const bias = clamp((pitch.mph - expected) * 0.0011, -0.018, 0.018) * (1 - known * 0.6);
  const fooled = setup(history, pitch) - 0.45; // changing speed and eye level beats throwing good pitches in a row
  const heat = heatAt(hotZones(batter), x, y); // his hot spots, shown to the user on the mound
  const sharp = (1.12 - 0.62 * known) * (1 + 0.55 * fooled) * (1.02 - 0.32 * heat);
  const skill = 1.22 - batter.contact * 0.0034;
  const corner = 0.85 + 0.3 * Math.max(Math.abs(x) / 0.83, Math.abs(y - 2.5));
  const under = breaking && y < ZONE.bottom ? 1.25 : 1; // the ball that drops off the table
  const place = profile.place * skill * sharp * corner * under * (breaking ? 1.12 : 1);
  return {
    kind: strikes < 2 && batter.power > 66 && rng.chance(0.3 + known * 0.3) ? 'power' : 'normal',
    err: bias + rng.gauss(profile.timing * skill * sharp),
    dx: rng.gauss(place), dy: rng.gauss(place) + 0.05,
  };
}
