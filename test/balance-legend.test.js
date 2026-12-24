import test from 'node:test';
import { measure, within } from './balance.js';

test('legend: hard for an average player, beatable for a skilled one', () => {
  const a = measure('legend', 'average', 80), s = measure('legend', 'skilled', 80);
  within(a.away.avg, 0.2, 0.31, 'average'); within(a.winRate, 0.2, 0.58, 'wins'); within(s.winRate, 0.55, 0.85, 'skilled wins');
});
