import test from 'node:test';
import { measure, within } from './balance.js';

test('veteran: a fair contest for an average player', () => {
  const t = measure('veteran', 'average', 160);
  within(t.away.avg, 0.27, 0.36, 'average'); within(t.away.kRate, 0.08, 0.2, 'strikeouts');
  within(t.away.hrRate, 0.02, 0.06, 'home runs'); within(t.winRate, 0.45, 0.75, 'wins');
});
