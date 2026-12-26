// Tries many plots and wishes. Every plan that comes out must pass the inspector.
import { design, STORY } from '../js/plan.js';
import { open } from '../js/openings.js';
import { inspect } from '../js/inspect.js';
const check = (p) => inspect(open(p)); const only = process.argv[2] ? [+process.argv[2]] : [1, 2]; let cases = 0, three = 0, none = [], bad = 0, slow = 0; const soft = {}, fails = {}, shapes = {};
for (const [width, depth] of [[10, 20], [12, 20], [14, 22], [16, 22], [18, 25], [20, 30], [24, 20], [12, 30]]) for (const floors of only) for (const beds of [2, 3, 4]) for (const extra of [{}, { parents: true, car: true }, { office: true, bigKitchen: true, closedKitchen: true, baths: beds > 2 ? 3 : 2 }, { baths: 1 }]) {
  const t = performance.now(), got = design({ width, depth, floors, beds, ...extra }, (p) => { const c = check(p); for (const x of c) if (x.must && !x.ok) fails[x.id] = (fails[x.id] ?? 0) + 1; return c; }), ms = performance.now() - t; slow = Math.max(slow, ms); cases++;
  if (got.plans.length === 3) three++; if (!got.plans.length) none.push(`${width}x${depth} f${floors} b${beds} ${Object.keys(extra)} | needs ${got.smallest?.map((x) => x.toFixed(1))} of ${got.area.w}x${got.area.h}`);
  for (const p of got.plans) { const c = inspect(p); bad += c.some((x) => x.must && !x.ok); shapes[STORY[p.shape]] = (shapes[STORY[p.shape]] ?? 0) + 1; for (const x of c) if (!x.ok) soft[x.id] = (soft[x.id] ?? 0) + 1; }
}
console.log({ cases, three, none: none.length, bad, slowest: Math.round(slow), soft, fails, shapes }); console.log(none.join('\n'));
process.exit(bad ? 1 : 0);
