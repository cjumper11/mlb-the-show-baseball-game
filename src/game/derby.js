// Home run derby: one slugger, hittable pitches, ten outs. Every swing that is not a home run is an out; a taken pitch is free.
import { STEP } from './constants.js';

export const DERBY_OUTS = 10;
const SLUGGER = 3; // the away team's cleanup hitter
const FREE_TAKES = 3; // in a row, before a taken pitch costs an out too

export const createDerby = () => ({ outs: 0, limit: DERBY_OUTS, homers: 0, longest: 0, total: 0, streak: 0, bestStreak: 0, takes: 0, last: null });
export const derbyBatter = SLUGGER;

/** The derby is for swinging hard, so it forgives more than a game at the same level. */
export const derbyLevel = (level) => ({ ...level, window: level.window * 1.3, pci: level.pci * 1.1, assist: 0.35 + level.assist * 0.9 });

const TYPES = {
  rookie: [['fastball', 1]],
  veteran: [['fastball', 0.7], ['changeup', 0.2], ['curveball', 0.1]],
  legend: [['fastball', 0.5], ['changeup', 0.2], ['slider', 0.2], ['curveball', 0.1]],
};
const SPREAD = { rookie: 0.32, veteran: 0.42, legend: 0.5 };

/** Batting practice with some life in it: always hittable, a little harder to square up at each level. */
export function derbyPitch({ difficulty, rng }) {
  const s = SPREAD[difficulty] ?? SPREAD.veteran;
  return { type: rng.weighted(TYPES[difficulty] ?? TYPES.veteran), aimX: rng.range(-s, s), aimY: 2.6 + rng.range(-s, s), miss: 0 };
}

/** Scores one pitch. kind: 'homer' | 'out' | 'take'. Returns {over, longest}. */
export function scoreDerby(d, kind, distance = 0) {
  d.last = { kind, distance };
  if (kind === 'take') {
    if (++d.takes > FREE_TAKES) { d.takes = 0; d.outs++; d.streak = 0; }
    return { over: d.outs >= d.limit, longest: false };
  }
  d.takes = 0;
  if (kind === 'homer') {
    const longest = distance > d.longest;
    d.homers++; d.streak++; d.total += distance;
    d.bestStreak = Math.max(d.bestStreak, d.streak); d.longest = Math.max(d.longest, distance);
    return { over: false, longest };
  }
  d.outs++; d.streak = 0;
  return { over: d.outs >= d.limit, longest: false };
}

/** A ball that stays in the park is settled the moment it is caught, lands or is plainly foul: nobody runs it out. */
export function derbySettled(play) {
  const { flight, time } = play;
  if (flight.homeRunIdx >= 0) return false;
  const land = flight.first * STEP;
  return play.pick?.caught ? time >= play.pick.t + 0.25 : time >= Math.min(land + 0.5, 3.4);
}
