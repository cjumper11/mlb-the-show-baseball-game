export const STEP = 1 / 120;
export const DEG = Math.PI / 180;
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const first = { x: 63.6, y: 0, z: -63.6 }, second = { x: 0, y: 0, z: -127.3 };
const third = { x: -63.6, y: 0, z: -63.6 }, home = { x: 0, y: 0, z: 0 };
// [1B, 2B, 3B, home], also reachable by name.
export const BASES = Object.freeze(Object.assign([first, second, third, home], { first, second, third, home }));
// Running order: 0 = home (start), 1..3 = bases, 4 = home (score).
export const PATH_POINTS = [home, first, second, third, home];
export const BASE_LENGTH = 90;

export const ZONE = Object.freeze({
  left: -0.83, right: 0.83, bottom: 1.5, top: 3.5,
  xMin: -0.83, xMax: 0.83, yMin: 1.5, yMax: 3.5,
});
export const inZone = (x, y) => x >= ZONE.left && x <= ZONE.right && y >= ZONE.bottom && y <= ZONE.top;

export const FENCE_HEIGHT = 10;
/** Fence radius in feet. angle 0 = centre field, + = right field; 330 at (and beyond) the lines. */
export function fenceDistance(angle) {
  return 330 + 70 * Math.max(0, Math.cos(2 * clamp(angle, -Math.PI / 4, Math.PI / 4)));
}
export const fieldAngle = (x, z) => Math.atan2(x, -z);

export const RUBBER_Z = -60.5;
export const RELEASE_Z = -55;
export const CATCH_Z = 4.6;
export const SWING_CONTACT = 0.15;
// People click as the ball arrives, so the ideal press is only this long before it reaches the plate.
export const USER_LEAD = 0.07;
// The user's bat starts this far into the swing, so an ideal press meets the ball right over the plate.
export const USER_SWING_START = 0.08;
export const CPU_WINDOW = 0.062;
export const WINDUP_RELEASE = 1.0;

export const PITCH_TYPES = Object.freeze([
  { id: 'fastball', name: 'Fastball', key: '1' },
  { id: 'curveball', name: 'Curveball', key: '2' },
  { id: 'slider', name: 'Slider', key: '3' },
  { id: 'changeup', name: 'Changeup', key: '4' },
]);

// flight: playability stretch on real flight time. window/pci: user batting forgiveness.
// assist: share of the aiming error forgiven at contact. guide: 'full' shows where the pitch
// will cross and when to press, 'late' shows only the spot, late in its flight.
// meterWindow is a half width.
export const DIFFICULTY = {
  rookie: {
    flight: 1.9, window: 0.115, pci: 0.76, assist: 0.42, guide: 'full',
    meterTime: 1.05, meterWindow: 0.07, userScatter: 0.85,
    cpuPitch: { scatter: 1.15, middle: 0.25, nibble: 0.4, waste: 0.85 },
    cpuBat: { timing: 0.0255, place: 0.285, chase: 1.2, zoneSwing: -0.05 },
  },
  veteran: {
    flight: 1.55, window: 0.08, pci: 0.57, assist: 0.32, guide: 'late',
    meterTime: 0.9, meterWindow: 0.05, userScatter: 1,
    cpuPitch: { scatter: 1, middle: 0.16, nibble: 0.65, waste: 1 },
    cpuBat: { timing: 0.0235, place: 0.26, chase: 1, zoneSwing: 0 },
  },
  legend: {
    flight: 1.25, window: 0.075, pci: 0.52, assist: 0.2, guide: null,
    meterTime: 0.75, meterWindow: 0.036, userScatter: 1.15,
    cpuPitch: { scatter: 0.8, middle: 0.06, nibble: 0.85, waste: 0.92 },
    cpuBat: { timing: 0.0205, place: 0.232, chase: 0.7, zoneSwing: 0.04 },
  },
};
