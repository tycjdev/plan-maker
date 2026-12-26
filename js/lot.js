// The piece of land. Usually a rectangle, but any shape with straight sides works. The street is always along the bottom.
// Points go around the lot in meters: x along the street, y from the garden (0) down to the street.
const r2 = (x) => Math.round(x * 100) / 100;
export const LOTS = { rect: 'Rectangle', back: 'Narrow at the back', front: 'Narrow at the street', slant: 'Slanted side', corner: 'Cut corner', ell: 'L-shaped' };
/** The corners of a ready-made shape. `far` is the width at the back, `cut` the size of the missing corner. */
export function shapeLot(kind, w, d, { far = null, cut = null } = {}) {
  const k = far ?? r2(w * .65), a = (w - k) / 2, c = cut ?? r2(Math.min(w, d) * .28), n = cut ?? r2(w * .4);
  return { back: [[a, 0], [w - a, 0], [w, d], [0, d]], front: [[0, 0], [w, 0], [w - a, d], [a, d]], slant: [[0, 0], [k, 0], [w, d], [0, d]], corner: [[0, 0], [w, 0], [w, r2(d - c)], [r2(w - c), d], [0, d]], ell: [[0, 0], [r2(w - n), 0], [r2(w - n), r2(d * .4)], [w, r2(d * .4)], [w, d], [0, d]] }[kind]?.map((p) => p.map(r2)) ?? null;
}
export const corners = (b) => b.lot ?? [[0, 0], [b.width, 0], [b.width, b.depth], [0, b.depth]];
export const lotArea = (p) => Math.abs(p.reduce((t, a, i) => { const b = p[(i + 1) % p.length]; return t + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
/** Moves the lot to start at 0, 0 and says what is wrong with it, if anything. */
export function tidy(points) {
  if (!Array.isArray(points) || points.length < 3 || points.length > 12 || points.some((p) => !Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite))) return { why: 'A lot needs 3 to 12 corners.' };
  const x0 = Math.min(...points.map((p) => p[0])), y0 = Math.min(...points.map((p) => p[1])); let p = points.map(([x, y]) => [r2(x - x0), r2(y - y0)]); const n = p.length;
  for (let i = 0; i < n; i++) { if (Math.hypot(p[i][0] - p[(i + 1) % n][0], p[i][1] - p[(i + 1) % n][1]) < .5) return { why: 'Two corners are too close together.' }; for (let j = i + 2; j < n; j++) if ((i || j < n - 1) && cross(p[i], p[(i + 1) % n], p[j]) * cross(p[i], p[(i + 1) % n], p[(j + 1) % n]) <= 0 && cross(p[j], p[(j + 1) % n], p[i]) * cross(p[j], p[(j + 1) % n], p[(i + 1) % n]) <= 0) return { why: 'The sides of the lot cross each other.' }; }
  if (p.reduce((t, a, i) => { const b = p[(i + 1) % n]; return t + a[0] * b[1] - b[0] * a[1]; }, 0) < 0) p = p.reverse();
  const w = r2(Math.max(...p.map((q) => q[0]))), d = r2(Math.max(...p.map((q) => q[1]))); if (w < 8 || d < 8) return { why: 'The lot must be at least 8 m wide and 8 m deep.' }; if (w > 50 || d > 50) return { why: 'The lot can be at most 50 m wide and 50 m deep.' };
  const box = p.length === 4 && p.every(([x, y]) => (x < .01 || x > w - .01) && (y < .01 || y > d - .01)); if (!box && !p.some((q, i) => q[1] > d - .01 && p[(i + 1) % n][1] > d - 1.5)) return { why: 'One side of the lot must run along the street.' }; return { lot: box ? null : p, width: w, depth: d };
}
export const inside = (p, x, y) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
/** Every side: where it runs, what lies behind it, and how much free space it needs. */
export function edges(b) {
  const p = corners(b), s = b.setback, d = b.depth; return p.map((a, i) => { const q = p[(i + 1) % p.length], L = Math.hypot(q[0] - a[0], q[1] - a[1]), nx = (q[1] - a[1]) / L, ny = -(q[0] - a[0]) / L, kind = ny > .72 && Math.max(a[1], q[1]) > d - .05 ? 'street' : ny < -.72 ? 'back' : 'side'; return { a, b: q, L, nx, ny, kind, keep: { street: s.front, back: s.back, side: s.side }[kind] }; });
}
/** The stretch of the lot that lies on the street. */
export const frontage = (b) => { const s = edges(b).filter((e) => e.kind === 'street').sort((p, q) => q.L - p.L)[0]; return s ? [Math.min(s.a[0], s.b[0]), Math.max(s.a[0], s.b[0])] : [0, b.width]; };
/** The lot around a finished plan, measured from the corner of the house. */
export const around = (plan) => corners(plan.brief).map(([x, y]) => [r2(x - plan.x), r2(y - plan.y)]);
/** From a point beside the house to the street, going around a slanted side when the street is narrower. */
export const toStreet = (plan, x, y) => { const out = r2(plan.plot.h - plan.y); if (!plan.plot.pts) return [[x, y], [x, out]]; const [a, b] = frontage(plan.brief).map((v) => v - plan.x), s = r2(Math.min(Math.max(x, a + .8), b - .8)), m = r2(plan.h + 1); return Math.abs(s - x) < .02 ? [[x, y], [x, out]] : [[x, y], [x, m], [s, m], [s, out]]; };
const segRect = (a, b, x, y, w, h) => { // how far a side stays from a rectangle; 0 when they touch
  let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1]; let hit = true; for (const [p, q] of [[-dx, a[0] - x], [dx, x + w - a[0]], [-dy, a[1] - y], [dy, y + h - a[1]]]) { if (Math.abs(p) < 1e-12) { if (q < 0) hit = false; } else { const r = q / p; if (p < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r); } } if (hit && t0 <= t1) return 0;
  const L = dx * dx + dy * dy, out = [a, b].map(([px, py]) => Math.hypot(Math.max(x - px, 0, px - x - w), Math.max(y - py, 0, py - y - h))); for (const [px, py] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) { const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / L)); out.push(Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy)); } return Math.min(...out);
};
/** May a rectangle stand here? `ease` is how much closer to the street it may come (the carport does). */
export const clear = (b, x, y, w, h, ease = 0) => inside(corners(b), x + w / 2, y + h / 2) && edges(b).every((e) => segRect(e.a, e.b, x, y, w, h) >= (ease === true ? 0 : e.keep - (e.kind === 'street' ? ease : 0)) - .011);
/** The line the house may not cross: every side moved inward by its free space. */
export function buildLine(b) {
  let E = edges(b).map((e) => ({ ...e, px: e.a[0] - e.nx * e.keep, py: e.a[1] - e.ny * e.keep }));
  for (;;) { const n = E.length; if (n < 3) return []; const at = E.map((e, i) => { const f = E[(i + 1) % n], c = e.nx * f.ny - e.ny * f.nx; if (Math.abs(c) < .01) return [f.px, f.py]; const p = e.px * e.nx + e.py * e.ny, q = f.px * f.nx + f.py * f.ny; return [(p * f.ny - q * e.ny) / c, (q * e.nx - p * f.nx) / c]; }), bad = E.findIndex((e, i) => { const p = at[(i + n - 1) % n], q = at[i]; return (q[0] - p[0]) * -e.ny + (q[1] - p[1]) * e.nx < -1e-6; }); if (bad < 0) return at.map((p) => p.map(r2)); E = E.filter((_, i) => i !== bad); }
}
/** Can a car drive straight from the street to here? */
export function drive(b, x, y, w) { const way = edges(b).filter((e) => e.kind === 'street'), P = corners(b), lo = Math.min(...way.map((e) => Math.min(e.a[0], e.b[0]))), hi = Math.max(...way.map((e) => Math.max(e.a[0], e.b[0]))); if (!way.length || x < lo - .01 || x + w > hi + .01) return false; for (let v = y + .1; v < b.depth - .15; v += .25) for (const u of [x + .02, x + w / 2, x + w - .02]) if (!inside(P, u, v) && way.every((e) => v < Math.min(e.a[1], e.b[1]) - .01)) return false; return true; }
/** Finds a place for a house of a given size. Tries a fine grid once, then every size is a quick look-up. */
export function places(b) {
  const g = .25, nx = Math.ceil(b.width / g), ny = Math.ceil(b.depth / g), E = edges(b), P = corners(b), table = (need) => { const s = new Int32Array((nx + 1) * (ny + 1)); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = i * g, y = j * g, ok = inside(P, x + g / 2, y + g / 2) && E.every((e) => segRect(e.a, e.b, x, y, g, g) >= need(e) - 1e-6); s[(j + 1) * (nx + 1) + i + 1] = ok + s[j * (nx + 1) + i + 1] + s[(j + 1) * (nx + 1) + i] - s[j * (nx + 1) + i]; } return s; };
  const house = table((e) => e.keep), car = table((e) => e.keep - (e.kind === 'street' ? 1.5 : 0)), drive = table(() => 0), full = (s, i, j, w, h) => i >= 0 && j >= 0 && i + w <= nx && j + h <= ny && s[(j + h) * (nx + 1) + i + w] - s[j * (nx + 1) + i + w] - s[(j + h) * (nx + 1) + i] + s[j * (nx + 1) + i] === w * h, cells = (m) => Math.ceil(m / g - 1e-6), memo = new Map(), way = E.filter((e) => e.kind === 'street');
  const road = (i, j, n) => { const x = i * g; if (!way.some((e) => x >= Math.min(e.a[0], e.b[0]) - .01 && x + n * g <= Math.max(e.a[0], e.b[0]) + .01)) return false; const bottom = Math.min(...way.filter((e) => x < Math.max(e.a[0], e.b[0]) && x + n * g > Math.min(e.a[0], e.b[0])).map((e) => Math.min(e.a[1], e.b[1]))), h = Math.floor(bottom / g + 1e-6) - j; return h <= 0 || full(drive, i, j, n, h); };
  return { area: full(house, 0, 0, nx, ny) ? nx * ny * g * g : house.at(-1) * g * g, find(w, h, spot, port = 3) {
    const c = cells(port || 3);
    const W = cells(w), H = cells(h), key = `${W},${H},${spot},${c}`; if (memo.has(key)) return memo.get(key); const rows = [];
    for (let j = 0; j + H <= ny; j++) { let best = null, from = -1; for (let i = 0; i <= nx; i++) { const ok = i + W <= nx && full(house, i, j, W, H) && (spot === 'none' || (spot === 'front' ? full(car, i, j + Math.round(H), c, 22) && road(i, j + H + 22, c) : spot === 'left' ? full(house, i - c, j + H - 22, c, 22) && road(i - c, j + H, c) : full(house, i + W, j + H - 22, c, 22) && road(i + W, j + H, c))); if (ok && from < 0) from = i; if (!ok && from >= 0) { if (!best || i - from > best[1] - best[0]) best = [from, i]; from = -1; } } if (best) rows.push([j, (best[0] + best[1] - 1) / 2]); }
    let out = null; if (rows.length) { const lo = rows[0][0], want = lo + (rows.at(-1)[0] - lo) * .75, [j, i] = rows.sort((a, b) => Math.abs(a[0] - want) - Math.abs(b[0] - want))[0]; out = { x: r2(Math.floor(i) * g + (W * g - w) / 2), y: r2(j * g + (spot === 'none' ? 0 : H * g - h)) }; if (spot === 'left') out.x = r2(Math.floor(i) * g); if (spot === 'right') out.x = r2(Math.floor(i) * g + W * g - w); if (spot === 'front') out.x = r2(Math.floor(i) * g); } memo.set(key, out); return out; } };
}
