// The outside of a house of any shape made of rectangles: its outer walls, its corners, and the pieces of roof it needs.
// A house that fills its rectangle (plan.free is not set) always has the same four walls, left, right, garden and street.
const r2 = (x) => Math.round(x * 100) / 100, E = .02;
export const LOW = { left: true, garden: true }; // walls whose room lies on the side of the larger numbers
export const low = (o) => !!LOW[o.side];
/** Is there floor here? */
export const covers = (plan, f, x, y) => (plan.free ? !!plan.floors[f]?.some((r) => x > r.x - 1e-4 && x < r.x + r.w + 1e-4 && y > r.y - 1e-4 && y < r.y + r.h + 1e-4) : f < plan.floors.length && x > 0 && y > 0 && x < plan.w && y < plan.h);
const SIDES = (r) => [['left', true, r.x, r.y, r.y + r.h], ['right', true, r.x + r.w, r.y, r.y + r.h], ['garden', false, r.y, r.x, r.x + r.w], ['street', false, r.y + r.h, r.x, r.x + r.w]];
/** The parts of a room's edge with no other room behind them. Never thinner than 5 cm. */
export function outerSides(r, plan) {
  const out = []; if (!plan.free) { for (const [side, v, at, from, to] of SIDES(r)) if (side === 'left' ? r.x < E : side === 'right' ? r.x + r.w > plan.w - E : side === 'garden' ? r.y < E : r.y + r.h > plan.h - E) out.push({ side, v, at: LOW[side] ? 0 : v ? plan.w : plan.h, from, to }); return out; }
  for (const [side, v, at, from, to] of SIDES(r)) {
    let parts = [[from, to]]; for (const q of plan.floors[r.floor]) { if (q === r || q.key === r.key) continue; const near = v ? (side === 'left' ? q.x + q.w : q.x) : side === 'garden' ? q.y + q.h : q.y; if (Math.abs(near - at) > E) continue; const a = v ? q.y : q.x, b = v ? q.y + q.h : q.x + q.w; parts = parts.flatMap(([p, s]) => [[p, Math.min(s, a)], [Math.max(p, b), s]].filter(([m, n]) => n - m > .045)); }
    for (const [p, s] of parts) out.push({ side, v, at: r2(at), from: r2(p), to: r2(s) });
  }
  return out;
}
/** Every outer wall of a floor. c0 and c1 are true where the wall ends in an inner corner of the outline. */
export function outline(plan, f) {
  if (!plan.free) return [[true, 0, plan.h, 'left'], [true, plan.w, plan.h, 'right'], [false, 0, plan.w, 'garden'], [false, plan.h, plan.w, 'street']].map(([v, at, to, side]) => ({ v, at, from: 0, to, side, c0: false, c1: false }));
  const all = plan.floors[f].flatMap((r) => outerSides(r, plan)).sort((a, b) => a.side.localeCompare(b.side) || a.at - b.at || a.from - b.from), out = [];
  for (const s of all) { const p = out.at(-1); if (p && p.side === s.side && Math.abs(p.at - s.at) < E && s.from - p.to < .03) p.to = Math.max(p.to, s.to); else out.push({ ...s }); }
  for (const s of out) { const n = low(s) ? -.03 : .03, at = (t) => (s.v ? covers(plan, f, s.at + n, t) : covers(plan, f, t, s.at + n)); s.c0 = at(s.from - .03); s.c1 = at(s.to + .03); }
  const order = { left: 0, right: 1, garden: 2, street: 3 }; return out.sort((a, b) => order[a.side] - order[b.side] || a.at - b.at || a.from - b.from);
}
/** Does an inside wall end on an outer wall here? */
export const onOutline = (walls, v, at, t) => walls.some((s) => s.v !== v && Math.abs(s.at - t) < E && at > s.from - E && at < s.to + E);
/** How much wall must stay on both sides of an opening: more at a corner of the house, little where only an inside wall ends. */
export const margins = (s, walls) => { const w = walls.find((o) => o.side === s.side && Math.abs(o.at - s.at) < E && s.from > o.from - E && s.to < o.to + E); return [!w || Math.abs(w.from - s.from) < E ? .25 : .08, !w || Math.abs(w.to - s.to) < E ? .25 : .08]; };
/** Where an inside wall starts and stops: it meets the inner face of an outer wall, and closes the corner with another inside wall. */
export const trimWall = (n, walls, close = .05) => [onOutline(walls, n.v, n.at, n.from) ? n.from + .2 : n.from - close, onOutline(walls, n.v, n.at, n.to) ? n.to - .2 : n.to + close];
/** How far a floor stays inside the edge of a room, so it never shows through an outer wall. */
export function inset(r, plan, wall = .13) { const S = outerSides(r, plan), k = (side, L) => { const n = S.filter((s) => s.side === side).reduce((t, s) => t + s.to - s.from, 0); return n > L - .05 ? wall : n ? .01 : 0; }; return [r.x + k('left', r.h), r.y + k('garden', r.w), r.x + r.w - k('right', r.h), r.y + r.h - k('street', r.w)]; }
/** Is this whole side of the room, or most of it, an outer wall? */
export const isOuter = (r, plan, side) => { if (!plan.free) return outerSides(r, plan).some((s) => s.side === side); const L = side === 'left' || side === 'right' ? r.h : r.w; return outerSides(r, plan).filter((s) => s.side === side).reduce((t, s) => t + s.to - s.from, 0) > L * .02; };
/** The largest rectangles that together make up an area. */
function rectangles(xs, ys, full) {
  const nx = xs.length - 1, ny = ys.length - 1, s = Array.from({ length: ny + 1 }, () => new Int32Array(nx + 1)), out = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) s[j + 1][i + 1] = s[j][i + 1] + s[j + 1][i] - s[j][i] + (full((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2) ? 1 : 0);
  const ok = (a, b, c, d) => a >= 0 && b >= 0 && c <= nx && d <= ny && s[d][c] - s[b][c] - s[d][a] + s[b][a] === (c - a) * (d - b);
  for (let a = 0; a < nx; a++) for (let c = a + 1; c <= nx; c++) for (let b = 0; b < ny; b++) for (let d = b + 1; d <= ny; d++) if (ok(a, b, c, d) && !ok(a - 1, b, c, d) && !ok(a, b - 1, c, d) && !ok(a, b, c + 1, d) && !ok(a, b, c, d + 1)) out.push({ x: xs[a], y: ys[b], w: r2(xs[c] - xs[a]), h: r2(ys[d] - ys[b]) });
  return out.sort((p, q) => q.w * q.h - p.w * p.h);
}
const cutsOf = (plan, k, s) => [...new Set(plan.floors.flat().flatMap((r) => [r2(r[k]), r2(r[k] + r[s])]))].sort((a, b) => a - b).filter((x, i, a) => !i || x - a[i - 1] > .03);
/** The roofs: one over the top floor, and a flat one wherever a lower floor has nothing above it. */
export function roofs(plan) {
  const N = plan.floors.length; if (!plan.free) return [{ f: N - 1, top: true, rects: [{ x: 0, y: 0, w: plan.w, h: plan.h }] }];
  const xs = cutsOf(plan, 'x', 'w'), ys = cutsOf(plan, 'y', 'h'), out = []; for (let f = 0; f < N; f++) { const rects = rectangles(xs, ys, (x, y) => covers(plan, f, x, y) && !covers(plan, f + 1, x, y)).filter((r) => r.w > .25 && r.h > .25); if (rects.length) out.push({ f, top: f === N - 1, rects }); } return out;
}
/** The strip just outside one side of an area, cut where other areas cover it: [from, to, covered], measured along the side. */
export function strip(q, side, depth, others, end = 0) {
  const v = side === 'left' || side === 'right', o = v ? q.y : q.x, L = v ? q.h : q.w, b0 = side === 'left' ? q.x - depth : side === 'right' ? q.x + q.w : side === 'garden' ? q.y - depth : q.y + q.h, b1 = b0 + depth;
  const on = others.filter((t) => t !== q && (v ? t.x < b1 - .02 && t.x + t.w > b0 + .02 : t.y < b1 - .02 && t.y + t.h > b0 + .02)).map((t) => (v ? [t.y - o, t.y + t.h - o] : [t.x - o, t.x + t.w - o])), at = [...new Set([-end, L + end, ...on.flat().filter((a) => a > -end && a < L + end)])].sort((a, b) => a - b), out = [];
  for (let i = 0; i + 1 < at.length; i++) { const m = (at[i] + at[i + 1]) / 2, c = on.some((t) => m > t[0] && m < t[1]); if (at[i + 1] - at[i] < .005) continue; const p = out.at(-1); if (p && p[2] === c) p[1] = at[i + 1]; else out.push([at[i], at[i + 1], c]); } return out;
}
export const EAVE = .15; // where a roof that meets another part of the house starts, so it never hangs into a room
/** Floor area of one level, and the length of its outer walls. */
export const areaOf = (plan, f) => plan.floors[f].reduce((t, r) => t + r.w * r.h, 0), around = (plan, f) => outline(plan, f).reduce((t, s) => t + s.to - s.from, 0);
