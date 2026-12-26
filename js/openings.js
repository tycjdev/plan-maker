// Doors, windows, walls and beds for a plan. Works from the rooms alone, so it can run again after a wall has been moved.
import { NEED, OPEN, SLEEP, touch } from './plan.js';
import { gates } from './cars.js';
import { outerSides, outline, onOutline, margins } from './outline.js';
const r2 = (x) => Math.round(x * 100) / 100;
export const pair = (a, b) => [a, b].sort().join('|');
export const isOpen = (a, b, plan) => plan.join?.[pair(a.key, b.key)] ? plan.join[pair(a.key, b.key)] === 'open' : OPEN.has(a.kind) && OPEN.has(b.kind) && !(plan.closedKitchen && (a.kind === 'kitchen' || b.kind === 'kitchen'));
const GLASS = { living: 2.6, dining: 1.8, kitchen: 1.6, family: 1.8, master: 1.8, parents: 1.8, bed: 1.5, office: 1.4, bath: .6, ensuite: .6, laundry: .7, store: .6, hall: .9, stair: .8, garage: .9 };

/** The outer sides of a room: which side of the house, and from where to where. */
export const outer = outerSides;

/** The quarter circle a door sweeps, as a box. */
export function swing(d, plan) {
  const r = plan.floors[d.floor].find((q) => q.key === d.into), dir = (d.v ? Math.sign(r.x + r.w / 2 - d.at) : Math.sign(r.y + r.h / 2 - d.at)) * (d.out ? -1 : 1), a = dir > 0 ? d.at : d.at - d.width;
  return { dir, hinge: d.hinge ? d.pos + d.width : d.pos, box: d.v ? [a, d.pos, a + d.width, d.pos + d.width] : [d.pos, a, d.pos + d.width, a + d.width], corner: d.v ? [d.at, d.hinge ? d.pos + d.width : d.pos] : [d.hinge ? d.pos + d.width : d.pos, d.at] };
}
/** Do two doors hit each other when both open? */
export function clash(p, q, plan) {
  if (p === q || p.floor !== q.floor || p.glass || q.glass) return false; const a = swing(p, plan), b = swing(q, plan), n = 9, x0 = Math.max(a.box[0], b.box[0]), x1 = Math.min(a.box[2], b.box[2]), y0 = Math.max(a.box[1], b.box[1]), y1 = Math.min(a.box[3], b.box[3]); if (x1 - x0 < .04 || y1 - y0 < .04) return false;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * j / n; if (Math.hypot(x - a.corner[0], y - a.corner[1]) < p.width - .03 && Math.hypot(x - b.corner[0], y - b.corner[1]) < q.width - .03) return true; } return false;
}
export function open(plan) {
  // what the person changed about a door stays, also after a wall has moved
  const mine = (d, lo, hi) => { d.key ??= `${d.floor}:${d.into}:${d.from}`; d.lo = r2(lo); d.hi = r2(hi); const t = plan.tweaks?.[d.key]; if (t) { if (t.pos != null) d.pos = r2(Math.min(d.hi, Math.max(d.lo, t.pos))); if (t.hinge != null) d.hinge = t.hinge; if (t.out) d.out = true; } return d; };
  const wide = (into, from, floor, w) => plan.tweaks?.[`${floor}:${into}:${from}`]?.width ?? w;
  const pane = (w, s) => { const t = plan.tweaks?.[w.key]; if (t?.off) return; if (t) for (const k of ['width', 'sill', 'top']) if (t[k] != null) w[k] = t[k]; const lo = s.from + .25, hi = s.to - .25; w.width = r2(Math.max(.3, Math.min(w.width, hi - lo))); w.lo = r2(lo); w.hi = r2(hi - w.width); w.pos = r2(Math.min(w.hi, Math.max(w.lo, t?.pos ?? w.pos))); windows.push(w); };
  const doors = [], windows = [], walls = [], gaps = [];
  const st = plan.floors[1]?.find((r) => r.kind === 'stair'), hall = plan.floors[1]?.find((r) => r.kind === 'hall'), step = plan.free ? st && firstStep(plan, st) : st && hall && touch(st, hall);
  plan.step = step ? { v: step[0], at: r2(step[1]) } : null;
  const steps = (n) => step && [n.a, n.b].some((r) => r.kind === 'stair') && (plan.free || [n.a, n.b].some((r) => ['hall', 'living'].includes(r.kind))) && n.v === step[0] && Math.abs(n.at - step[1]) < .03;
  plan.floors.forEach((rooms, floor) => {
    const near = []; rooms.forEach((a, i) => rooms.slice(i + 1).forEach((b) => { const t = touch(a, b); if (t) near.push({ a, b, v: t[0], at: r2(t[1]), from: r2(t[2]), to: r2(t[3]), floor }); }));
    for (const n of near) (isOpen(n.a, n.b, plan) || steps(n) ? gaps : walls).push(n);
    if (plan.own) return placed(plan, floor, near, { doors, windows, mine, pane });
    const other = (n, r) => (n.a === r ? n.b : n.a), used = [], ring = plan.free ? outline(plan, floor) : null, corner = (n, t) => (ring ? onOutline(ring, n.v, n.at, t) : t < .02 || t > (n.v ? plan.h : plan.w) - .02);
    const put = (n, into, width) => {
      width = Math.min(wide(into.key, other(n, into).key, floor, width), n.to - n.from - .24);
      const len = n.to - n.from; if (len < width + .2 || width < .6) return false; // nobody fits through less
      // near a corner of the room, away from doors that are already on this wall
      const lo = n.from + (corner(n, n.from) ? .27 : .12), hi = n.to - (corner(n, n.to) ? .27 : .12) - width, spots = [lo, hi, (lo + hi) / 2].filter((s) => s >= lo - .01 && s <= hi + .01 && !used.some((u) => u.v === n.v && Math.abs(u.at - n.at) < .05 && s < u.pos + u.width + .1 && s + width > u.pos - .1));
      if (!spots.length) return false;
      const d = mine({ floor, v: n.v, at: n.at, pos: r2(spots[0]), width, into: into.key, from: other(n, into).key, hinge: spots[0] === lo ? 0 : 1 }, lo, hi); used.push(d); doors.push(d); return true;
    };
    for (const r of rooms) {
      if (r.kind === 'stair' || r.kind === 'hall') continue;
      const mine = near.filter((n) => n.a === r || n.b === r), rank = (n) => {
        const k = other(n, r).kind;
        if (r.kind === 'ensuite') return SLEEP.has(k) ? 5 : 0;
        if (OPEN.has(r.kind)) return plan.closedKitchen && r.kind === 'kitchen' ? { dining: 5, living: 4, hall: 3 }[k] ?? 0 : 0;
        if (r.kind === 'laundry' || r.kind === 'store') return { hall: 5, kitchen: 4, garage: r.kind === 'store' ? 3 : 0, living: 2, dining: 2 }[k] ?? 0; if (r.kind === 'garage') return { hall: 6, laundry: 5, kitchen: 4, dining: 3, living: 2 }[k] ?? 0;
        return { hall: 5, family: 3, living: 3, dining: SLEEP.has(r.kind) ? 2 : 0 }[k] ?? 0;
      };
      const want = r.kind === 'kitchen' ? 1.2 : ['bath', 'ensuite', 'laundry', 'store'].includes(r.kind) ? .75 : .85;
      for (const n of mine.map((n) => [rank(n), n.to - n.from, n]).filter((x) => x[0]).sort((p, q) => q[0] - p[0] || q[1] - p[1])) if (put(n[2], r, want)) break;
    }
    // the front door
    const taken = [];
    if (floor === 0) {
      const best = ['hall', 'living', 'dining', 'kitchen'].flatMap((k) => rooms.filter((r) => r.kind === k)).map((r) => [r, outer(r, plan).find((s) => s.side === 'street')]).find(([, s]) => s && s.to - s.from >= 1.1)
        ?? ['hall', 'living', 'dining'].flatMap((k) => rooms.filter((r) => r.kind === k)).flatMap((r) => outer(r, plan).filter((s) => s.side !== 'garden').map((s) => [r, s])).find(([, s]) => s.to - s.from >= 1.1);
      if (best) {
        const [r, s] = best, len = s.to - s.from, pos = len < 1.6 ? s.from + (len - 1) / 2 : s.from + (len > 5 ? len - 1.5 : .4), car = plan.car && s.side === 'street' && plan.car.y >= plan.h - .1 && pos < plan.car.x + plan.car.w;
        const d = mine({ floor, v: s.v, at: s.at, pos: r2(car ? s.to - 1.4 : pos), width: 1, into: r.key, from: 'out', side: s.side, front: true, hinge: 0 }, s.from + .27, s.to - 1.27); doors.push(d); taken.push(d);
      }
      // a glass door to the garden
      const back = ['living', 'dining', 'kitchen', 'family'].flatMap((k) => rooms.filter((r) => r.kind === k)).map((r) => [r, outer(r, plan).find((s) => s.side === 'garden')]).find(([, s]) => s && s.to - s.from >= 2.2);
      if (back) { const [r, s] = back, w = Math.min(3.2, s.to - s.from - .8), d = { floor, v: false, at: s.at, pos: r2((s.from + s.to - w) / 2), width: r2(w), into: r.key, from: 'garden', side: 'garden', glass: true }; doors.push(d); taken.push(d); }
      doors.push(...gates(plan));
    }
    for (const r of rooms) {
      const sides = outer(r, plan).sort((a, b) => (b.to - b.from) - (a.to - a.from)), wet = ['bath', 'ensuite', 'laundry', 'store', 'garage'].includes(r.kind), most = wet ? 1 : 2, seen = {}; let n = 0;
      for (const s of sides) {
        if (n >= most) break; if (r.kind === 'garage' && s.side === 'street') continue;
        const block = taken.find((d) => d.into === r.key && d.side === s.side && d.pos < s.to && d.pos + d.width > s.from); let from = s.from + .3, to = s.to - .3;
        if (block) { if (block.pos - s.from > s.to - block.pos - block.width) to = block.pos - .25; else from = block.pos + block.width + .25; }
        const w = Math.min(GLASS[r.kind], to - from); if (w < (wet ? .4 : .7)) continue;
        const twin = (seen[s.side] = (seen[s.side] ?? 0) + 1); pane({ key: `w:${floor}:${r.key}:${s.side}${twin > 1 ? ':' + twin : ''}`, floor, v: s.v, at: s.at, pos: r2((from + to - w) / 2), width: r2(w), room: r.key, side: s.side, sill: wet || r.kind === 'stair' ? 1.5 : r.kind === 'kitchen' ? 1.05 : ['living', 'dining', 'family'].includes(r.kind) ? .35 : .8, top: 2.2 }, s); n++;
      }
      for (const x of plan.extra ?? []) { const s = x.room === r.key && sides.find((s) => s.side === x.side); if (s) pane({ ...x, floor, v: s.v, at: s.at }, s); }
    }
  });
  // a door that hits another one gets its hinge on the other side, if that helps and nobody chose it
  const hits = (d) => doors.some((q) => clash(d, q, plan)); for (const d of doors) if (!d.glass && !plan.tweaks?.[d.key] && hits(d)) { d.hinge = 1 - d.hinge; if (hits(d)) d.hinge = 1 - d.hinge; }
  plan.doors = doors; plan.windows = windows; plan.walls = walls; plan.gaps = gaps; plan.beds = beds(plan);
  return plan;
}

/** Where the stairs of a house of any shape begin: on a short side, from a hall if there is one. */
function firstStep(plan, st) {
  const rank = { hall: 0, family: 1, living: 2, dining: 3 }, l = plan.floors[1].filter((r) => r !== st).map((r) => [r, touch(st, r)]).filter(([, t]) => t && t[3] - t[2] >= .85 && (t[0] ? st.w >= st.h - .01 : st.h >= st.w - .01)).sort((a, b) => (rank[a[0].kind] ?? 9) - (rank[b[0].kind] ?? 9)); if (l.length) return l[0][1];
  return st.w > st.h ? [true, st.x, st.y, st.y + st.h] : [false, st.y, st.x, st.x + st.w];
}
/** Doors and windows that the person placed by hand. Each one belongs to a room, so it follows when a wall moves. */
function placed(plan, floor, near, { doors, windows, mine, pane }) {
  const room = (k) => plan.floors[floor].find((r) => r.key === k), ring = plan.free ? outline(plan, floor) : null;
  for (const o of plan.own.doors) {
    if (o.floor !== floor || !room(o.into)) continue; const key = `o:${o.id}`;
    if (o.kind === 'door') { const n = near.filter((n) => [n.a.key, n.b.key].includes(o.into) && [n.a.key, n.b.key].includes(o.from)).sort((p, q) => q.to - q.from - p.to + p.from)[0]; if (!n || isOpen(n.a, n.b, plan)) continue; const c = (t) => (ring && onOutline(ring, n.v, n.at, t) ? .27 : .12), lo = n.from + c(n.from), w = Math.min(o.width, n.to - c(n.to) - lo); if (w < .5) continue; const hi = n.to - c(n.to) - w; doors.push(Object.assign(mine({ key, floor, v: n.v, at: n.at, pos: r2(Math.min(hi, Math.max(lo, o.pos))), width: r2(w), into: o.into, from: o.from, hinge: o.hinge ?? 0 }, lo, hi), o.out ? { out: true } : {})); continue; }
    const s = outerSides(room(o.into), plan).filter((s) => s.side === o.side && s.to - s.from >= 1.1).sort((p, q) => gap(p, o) - gap(q, o))[0]; if (!s) continue; const [m0, m1] = margins(s, ring ?? outline(plan, floor)), w = r2(Math.min(o.width, s.to - s.from - m0 - m1)), lo = s.from + m0, hi = s.to - m1 - w, d = { key, floor, v: s.v, at: s.at, pos: r2(Math.min(hi, Math.max(lo, o.pos))), width: w, into: o.into, side: s.side, lo: r2(lo), hi: r2(hi) };
    doors.push(o.kind === 'front' ? { ...d, from: 'out', front: true, hinge: o.hinge ?? 0, ...(o.out ? { out: true } : {}) } : { ...d, from: s.side, glass: true, ...(o.kind === 'gate' ? { gate: true, sill: 0, top: 2.25 } : {}) });
  }
  for (const o of plan.own.windows) { const r = o.floor === floor && room(o.room); if (!r) continue; const s = outerSides(r, plan).filter((s) => s.side === o.side && s.to - s.from >= .8).sort((p, q) => gap(p, o) - gap(q, o))[0]; if (s) pane({ key: `o:${o.id}`, floor, v: s.v, at: s.at, pos: o.pos, width: o.width, room: o.room, side: o.side, sill: o.sill, top: o.top }, s); }
}
const gap = (s, o) => Math.max(0, s.from - o.pos - o.width / 2, o.pos + o.width / 2 - s.to);
/** Stands a bed in every bedroom: head on a wall, clear of the door, with room to walk around it. */
function beds(plan) {
  const out = [];
  for (const rooms of plan.floors) for (const r of rooms) {
    if (!SLEEP.has(r.kind)) continue; const bw = r.kind === 'bed' ? 1.4 : 1.7, bl = 2.1, door = plan.doors.filter((d) => d.floor === r.floor && (d.into === r.key || d.from === r.key)); let best = null;
    for (const head of ['left', 'right', 'garden', 'street']) for (const k of [.5, .3, .7, .15, .85]) {
      const side = head === 'left' || head === 'right', w = side ? bl : bw, h = side ? bw : bl, sx = r.w - .2 - w, sy = r.h - .2 - h; if (sx < 0 || sy < 0) continue;
      const x = r.x + .1 + (head === 'left' ? 0 : head === 'right' ? sx : sx * k), y = r.y + .1 + (head === 'garden' ? 0 : head === 'street' ? sy : sy * k);
      if (door.some((d) => { const [cx, cy] = d.v ? [d.at, d.pos + d.width / 2] : [d.pos + d.width / 2, d.at]; const dx = Math.max(x - cx, 0, cx - x - w), dy = Math.max(y - cy, 0, cy - y - h); return Math.hypot(dx, dy) < d.width * .8; })) continue;
      const l = side ? y - r.y : x - r.x, rr = side ? r.y + r.h - y - h : r.x + r.w - x - w, foot = side ? r.w - .1 - bl : r.h - .1 - bl; if (Math.max(l, rr) < .6 || foot < .6) continue;
      const glass = plan.windows.some((q) => q.room === r.key && q.side === head), score = Math.min(l, rr, .7) * 2 + Math.min(foot, 1) - (glass ? .5 : 0); if (!best || score > best.score) best = { score, room: r.key, floor: r.floor, x, y, w, h, head };
    }
    if (best) out.push(best);
  }
  return out;
}
