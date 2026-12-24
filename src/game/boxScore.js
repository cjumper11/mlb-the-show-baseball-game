// Official-scorer bookkeeping, separate from the live game rules.
export function createBoxScore(teams) {
  const side = (t) => ({
    batters: t.batters.map((b) => ({ id: b.id, name: b.name, number: b.number, pos: b.pos, ab: 0, r: 0, h: 0, rbi: 0, bb: 0, k: 0, hr: 0 })),
    pitcher: { id: t.pitcher.id, name: t.pitcher.name, number: t.pitcher.number, outs: 0, ip: '0.0', h: 0, r: 0, bb: 0, k: 0, pitches: 0 },
  });
  return { away: side(teams.away), home: side(teams.home) };
}
/** Adds deltas such as {ab:1, h:1} to a batter's line and refreshes his "1-2" string. */
export function creditBatter(box, side, player, deltas) {
  const line = box[side].batters.find((b) => b.id === player.id);
  for (const k in deltas) line[k] += deltas[k];
  player.today = `${line.h}-${line.ab}`;
}
export function creditPitcher(box, side, deltas) {
  const line = box[side].pitcher;
  for (const k in deltas) line[k] += deltas[k];
  line.ip = `${Math.floor(line.outs / 3)}.${line.outs % 3}`;
}
