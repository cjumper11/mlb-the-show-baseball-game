// Clutch moments: one tense situation, played for two or three minutes. Each is a starting position and one goal.

// on: runners on first, second, third. up: the first hitter's place in the order (0 is the leadoff man). score: [you, them].
export const MOMENTS = Object.freeze([
  { id: 'lastout', name: 'Down to the last out', text: 'Two outs in the third, bases loaded, down by one.', goal: 'lead', ask: 'Take the lead', half: 'top', inning: 3, outs: 2, on: [1, 1, 1], score: [2, 3], up: 3 },
  { id: 'comeback', name: 'Three runs back', text: 'Your last turn at bat, and you trail by three.', goal: 'tie', ask: 'Score three to tie it', half: 'top', inning: 3, outs: 0, on: [0, 0, 0], score: [1, 4], up: 0 },
  { id: 'deep', name: 'Swing for it', text: 'Nobody out and the heart of your order is due up.', goal: 'homer', ask: 'Hit a home run this inning', half: 'top', inning: 2, outs: 0, on: [0, 0, 0], score: [0, 0], up: 2 },
  { id: 'closer', name: 'Close it out', text: 'Bottom of the third, up by one, with a runner on third and one out.', goal: 'hold', ask: 'Keep the lead', half: 'bottom', inning: 3, outs: 1, on: [0, 0, 1], score: [4, 3], up: 4, tired: 0.35 },
  { id: 'jam', name: 'Out of the jam', text: 'Bases loaded, nobody out in the last inning, and a lead of two.', goal: 'hold', ask: 'Keep the lead', half: 'bottom', inning: 3, outs: 0, on: [1, 1, 1], score: [5, 3], up: 6, tired: 0.2 },
  { id: 'whiffs', name: 'Strike them out', text: 'Bottom of the first against the top of their order.', goal: 'strikeouts', need: 2, ask: 'Strike out two this inning', half: 'bottom', inning: 1, outs: 0, on: [0, 0, 0], score: [1, 0], up: 0 },
]);
export const momentById = (id) => MOMENTS.find((m) => m.id === id) ?? MOMENTS[0];

/** Puts the score, the inning and the order in place. The caller builds the half and the runners from it. */
export function applyMoment(state, m) {
  const { away, home } = state.teams, order = m.half === 'top' ? away : home;
  state.inning = m.inning; state.half = m.half;
  const fill = (team, runs, innings) => { team.runs = runs; for (let i = 0; i < innings; i++) team.lineScore[i] = 0; for (let r = 0; r < runs; r++) team.lineScore[(r * 2 + 1) % innings]++; team.hits = runs + 2; };
  fill(away, m.score[0], m.half === 'top' ? m.inning - 1 : m.inning); fill(home, m.score[1], m.inning - 1 || 1);
  if (m.inning === 1) home.lineScore.length = 0, home.hits = 0;
  order.nextBatter = m.up;
  const n = order.batters.length;
  return m.on.map((there, i) => (there ? order.batters[(m.up - 1 - i + n) % n] : null)); // the men ahead of him in the order
}

/** 'won', 'lost' or null while it is still open. tally: strikeouts and homers by the user since the start. */
export function judgeMoment(m, state, tally) {
  const you = state.teams.away.runs, them = state.teams.home.runs, over = state.outs >= 3;
  if (m.goal === 'hold') return them >= you ? 'lost' : over ? 'won' : null;
  const done = m.goal === 'lead' ? you > them : m.goal === 'tie' ? you >= them : m.goal === 'homer' ? tally.homers > 0 : tally.strikeouts >= m.need;
  return done ? 'won' : over ? 'lost' : null;
}
