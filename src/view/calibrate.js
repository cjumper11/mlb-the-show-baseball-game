// Every screen, mouse and habit adds a steady delay that the game would otherwise read as "late".
// Keep the player's recent swing errors and quietly move the ideal moment most of the way towards them. Scatter is untouched, so bad timing still costs.
export const KEEP = 12, NEEDED = 5, SHARE = 0.7, LIMIT = 0.045, SANE = 0.13;

/** errors: seconds from the uncorrected ideal press, + = late. Returns the correction to add to each swing error. */
export function timingShift(errors) {
  if (errors.length < NEEDED) return 0;
  const s = [...errors].sort((a, b) => a - b), m = s.length >> 1;
  const median = s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  return Math.max(-LIMIT, Math.min(LIMIT, -median * SHARE)) || 0;
}

/** Remembers errors per device kind ('mouse' or 'touch'), because they differ. */
export function createCalibration(storage) {
  const load = (k) => { try { const v = JSON.parse(storage.get('timing.' + k, '[]')); return Array.isArray(v) ? v.filter(Number.isFinite).slice(-KEEP) : []; } catch { return []; } };
  const seen = { mouse: load('mouse'), touch: load('touch') };
  return {
    shift: (kind) => timingShift(seen[kind]),
    /** err as scored, including the shift that was applied to it */
    add(kind, err, applied) {
      const raw = err - applied;
      if (Math.abs(raw) > SANE) return; // a guess or a slip, not a habit
      seen[kind].push(+raw.toFixed(4)); if (seen[kind].length > KEEP) seen[kind].shift();
      storage.set('timing.' + kind, JSON.stringify(seen[kind]));
    },
  };
}
