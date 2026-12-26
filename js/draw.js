// The drawing: an SVG floor plan in centimeters, with walls you can take hold of.
import { furnish } from './furniture.js';
import { movable } from './edit.js';
import { swing } from './openings.js';
import { buildable, OPEN, SLEEP } from './plan.js';
export const unit = { feet: false };
export const len = (m) => { if (!unit.feet) return `${m.toFixed(2)}`; const t = Math.round(m * 39.3701); return `${Math.floor(t / 12)}′${t % 12}″`; };
export const size = (a) => (unit.feet ? `${Math.round(a * 10.7639)} ft²` : `${a.toFixed(a < 10 ? 1 : 0)} m²`);
const c = (x) => +(x * 100).toFixed(1), R = (x, y, w, h, k, extra = '') => `<rect class="${k}" x="${c(x)}" y="${c(y)}" width="${c(w)}" height="${c(h)}" ${extra}/>`, L = (a, b, d, e, k) => `<path class="${k}" d="M${c(a)} ${c(b)}L${c(d)} ${c(e)}"/>`;
const tone = (k) => (SLEEP.has(k) ? 'sleep' : ['bath', 'ensuite', 'laundry'].includes(k) ? 'wet' : k === 'stair' || k === 'store' || k === 'office' ? 'plain' : 'live');

function item(i) {
  const { x, y, w, h, t, side } = i, v = side === 'left' || side === 'right', o = R(x, y, w, h, 'f', 'rx="4"');
  if (t === 'bed') { const p = .42, two = (v ? h : w) > 1.5, k = []; for (const n of two ? [0, 1] : [0]) { const l = (v ? h : w) / (two ? 2 : 1) - .16; k.push(v ? R(side === 'left' ? x + .08 : x + w - .08 - p, y + .08 + n * (l + .16), p, l, 'f', 'rx="6"') : R(x + .08 + n * (l + .16), side === 'garden' ? y + .08 : y + h - .08 - p, l, p, 'f', 'rx="6"')); } return o + k.join('') + (v ? L(side === 'left' ? x + .62 : x + w - .62, y, side === 'left' ? x + .62 : x + w - .62, y + h, 'f') : L(x, side === 'garden' ? y + .62 : y + h - .62, x + w, side === 'garden' ? y + .62 : y + h - .62, 'f')); }
  if (t === 'sofa') { const b = .24; return o + (side === 'left' ? R(x, y, b, h, 'f') : side === 'right' ? R(x + w - b, y, b, h, 'f') : side === 'garden' ? R(x, y, w, b, 'f') : R(x, y + h - b, w, b, 'f')); }
  if (t === 'table') { const s = [], a = w > h, n = Math.max(w, h) > 1.7 ? 3 : 2; for (let k = 0; k < n; k++) for (const e of [-1, 1]) { const u = (k + .5) / n; s.push(a ? R(x + w * u - .2, e < 0 ? y - .32 : y + h + .04, .4, .28, 'f', 'rx="6"') : R(e < 0 ? x - .32 : x + w + .04, y + h * u - .2, .28, .4, 'f', 'rx="6"')); } return s.join('') + o; }
  if (t === 'shower') return o + L(x, y, x + w, y + h, 'f') + L(x + w, y, x, y + h, 'f'); if (t === 'plant') return `<circle class="f" cx="${c(x + w / 2)}" cy="${c(y + h / 2)}" r="${c(w / 2)}"/>`;
  if (t === 'toilet') return `<ellipse class="f" cx="${c(x + w / 2)}" cy="${c(y + h / 2)}" rx="${c(w / 2 * .9)}" ry="${c(h / 2 * .9)}"/>`; if (t === 'counter') { const m = Math.min(w, h), u = Math.max(w, h), e = u * .3; return o + (w > h ? R(x + e, y + .12, .5, m - .24, 'f', 'rx="4"') : R(x + .12, y + e, m - .24, .5, 'f', 'rx="4"')) + [0, 1].map((n) => `<circle class="f" cx="${c(w > h ? x + u * .66 + n * .28 : x + m / 2)}" cy="${c(w > h ? y + m / 2 : y + u * .66 + n * .28)}" r="10"/>`).join(''); }
  if (t === 'wardrobe') return o + (v ? L(x + w / 2, y + .06, x + w / 2, y + h - .06, 'f') : L(x + .06, y + h / 2, x + w - .06, y + h / 2, 'f')); return o;
}
export function stairLines(r, step) { // the switchback: up on one side, back on the other
  const W = Math.min(r.w, r.h), v = step.v, D = v ? r.w : r.h, cross = v ? r.h : r.w, near = step.at > (v ? r.x : r.y) + .1 ? 1 : 0, land = .95, n = 8, out = []; // near = 1: entry on the far edge
  const pt = (a, b) => { const p = near ? D - a : a; return v ? [r.x + p, r.y + b] : [r.x + b, r.y + p]; };
  for (let i = 0; i <= n; i++) { const a = (D - land) * i / n; out.push([...pt(a, 0), ...pt(a, cross)]); } out.push([...pt(0, cross / 2), ...pt(D - land, cross / 2)]); return { lines: out, up: [pt(.1, cross / 4), pt(D - land / 2, cross / 4), pt(D - land / 2, cross * .75), pt(.1, cross * .75)], W };
}

export function drawing(plan, floor, { mini = false, bad = [], whole = false } = {}) {
  const rooms = plan.floors[floor], s = [], t = .2, at = (o) => o.floor === floor, W = plan.w, H = plan.h;
  for (const r of rooms) s.push(R(r.x, r.y, r.w, r.h, `room ${tone(r.kind)}${bad.includes(r.key) ? ' bad' : ''}`, `data-room="${r.key}"`));
  if (!mini) { const f = furnish(plan).filter(at); s.push(`<g class="furniture">${f.filter((i) => i.t === 'rug').map(item).join('')}${f.filter((i) => i.t !== 'rug').map(item).join('')}</g>`); }
  const st = rooms.find((r) => r.kind === 'stair'); if (st && plan.step) { const k = stairLines(st, plan.step); s.push(k.lines.map((l) => L(...l, 'f')).join('')); if (!mini) s.push(`<path class="up" marker-end="url(#arrowhead)" d="M${k.up.map((p) => p.map(c).join(' ')).join('L')}"/>`); }
  // walls, then the holes in them
  const wall = mini ? .22 : .1;
  for (const n of plan.walls.filter(at)) { const a = Math.max(0, n.from - wall / 2), z = Math.min(n.v ? H : W, n.to + wall / 2); s.push(n.v ? R(n.at - wall / 2, a, wall, z - a, 'wall') : R(a, n.at - wall / 2, z - a, wall, 'wall')); }
  s.push(`<path class="wall" fill-rule="evenodd" d="M0 0H${c(W)}V${c(H)}H0ZM${c(t)} ${c(t)}V${c(H - t)}H${c(W - t)}V${c(t)}Z"/>`);
  const strip = (o, k, a, b, extra = '') => (o.v ? R(o.at === 0 ? a : o.at === W ? W - b : o.at - .06, o.pos, o.at === 0 || o.at === W ? b - a : .12, o.width, k, extra) : R(o.pos, o.at === 0 ? a : o.at === H ? H - b : o.at - .06, o.width, o.at === 0 || o.at === H ? b - a : .12, k, extra));
  for (const w of plan.windows.filter(at)) s.push(strip(w, 'glass', -.01, t + .01), strip(w, 'pane', .07, .13));
  for (const d of plan.doors.filter(at)) {
    const out = d.from === 'out' || d.glass, rr = rooms.find((r) => r.key === d.into); s.push(strip(d, d.glass ? 'glass' : 'hole', -.01, t + .01)); if (d.glass) { s.push(strip(d, 'pane', .07, .13)); continue; } if (mini) continue;
    const dir = swing(d, plan).dir, face = out && !d.out ? (d.at === 0 ? t : d.at - t) : d.at, h = d.hinge ? d.pos + d.width : d.pos, e = d.hinge ? d.pos : d.pos + d.width, tip = face + dir * d.width, sweep = (dir > 0) === (e > h) === d.v ? 0 : 1;
    s.push(d.v ? `<path class="door" d="M${c(face)} ${c(h)}H${c(tip)}A${c(d.width)} ${c(d.width)} 0 0 ${sweep} ${c(face)} ${c(e)}"/>` : `<path class="door" d="M${c(h)} ${c(face)}V${c(tip)}A${c(d.width)} ${c(d.width)} 0 0 ${sweep} ${c(e)} ${c(face)}"/>`);
    if (d.front) { const [x, y] = d.v ? [d.at + (d.at ? .5 : -.5), d.pos + .5] : [d.pos + .5, d.at + .5]; s.push(`<path class="enter" d="${d.v ? `M${c(x)} ${c(y - .17)}L${c(x + (d.at ? -.3 : .3))} ${c(y)}L${c(x)} ${c(y + .17)}Z` : `M${c(x - .17)} ${c(y)}L${c(x)} ${c(y - .3)}L${c(x + .17)} ${c(y)}Z`}"/>`); }
  }
  if (plan.car && floor === 0) { const k = plan.car; s.push(R(k.x, k.y, k.w, k.h, 'car'), R(k.x + .6, k.y + .5, 1.8, 4.3, 'f', 'rx="45"'), R(k.x + .75, k.y + 1.5, 1.5, 2, 'f', 'rx="18"')); }
  if (mini) return `<svg viewBox="${c(-.4 + Math.min(0, plan.car?.x ?? 0))} -40 ${c(Math.max(W, plan.car ? plan.car.x + 3 : 0) - Math.min(0, plan.car?.x ?? 0) + .8)} ${c(Math.max(H, plan.car ? plan.car.y + plan.car.h : 0) + .8)}" aria-hidden="true">${s.join('')}</svg>`;
  // names, with a size that fits
  for (const r of rooms) { const cx = c(r.x + r.w / 2), cy = c(r.y + r.h / 2), up = r.h > r.w * 1.5 && r.w < 2.1, room = up ? r.h : r.w, fs = Math.min(30, room * 100 / (r.name.length * .64)), small = r.kind === 'hall' || r.kind === 'stair' || r.w * r.h < 3.2; s.push(`<g class="name" transform="translate(${cx} ${cy})${up ? ' rotate(-90)' : ''}"><text style="font-size:${fs.toFixed(0)}px" y="${small ? 9 : 0}">${r.name}</text>${small ? '' : `<text class="area" y="27">${size(r.w * r.h)}</text>`}</g>`); }
  // measures along two sides
  const cuts = (get, end) => [...new Set([0, end, ...get])].sort((a, b) => a - b).filter((x, i, a) => !i || x - a[i - 1] > .35), top = cuts(rooms.filter((r) => r.y < .02).map((r) => r.x), W), lft = cuts(rooms.filter((r) => r.x < .02).map((r) => r.y), H), ox = Math.min(0, plan.car && floor === 0 ? plan.car.x : 0);
  const mark = (a, b, y, h) => { const m = (a + b) / 2; return h ? `${L(a, y, b, y, 'dim')}${L(a, y - .1, a, y + .1, 'dim')}${L(b, y - .1, b, y + .1, 'dim')}<text class="measure" x="${c(m)}" y="${c(y) - 9}">${len(b - a)}</text>` : `${L(y, a, y, b, 'dim')}${L(y - .1, a, y + .1, a, 'dim')}${L(y - .1, b, y + .1, b, 'dim')}<text class="measure" transform="translate(${c(y) - 9} ${c(m)}) rotate(-90)">${len(b - a)}</text>`; };
  for (let i = 1; i < top.length; i++) s.push(mark(top[i - 1], top[i], -.45, true)); s.push(mark(0, W, -1, true)); for (let i = 1; i < lft.length; i++) s.push(mark(lft[i - 1], lft[i], ox - .45, false)); s.push(mark(0, H, ox - 1, false));
  const lot = buildable(plan.brief), px = -plan.x, py = -plan.y; let base = '';
  base += R(px, py, plan.plot.w, plan.plot.h, 'plot') + R(px + lot.x, py + lot.y, lot.w, lot.h, 'line') + `<text class="ground" x="${c(W / 2)}" y="${c(whole ? py + .42 : -1.5)}">Garden</text><text class="ground" x="${c(W * .25)}" y="${c(whole ? py + plan.plot.h - .2 : Math.max(H, plan.car ? plan.car.y + plan.car.h : 0) + 1)}">Street side</text>`;
  const grips = movable(plan, floor).filter((w) => !w.locked).map((w, i) => { const m = w.v ? [w.at, (w.from + w.to) / 2] : [(w.from + w.to) / 2, w.at]; return `<g class="grip ${w.v ? 'v' : 'h'}" data-wall="${i}" tabindex="0" role="slider" aria-label="Wall between ${w.names.join(', ')}" aria-valuenow="${w.at}" aria-valuemin="${w.lo.toFixed(2)}" aria-valuemax="${w.hi.toFixed(2)}">${w.v ? R(w.at - .16, w.from + .1, .32, w.to - w.from - .2, 'hit') : R(w.from + .1, w.at - .16, w.to - w.from - .2, .32, 'hit')}${w.v ? R(w.at - .06, w.from, .12, w.to - w.from, 'hold') : R(w.from, w.at - .06, w.to - w.from, .12, 'hold')}<circle cx="${c(m[0])}" cy="${c(m[1])}" r="11"/></g>`; });
  const knobs = plan.doors.map((d, i) => [d, i]).filter(([d]) => at(d) && !d.glass).map(([d, i]) => { const w = swing(d, plan), name = d.front ? 'Front door' : `${rooms.find((r) => r.key === d.into).name} door`, [a, b, c1, d1] = w.box; return `<g class="knob ${d.v ? 'v' : 'h'}" data-door="${i}" tabindex="0" role="button" aria-label="${name}, hinge on side ${d.hinge + 1}, opens ${d.out ? 'out' : 'in'}. Enter changes the swing, arrows move it"><title>${name}: click to change the swing, drag to move</title>${R(a, b, c1 - a, d1 - b, 'hit')}${d.v ? R(d.at - .14, d.pos, .28, d.width, 'hold') : R(d.pos, d.at - .14, d.width, .28, 'hold')}</g>`; });
  const x0 = Math.min(px, ox - 1.5) - .3, x1 = px + plan.plot.w + .3, y0 = Math.min(py, -1.5) - .3, y1 = py + plan.plot.h + .3;
  const cx0 = Math.min(plan.car ? plan.car.x : 0, 0) - 1.75, cy0 = -1.85, box = whole ? [x0, y0, x1 - x0, y1 - y0] : [cx0, cy0, Math.max(W, plan.car ? plan.car.x + 3 : 0) + .7 - cx0, Math.max(H, plan.car ? plan.car.y + plan.car.h : 0) + 1.35 - cy0];
  return `<svg class="plan" viewBox="${box.map(c).join(' ')}" role="group" aria-label="Floor plan"><defs><marker id="arrowhead" markerWidth="8" markerHeight="8" refX="5" refY="4" orient="auto"><path d="M1 1L6 4L1 7" fill="none" stroke="#1a2333"/></marker></defs>${base}<g>${R(0, 0, W, H, 'floor')}${s.join('')}</g>${grips.join('')}${knobs.join('')}</svg>`;
}
