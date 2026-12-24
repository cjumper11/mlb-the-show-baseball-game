// Seeded PRNG (mulberry32). The only source of randomness in the simulation.
export function createRng(seed) {
  let s = (Number(seed) || 0) >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // Normal sample, truncated at 3 sigma so no outlier can break the feel.
  const gauss = (sigma = 1) => {
    const n = Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());
    return Math.max(-3, Math.min(3, n)) * sigma;
  };
  const range = (a, b) => a + (b - a) * next();
  const weighted = (entries) => {
    let r = next() * entries.reduce((sum, e) => sum + e[1], 0);
    for (const [v, w] of entries) if ((r -= w) <= 0) return v;
    return entries[entries.length - 1][0];
  };
  return { next, gauss, range, weighted, chance: (p) => next() < p };
}
