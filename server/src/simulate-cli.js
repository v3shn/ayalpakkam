// npm run simulate -- --wards 500 --volunteers 20 --seed 1 --csv
// npm run simulate -- --distance 0.5 --skill 0.5 --trust 0
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { DEFAULT_WEIGHTS } from './matching.js';
import { DEFAULTS, simulate } from './simulation.js';

const { values } = parseArgs({
  options: {
    wards: { type: 'string' }, volunteers: { type: 'string' }, requests: { type: 'string' },
    wardKm: { type: 'string' }, seed: { type: 'string' },
    distance: { type: 'string' }, skill: { type: 'string' }, trust: { type: 'string' }, csv: { type: 'boolean' },
  },
});
const { csv, distance, skill, trust, ...rest } = values;
const toNumber = (value, fallback) => (value === undefined ? fallback : Number(value));
const weights = {
  distance: toNumber(distance, DEFAULT_WEIGHTS.distance),
  skill: toNumber(skill, DEFAULT_WEIGHTS.skill),
  trust: toNumber(trust, DEFAULT_WEIGHTS.trust),
};
const options = Object.fromEntries(Object.entries(rest).map(([key, value]) => [key, Number(value)]));
const weightSum = weights.distance + weights.skill + weights.trust;
if (Object.values(options).some((n) => !Number.isFinite(n) || n <= 0) || Object.values(weights).some((n) => !(n >= 0)) || !(weightSum > 0)) {
  console.error('Counts must be above 0. Weights must be 0 or more, and not all 0.');
  process.exit(1);
}
const { settings, results, versus } = simulate({ ...DEFAULTS, ...options, weights });

console.log(`${settings.wards} wards, ${settings.volunteers} volunteers, ${settings.requests} requests a day, seed ${settings.seed}\n`);
console.table(
  Object.fromEntries(results.map((r) => [r.method, {
    'Median response (min)': `${r.median.mean.toFixed(1)} ± ${r.median.margin.toFixed(1)}`,
    'Slowest 10% (min)': `${r.slow.mean.toFixed(1)} ± ${r.slow.margin.toFixed(1)}`,
    'Within 30 min': `${(r.onTime.mean * 100).toFixed(1)}%`,
    'People asked': r.offers.mean.toFixed(2),
  }])),
);
for (const [method, difference] of Object.entries(versus)) {
  for (const [key, label] of [['median', 'median'], ['slow', 'slowest 10%']]) {
    const { mean, margin } = difference[key];
    console.log(`weighted minus ${method}, ${label}: ${mean.toFixed(2)} min (95% interval ${(mean - margin).toFixed(2)} to ${(mean + margin).toFixed(2)})`);
  }
}
if (csv) {
  const file = `simulation-${settings.seed}.csv`;
  const rows = results.map((r) => [r.method, ...['median', 'slow', 'onTime', 'offers'].flatMap((k) => [r[k].mean, r[k].margin])].join(','));
  writeFileSync(file, `method,median,median_margin,slow,slow_margin,on_time,on_time_margin,offers,offers_margin\n${rows.join('\n')}\n`);
  console.log(`\nSaved ${file}`);
}
