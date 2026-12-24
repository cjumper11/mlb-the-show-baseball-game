// Where each hitter does damage: a 3 x 3 map of the strike zone, -1 cold to +1 hot, rows from the top, columns from the first-base (+x) side last.
import { ZONE, clamp } from './constants.js';

// Drawn for a right-handed hitter, who stands on the -x side: the first column is inside. Left-handers are mirrored.
const STYLES = {
  power: [[-0.6, 0.1, -0.7], [0.5, 1, 0.1], [0.4, 0.8, -1]],     // lifts anything low and over the plate, chases the corner away
  contact: [[-0.8, 0.4, 0.3], [-0.6, 0.6, 0.8], [-0.7, 0.2, 0.3]], // slaps the outside pitch, gets jammed inside
  balanced: [[-0.7, 0.2, -0.3], [0.3, 1, 0.4], [-0.5, 0.4, -0.8]],
};
export function styleOf(b) { return b.power >= 72 && b.power > b.contact + 4 ? 'power' : b.contact >= 70 && b.power < 60 ? 'contact' : 'balanced'; }

export function hotZones(b) {
  let k = (b.number * 7919) % 101; // each hitter differs a little from the type, the same way every game
  const own = () => { k = (k * 37 + 11) % 101; return (k / 100 - 0.5) * 0.7; };
  const raw = STYLES[styleOf(b)].map((row) => row.map((v) => clamp(v + own(), -1, 1)));
  return b.hand === 'L' ? raw.map((r) => [...r].reverse()) : raw;
}

/** -1..1 at a plate location, blended between cells; off the plate it takes the nearest edge. */
export function heatAt(zones, x, y) {
  const c = clamp(((x - ZONE.left) / (ZONE.right - ZONE.left)) * 3 - 0.5, 0, 2), r = clamp(((ZONE.top - y) / (ZONE.top - ZONE.bottom)) * 3 - 0.5, 0, 2);
  const c0 = Math.min(1, Math.floor(c)), r0 = Math.min(1, Math.floor(r)), u = c - c0, v = r - r0;
  return (zones[r0][c0] * (1 - u) + zones[r0][c0 + 1] * u) * (1 - v) + (zones[r0 + 1][c0] * (1 - u) + zones[r0 + 1][c0 + 1] * u) * v;
}
