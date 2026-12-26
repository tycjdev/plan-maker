// One house and everything a person changed about it: rooms, doors, windows, furniture, colors, outlets, sections and cameras.
import { inspect } from './inspect.js';
import { open } from './openings.js';
import { furnish, pin, anchor } from './furniture.js';
import { structure, RULES } from './structure.js';
import { plumbing, electrical, PIPES, POWER } from './services.js';
import { quantities } from './quantities.js';
import { firstCuts } from './sheets.js';
import { isOuter } from './outline.js';
import * as box from './pieces.js';
const OUTSIDE = box.OUTSIDE, FREE = new Set([...box.FLATS, 'table', 'table2', 'table4', 'table6', 'table8', 'round', 'round6', 'benchset', 'diningchair', 'coffee', 'coffeeround', 'plant', 'island', 'islandseat', 'islandsink', 'stool', 'pool', 'pingpong', 'foosball', 'meeting', 'pouf', 'yoga']); // these stand anywhere; the rest turns its back to a wall
const EXTRA = ['tweaks', 'extra', 'items', 'power', 'finish', 'cuts', 'cams'], HAND = ['x', 'y', 'w', 'h', 'seq', 'floors', 'own', 'join', 'car', 'brief', 'ownViews'], copy = (x) => (x === undefined ? undefined : structuredClone(x));
export const RULESET = () => ({ st: { fc: RULES.fc, fy: RULES.fy, soil: RULES.soil, live: RULES.live, maxSpan: RULES.maxSpan }, pl: { waste: PIPES.waste }, el: { volts: POWER.volts, ac: POWER.ac, range: POWER.range } });
export function firstCams(plan) {
  const r = plan.floors[0].find((r) => r.kind === 'living') ?? plan.floors[0].slice().sort((a, b) => b.w * b.h - a.w * a.h)[0]; if (!r) return []; const all = furnish(plan).filter((i) => i.room === r.key && !['rug', 'coffee'].includes(i.t)), g = plan.doors.find((d) => d.glass && !d.gate && d.into === r.key), tx = g ? (g.pos + g.width / 2 + r.x + r.w / 2) / 2 : r.x + r.w / 2, ty = r.y + (g ? r.h * .25 : r.h / 2), spots = [[.4, .4], [r.w - .4, .4], [.4, r.h - .4], [r.w - .4, r.h - .4], [r.w / 2, r.h - .35], [.4, r.h / 2], [r.w - .4, r.h / 2]].map(([a, b]) => [r.x + a, r.y + b]).filter(([x, y]) => !all.some((i) => x > i.x - .25 && x < i.x + i.w + .25 && y > i.y - .25 && y < i.y + i.h + .25)), [x, y] = (spots.length ? spots : [[r.x + r.w / 2, r.y + r.h - .4]]).sort((a, b) => Math.hypot(b[0] - tx, b[1] - ty) - Math.hypot(a[0] - tx, a[1] - ty))[0], yaw = (x0, y0, x1, y1) => Math.atan2(-(x1 - x0), -(y1 - y0)), left = plan.car ? plan.car.x < plan.w / 2 : r.x + r.w / 2 > plan.w / 2, ox = left ? plan.w * 1.05 + 1 : -plan.w * .05 - 1, n = plan.floors.length, oy = plan.plot.h - plan.y + 5.5 + Math.max(0, n - 2) * 3;
  return [{ id: 1, name: 'Living room', x, y, floor: 0, h: 1.45, yaw: yaw(x, y, tx, ty), pitch: -.06, fov: 58 }, { id: 2, name: 'From the street', x: ox, y: oy, floor: 0, out: true, h: 1.7, yaw: yaw(ox, oy, plan.w * (left ? .45 : .55), plan.h * .4), pitch: n > 2 ? .24 : n > 1 ? .2 : .03, fov: n > 2 ? 60 : n > 1 ? 56 : 40 }];
}
/** The check for new plans. Larger rooms must also stand on a clean frame: no column in a door, no beam that is too long. */
export const checker = (size) => (p) => { const c = inspect(open(p)); if (size >= .85 && size <= 1.2 && p.floors.length < 3 || c.some((x) => x.must && !x.ok)) return c; const no = (id, text) => [...c, { ok: false, must: true, id, text, rooms: [] }], F = furnish(p); if (p.floors.flat().some((r) => ['bath', 'ensuite'].includes(r.kind) && ['toilet', 'basin', 'shower'].some((t) => !F.some((i) => i.room === r.key && box.actsAs(i.t) === t)))) return no('fixtures', 'A bathroom is too small'); const s = structure(p), w = s.warn.find((x) => /door|free|long|too much/.test(x.text)); return w ? no('frame', w.text) : s.beams.some((b) => b.h > .651) ? no('frame', 'A beam hangs too low') : c; };
export const ready = (p) => { p.cuts ??= firstCuts(p); p.cams ??= firstCams(p); return p; };
export const snap = (p) => ({ ...(p.built ? { hand: Object.fromEntries(HAND.map((k) => [k, copy(p[k])])) } : {}), rooms: p.floors.map((f) => f.map(({ x, y, w, h, name }) => ({ x, y, w, h, name }))), ...Object.fromEntries(EXTRA.map((k) => [k, copy(p[k])])) });
export function restore(p, s) { if (s.hand) for (const k of HAND) s.hand[k] === undefined ? delete p[k] : (p[k] = copy(s.hand[k])); else p.floors.forEach((f, i) => f.forEach((r, k) => Object.assign(r, s.rooms[i]?.[k]))); for (const k of EXTRA) s[k] === undefined ? delete p[k] : (p[k] = copy(s[k])); if (p.built && !p.floors.flat().length) return Object.assign(p, { doors: [], windows: [], walls: [], gaps: [], beds: [], step: null, cuts: [], cams: [] }); open(p); return ready(p); }
export function engineer(p, look, rules) { const items = furnish(p), st = structure(p, look, rules.st), pl = plumbing(p, items, rules.pl), el = electrical(p, items, pl.heater, rules.el); return { plan: p, look, items, st, pl, el, q: quantities(p, st, pl, el, look), cuts: p.cuts }; }
export const tweak = (p, key, o) => { const q = p.own && [...p.own.doors, ...p.own.windows].find((d) => `o:${d.id}` === key); if (q) { if (o.off) { p.own.doors = p.own.doors.filter((d) => d !== q); p.own.windows = p.own.windows.filter((d) => d !== q); } else Object.assign(q, o); return open(p); } (p.tweaks ??= {})[key] = { ...p.tweaks[key], ...o }; open(p); };
const roomAt = (p, f, x, y) => p.floors[f].find((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
export { roomAt };
/** Moves a piece of furniture. It stops at walls, and turns its back to the wall it touches. */
export function place(p, i, x, y, { turn = true } = {}) {
  if (OUTSIDE.has(i.t) && !i.floor && !roomAt(p, 0, x + i.w / 2, y + i.h / 2)) { i.room = 'out'; i.x = Math.min(p.plot.w - p.x - i.w, Math.max(-p.x, x)); i.y = Math.min(p.plot.h - p.y - i.h, Math.max(-p.y, y)); return i; }
  const f = i.floor, r = roomAt(p, f, x + i.w / 2, y + i.h / 2) ?? p.floors[f].find((q) => q.key === i.room) ?? p.floors[f][0], gap = (s) => (isOuter(r, p, s) ? .2 : .05) + .01, x0 = r.x + gap('left'), x1 = r.x + r.w - gap('right'), y0 = r.y + gap('garden'), y1 = r.y + r.h - gap('street'); i.room = r.key;
  if (turn && !FREE.has(i.t)) { const cx = x + i.w / 2, cy = y + i.h / 2, d = [['left', cx - x0], ['right', x1 - cx], ['garden', cy - y0], ['street', y1 - cy]].sort((a, b) => a[1] - b[1])[0], reach = Math.min(i.w, i.h) / 2 + .22; if (d[1] < reach && d[0] !== i.side) { face(i, d[0]); x = cx - i.w / 2; y = cy - i.h / 2; } }
  const s = .16; if (x < x0 + s) x = x0; if (x > x1 - i.w - s) x = x1 - i.w; if (y < y0 + s) y = y0; if (y > y1 - i.h - s) y = y1 - i.h; i.x = Math.max(x0, Math.min(x, Math.max(x0, x1 - i.w))); i.y = Math.max(y0, Math.min(y, Math.max(y0, y1 - i.h))); anchor(i, r); return i;
}
export function face(i, side) { const v = (s) => s === 'left' || s === 'right', a = v(i.side), b = v(side); if (a !== b) [i.w, i.h] = [i.h, i.w]; i.side = side; }
/** The changed copy of a piece, with its real place filled in. */
export const piece = (p, id) => { pin(p); const now = furnish(p).find((i) => i.id === +id), own = p.items.find((i) => i.id === +id); return now && Object.assign(own, { x: now.x, y: now.y }); };
