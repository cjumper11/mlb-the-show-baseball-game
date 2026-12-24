// Shared by the balance tests, one file per difficulty so they run side by side.
import assert from 'node:assert/strict';
import { USERS, line, season } from './autoplay.js';

export function measure(difficulty, user, games) {
  const t = season({ games, difficulty, user: USERS[user], seed0: 9000 });
  console.log(`# ${difficulty}/${user}: ${games} games, user wins ${(t.winRate * 100).toFixed(0)}%\n#   ${line('user', t.away)}\n#   ${line('cpu ', t.home)}`);
  return t;
}
export const within = (v, lo, hi, name) => assert.ok(v >= lo && v <= hi, `${name} ${v.toFixed(3)} outside ${lo}-${hi}`);
