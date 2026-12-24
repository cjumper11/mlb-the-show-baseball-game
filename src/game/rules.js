// Pure rule helpers. They only touch the count, bases and score fields of the state they are given.

/** Applies a pitch call to the count. Returns null, 'walk' or 'strikeout'. */
export function applyCall(state, call) {
  if (call === 'ball') return ++state.balls >= 4 ? 'walk' : null;
  if (call === 'foul') { if (state.strikes < 2) state.strikes++; return null; }
  return ++state.strikes >= 3 ? 'strikeout' : null;
}
export function resetCount(state) { state.balls = 0; state.strikes = 0; }

/** Puts the batter on first and pushes only forced runners. Returns [{player, from, to}]; to 4 = scored. */
export function walkBatter(bases, batter) {
  const moves = [];
  let carry = batter;
  for (let i = 0; i < 3 && carry; i++) {
    const next = bases[i];
    moves.push({ player: carry, from: i, to: i + 1 });
    bases[i] = carry;
    carry = next;
  }
  if (carry) moves.push({ player: carry, from: 3, to: 4 });
  return moves;
}

export const battingSide = (state) => (state.half === 'top' ? 'away' : 'home');
export const fieldingSide = (state) => (state.half === 'top' ? 'home' : 'away');

export function addRuns(state, count) {
  const team = state.teams[battingSide(state)];
  team.runs += count;
  team.lineScore[state.inning - 1] += count;
}

export function isWalkOff(state, innings) {
  return state.half === 'bottom' && state.inning >= innings && state.teams.home.runs > state.teams.away.runs;
}

/** Winner once the current half is complete, or null when play continues. */
export function winnerAfterHalf(state, innings) {
  const { away, home } = state.teams;
  if (state.inning < innings || away.runs === home.runs) return null;
  if (state.half === 'top') return home.runs > away.runs ? 'home' : null;
  return home.runs > away.runs ? 'home' : 'away';
}

export function startHalf(state) {
  state.outs = 0;
  resetCount(state);
  state.bases[0] = state.bases[1] = state.bases[2] = null;
  state.teams[battingSide(state)].lineScore[state.inning - 1] = 0;
}
export function nextHalf(state) {
  if (state.half === 'top') state.half = 'bottom';
  else { state.half = 'top'; state.inning++; }
  startHalf(state);
}
