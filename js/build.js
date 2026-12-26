// Building a house by hand: rooms, doors, windows, furniture, floors and parking on an empty lot.
// The screen and the command layer (api.js) both use these functions, so a person and a program follow the same rules.
// Every function changes the plan it is given and answers { ok, id } or { ok: false, why }. Points are in meters from the back left corner of the lot.
import { NEED, NAMES, SLEEP, OPEN, BRIEF, touch, buildable } from './plan.js';
import { open, isOpen, pair } from './openings.js';
import { furnish, anchor } from './furniture.js';
import { outerSides, outline, margins } from './outline.js';
import { corners, inside } from './lot.js';
import { PORT, BAY, DEEP } from './cars.js';
import { CATALOG } from './pieces.js';
import * as pieceBox from './pieces.js';
import { firstCuts } from './sheets.js';
import { firstCams, place, face } from './model.js';
const r2 = (x) => Math.round(x * 100) / 100, grid = (x) => r2(Math.round(x / .05) * .05), no = (why) => ({ ok: false, why }), yes = (id) => ({ ok: true, ...(id === undefined ? {} : { id }) }), num = Number.isFinite, lower = (r) => r.name.toLowerCase();
/** Every kind of room: a size to start with, and what it is for. */
export const ROOMS = {
  living: [5, 4.4, 'Sofa and television'], dining: [3.4, 3, 'The dinner table'], kitchen: [3.6, 3, 'Counters, stove and sink'], family: [3.8, 3.4, 'Play room, gym or library'], hall: [3.6, 1.2, 'Connects the other rooms'],
  master: [4.2, 3.8, 'For a big bed'], bed: [3.4, 3.2, 'For children or guests'], parents: [3.8, 3.4, 'On the ground floor'], office: [3, 2.8, 'A desk and shelves'],
  bath: [2, 2.4, 'Shower, toilet and basin'], ensuite: [1.9, 2.3, 'Belongs to one bedroom'], laundry: [2.2, 1.8, 'Washer and shelves'], store: [1.8, 1.6, 'Shelves'], stair: [2.2, 3.3, 'To the next floor'],
  garage: [BAY[1], DEEP + .1, 'With a wide door on the street'],
};
export const GARAGE = { 1: [BAY[1], DEEP + .1], 2: [BAY[2], DEEP + .1], 3: [BAY[3], DEEP + .1] };
/** Doors and windows to choose from: name, width, bottom, top. */
export const OPENINGS = {
  door: ['Inside door', .85], wide: ['Wide inside door', 1.2], front: ['Front door', 1], garden: ['Garden doors', 2.6], gate: ['Garage door, 1 car', 2.7], gate2: ['Garage door, 2 cars', 5],
  small: ['Small window', .6, 1.5, 2.2], window: ['Window', 1.2, .8, 2.2], big: ['Big window', 2.4, .35, 2.2], tall: ['Tall window', .7, .2, 2.4], strip: ['High strip window', 2, 1.7, 2.3],
};
const isWin = (k) => OPENINGS[k]?.length > 2, KINDOF = { door: 'door', wide: 'door', front: 'front', garden: 'garden', gate: 'gate', gate2: 'gate' };
const outsideSet = () => pieceBox.OUTSIDE ?? new Set();

/** An empty lot, ready to build on. */
export function empty(brief = {}) {
  const b = { ...BRIEF, ...structuredClone(brief), setback: { ...BRIEF.setback, ...brief.setback }, floors: 1, beds: 0, baths: 0, car: 0, garage: false, parents: false, office: false, bigKitchen: false, closedKitchen: false }, a = buildable(b);
  return settle({ free: true, built: true, shape: 'own', turn: false, seq: 0, floors: [[]], own: { doors: [], windows: [] }, items: [], join: {}, car: null, closedKitchen: false, plot: { w: b.width, h: b.depth, ...(b.lot ? { pts: b.lot } : {}) }, x: r2(a.x), y: r2(a.y), w: 0, h: 0, brief: b });
}
/** A ready-made plan turned into one that can be changed without limits. It looks exactly the same. */
export function fromPlan(p0) {
  open(p0); const p = structuredClone({ ...p0, hist: undefined, kept: undefined }), rooms = p.floors.flat(); let id = 0; p.items = furnish(p0).map((i, n) => anchor({ ...i, id: i.id ?? n + 1 }, rooms.find((r) => r.key === i.room) ?? { x: 0, y: 0, w: p.w, h: p.h }));
  const keep = (o, x) => Object.fromEntries(Object.entries({ id: ++id, floor: o.floor, pos: o.pos, width: o.width, ...x }).filter(([, v]) => v !== undefined));
  const doors = p.doors.map((d) => keep(d, { v: d.v, kind: d.front ? 'front' : d.gate ? 'gate' : d.glass ? 'garden' : 'door', into: d.into, from: d.side ? undefined : d.from, side: d.side, hinge: d.hinge, out: d.out })), windows = p.windows.map((w) => keep(w, { room: w.room, side: w.side, sill: w.sill, top: w.top }));
  p.join = {}; for (const n of [...p.walls, ...p.gaps]) if (OPEN.has(n.a.kind) && OPEN.has(n.b.kind) && !isOpen(n.a, n.b, p)) p.join[pair(n.a.key, n.b.key)] = 'wall';
  for (const k of ['tweaks', 'extra', 'walls', 'gaps', 'doors', 'windows', 'beds']) delete p[k]; Object.assign(p, { free: true, built: true, shape: 'own', seq: Math.max(id, ...p.items.map((i) => i.id), 0), own: { doors, windows }, closedKitchen: false, ownViews: true, brief: structuredClone(p.brief) }); return settle(p);
}
const roomOf = (p, key) => p.floors.flat().find((r) => r.key === key), kinds = (p, k) => p.floors.flat().filter((r) => r.kind === k), vert = (s) => s === 'left' || s === 'right';
export { roomOf };

/** What a saved file needs to bring this house back with `revive`. */
export const keep = (p) => structuredClone(Object.fromEntries(['x', 'y', 'seq', 'floors', 'own', 'join', 'items', 'car', 'ownViews', 'finish', 'power', 'cuts', 'cams'].map((k) => [k, p[k]])));
/** Puts the plan in order after a change: the house starts at 0, 0 again, and everything that depends on the rooms is worked out. */
export function settle(p) {
  const all = p.floors.flat();
  if (all.length) { const x0 = r2(Math.min(...all.map((r) => r.x))), y0 = r2(Math.min(...all.map((r) => r.y))); if (x0 || y0) shift(p, -x0, -y0); p.w = r2(Math.max(...all.map((r) => r.x + r.w))); p.h = r2(Math.max(...all.map((r) => r.y + r.h))); } else p.w = p.h = 0;
  const g = p.floors[0].find((r) => r.kind === 'garage'), b = p.brief; Object.assign(b, { floors: p.floors.length, beds: all.filter((r) => SLEEP.has(r.kind)).length, baths: all.filter((r) => ['bath', 'ensuite'].includes(r.kind)).length, garage: !!g, car: g ? Math.min(3, Math.max(1, Math.floor((g.w - .3) / 2.6))) : p.car ? p.car.n : 0 });
  p.own.doors = p.own.doors.filter((d) => roomOf(p, d.into) && (d.kind !== 'door' || roomOf(p, d.from))); p.own.windows = p.own.windows.filter((w) => roomOf(p, w.room)); p.items = p.items.filter((i) => i.room === 'out' || roomOf(p, i.room));
  if (!all.length) return Object.assign(p, { doors: [], windows: [], walls: [], gaps: [], beds: [], step: null, cuts: [], cams: [] });
  open(p); if (!p.ownViews || !p.cuts?.length && !p.cams?.length) { p.cuts = firstCuts(p); p.cams = firstCams(p); } for (const c of p.cuts) { const L = c.v ? p.w : p.h; c.at = r2(Math.min(L - .35, Math.max(.35, c.at))); } return p;
}
function shift(p, dx, dy) {
  p.x = r2(p.x - dx); p.y = r2(p.y - dy); const go = (o) => { o.x = r2(o.x + dx); o.y = r2(o.y + dy); }, along = (v) => (v ? dy : dx);
  for (const r of p.floors.flat()) go(r); if (p.car) go(p.car); for (const d of p.own.doors) d.pos = r2(d.pos + along(d.side ? vert(d.side) : d.v)); for (const w of p.own.windows) w.pos = r2(w.pos + along(vert(w.side))); for (const i of p.items) if (i.room === 'out') go(i);
  for (const c of p.cuts ?? []) c.at = r2(c.at + (c.v ? dx : dy)); for (const c of p.cams ?? []) go(c); for (const o of [...Object.values(p.power?.move ?? {}), ...(p.power?.add ?? [])]) go(o);
}

// ---- rooms
const over = (a, b, e = .011) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > e && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > e;
const onLot = (p, r) => { const P = corners(p.brief), x = p.x + r.x, y = p.y + r.y, e = .02; return [[x + e, y + e], [x + r.w - e, y + e], [x + e, y + r.h - e], [x + r.w - e, y + r.h - e], [x + r.w / 2, y + r.h / 2]].every(([a, b]) => inside(P, a, b)); };
/** Can a room stand here? Answers why not, or an empty text. The box is measured from the house. */
export function blocked(p, floor, box, self = []) {
  if (!num(box.x) || !num(box.y) || !num(box.w) || !num(box.h)) return 'The size of the room is missing.'; if (box.w < .99 || box.h < .99) return 'A room must be at least 1 m wide and 1 m deep.'; if (box.w > 30 || box.h > 30) return 'A room can be at most 30 m long.'; if (!onLot(p, box)) return 'This is outside the lot.';
  const q = p.floors[floor].find((r) => !self.includes(r.key) && over(r, box)); if (q) return `The ${lower(q)} is already here.`; if (floor === 0 && p.car && over(p.car, box)) return 'The carport is already here.'; return '';
}
const nameFor = (p, kind) => { const used = new Set(p.floors.flat().map((r) => r.name)), base = NAMES[kind]; if (kind === 'bed' ? false : !used.has(base)) return base; for (let n = kind === 'bed' && !kinds(p, 'master').length ? 1 : 2; ; n++) if (!used.has(`${base} ${n}`)) return `${base} ${n}`; };
const near5 = (x) => r2(x); // drawn rooms are already on the grid; joined walls keep their exact place
export function addRoom(p, { kind, floor = 0, x, y, w, h, name } = {}) {
  if (!Object.hasOwn(ROOMS, kind)) return no(`There is no room kind “${kind}”.`); if (!p.floors[floor]) return no(`This house has no floor ${floor + 1}. Add a floor first.`); const box = { x: near5(x - p.x), y: near5(y - p.y), w: near5(w ?? ROOMS[kind][0]), h: near5(h ?? ROOMS[kind][1]) };
  if (kind === 'stair' && kinds(p, 'stair').length) return no('This house already has stairs. They go through every floor.'); if (kind === 'garage' && (floor || kinds(p, 'garage').length)) return no(floor ? 'A garage must be on the ground floor.' : 'This house already has a garage. Make it wider for more cars.'); if (kind === 'garage' && p.car) return no('This house already has a carport. Remove it first.');
  const on = kind === 'stair' ? p.floors.map((_, f) => f) : [floor]; for (const f of on) { const why = blocked(p, f, box); if (why) return no(why); }
  const label = name?.trim().slice(0, 22) || nameFor(p, kind); let key; for (const f of on) p.floors[f].push({ kind, ...box, key: key = `r${++p.seq}`, floor: f, name: label }); settle(p); return yes(p.floors[floor].at(-1).key ?? key);
}
const same = (p, r) => (r.kind === 'stair' ? kinds(p, 'stair') : [r]); // the stairs are one thing on all floors
/** Moves or resizes a room. x and y are the corner nearest the back left corner of the lot. */
export function sizeRoom(p, key, o) {
  const r = roomOf(p, key); if (!r) return no('This room does not exist.'); const box = { x: near5(o.x === undefined ? r.x : o.x - p.x), y: near5(o.y === undefined ? r.y : o.y - p.y), w: near5(o.w ?? r.w), h: near5(o.h ?? r.h) }, l = same(p, r); for (const q of l) { const why = blocked(p, q.floor, box, [q.key]); if (why) return no(why); }
  const dx = box.x - r.x, dy = box.y - r.y; if (Math.abs(box.w - r.w) < .001 && Math.abs(box.h - r.h) < .001) { for (const d of p.own.doors) if (d.into === key && d.side) d.pos = r2(d.pos + (vert(d.side) ? dy : dx)); for (const w of p.own.windows) if (w.room === key) w.pos = r2(w.pos + (vert(w.side) ? dy : dx)); }
  for (const q of l) Object.assign(q, box); settle(p); return yes(key);
}
export function removeRoom(p, key) { const r = roomOf(p, key); if (!r) return no('This room does not exist.'); const gone = same(p, r); if (!r.floor && p.floors.slice(1).some((f) => f.some((q) => !gone.includes(q))) && p.floors[0].every((q) => gone.includes(q))) return no('Rooms upstairs stand on this one. Remove those first.'); p.floors = p.floors.map((f) => f.filter((q) => !gone.includes(q))); settle(p); return yes(key); }
export function changeRoom(p, key, { kind, name } = {}) {
  const r = roomOf(p, key); if (!r) return no('This room does not exist.');
  if (kind !== undefined && kind !== r.kind) { if (!Object.hasOwn(ROOMS, kind)) return no(`There is no room kind “${kind}”.`); if ([kind, r.kind].some((k) => k === 'stair' || k === 'garage')) return no('Stairs and garages cannot be turned into another room. Remove the room and draw a new one.'); const own = r.name !== NAMES[r.kind] && !r.name.startsWith(NAMES[r.kind] + ' '); r.kind = kind; if (!own) { r.name = ''; r.name = nameFor(p, kind); } }
  if (name?.trim()) r.name = name.trim().slice(0, 22); settle(p); return yes(key);
}
/** Open space or a wall between two rooms that touch. */
export function joinRooms(p, a, b, how) { const q = roomOf(p, a), s = roomOf(p, b); if (!q || !s || q.floor !== s.floor || !touch(q, s)) return no('These rooms do not share a wall.'); if (!['open', 'wall'].includes(how)) return no('Choose “open” or “wall”.'); p.join[pair(a, b)] = how; settle(p); return yes(); }
export const neighbors = (p, key) => { const r = roomOf(p, key); return p.floors[r.floor].filter((q) => q !== r).map((q) => ({ q, t: touch(q, r) })).filter((x) => x.t && x.t[3] - x.t[2] > .6).map(({ q, t }) => ({ key: q.key, name: q.name, open: isOpen(q, r, p), length: r2(t[3] - t[2]) })); };
export function addFloor(p) { if (p.floors.length > 3) return no('A house can have at most 4 floors.'); if (!p.floors.at(-1).length) return no('Draw rooms on this floor first.'); const f = p.floors.length, s = p.floors[0].find((r) => r.kind === 'stair'); p.floors.push(s ? [{ ...s, key: `r${++p.seq}`, floor: f }] : []); settle(p); return yes(f); }
export function removeFloor(p) { if (p.floors.length < 2) return no('This is the only floor.'); p.floors.pop(); settle(p); return yes(p.floors.length - 1); }

// ---- doors and windows
/** The wall nearest to a point: an outer wall, or the wall between two rooms. */
export function wallAt(p, floor, X, Y, reach = .9, outerOnly = false) {
  const x = X - p.x, y = Y - p.y; let best = null; const look = (o) => { const n = o.v ? x : y, t = o.v ? y : x, d = Math.hypot(n - o.at, Math.max(0, o.from - t, t - o.to)); if (d <= reach && (!best || d < best.d - (o.side ? 0 : .02))) best = { ...o, d, t }; };
  for (const r of p.floors[floor]) for (const s of outerSides(r, p)) look({ ...s, room: r.key }); if (!outerOnly) for (const n of p.walls) if (n.floor === floor) look({ v: n.v, at: n.at, from: n.from, to: n.to, a: n.a, b: n.b }); return best;
}
const RANK = { hall: 0, living: 1, family: 2, dining: 3, kitchen: 4, stair: 5 }, inner = (a, b) => ((RANK[a.kind] ?? 9) >= (RANK[b.kind] ?? 9) ? [a, b] : [b, a]); // a door swings into the quieter room
const taken = (p, floor, side, at, a, b, but) => [...p.windows, ...p.doors.filter((d) => d.side)].find((o) => o.floor === floor && o.side === side && Math.abs(o.at - at) < .02 && o.key !== but && o.pos < b + .1 && o.pos + o.width > a - .1);
/** A free place of this width on a wall, as near as possible to where it was asked for. */
const spotOn = (p, floor, s, t, w, door = false) => { const [m0, m1] = door ? margins(s, outline(p, floor)) : [.25, .25], lo = s.from + m0, hi = s.to - m1 - w; if (hi < lo - .001) return null; for (let d = 0; d < 12; d += .05) for (const e of d ? [-d, d] : [0]) { const a = t - w / 2 + e; if (a >= lo - .001 && a <= hi + .001 && !taken(p, floor, s.side, s.at, a, a + w)) return r2(a); } return null; };
/** Adds a door or a window. Give a point near the wall, or a room with a side (outside) or a second room (inside). `at` is the middle, along the wall. */
export function addOpening(p, { type = 'window', floor, x, y, room, side, to, at, width, sill, top } = {}) {
  const T = OPENINGS[type]; if (!T) return no(`There is no door or window “${type}”.`); const kind = KINDOF[type], W = Math.min(6, Math.max(.4, width ?? T[1])); let s = null, r = room === undefined ? null : roomOf(p, room); if (room !== undefined && !r) return no('This room does not exist.'); if (r) floor = r.floor; floor ??= 0; if (!p.floors[floor]) return no(`This house has no floor ${floor + 1}.`); if (floor && ['front', 'garden', 'gate'].includes(kind)) return no(`${T[0].replace(/,.*/, '')}${kind === 'garden' ? '' : 's'} belong on the ground floor.`);
  if (kind === 'door') {
    let n; if (r && to !== undefined) { const q = roomOf(p, to); if (!q) return no('The second room does not exist.'); n = p.walls.find((n) => [n.a, n.b].includes(r) && [n.a, n.b].includes(q)); if (!n) return no(touch(q, r) ? `The ${lower(r)} and the ${lower(q)} are one open space. Put a wall between them first.` : `The ${lower(r)} and the ${lower(q)} do not share a wall.`); } else { const w = wallAt(p, floor, x, y); if (!w) return no('Click closer to a wall between two rooms.'); if (w.side) return no('This is an outer wall. Inside doors go between two rooms.'); n = w; at = w.t + (w.v ? p.y : p.x); }
    if (n.to - n.from < .95) return no('This wall is too short for a door.'); const [into, from] = inner(n.a, n.b), w = r2(Math.min(W, n.to - n.from - .3)), mid = at === undefined ? n.from + .12 + w / 2 : at - (n.v ? p.y : p.x), pos = r2(Math.min(n.to - .12 - w, Math.max(n.from + .12, mid - w / 2)));
    const id = ++p.seq; p.own.doors.push({ id, kind, floor, v: n.v, into: into.key, from: from.key, pos, width: w, hinge: mid > (n.from + n.to) / 2 ? 1 : 0 }); settle(p); return yes(`o:${id}`);
  }
  if (r) { const l = outerSides(r, p).filter((o) => (side ? o.side === side : true) && (kind !== 'gate' || o.side === 'street')).sort((a, b) => b.to - b.from - a.to + a.from); if (!l.length) return no(side ? `The ${side} side of the ${lower(r)} is not an outer wall.` : `The ${lower(r)} has no outer wall.`); s = { ...l[0], room: r.key }; const m = at === undefined ? null : at - (s.v ? p.y : p.x); if (m !== null) s = { ...(l.find((o) => o.side === s.side && m >= o.from && m <= o.to) ?? l[0]), room: r.key }; s.t = m ?? (s.from + s.to) / 2; } else { s = wallAt(p, floor, x, y, .9, true); if (!s) return no(`${kind ? 'This door goes' : 'Windows go'} in an outer wall. Click closer to one.`); r = roomOf(p, s.room); }
  if (kind === 'gate' && r.kind !== 'garage') return no('A garage door needs a garage. Draw the garage first.'); if (kind === 'gate' && s.side !== 'street') return no('Cars come from the street. Put this door on the street side.'); if (kind !== 'gate' && r.kind === 'garage' && kind) return no('Give the garage a garage door, and put this door in another room.'); if (kind === 'front' && p.own.doors.some((d) => d.kind === 'front')) return no('This house already has a front door. Drag it to another place, or remove it.');
  let w = W, pos = null; for (const k of kind === 'front' || kind === 'gate' ? [W] : [W, W * .8, W * .6, .6].filter((k, i, a) => k <= W && k >= .4 && a.indexOf(k) === i)) if ((pos = spotOn(p, floor, s, s.t, k, !!kind)) !== null) { w = r2(k); break; } if (pos === null) return no(`There is no space left for ${kind ? 'this door' : 'a window'} in this wall.`); const id = ++p.seq;
  if (kind) p.own.doors.push({ id, kind, floor, into: r.key, side: s.side, pos, width: w, hinge: 0 }); else p.own.windows.push({ id, floor, room: r.key, side: s.side, pos, width: w, sill: Math.min(2, Math.max(0, sill ?? T[2])), top: Math.min(2.5, Math.max((sill ?? T[2]) + .3, top ?? T[3])) }); settle(p); return yes(`o:${id}`);
}
const ownOf = (p, key) => { const id = +String(key).slice(2); return p.own.doors.find((d) => d.id === id) ?? p.own.windows.find((w) => w.id === id); };
export function changeOpening(p, key, o) { const q = ownOf(p, key); if (!q) return no('This door or window does not exist.'); for (const k of ['pos', 'width', 'sill', 'top', 'hinge', 'out']) if (o[k] !== undefined) q[k] = o[k]; if (o.at !== undefined) q.pos = r2(o.at - (q.v ?? vert(q.side) ? p.y : p.x) - q.width / 2); settle(p); return yes(key); }
export function removeOpening(p, key) { const q = ownOf(p, key); if (!q) return no('This door or window does not exist.'); p.own.doors = p.own.doors.filter((d) => d !== q); p.own.windows = p.own.windows.filter((d) => d !== q); settle(p); return yes(key); }
/** Adds the doors and windows that are missing. What is already there stays. */
export function autoOpenings(p) {
  if (!p.floors.flat().length) return no('Draw a room first.'); const q = open({ ...p, own: undefined, tweaks: {}, extra: [] }), D = p.own.doors, n0 = D.length + p.own.windows.length, has = (k, f) => D.some((d) => d.kind === k && f(d)), add = (o) => D.push({ id: ++p.seq, ...o });
  const had = { front: has('front', () => true), gate: has('gate', () => true), garden: has('garden', () => true) };
  for (const d of q.doors) {
    const o = { floor: d.floor, into: d.into, pos: d.pos, width: d.width, hinge: d.hinge ?? 0 }, kind = d.front ? 'front' : d.gate ? 'gate' : 'garden';
    if (!d.side) { if (!has('door', (e) => e.into === d.into || e.from === d.into && !OPEN.has(roomOf(p, d.into).kind))) add({ ...o, kind: 'door', v: d.v, from: d.from, ...(d.out ? { out: true } : {}) }); continue; }
    if (had[kind]) continue; open(p); if (!taken(p, d.floor, d.side, d.at, d.pos, d.pos + d.width)) add({ ...o, kind, side: d.side });
  }
  settle(p);
  // rooms that nobody can reach get a door to a neighbor, even when it is not the best one
  for (let turn = 0; turn < 40; turn++) { const all = p.floors.flat(), seen = new Set(), go = [D.find((d) => d.kind === 'front')?.into ?? all[0].key], link = (a, b) => (go.includes(a) && !go.includes(b) ? go.push(b) : go.includes(b) && !go.includes(a) ? go.push(a) : 0); for (let g = -1; g !== go.length;) { g = go.length; for (const n of p.gaps) if (n.to - n.from >= .7) link(n.a.key, n.b.key); for (const d of p.doors) if (!d.side) link(d.into, d.from); const st = kinds(p, 'stair'); for (let i = 1; i < st.length; i++) link(st[i - 1].key, st[i].key); } for (const k of go) seen.add(k);
    const w = p.walls.filter((n) => seen.has(n.a.key) !== seen.has(n.b.key) && n.to - n.from >= .95).sort((m, n) => cost(m) - cost(n))[0]; if (!w) break; if (!addOpening(p, { type: 'door', room: w.a.key, to: w.b.key }).ok) break; }
  for (const w of q.windows) { if (p.own.windows.some((o) => o.room === w.room && !o.fresh)) continue; if (taken(p, w.floor, w.side, w.at, w.pos, w.pos + w.width)) { const s = outerSides(roomOf(p, w.room), p).find((s) => s.side === w.side && Math.abs(s.at - w.at) < .02 && w.pos >= s.from && w.pos < s.to), k = s && [w.width, .9, .6].find((k) => k <= w.width && spotOn(p, w.floor, s, w.pos + w.width / 2, k) !== null); if (!k) continue; w.pos = spotOn(p, w.floor, s, w.pos + w.width / 2, k); w.width = k; } p.own.windows.push({ id: ++p.seq, floor: w.floor, room: w.room, side: w.side, pos: w.pos, width: w.width, sill: w.sill, top: w.top, fresh: true }); open(p); }
  for (const w of p.own.windows) delete w.fresh; settle(p); return { ok: true, added: D.length + p.own.windows.length - n0 };
}
const cost = (n) => { const k = [n.a.kind, n.b.kind]; return (k.includes('stair') ? 5 : 0) + (k.some((x) => SLEEP.has(x)) && !k.some((x) => OPEN.has(x) || x === 'ensuite') ? 9 : 0) + (k.includes('bath') && k.some((x) => ['kitchen', 'dining'].includes(x)) ? 6 : 0) + (k.includes('ensuite') && !k.some((x) => SLEEP.has(x)) ? 8 : 0) - (k.includes('hall') ? 2 : 0) - Math.min(2, n.to - n.from) * .2; };

// ---- furniture and parking
export function addItem(p, { piece, x, y, room, side, color, floor = 0 } = {}) {
  const C = CATALOG[piece]; if (!Object.hasOwn(CATALOG, piece ?? '')) return no(`There is no piece “${piece}”. Look it up with list_catalog.`); const [, w, d] = C, out = outsideSet().has(piece); let r = room && room !== 'garden' ? roomOf(p, room) : null; if (room && room !== 'garden' && !r) return no('This room does not exist.'); if (r) floor = r.floor;
  if (r && (x === undefined || y === undefined)) { const L = [side ?? 'garden', 'street', 'left', 'right', 'garden'], all = furnish(p).filter((i) => i.room === r.key && i.t !== 'rug'), doors = p.doors.filter((q) => q.floor === r.floor && (q.into === r.key || q.from === r.key)); let hit = null; for (const s of side ? [side] : L) { const v = vert(s), a = v ? d : w, b = v ? w : d; for (const k of [.5, .1, .9, .3, .7, 0, 1]) { const q = { t: piece, id: -1, floor, room: r.key, side: s, w: a, h: b, x: 0, y: 0 }; place(p, q, s === 'left' ? r.x : s === 'right' ? r.x + r.w - a : r.x + (r.w - a) * k, s === 'garden' ? r.y : s === 'street' ? r.y + r.h - b : r.y + (r.h - b) * k, { turn: false }); if (q.w > r.w - .2 || q.h > r.h - .2) continue; if (!all.some((i) => over(i, q)) && !doors.some((o) => over({ x: o.v ? o.at - .8 : o.pos, y: o.v ? o.pos : o.at - .8, w: o.v ? 1.6 : o.width, h: o.v ? o.width : 1.6 }, q))) { hit = q; break; } } if (hit) break; } if (!hit) return no(`There is no free place for this in the ${lower(r)}.`); hit.id = ++p.seq; if (color) hit.color = color; p.items.push(hit); return yes(hit.id); }
  if (!num(x) || !num(y)) return no('Say which room it goes in, or give x and y.'); const px = x - p.x, py = y - p.y, here = p.floors[floor]?.find((q) => px >= q.x && px <= q.x + q.w && py >= q.y && py <= q.y + q.h); if (!here && !(out && floor === 0)) return no(out ? 'Garden things go on the ground floor.' : 'Furniture goes inside a room.'); if (!here && !inside(corners(p.brief), x, y)) return no('This is outside the lot.');
  const i = { t: piece, id: ++p.seq, floor, room: here?.key ?? 'out', side: side ?? 'garden', x: px - w / 2, y: py - d / 2, w, h: d, ...(color ? { color } : {}) }; if (vert(i.side)) { i.w = d; i.h = w; i.x = px - d / 2; i.y = py - w / 2; } p.items.push(i); place(p, i, i.x, i.y, { turn: !side }); return yes(i.id);
}
export function changeItem(p, id, { x, y, side, w, h, color } = {}) { const i = p.items.find((i) => i.id === +id); if (!i) return no('This piece does not exist.'); const now = furnish(p).find((q) => q.id === +id); Object.assign(i, { x: now.x, y: now.y }); if (side && !['left', 'right', 'garden', 'street'].includes(side)) return no('A side is left, right, garden or street.'); if (side) { const cx = i.x + i.w / 2, cy = i.y + i.h / 2; face(i, side); i.x = cx - i.w / 2; i.y = cy - i.h / 2; } if (num(w)) i.w = Math.min(8, Math.max(.2, w)); if (num(h)) i.h = Math.min(8, Math.max(.2, h)); if (color !== undefined) color ? (i.color = color) : delete i.color; place(p, i, num(x) ? x - p.x - i.w / 2 : i.x, num(y) ? y - p.y - i.h / 2 : i.y, { turn: false }); return yes(i.id); }
export function removeItem(p, id) { const n = p.items.length; p.items = p.items.filter((i) => i.id !== +id); return p.items.length < n ? yes(+id) : no('This piece does not exist.'); }
/** Furniture for the rooms that have none yet, or for one room. */
export function autoFurnish(p, room) { const all = furnish({ ...p, items: undefined }), full = new Set(p.items.filter((i) => i.t !== 'rug').map((i) => i.room)), l = all.filter((i) => (room ? i.room === room : true) && !full.has(i.room)); for (const i of l) p.items.push(anchor({ ...i, id: ++p.seq }, roomOf(p, i.room))); return { ok: true, added: l.length }; }
/** A carport for 1 to 3 cars, or none. */
export function setCarport(p, { cars = 1, x, y } = {}) {
  if (!cars) { p.car = null; settle(p); return yes(); } if (![1, 2, 3].includes(cars)) return no('A carport is for 1, 2 or 3 cars.'); if (kinds(p, 'garage').length) return no('This house already has a garage. Remove it first.'); const box = { w: PORT[cars], h: 5.4 };
  if (x === undefined) { const b = p.brief, Y = p.y + p.h - box.h, X = [p.x + p.w, p.x - box.w]; const c = X.map((a) => ({ ...box, x: r2(a - p.x), y: r2(Y - p.y) })).find((c) => onLot(p, c) && !p.floors[0].some((r) => over(r, c))); if (!c) return no('There is no space for it beside the house. Give x and y.'); p.car = { ...c, n: cars }; settle(p); return yes(); }
  const c = { ...box, x: r2(x - p.x), y: r2(y - p.y), n: cars }; if (!onLot(p, c)) return no('This is outside the lot.'); const r = p.floors[0].find((r) => over(r, c)); if (r) return no(`The ${lower(r)} is already here.`); p.car = c; settle(p); return yes();
}
/** The whole house as plain data, in meters from the back left corner of the lot. */
export function describe(p) {
  const X = (x) => r2(p.x + x), Y = (y) => r2(p.y + y), b = p.brief, a = buildable(b);
  return { units: 'meters; x goes right along the street, y goes from the garden (0) to the street', lot: { width: b.width, depth: b.depth, ...(b.lot ? { corners: b.lot } : {}), house_may_stand_in: { x: a.x, y: a.y, w: r2(a.w), h: r2(a.h) } }, floors: p.floors.length,
    rooms: p.floors.flat().map((r) => ({ id: r.key, kind: r.kind, name: r.name, floor: r.floor, x: X(r.x), y: Y(r.y), w: r.w, h: r.h, area: r2(r.w * r.h), next_to: neighbors(p, r.key).map((n) => ({ id: n.key, open: n.open })), outer_sides: [...new Set(outerSides(r, p).map((s) => s.side))] })),
    doors: p.doors.map((d) => ({ id: d.key, type: d.front ? 'front' : d.gate ? 'gate' : d.glass ? 'garden' : 'door', floor: d.floor, into: d.into, ...(d.side ? { side: d.side } : { from: d.from }), at: d.v ? Y(d.pos + d.width / 2) : X(d.pos + d.width / 2), width: d.width })), windows: p.windows.map((w) => ({ id: w.key, room: w.room, side: w.side, at: w.v ? Y(w.pos + w.width / 2) : X(w.pos + w.width / 2), width: w.width, bottom: w.sill, top: w.top })),
    furniture: furnish(p).map((i, n) => ({ id: i.id ?? n + 1, piece: i.t, room: i.room, floor: i.floor, x: X(i.x + i.w / 2), y: Y(i.y + i.h / 2), w: r2(i.w), h: r2(i.h), back_to: i.side, ...(i.color ? { color: i.color } : {}) })), parking: b.garage ? { kind: 'garage', cars: b.car } : p.car ? { kind: 'carport', cars: b.car || 1, x: X(p.car.x), y: Y(p.car.y), w: p.car.w, h: p.car.h } : null };
}
/** A saved house read back. Anything that is not right is left out, so a broken file cannot break the app. */
export function revive(s, brief) {
  const p = empty(brief), F = (v, a, z, d = a) => (num(+v) ? Math.min(z, Math.max(a, +v)) : d), key = (k) => typeof k === 'string' && /^[\w-]{1,24}$/.test(k), text = (t, n) => String(t ?? '').slice(0, n), side = (x) => ['left', 'right', 'garden', 'street'].includes(x), color = (c) => (/^#[0-9a-f]{6}$/i.test(c ?? '') ? { color: c } : {});
  p.x = F(s.x, -60, 60, p.x); p.y = F(s.y, -60, 60, p.y); p.floors = (Array.isArray(s.floors) ? s.floors : [[]]).slice(0, 4).map((l, f) => (Array.isArray(l) ? l : []).slice(0, 60).filter((r) => r && Object.hasOwn(ROOMS, r.kind) && key(r.key) && ['x', 'y', 'w', 'h'].every((k) => num(r[k])) && r.w >= .9 && r.h >= .9 && r.w <= 40 && r.h <= 40).map((r) => ({ kind: r.kind, x: r2(r.x), y: r2(r.y), w: r2(r.w), h: r2(r.h), key: r.key, floor: f, name: text(r.name, 22) || NAMES[r.kind] }))); if (!p.floors.length) p.floors = [[]];
  p.floors = p.floors.map((l) => l.filter((r, i) => !l.slice(0, i).some((q) => over(q, r) || q.key === r.key))); if (s.car && ['x', 'y'].every((k) => num(s.car[k])) && !kinds(p, 'garage').length) { const n = Math.round(F(s.car.n ?? brief.car, 1, 3)); p.car = { x: s.car.x, y: s.car.y, w: PORT[n], h: 5.4, n }; }
  p.seq = Math.round(F(s.seq, 0, 1e9)) + 1; p.join = Object.fromEntries(Object.entries(s.join ?? {}).filter(([, v]) => v === 'open' || v === 'wall').slice(0, 400)); const id = (o) => (num(+o.id) ? Math.round(+o.id) : ++p.seq), base = (o) => ({ id: id(o), floor: Math.round(F(o.floor, 0, 3)), pos: F(o.pos, -60, 60, 0), width: F(o.width, .3, 9, 1) });
  p.own = { doors: (s.own?.doors ?? []).slice(0, 300).filter((d) => d && ['door', 'front', 'garden', 'gate'].includes(d.kind) && key(d.into) && (d.kind === 'door' ? key(d.from) : side(d.side))).map((d) => ({ ...base(d), kind: d.kind, into: d.into, hinge: d.hinge ? 1 : 0, ...(d.kind === 'door' ? { from: d.from, v: !!d.v } : { side: d.side }), ...(d.out ? { out: true } : {}) })), windows: (s.own?.windows ?? []).slice(0, 400).filter((w) => w && key(w.room) && side(w.side)).map((w) => ({ ...base(w), room: w.room, side: w.side, sill: F(w.sill, 0, 2, .8), top: F(w.top, .5, 2.6, 2.2) })) };
  const near = (a) => (Array.isArray(a) && ['l', 'r', 't', 'b'].includes(a[0]) && num(+a[1]) ? [a[0], +a[1]] : null); p.items = (s.items ?? []).slice(0, 900).filter((i) => i && CATALOG[i.t] && (i.room === 'out' || key(i.room)) && num(+i.w) && num(+i.h)).map((i) => ({ t: i.t, id: id(i), floor: Math.round(F(i.floor, 0, 3)), room: i.room, side: side(i.side) || i.side === 'none' ? i.side : 'garden', x: F(i.x, -80, 80, 0), y: F(i.y, -80, 80, 0), w: F(i.w, .1, 12), h: F(i.h, .1, 12), ax: near(i.ax) ?? ['l', .1], ay: near(i.ay) ?? ['t', .1], ...color(i.color) }));
  for (const k of ['finish', 'power']) if (s[k] && typeof s[k] === 'object') p[k] = structuredClone(s[k]); if (s.ownViews) { p.ownViews = true; p.cuts = (s.cuts ?? []).slice(0, 14).filter((c) => c && num(c.at)).map((c) => ({ id: text(c.id, 1) || 'A', v: !!c.v, at: +c.at, s: c.s < 0 ? -1 : 1 })); p.cams = (s.cams ?? []).slice(0, 40).filter((c) => c && num(c.x) && num(c.y)).map((c) => ({ id: id(c), name: text(c.name, 24), x: +c.x, y: +c.y, floor: Math.round(F(c.floor, 0, 3)), ...(c.out ? { out: true } : {}), h: F(c.h, .2, 40, 1.5), yaw: F(c.yaw, -20, 20, 0), pitch: F(c.pitch, -1.5, 1.5, 0), fov: F(c.fov, 10, 100, 58) })); } return settle(p);
}
