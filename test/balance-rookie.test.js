import test from 'node:test';
import { measure, within } from './balance.js';

test('rookie: a newcomer hits from the first game', () => {
  const t = measure('rookie', 'newcomer', 120);
  within(t.away.avg, 0.29, 0.42, 'average'); within(t.away.kRate, 0.05, 0.22, 'strikeouts'); within(t.winRate, 0.6, 0.92, 'wins');
});
