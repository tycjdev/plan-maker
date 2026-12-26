// Building by hand on the plan: the catalog beside it, the shape that follows the mouse, and what a click or a drag does.
import * as B from './build.js';
import { NAMES } from './plan.js';
import { item, tone, len, size, unit } from './draw.js';
import { furnish } from './furniture.js';
import { outline } from './outline.js';
import { CATALOG, GROUPS, OUTSIDE, find } from './pieces.js';
import { PORT } from './cars.js';
import { place, roomAt } from './model.js';
const c = (x) => +(x * 100).toFixed(1), esc = (s) => String(s).replace(/[&<>"]/g, (k) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[k]), r2 = (x) => Math.round(x * 100) / 100, u = () => (unit.feet ? '' : ' m');
/** What a card in the catalog stands for: a room, a carport, a door or window, or a piece of furniture. */
export const parse = (tool) => { const [a, b] = String(tool ?? '').split(':'); if (a === 'room') { const n = /^garage(\d)$/.exec(b); return n ? { room: 'garage', w: B.GARAGE[n[1]][0], h: B.GARAGE[n[1]][1] } : { room: b, w: B.ROOMS[b]?.[0], h: B.ROOMS[b]?.[1] }; } if (a === 'port') return { port: +b, w: PORT[+b], h: 5.4 }; if (a === 'open') return { open: b }; return CATALOG[tool] ? { piece: tool } : {}; };
export const isOut = (tool) => OUTSIDE.has(tool);
const ROOMSET = [['Living', ['living', 'dining', 'kitchen', 'family', 'office']], ['Sleeping', ['master', 'bed', 'parents']], ['Water', ['bath', 'ensuite', 'laundry']], ['Other', ['hall', 'stair', 'store']]], HINT = { living: 'Living', stair: 'Stairs' };
// ---- pictures for the cards
const pics = {};
function roomPic(k) { return (pics[k] ??= (() => { const p = B.empty({ width: 40, depth: 40 }); B.addRoom(p, { kind: k, x: 10, y: 10 }); B.autoFurnish(p); const r = p.floors[0][0], s = Math.max(r.w, r.h, 2.4) * 100 + 40; return `<svg viewBox="${c(r.w / 2) - s * .72} ${c(r.h / 2) - s / 2} ${s * 1.44} ${s}" aria-hidden="true"><rect class="room ${tone(k)}" width="${c(r.w)}" height="${c(r.h)}"/>${k === 'stair' ? Array.from({ length: 9 }, (_, i) => `<path class="f" d="M0 ${95 + i * 26}H${c(r.w)}"/>`).join('') + `<path class="f" d="M${c(r.w / 2)} 95V${c(r.h)}"/>` : furnish(p).map(item).join('')}<path class="wall" fill-rule="evenodd" d="M-6 -6H${c(r.w) + 6}V${c(r.h) + 6}H-6ZM12 12V${c(r.h) - 12}H${c(r.w) - 12}V12Z"/></svg>`; })()); }
const carShape = (x) => `<rect class="f" x="${x - 88}" y="45" width="176" height="430" rx="45"/><rect class="f" x="${x - 74}" y="145" width="148" height="200" rx="18"/>`;
const parkPic = (n, inside) => { const w = c(inside ? B.GARAGE[n][0] : PORT[n]), s = 640; return `<svg viewBox="${w / 2 - s * .72} -50 ${s * 1.44} ${s}" aria-hidden="true"><rect class="${inside ? 'room plain' : 'car'}" width="${w}" height="540"/>${Array.from({ length: n }, (_, i) => carShape(w * (i + .5) / n)).join('')}${inside ? `<path class="wall" fill-rule="evenodd" d="M-6 -6H${w + 6}V546H-6ZM12 12V528H${w - 12}V12Z"/><rect class="gate" x="40" y="526" width="${w - 80}" height="22"/>` : ''}</svg>`; };
function openPic(k) { // seen from the front, on a wall
  const [, w, sill, top] = B.OPENINGS[k], win = top !== undefined, y0 = win ? sill : 0, y1 = win ? top : k.startsWith('gate') ? 2.25 : 2.1, W = Math.max(3.9, w + .5), x = -w / 2, f = (a, b, d, e, q) => `<rect class="${q}" x="${c(a)}" y="${c(-e)}" width="${c(b - a)}" height="${c(e - d)}"/>`, n = Math.max(1, Math.round(w / 1.05)); let s = f(-W / 2, W / 2, 0, 2.7, 'face') + f(x - .06, x + w + .06, win ? y0 - .06 : 0, y1 + .06, 'trim');
  if (k.startsWith('gate')) s += [0, 1, 2, 3].map((i) => f(x, x + w, i * .5625 + .01, i * .5625 + .55, 'leaf')).join(''); else if (win || k === 'garden') { for (let i = 0; i < n; i++) s += f(x + w * i / n + .02, x + w * (i + 1) / n - .02, y0 + .02, y1 - .02, 'see'); } else s += f(x, x + w, 0, y1, k === 'front' ? 'gold' : 'leaf') + `<circle class="knobdot" cx="${c(x + w - .12)}" cy="-100" r="5"/>`;
  return `<svg viewBox="${c(-W / 2)} -270 ${c(W)} 270" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${s}</svg>`;
}
const card = (tool, now, pic, name, note) => `<button type="button" class="pick" data-tool="${tool}" aria-pressed="${tool === now}">${pic}<b>${name}</b><span>${note}</span></button>`, dims = (w, h) => `${len(w)} × ${len(h)}${u()}`;
const photo = (k) => `<img src="catalog/furniture-${k}.jpg" alt="" loading="lazy" width="180" height="125">`;
/** The catalog beside the plan. `d` is what is open in it: tab, group and the words searched for. */
export function dockHtml(d, p, tool) {
  const tabs = [['rooms', 'Rooms'], ['openings', 'Doors, windows'], ['furniture', 'Furniture']], list = (l) => (l.length ? `<div class="picks">${l.map((k) => card(k, tool, photo(k), CATALOG[k][0], dims(CATALOG[k][1], CATALOG[k][2]))).join('')}</div>` : '<p>Nothing found. Try another word, such as sofa, lamp or tree.</p>');
  const lock = `<div class="lock"><p>This is a ready-made plan. You can move its walls, doors, windows and furniture right away.</p><p>To add, remove or reshape rooms, open it for free building. It keeps looking the same.</p><button type="button" class="btn main" data-act="free">Edit it freely</button></div>`;
  const page = d.text.trim() ? () => list(find(d.text)) : {
    rooms: () => (!p.built ? lock : ROOMSET.map(([t, l]) => `<h3>${t}</h3><div class="picks">${l.map((k) => card(`room:${k}`, tool, roomPic(k), HINT[k] ?? NAMES[k], dims(...B.ROOMS[k]))).join('')}</div>`).join('') + `<h3>Garage in the house</h3><div class="picks">${[1, 2, 3].map((n) => card(`room:garage${n}`, tool, parkPic(n, true), `${n} car${n > 1 ? 's' : ''}`, dims(...B.GARAGE[n]))).join('')}</div><h3>Carport beside it</h3><div class="picks">${[1, 2, 3].map((n) => card(`port:${n}`, tool, parkPic(n), `${n} car${n > 1 ? 's' : ''}`, dims(PORT[n], 5.4))).join('')}</div>`),
    openings: () => (!p.built ? lock : [['Doors', ['door', 'wide', 'front', 'garden', 'gate', 'gate2']], ['Windows', ['small', 'window', 'big', 'tall', 'strip']]].map(([t, l]) => `<h3>${t}</h3><div class="picks">${l.map((k) => card(`open:${k}`, tool, openPic(k), B.OPENINGS[k][0], `${len(B.OPENINGS[k][1])}${u()} wide`)).join('')}</div>`).join('')),
    furniture: () => `<div class="groups" role="radiogroup" aria-label="Room">${Object.keys(GROUPS).map((g) => `<button type="button" role="radio" data-group="${g}" aria-checked="${g === d.group}">${g}</button>`).join('')}</div>${list(GROUPS[d.group])}`,
  }[d.tab];
  return `<div class="docktop"><div class="tabs" role="radiogroup" aria-label="Catalog">${tabs.map(([k, t]) => `<button type="button" role="radio" data-dock="${k}" aria-checked="${k === d.tab && !d.text.trim()}">${t}</button>`).join('')}</div><input type="search" id="docksearch" placeholder="Search furniture" aria-label="Search furniture" value="${esc(d.text)}"></div><div class="dockbody">${page()}</div>${p.built ? `<div class="dockfoot"><button type="button" class="btn" data-act="openings">Add missing doors and windows</button><button type="button" class="btn" data-act="furnish">Furnish empty rooms</button><button type="button" class="btn main" data-act="check">Check my design</button></div>` : ''}`;
}

// ---- finding the right place: rooms click onto the edges of other rooms
const edges = (p, floor, skip, x) => { const out = [], put = (r) => out.push(x ? r.x : r.y, x ? r.x + r.w : r.y + r.h); p.floors.forEach((l, f) => { if (Math.abs(f - floor) < 2) for (const r of l) if (r.key !== skip) put(r); }); if (p.car && !floor) put(p.car); return out; };
const pull = (v, list, step = .1, reach = .22) => { const e = list.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a), Infinity); return Math.abs(e - v) < reach ? r2(e) : r2(Math.round(v / step) * step); };
/** One corner of a room that is being drawn or stretched. */
export const snapPoint = (p, floor, [x, y], skip) => [pull(x, edges(p, floor, skip, true)), pull(y, edges(p, floor, skip, false))];
/** A whole room or carport that is being moved: the nearest of its two edges decides. */
export function snapBox(p, floor, b, skip) { const go = (v, L, list) => { const a = pull(v, list, .05, .25), z = pull(v + L, list, .05, .25) - L; const hit = (q) => list.some((e) => Math.abs(e - q) < .001); return r2(hit(a) && hit(z + L) ? (Math.abs(a - v) <= Math.abs(z - v) ? a : z) : hit(z + L) ? z : a); }; return { ...b, x: go(b.x, b.w, edges(p, floor, skip, true)), y: go(b.y, b.h, edges(p, floor, skip, false)) }; }
const boxOf = ([x0, y0], [x1, y1]) => ({ x: Math.min(x0, x1), y: Math.min(y0, y1), w: r2(Math.abs(x1 - x0)), h: r2(Math.abs(y1 - y0)) });
const shape = (b, why, text) => `<rect class="${why ? 'no' : 'yes'}" x="${c(b.x)}" y="${c(b.y)}" width="${c(b.w)}" height="${c(b.h)}"/>${text ? `<text x="${c(b.x + b.w / 2)}" y="${c(b.y + b.h / 2) - 4}">${esc(text)}</text><text class="s" x="${c(b.x + b.w / 2)}" y="${c(b.y + b.h / 2) + 26}">${dims(b.w, b.h)}</text>` : ''}`;
export const ghostOf = shape;
/** The box a room or carport gets when it is clicked (`from` only) or drawn (`from` and `to`). In meters from the house. */
function wanted(p, floor, T, from, to) { if (T.room && to && Math.hypot(to[0] - from[0], to[1] - from[1]) > .5) return boxOf(snapPoint(p, floor, from), snapPoint(p, floor, to)); return snapBox(p, floor, { x: from[0] - T.w / 2, y: from[1] - T.h / 2, w: T.w, h: T.h }); }
const portWhy = (p, b) => B.blocked({ ...p, car: null }, 0, b);
/** What follows the mouse while something from the catalog is chosen: { html, why }. */
export function hover(p, floor, tool, from, to) {
  const T = parse(tool); if (T.room || T.port) { const b = wanted(p, floor, T, from, to), why = T.port ? (floor ? 'A carport stands on the ground.' : portWhy(p, b)) : B.blocked(p, floor, b); return { html: shape(b, why, T.port ? 'Carport' : NAMES[T.room]), why }; }
  const [x, y] = to ?? from;
  if (T.open) { const [, w, sill] = B.OPENINGS[T.open], inner = ['door', 'wide'].includes(T.open), n = B.wallAt(p, floor, x + p.x, y + p.y, 1.2, !inner); if (!n || inner && n.side) return { html: '', why: inner ? 'Inside doors go in a wall between two rooms.' : `${sill === undefined ? 'This door goes' : 'Windows go'} in an outer wall.` }; const W = Math.min(w, n.to - n.from - .2), a = Math.min(n.to - .1 - W, Math.max(n.from + .1, n.t - W / 2)), lo = n.side ? (n.side === 'left' || n.side === 'garden' ? n.at : n.at - .2) : n.at - .1; return { html: n.v ? `<rect class="yes" x="${c(lo)}" y="${c(a)}" width="20" height="${c(W)}"/>` : `<rect class="yes" x="${c(a)}" y="${c(lo)}" width="${c(W)}" height="20"/>`, why: '' }; }
  if (T.piece) { const [, w, h] = CATALOG[T.piece], here = roomAt(p, floor, x, y), out = isOut(T.piece) && !floor; if (!here && !out) return { html: '', why: isOut(T.piece) ? 'Garden things go on the ground floor.' : 'Furniture goes inside a room.' }; const i = { t: T.piece, id: -1, floor, room: here?.key ?? 'out', side: 'garden', x: x - w / 2, y: y - h / 2, w, h }; if (here || p.floors[floor].length || out) place(p, i, i.x, i.y); return { html: `<g class="piece">${item(i)}</g>${shape(i, '')}`, why: '' }; }
  return { html: '', why: '' };
}
/** Puts the chosen thing on the plan. Answers like build.js, with what to select. */
export function put(p, floor, tool, from, to) {
  const T = parse(tool), X = (b) => ({ x: r2(b.x + p.x), y: r2(b.y + p.y) });
  if (T.room) { const b = wanted(p, floor, T, from, to), a = B.addRoom(p, { kind: T.room, floor, ...X(b), w: b.w, h: b.h }); return { ...a, sel: { k: 'room', id: a.id } }; }
  if (T.port) { if (floor) return { ok: false, why: 'A carport stands on the ground.' }; const old = p.car; p.car = null; const a = B.setCarport(p, { cars: T.port, ...X(wanted(p, 0, T, from)) }); if (!a.ok) p.car = old; return { ...a, sel: { k: 'port', id: 1 } }; }
  const [x, y] = to ?? from; if (T.open) { const a = B.addOpening(p, { type: T.open, floor, x: x + p.x, y: y + p.y }); return { ...a, sel: { k: ['small', 'window', 'big', 'tall', 'strip'].includes(T.open) ? 'win' : 'door', id: a.id } }; }
  return { ok: false, why: '' };
}
/** For the keyboard: finds a place by itself. */
export function putAnywhere(p, floor, tool, room) {
  const T = parse(tool); if (T.room || T.port) { const xs = [...edges(p, floor, null, true), 1.5 - p.x, 3 - p.x], ys = [...edges(p, floor, null, false), 1.5 - p.y, 4 - p.y]; for (const y of ys) for (const x of xs) for (const [a, b] of [[x, y], [x - T.w, y], [x, y - T.h]]) { const q = { x: a, y: b, w: T.w, h: T.h }; if (!(T.port ? portWhy(p, q) : B.blocked(p, floor, q))) return put(p, floor, tool, [a + T.w / 2, b + T.h / 2]); } return { ok: false, why: 'There is no free place for this. Click the plan where it should go.' }; }
  if (T.open) { const type = T.open; for (const r of [B.roomOf(p, room ?? ''), ...p.floors[floor]].filter(Boolean)) { const tries = ['door', 'wide'].includes(type) ? B.neighbors(p, r.key).map((n) => ({ room: r.key, to: n.key })) : [{ room: r.key }]; for (const o of tries) { const a = B.addOpening(p, { type, ...o }); if (a.ok) return { ...a, sel: { k: B.OPENINGS[type].length > 2 ? 'win' : 'door', id: a.id } }; } } return { ok: false, why: 'No wall has a free place for this.' }; }
  return { ok: false, why: 'Click the plan where it should go.' };
}
/** The new box of a room when a handle is pulled to a point. */
export function stretch(p, floor, r, dir, q) { const [x, y] = snapPoint(p, floor, q, r.key), b = { x0: r.x, y0: r.y, x1: r.x + r.w, y1: r.y + r.h }; if (dir.includes('w')) b.x0 = Math.min(x, r2(b.x1 - 1)); if (dir.includes('e')) b.x1 = Math.max(x, r2(b.x0 + 1)); if (dir.includes('n')) b.y0 = Math.min(y, r2(b.y1 - 1)); if (dir.includes('s')) b.y1 = Math.max(y, r2(b.y0 + 1)); return { x: r2(b.x0), y: r2(b.y0), w: r2(b.x1 - b.x0), h: r2(b.y1 - b.y0) }; }
export const toolTip = (tool) => { const T = parse(tool); return T.room ? 'Drag to draw the room, or click for the usual size. Hold Shift to add more than one.' : T.port ? 'Click where the carport should stand.' : T.open ? (['door', 'wide'].includes(T.open) ? 'Click a wall between two rooms.' : 'Click an outer wall. Hold Shift to add more than one.') : `Click where the ${(CATALOG[tool]?.[0] ?? '').toLowerCase()} should go. Hold Shift to add more than one.`; };
/** What the check found, with the way to each problem. */
export function checkHtml(p, list, warn, count) {
  const must = list.filter((x) => x.must && !x.ok), notes = [...list.filter((x) => !x.must && !x.ok).map((x) => ({ text: x.text, rooms: x.rooms })), ...warn.map((w) => ({ text: w.text, rooms: [] }))], go = (x) => (x.rooms?.length ? ` <button type="button" data-go="${esc(x.rooms[0])}">Show me</button>` : ''), good = list.filter((x) => x.ok).length;
  return `<header><h2>${must.length ? `${must.length === 1 ? 'One thing' : `${must.length} things`} to fix first` : 'Your design works'}</h2><button type="button" class="btn" data-act="shut">Close</button></header><div class="found"><p>${must.length ? 'The drawings would be wrong or the house would not work until this is fixed.' : `It passed all ${good} checks that must be right. ${count} drawings are made from it already, and they follow every change you make.`}</p>${must.length ? `<ul class="must">${must.map((x) => `<li>${esc(x.text)}${go(x)}</li>`).join('')}</ul>${must.some((x) => /door|window|get to|reach/i.test(x.text)) ? '<button type="button" class="btn" data-act="openings">Add the missing doors and windows for me</button>' : ''}` : `<div class="next"><button type="button" class="btn main" data-act="drawings">See the drawings</button><button type="button" class="btn" data-act="walk">Walk through it</button></div>`}${notes.length ? `<h3>Could be better</h3><ul>${notes.map((x) => `<li>${esc(x.text)}${go(x)}</li>`).join('')}</ul>` : ''}<p class="fine">This checks the layout and the weight of the house. Wind, earthquakes, the soil and your local rules need a licensed architect and engineer.</p></div>`;
}
export { r2, outline, size };
