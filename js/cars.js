// Everything about cars: how much room they need, where they stand, and the wide doors of a garage. In meters.
import { outerSides, isOuter } from './outline.js';
const r2 = (x) => Math.round(x * 100) / 100;
export const CAR = [1.8, 4.4]; // one car, seen from above
export const PORT = [0, 3, 5.6, 8.2], BAY = [0, 3.6, 6.2, 8.9], DEEP = 6.1; // width of a carport and of a garage for 0 to 3 cars; how deep a garage is at least
export const cars = (b) => Math.min(3, Math.max(0, Math.round(+(b.car ?? 0) || 0)));
export const garage = (plan) => plan.floors[0].find((r) => r.kind === 'garage') ?? null;
/** The wide doors of a garage: one for one or two cars, two for three. */
export function gates(plan) {
  const g = garage(plan); if (!g) return []; const way = plan.free ? outerSides(g, plan).filter((s) => s.side === 'street').sort((a, b) => b.to - b.from - a.to + a.from)[0] : null; if (plan.free && (!way || way.to - way.from < 3)) return []; const n = cars(plan.brief), x0 = Math.max(g.x + (isOuter(g, plan, 'left') ? .2 : .05), way?.from ?? -9), x1 = Math.min(g.x + g.w - (isOuter(g, plan, 'right') ? .2 : .05), way?.to ?? 1e9), W = x1 - x0, wide = n === 1 ? [2.7] : n === 2 ? [5] : [5, 2.5], ok = wide.reduce((a, b) => a + b, 0) <= W, rest = (W - wide.reduce((a, b) => a + b, 0)) / (wide.length + 1); let x = x0 + rest; if (!ok) return [];
  return wide.map((w, i) => { const d = { key: `gate:${i}`, gate: true, glass: true, floor: 0, v: false, at: way?.at ?? plan.h, pos: r2(x), width: w, into: g.key, from: 'street', side: 'street', sill: 0, top: 2.25 }; x += w + rest; return d; });
}
/** The middle of every parked car. */
export function parked(plan) {
  const n = cars(plan.brief), g = garage(plan); if (g) { const d = gates(plan), y = r2(g.y + g.h - .35 - CAR[1] / 2); return d.flatMap((o) => (o.width > 4 ? [.26, .74] : [.5]).map((k) => ({ x: r2(o.pos + o.width * k), y }))); }
  const c = plan.car; return c ? Array.from({ length: n || 1 }, (_, i) => ({ x: r2(c.x + c.w * (i + .5) / (n || 1)), y: r2(c.y + c.h / 2) })) : [];
}
export const parking = (b) => (!cars(b) ? '' : b.garage ? (cars(b) === 1 ? 'Garage' : `${cars(b)}-car garage`) : cars(b) === 1 ? 'Carport' : `Carport for ${cars(b)}`);
