import { RELEASE_Z, clamp } from './constants.js';

// drop: total fall (ft) from the initial line, gravity and spin included.
// run: sideways break, + = toward the pitcher's arm side. Each pitcher's "stuff" adjusts these.
const SHAPE = {
  fastball: { mph: 0, drop: 1.7, run: 0.5 },
  curveball: { mph: -16, drop: 5.2, run: -0.7 },
  slider: { mph: -8.5, drop: 3.0, run: -1.2 },
  changeup: { mph: -10, drop: 3.1, run: 1.0 },
};
export const pitchMph = (type, pitcher) =>
  87.5 + pitcher.velocity * 0.105 + SHAPE[type].mph + (pitcher.stuff?.[type][0] ?? 0) - pitcher.fatigue * 3.5;

/** Pitch crossing z=0 at exactly (plateX, plateY) when t === duration. */
export function createPitch({ type, pitcher, plateX, plateY, mph, flight }) {
  const [, dDrop, dRun] = pitcher.stuff?.[type] ?? [0, 0, 0];
  const arm = pitcher.hand === 'R' ? -1 : 1; // side of the rubber the ball is released from
  const duration = (-RELEASE_Z / (mph * 1.4667 * 0.93)) * flight;
  const bite = 1 - pitcher.fatigue * 0.25; // tired spin moves less
  const x0 = arm * 1.4, y0 = 6.1;
  const ax = (2 * arm * (SHAPE[type].run + dRun) * bite) / duration ** 2;
  const ay = (-2 * (SHAPE[type].drop + dDrop) * bite) / duration ** 2;
  return {
    type, mph: Math.round(mph * 10) / 10, t: 0, duration, plateX, plateY,
    path: {
      x0, y0, ax, ay, vz: -RELEASE_Z / duration,
      vx: (plateX - x0) / duration - 0.5 * ax * duration,
      vy: (plateY - y0) / duration - 0.5 * ay * duration,
    },
  };
}
export function pitchPosition(pitch, t, out) {
  const p = pitch.path;
  out.x = p.x0 + p.vx * t + 0.5 * p.ax * t * t;
  out.y = Math.max(0.15, p.y0 + p.vy * t + 0.5 * p.ay * t * t);
  out.z = RELEASE_Z + p.vz * t;
  return out;
}

/** Gaussian miss (ft, 1 sigma) around the aim. meterMiss is 0 inside the meter window, up to 1. */
export function pitchScatter(pitcher, meterMiss, scale) {
  const base = 0.12 + (100 - pitcher.control) * 0.0036 + pitcher.fatigue * 0.22;
  return (base + clamp(meterMiss, 0, 1) * 1.5) * scale;
}
export function addFatigue(pitcher) {
  pitcher.pitchCount++;
  pitcher.fatigue = clamp((pitcher.pitchCount - 12) / (45 + pitcher.stamina), 0, 1);
}
