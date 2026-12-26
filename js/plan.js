// Makes floor plans. A plan is a set of rectangles that fill the house exactly, so nothing overlaps and no gap is left.
// Everything is in meters. x runs along the street, y runs from the garden (0) down to the street.
import { places, drive } from './lot.js';
import { cars, PORT, BAY, DEEP } from './cars.js';
export const NEED = { // smallest area, smallest side, what we aim for, needs a window
  living: [13, 3.2, 21, true], dining: [6, 2.3, 9, false], kitchen: [6.5, 2.2, 10, true], master: [11, 3, 14.5, true], bed: [8.6, 2.7, 11, true], parents: [10, 2.9, 13, true], office: [6, 2.2, 8, true],
  bath: [3, 1.5, 4.4, false], ensuite: [3, 1.5, 4.4, false], laundry: [2.4, 1.3, 3.6, false], store: [1.6, 1, 3, false], family: [7, 2.6, 11, true], hall: [0, 1, 0, false], stair: [6, 1.95, 7, false], garage: [19, 3.4, 0, false] };
export const NAMES = { living: 'Living room', dining: 'Dining', kitchen: 'Kitchen', master: 'Main bedroom', bed: 'Bedroom', parents: 'Parents', office: 'Office', bath: 'Bathroom', ensuite: 'Private bath', laundry: 'Laundry', store: 'Storage', family: 'Family room', hall: 'Hall', stair: 'Stairs', carport: 'Carport', garage: 'Garage' };
const MORE = { family: ['Play room', 'Gym', 'Library', 'Game room', 'TV room', 'Sunroom'], office: ['Study', 'Hobby room', 'Work room', 'Reading room', 'Music room', 'Craft room'] };
export const SLEEP = new Set(['master', 'bed', 'parents']), OPEN = new Set(['living', 'dining', 'kitchen', 'hall', 'family']);
export const HALL = 1.15, STAIR = 2.2, E = 1e-6;
export const BRIEF = { width: 16, depth: 22, floors: 1, beds: 3, baths: 2, parents: false, office: false, bigKitchen: false, closedKitchen: false, car: 0, garage: false, size: 1, lot: null, setback: { front: 3, back: 2, side: 1.5 } };

export function random(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const shuffle = (a, R) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** How much deeper rooms may get. Sizes from .88 to 1.2 keep the first rules, so older saved houses open the same. */
export const SIZES = { smaller: .76, normal: 1, larger: 1.42 };
const deep = (z) => (z > 1.2 ? Math.sqrt(z) : z < .85 ? .94 : 1);
const between = (R, a, b) => a + (b - a) * R();

/** Gives every room in a row its width, so the row is exactly as long as asked. Null when that cannot be done well. */
function fit(row, depth, total, size) {
  if (!row.length) return total < E ? [] : null;
  let bad = false;
  const w = row.map((s) => {
    if (s.kind === 'stair') return [STAIR, STAIR, STAIR];
    if (s.pair) return [1.6, 2, 2.7];
    const [area, side, aim] = NEED[s.kind]; if (depth < side - E) bad = true; const wet = ['bath', 'laundry', 'store'].includes(s.kind);
    const lo = Math.max(side, area / depth), goal = Math.max(lo, wet ? (s.kind === 'bath' ? 1.75 : 1.5) * (size > 1.2 ? 1.15 : 1) : aim * size / depth);
    return [lo, goal, wet ? Math.max(2.5, lo) : Math.min(goal * 1.4, depth * 1.7)];
  });
  if (bad) return null;
  const sum = (k) => w.reduce((t, x) => t + x[k], 0), lo = sum(0), aim = sum(1), hi = sum(2);
  if (total < lo - E || total > hi + E) return null;
  return w.map(([a, b, c]) => (total < aim ? a + (b - a) * (aim - lo < E ? 0 : (total - lo) / (aim - lo)) : b + (c - b) * (hi - aim < E ? 0 : (total - aim) / (hi - aim))));
}
/** Puts a row of rooms down. `side` is where the outer wall is: 'near' (v = v0) or 'far'. */
function lay(out, row, widths, u0, v0, depth, side) {
  let u = u0;
  row.forEach((s, i) => {
    const w = widths[i];
    if (s.pair) { // the part by the hall is for everybody, the part by the window belongs to the bedroom beside it
      const inner = Math.max(1.6, depth * .5), outer = depth - inner;
      const near = side === 'near';
      out.push({ kind: s.pair, u, v: near ? v0 + outer : v0, w, h: inner }, { kind: 'ensuite', u, v: near ? v0 : v0 + inner, w, h: outer, of: s.of });
    } else out.push({ kind: s.kind, u, v: v0, w, h: depth, id: s.id });
    u += w;
  });
}
/** Living, dining and kitchen in one open space. */
function shared(out, u, v, w, h, b, R) { const size = b.size;
  const long = w >= h ? 'u' : 'v', len = Math.max(w, h), wide = Math.min(w, h), k = b.bigKitchen ? 1.45 : 1, flip = R() < .5;
  const put = (kind, a, l, c, m) => out.push(long === 'u' ? { kind, u: u + a, v: v + c, w: l, h: m } : { kind, u: u + c, v: v + a, w: m, h: l });
  if (b.g?.living) { if (long === 'u') return b.fail = true; } else if (wide >= 5 && R() < .75) { // the living room on one part, kitchen and dining side by side on the other
    const rest = Math.max(2.5, Math.min(len * .5, (10 * k + 9) * (size > 1.2 || size < .85 ? size : 1) / wide)), kit = wide * (b.bigKitchen ? .58 : .5), turn = R() < .5;
    const a = flip ? 0 : rest, z = flip ? len - rest : 0;
    put('living', a, len - rest, 0, wide); put('kitchen', z, rest, turn ? 0 : wide - kit, kit); put('dining', z, rest, turn ? kit : 0, wide - kit);
    return;
  }
  const parts = [...(b.g?.living ? [] : [['living', .46]]), ['dining', .23], ['kitchen', .31 * k]], t = parts.reduce((x, p) => x + p[1], 0); if (flip) parts.reverse();
  let a = 0; for (const [kind, share] of parts) { const l = len * share / t; put(kind, a, l, 0, wide); a += l; }
}

/** How much floor the shared rooms get. The living room is left out when it stands beside the garage. */
const social = (b) => ((b.g?.living ? 0 : NEED.living[2]) + NEED.dining[2] + NEED.kitchen[2] * (b.bigKitchen ? 1.4 : 1)) * b.size;
/** The end of the house with the garage. Turned, the garage has the living room or a small room beside it; otherwise behind it. */
function wing(b, R, D, u, out) {
  const g = b.g, deep = g.turn ? DEEP : BAY[g.n], width = g.turn ? BAY[g.n] : DEEP, rest = D - width; if (rest < 0) return null;
  const put = (kind, v, h) => out.push({ kind, u, v: g.fv ? v : D - v - h, w: deep, h, id: kind }); // the garage lies at v = 0 when the house is mirrored later
  if (g.living) { if (rest < 3.3 || rest > 6) return null; put('garage', 0, width); put('living', width, rest); return deep; }
  if (rest < 1.3) { put('garage', 0, D); return deep; } const side = Math.min(rest, deep); if (side < 1.5 || Math.max(rest, deep) / side > 3) return null;
  put('garage', 0, width); put(rest * deep < 9 || side < 2.3 ? 'store' : 'office', width, rest); return deep;
}
const flank = (b, R, out, L, D) => { // puts the garage at one end of a finished floor and moves the rest over
  const g = b.g; if (!g) return { L, D, floors: [out] }; const own = [], t = wing(b, R, D, g.far ? L : 0, own); if (!t) return null; if (!g.far) for (const r of out) r.u += t; return { L: L + t, D, floors: [[...out, ...own]] };
};

/** The rooms that need a door on the hall, as slots of a row. */
function slots(b, floor) {
  const out = [], two = b.floors > 1, up = floor > 0; let baths = b.baths;
  if (!two) {
    out.push({ kind: 'master', id: 'm' }); for (let i = 1; i < b.beds; i++) out.push({ kind: i === 1 && b.parents ? 'parents' : 'bed', id: `b${i}` });
    if (b.office) out.push({ kind: 'office' });
    if (baths >= 2) { out.push({ pair: 'bath', of: 'm' }); baths -= 2; out.push({ kind: 'laundry' }); } else { out.push({ kind: 'bath' }, { kind: 'laundry' }); baths--; }
    while (baths-- > 0) out.push({ kind: 'bath' });
  } else if (up && b.floors > 2) { // bedrooms spread over the upper floors, the main one at the top
    const ups = b.floors - 1, n = b.beds - (b.parents ? 1 : 0), here = Array.from({ length: n }, (_, i) => ups - (i % ups)).filter((f) => f === floor).length, top = floor === ups, own = top && baths >= ups + 2; for (let i = 0; i < here; i++) out.push(top && !i ? { kind: 'master', id: 'm' } : { kind: 'bed', id: `b${floor}${i}` });
    if (own) out.push({ pair: 'bath', of: 'm' }); else out.push({ kind: 'bath' }); const more = baths - ups - 1 - (baths >= ups + 2 ? 1 : 0); for (let i = 0; i < more; i++) if (1 + i % ups === floor) out.push({ kind: 'bath' });
  } else if (up) {
    const n = b.beds - (b.parents ? 1 : 0); out.push({ kind: 'master', id: 'm' }); for (let i = 1; i < n; i++) out.push({ kind: 'bed', id: `b${i}` });
    baths -= 1; if (baths >= 2) { out.push({ pair: 'bath', of: 'm' }); baths -= 2; } else { out.push({ kind: 'bath' }); baths -= 1; }
    while (baths-- > 0) out.push({ kind: 'bath' });
  } else {
    if (b.parents) out.push({ kind: 'parents', id: 'p' }); if (b.office) out.push({ kind: 'office' });
    out.push({ kind: 'bath' }, { kind: 'laundry' });
  }
  return out;
}
const guess = (s, d, size) => (s.kind === 'stair' ? STAIR : s.pair ? 2 : ['bath', 'laundry', 'store'].includes(s.kind) ? 1.7 : NEED[s.kind][2] * size / d);
/** Splits rooms over the two sides of a hall so both sides come out about as long. The private bath stays beside its bedroom. */
function sides(list, R, d1, d2, size, first = [[], []]) {
  const pair = list.find((s) => s.pair), units = [];
  for (const s of shuffle(list.filter((x) => !x.pair), R)) units.push(pair && s.id === pair.of ? (R() < .5 ? [s, pair] : [pair, s]) : [s]);
  const rows = [first[0].slice(), first[1].slice()], len = [0, 1].map((k) => rows[k].reduce((t, s) => t + guess(s, [d1, d2][k], size), 0));
  for (const u of units.sort((a, b) => b.length - a.length)) {
    const k = len[0] + R() * 1.6 < len[1] + R() * 1.6 ? 0 : 1; rows[k].push(u); len[k] += u.reduce((t, s) => t + guess(s, [d1, d2][k], size), 0);
  }
  return [rows.map((r) => shuffle(r, R).flat()), len];
}

const SHAPES = {
  // living at one end, bedrooms along a hall at the other
  end(b, R) {
    const z = b.size, q = deep(z), low = z > 1.2 ? 3.1 : 2.7, d1 = between(R, low, 4.3 * q), d2 = between(R, low, 4.3 * q), D = d1 + HALL + d2, [rows, len] = sides(slots(b, 0), R, d1, d2, z);
    const P = social(b) * between(R, .85, 1.15) / D, T = (len[0] + len[1]) / 2;
    const a = fit(rows[0], d1, T, z), c = fit(rows[1], d2, T, z); if (!a || !c || P < (b.g?.living ? 2.3 : 3.2)) return null;
    const out = []; shared(out, 0, 0, P, D, b, R); lay(out, rows[0], a, P, 0, d1, 'near'); lay(out, rows[1], c, P, d1 + HALL, d2, 'far'); out.push({ kind: 'hall', u: P, v: d1, w: T, h: HALL });
    return flank(b, R, out, P + T, D);
  },
  // main bedroom on one side, the others on the opposite side, living in the middle
  middle(b, R) {
    const z = b.size, all = slots(b, 0), pair = all.find((s) => s.pair), rest = all.filter((s) => s.id !== 'm' && !s.pair && s.kind !== 'laundry'); if (b.beds < 2) return null;
    const q = deep(z), d1 = between(R, 2.7, 4.1 * q), d2 = between(R, 2.7, 4.1 * q), D = d1 + HALL + d2; if (pair) rest.push({ kind: 'bath' });
    const w = between(R, 3.3, 4.6 * q), m = Math.max(3, NEED.master[2] * z / w), low = D - m; if (low < 1.6 || low > 3.6) return null;
    const left = []; left.push({ kind: 'master', u: 0, v: 0, w, h: m, id: 'm' });
    if (pair) { const e = Math.max(1.6, Math.min(w - 1.4, 4.6 / low)); left.push({ kind: 'ensuite', u: 0, v: m, w: e, h: low, of: 'm' }, { kind: 'laundry', u: e, v: m, w: w - e, h: low }); } else left.push({ kind: 'laundry', u: 0, v: m, w, h: low });
    const [rows, len] = sides(rest, R, d1, d2, z), T = (len[0] + len[1]) / 2, a = fit(rows[0], d1, T, z), c = fit(rows[1], d2, T, z); if (!a || !c) return null;
    const P = social(b) * between(R, .85, 1.15) / D; if (P < 3.4) return null;
    const out = left; shared(out, w, 0, P, D, b, R); lay(out, rows[0], a, w + P, 0, d1, 'near'); lay(out, rows[1], c, w + P, d1 + HALL, d2, 'far'); out.push({ kind: 'hall', u: w + P, v: d1, w: T, h: HALL });
    return flank(b, R, out, w + P + T, D);
  },
  // living along one long side, bedrooms along the other
  along(b, R) {
    const z = b.size, d1 = between(R, 2.7, 4.2 * deep(z)), d2 = between(R, 2.7, 4 * deep(z)), D = d1 + HALL + d2, list = slots(b, 0), pair = list.find((s) => s.pair), sleep = shuffle(list.filter((s) => SLEEP.has(s.kind)), R), rest = shuffle(list.filter((s) => !SLEEP.has(s.kind) && !s.pair), R);
    const q = social(b) * between(R, .85, 1.1) / (d1 + HALL), far = [], near = [];
    for (const s of sleep) (far.reduce((t, x) => t + guess(x, d2, z), 0) < q + 2.5 ? far : near).push(s);
    for (const s of rest) (s.kind === 'bath' || R() < .5 ? near : far).push(s);
    if (pair) { const k = far.findIndex((s) => s.id === 'm'); if (k >= 0) far.splice(k + (R() < .5 ? 1 : 0), 0, pair); else near.splice(near.findIndex((s) => s.id === 'm') + 1, 0, pair); }
    const len = [near.reduce((t, x) => t + guess(x, d1, z), 0), far.reduce((t, x) => t + guess(x, d2, z), 0)], L = Math.max(q + len[0], (q + len[0] + len[1]) / 2);
    if (!near.length) return null; const a = fit(near, d1, L - q, z), c = fit(far, d2, L, z); if (!a || !c) return null;
    const out = []; shared(out, 0, 0, q, d1 + HALL, b, R); lay(out, near, a, q, 0, d1, 'near'); lay(out, far, c, 0, d1 + HALL, d2, 'far'); out.push({ kind: 'hall', u: q, v: d1, w: L - q, h: HALL });
    return flank(b, R, out, L, D);
  },
  // two floors or more: living below, bedrooms above, the stairs in the same place on every floor
  stacked(b, R) {
    const z = b.size, d1 = between(R, 2.95, 4.2 * deep(z)), d2 = between(R, 2.75, 4.2 * deep(z)), D = d1 + HALL + d2, st = { kind: 'stair' };
    const G = b.g ? (b.g.turn ? DEEP : BAY[b.g.n]) : 0; const ups = Array.from({ length: b.floors - 1 }, (_, i) => sides(slots(b, i + 1), R, d1, d2, z)), P0 = social(b), g = [], above = Math.max(...ups.map(([, l]) => (l[0] + STAIR + l[1]) / 2)), list = slots(b, 0); let L, s0;
    if (!b.g?.living && (R() < .5 || !b.parents && !b.office)) { // one row with the stairs and small rooms, the rest is one large open space
      const row = shuffle(list, R); row.splice(R() < .5 ? 0 : row.length, 0, st); const need = row.reduce((t, x) => t + guess(x, d1, z), 0), k = Math.max(2.4, NEED.kitchen[2] * z * (b.bigKitchen ? 1.4 : 1) / d1), left = R() < .5;
      L = Math.max(need + k, above - G); const T = Math.min(L - k, need * 1.12), w = fit(row, d1, T, z); if (!w || L - T > d1 * 1.9) return null; const u0 = left ? L - T : 0, K = left ? 0 : T, big = d2 + HALL, din = Math.max(2.4, Math.min(L * .4, NEED.dining[2] * z * 1.2 / big));
      lay(g, row, w, u0, 0, d1, 'near'); g.push({ kind: 'kitchen', u: K, v: 0, w: L - T, h: d1 }, { kind: 'dining', u: left ? 0 : L - din, v: d1, w: din, h: big }, { kind: 'living', u: left ? din : 0, v: d1, w: L - din, h: big }); s0 = u0 + w.slice(0, row.indexOf(st)).reduce((t, x) => t + x, 0);
    } else {
      const [low, ll] = sides(list, R, d1, d2, z), T = Math.max(STAIR + ll[0], ll[1], 3.2); low[0] = R() < .6 ? [st, ...low[0]] : [...low[0], st]; if (!low[1].length) return null;
      const a = fit(low[0], d1, T, z), c = fit(low[1], d2, T, z); if (!a || !c) return null;
      L = Math.max(T + Math.max(b.g?.living ? 2.4 : 3.3, P0 / D * between(R, .85, 1.2)), above - G); const P = L - T; s0 = P + a.slice(0, low[0].indexOf(st)).reduce((t, x) => t + x, 0);
      shared(g, 0, 0, P, D, b, R); lay(g, low[0], a, P, 0, d1, 'near'); lay(g, low[1], c, P, d1 + HALL, d2, 'far'); g.push({ kind: 'hall', u: P, v: d1, w: T, h: HALL });
    }
    if (b.g) { const own = [], t = wing(b, R, D, b.g.far ? L : 0, own); if (!t) return null; if (!b.g.far) { for (const r of g) r.u += t; s0 += t; } g.push(...own); L += t; }
    const s1 = s0 + STAIR, floors = [g], many = b.floors > 2 || !!b.g;
    for (const [up] of ups) {
    // the stairs split the row above in two parts
    let best = null;
    for (let cut = 0; cut <= up[0].length && !best; cut++) {
      const l = up[0].slice(0, cut), r = up[0].slice(cut), fill = (row, w) => fit(row, d1, w, z) ? [row, fit(row, d1, w, z)] : (many ? ['store', 'family', 'family store', 'office', 'family family', 'office store', 'office family', 'office family store', 'office family family'] : ['store', 'family', 'office', 'office store', 'office family']).map((k) => [...row, ...k.split(' ').map((kind) => ({ kind }))]).map((x) => [x, fit(x, d1, w, z)]).find((x) => x[1]);
      if (l.at(-1)?.pair && r[0]?.id === 'm' || r[0]?.pair && l.at(-1)?.id === 'm') continue;
      const x = s0 < E && !l.length ? [[], []] : fill(l, s0), y = L - s1 < E && !r.length ? [[], []] : fill(r, L - s1); if (x && y) best = [x, y];
    }
    if (!best) return null;
    let far = up[1], f = fit(far, d2, L, z); if (!f) for (const kinds of ['store', 'laundry', 'family', 'office family', 'family store', 'office family store', ...(many ? ['office', 'family family', 'office family family', 'family family store'] : [])]) { const t = [...far, ...kinds.split(' ').map((kind) => ({ kind }))]; if ((f = fit(t, d2, L, z))) { far = t; break; } } if (!f) return null;
    const u = [];
    lay(u, best[0][0], best[0][1], 0, 0, d1, 'near'); u.push({ kind: 'stair', u: s0, v: 0, w: STAIR, h: d1 }); lay(u, best[1][0], best[1][1], s1, 0, d1, 'near'); lay(u, far, f, 0, d1 + HALL, d2, 'far'); u.push({ kind: 'hall', u: 0, v: d1, w: L, h: HALL }); floors.push(u);
    }
    return { L, D, floors };
  },
};
export const FLOOR = (f, n = 2) => (f === 0 ? 'Ground floor' : n === 2 ? 'Upper floor' : ['', '2nd floor', '3rd floor', '4th floor'][f]);
export const STORY = { end: 'Bedrooms at one end', middle: 'Living in the middle', along: 'Living along one side', stacked: 'Living below, bedrooms above' };

/** Turns the bar the way it should stand on the plot, and rounds to 5 cm so walls meet exactly. */
function stand(bar, turn, fu, fv) {
  const snap = (x) => Math.round(x * 20) / 20, L = snap(bar.L), D = snap(bar.D);
  const floors = bar.floors.map((f) => f.map((r) => {
    let a = snap(r.u), b = snap(r.u + r.w), c = snap(r.v), d = snap(r.v + r.h); if (fu) [a, b] = [L - b, L - a]; if (fv) [c, d] = [D - d, D - c]; [a, b, c, d] = [a, b, c, d].map((x) => Math.round(x * 100) / 100);
    return { kind: r.kind, of: r.of, id: r.id, ...(turn ? { x: c, y: a, w: Math.round((d - c) * 100) / 100, h: Math.round((b - a) * 100) / 100 } : { x: a, y: c, w: Math.round((b - a) * 100) / 100, h: Math.round((d - c) * 100) / 100 }) };
  }));
  return { w: turn ? D : L, h: turn ? L : D, floors };
}
export const touch = (a, b) => { // the wall two rooms share: [vertical?, position, from, to]
  const o = (p, q, r, s) => Math.min(q, s) - Math.max(p, r);
  for (const [x, l, r] of [[a.x + a.w, a, b], [b.x + b.w, b, a]]) if (Math.abs(x - r.x) < .02 && o(l.y, l.y + l.h, r.y, r.y + r.h) > .05) return [true, x, Math.max(l.y, r.y), Math.min(l.y + l.h, r.y + r.h)];
  for (const [y, t, u] of [[a.y + a.h, a, b], [b.y + b.h, b, a]]) if (Math.abs(y - u.y) < .02 && o(t.x, t.x + t.w, u.x, u.x + u.w) > .05) return [false, y, Math.max(t.x, u.x), Math.min(t.x + t.w, u.x + u.w)];
  return null;
};
/** How good a plan is. Lower is better. The hard rules are in inspect.js; this is about liking it. */
function taste(h, b, room) {
  let t = 0; const g = h.floors[0], find = (k) => g.find((r) => r.kind === k), liv = find('living'), din = find('dining'), kit = find('kitchen'), street = (r) => Math.abs(r.y + r.h - h.h) < .02, garden = (r) => r.y < .02;
  for (const f of h.floors) for (const r of f) { const [, , aim] = NEED[r.kind]; if (r.kind === 'garage') continue; if (r.kind === 'hall' || r.kind === 'stair') { t += r.kind === 'hall' ? Math.max(r.w, r.h) * .5 : 0; continue; } const a = r.w * r.h, s = Math.max(r.w, r.h) / Math.min(r.w, r.h); t += Math.abs(a / (aim * b.size) - 1) * (SLEEP.has(r.kind) ? 3 : 1.6) * (b.size > 1.2 || b.size < .85 ? 2.5 : 1) + Math.max(0, s - 1.5) * (OPEN.has(r.kind) || SLEEP.has(r.kind) ? 5 : 1.4); if (r.kind === 'store' || r.kind === 'family') t += 1.5; }
  if (![liv, din].some(street)) t += street(kit) ? 9 : 100; if (![liv, din, kit].some(garden)) t += 5; else if (garden(liv)) t -= 1.5;
  for (const f of h.floors) for (const r of f) { if (r.kind === 'master' && !garden(r)) t += 1.2; if (r.kind === 'bath' && !f.some((q) => ['hall', 'living'].includes(q.kind) && touch(q, r))) t += 8; if ((r.kind === 'bath' || r.kind === 'ensuite') && !f.some((q) => q !== r && ['bath', 'ensuite', 'laundry', 'kitchen'].includes(q.kind) && touch(q, r))) t += 2; }
  t += Math.max(0, Math.max(h.w, h.h) / Math.min(h.w, h.h) - 1.7) * 4 + Math.max(0, h.w * h.h - room.w * room.h * .6) * .05;
  return t;
}
/** Where the house and the car may stand. */
export function buildable(b) { const s = b.setback; return { x: s.side, y: s.back, w: b.width - 2 * s.side, h: b.depth - s.front - s.back }; }

/** Finds good plans that are different from each other. `check` is the inspector: a plan that fails it is never shown. */
export function design(brief, check, o = {}) {
  const got = search(brief, check, o); if (got.plans.length || !(brief.size > 1.2 || brief.size < .85)) return got;
  for (const size of brief.size > 1 ? [1.3, 1.21, 1.1] : [.8, .84, .88]) { const g = search({ ...brief, size }, check, o); if (g.plans.length) return { ...g, less: true }; } return got; // as large, or as small, as works
}
function search(brief, check, { seed = 1, tries = 26000, want = 3 } = {}) {
  const b = { ...BRIEF, ...brief, setback: { ...BRIEF.setback, ...brief.setback } }, R = random(seed), lot = b.lot ? places(b) : null, area = lot ? { ...buildable(b), all: lot.area } : buildable(b), room = lot ? { w: lot.area, h: 1 } : area, found = [];
  const kinds = b.floors > 1 ? ['stacked'] : ['end', 'middle', 'along'], n = cars(b), port = n && !b.garage, car = port ? [PORT[n], 5.4] : [0, 0], inn = n && b.garage; let smallest = null;
  for (let i = 0; i < tries; i++) {
    const shape = kinds[i % kinds.length]; if (inn) { const turn = R() < .5, living = turn && R() < .6; b.g = { n, turn, living, far: !living && (shape === 'middle' || R() < .4), fv: R() < .5 }; b.fail = false; }
    const bar = SHAPES[shape](b, R); if (!bar || b.fail) continue;
    const turn = b.g ? b.g.turn : R() < .5, h = b.g ? stand(bar, turn, turn ? !b.g.far : R() < .5, turn ? b.g.fv : b.g.fv) : stand(bar, turn, R() < .5, R() < .5); let spot = 'none'; if (inn) for (const r of h.floors[0]) if (r.id === 'office' && r.kind === 'office' && !h.floors[0].some((q) => { const t = ['hall', 'living', 'family'].includes(q.kind) && touch(q, r); return t && t[3] - t[2] >= 1.1; })) r.kind = 'store';
    const need = [h.w * h.h, h.w, h.h]; if (!smallest || need[0] < smallest[0]) smallest = need;
    if (h.w > area.w + E || h.h > area.h + E) continue;
    let pos = null; if (lot) { const try3 = port ? (R() < .5 ? ['left', 'right', 'front'] : ['right', 'left', 'front']) : ['none']; for (const s of try3) if ((pos = lot.find(h.w, h.h, s, car[0]))) { spot = s; break; } if (!pos) continue; if (inn) { const g = h.floors[0].find((r) => r.kind === 'garage'); if (!drive(b, pos.x + g.x, pos.y + h.h, g.w)) continue; } }
    else if (port) { if (h.w + car[0] <= area.w + E) spot = R() < .5 ? 'left' : 'right'; else if (h.h + car[1] - 1.5 <= area.h + E && (n < 2 || h.w >= car[0] + 1.7)) spot = 'front'; else continue; }
    found.push({ ...h, shape, turn, spot, pos, score: taste(h, b, room) + (spot === 'front' ? 3 : 0) });
  }
  found.sort((p, q) => p.score - q.score);
  delete b.g; delete b.fail; const out = [], like = (p, q) => { // the same idea twice is not a choice
    if (p.shape === q.shape && p.turn === q.turn && b.floors === 1) return true; const at = (h) => { const r = h.floors[0].find((x) => x.kind === 'living'), k = h.floors[0].find((x) => x.kind === 'kitchen'); return [(r.x + r.w / 2) / h.w, (r.y + r.h / 2) / h.h, (k.x + k.w / 2) / h.w, (k.y + k.h / 2) / h.h]; };
    const a = at(p), c = at(q); return a.reduce((t, x, i) => t + Math.abs(x - c[i]), 0) < (b.floors === 1 ? .5 : .75);
  };
  let looked = 0;
  for (const strict of [true, false]) for (const h of found) {
    if (out.length >= want || looked > (inn ? 1500 : 2500)) break; if (out.includes(h) || strict && out.some((o) => like(o, h)) || !strict && out.some((o) => o.shape === h.shape && Math.abs(o.score - h.score) < .4)) continue;
    looked++; const plan = finish(h, b); if (check(plan).every((c) => c.ok || !c.must)) { h.plan = plan; out.push(h); }
  }
  return { plans: out.map((h) => h.plan), smallest, area, brief: b };
}
function finish(h, b) {
  const area = buildable(b), n = {}, floors = h.floors.map((f, i) => f.map((r, k) => ({ ...r, key: `${i}-${k}`, floor: i })));
  for (const f of floors) for (const r of f) { n[r.kind] = (n[r.kind] ?? 0) + 1; r.name = MORE[r.kind] && n[r.kind] > 1 ? MORE[r.kind][n[r.kind] - 2] ?? `${NAMES[r.kind]} ${n[r.kind]}` : NAMES[r.kind] + (r.kind === 'bed' ? ` ${n.bed + 1}` : ''); if (r.kind === 'store' && r.w * r.h > 7) r.name = 'Workshop'; }
  const cw = PORT[cars(b)], car = h.spot === 'none' ? null : { w: cw, h: 5.4 }, side = h.spot === 'left' || h.spot === 'right', W = h.w + (side ? cw : 0), x = area.x + (area.w - W) / 2 + (h.spot === 'left' ? cw : 0), y = h.spot === 'front' ? area.y + area.h + 1.5 - 5.4 - h.h : Math.max(area.y, area.y + area.h - h.h - Math.max(0, (area.h - h.h) * .25));
  const X = h.pos?.x ?? x, Y = h.pos?.y ?? y; if (car) Object.assign(car, side ? { x: h.spot === 'left' ? -cw : h.w, y: h.h - 5.4 } : { x: 0, y: h.h });
  return { shape: h.shape, turn: h.turn, w: h.w, h: h.h, x: Math.round(X * 100) / 100, y: Math.round(Y * 100) / 100, floors, car, closedKitchen: !!b.closedKitchen, plot: { w: b.width, h: b.depth, ...(b.lot ? { pts: b.lot } : {}) }, brief: b };
}
