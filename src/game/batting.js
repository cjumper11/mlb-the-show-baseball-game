import { DEG, clamp } from './constants.js';

const lerp = (a, b, k) => a + (b - a) * k;
const REACH = 1.6; // contact is possible out to this many PCI radii

export const userPciRadius = (difficulty, batter) => difficulty.pci * (0.82 + batter.contact * 0.0026);
export const timingWindow = (window, batter) => window * (0.86 + batter.contact * 0.002);

export const PCI_REACH = REACH, POWER_PCI = 0.72;
export function timingLabel(err) {
  return Math.abs(err) <= 0.03 ? 'good' : err < 0 ? 'early' : 'late';
}

/**
 * Turns one swing into whiff or contact.
 * err: seconds, negative = early. dx, dy: ball minus PCI centre in feet.
 * Returns {hit:false} or {hit:true, exitVelo, launch, spray (deg, + = right field), quality}.
 */
export function resolveSwing({ err, dx, dy, radius, window, kind, batter, ballX, ballY, rng }) {
  const r = kind === 'power' ? radius * POWER_PCI : radius;
  const te = err / (kind === 'power' ? window * 0.92 : window);
  const pd = Math.hypot(dx, dy) / (r * REACH);
  const miss = Math.hypot(te, pd);
  if (miss > 1 + rng.gauss(0.05)) return { hit: false };

  // The barrel sits slightly under the ball's centre line, so a small undercut costs nothing.
  const barrel = Math.hypot(dx, dy > 0 ? Math.max(0, dy - 0.45 * r) : dy) / (r * REACH);
  const slip = Math.max(0, Math.abs(err) - 0.015) / (window - 0.015); // a small slip costs nothing, then it bites
  let quality = clamp((1 - slip ** 1.3) * (1 - barrel ** 1.5), 0, 1);
  const pure = clamp((quality - 0.85) / 0.1, 0, 1); // squared up: a reliable line drive
  const side = batter.hand === 'R' ? 1 : -1; // early pulls a righty to left field (negative)
  let spray = te * 60 * side + ballX * 5 + rng.gauss(12 - 4 * pure);
  let launch = 11 + 4 * pure + (dy / r) * 22 + rng.gauss(lerp(17 - 5 * quality + 5 * miss, 8, pure));
  let exitVelo = 58 + 41.5 * quality ** 0.8 + (batter.power - 60) * 0.17 * (0.4 + quality) + rng.gauss(4.5 - 2 * quality);
  if (kind === 'power') { exitVelo += 7.5 * quality + 1; launch += 5; }

  const outside = Math.max(0, Math.abs(ballX) - 0.95, ballY - 3.6, 1.4 - ballY);
  exitVelo -= outside * 14;
  // Glancing contact is mostly spoiled foul: straight back off the top, or down the lines.
  if (rng.chance(clamp((miss - 0.06) * 1.3 + (launch > 40 ? 0.4 : 0), 0, 0.92) * (quality > 0.8 ? 0 : 1))) {
    const s = rng.chance(clamp(0.5 + te * side * 1.3, 0.05, 0.95)) ? 1 : -1; // early hooks it foul to the pull side, late slices it the other way
    if (launch > 30 || rng.chance(0.4)) { spray = s * rng.range(120, 180); launch = rng.range(25, 65); }
    else spray = s * rng.range(50, 85);
    exitVelo = Math.min(exitVelo, 82);
    quality *= 0.45;
  }
  launch = clamp(launch, -35, 78);
  if (launch > 18) exitVelo -= (launch - 18) * 0.25; // getting under it costs speed
  if (launch > 38) exitVelo -= (launch - 38) * 0.5;
  if (launch < -5) exitVelo -= (-5 - launch) * 0.5;
  return { hit: true, exitVelo: clamp(exitVelo, 38, 117), launch, spray, quality };
}

export function launchVelocity({ exitVelo, launch, spray }) {
  const v = exitVelo * 1.4667, c = Math.cos(launch * DEG);
  return { x: v * c * Math.sin(spray * DEG), y: v * Math.sin(launch * DEG), z: -v * c * Math.cos(spray * DEG) };
}
