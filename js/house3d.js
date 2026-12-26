// The 3D house. Built from the same rooms, doors and windows as the drawing, in meters.
import * as T from '../vendor/three.js';
const { mergeGeometries } = T;
import { furnish } from './furniture.js';
import { OPEN, random } from './plan.js';
import { STEPS } from './inspect.js';
export const FL = .3, UP = 2.95, HI = 2.7; // floor above the ground, floor to floor, ceiling
const { Vector3: V } = T;

/** Collects faces of one material into a single mesh, with textures measured in meters. */
class Batch {
  constructor(material, o = {}) { this.m = material; this.o = o; this.p = []; this.n = []; this.t = []; }
  face(...q) { const [a, b, c] = q, n = new V().subVectors(b, a).cross(new V().subVectors(c, a)).normalize(), u = Math.abs(n.y) > .999 ? new V(1, 0, 0) : new V(0, 1, 0).cross(n).normalize(), w = new V().crossVectors(n, u); for (let i = 1; i < q.length - 1; i++) for (const x of [q[0], q[i], q[i + 1]]) { this.p.push(x.x, x.y, x.z); this.n.push(n.x, n.y, n.z); this.t.push(x.dot(u), x.dot(w)); } return this; }
  box(x0, y0, z0, x1, y1, z1) { if (x1 - x0 < .001 || y1 - y0 < .001 || z1 - z0 < .001) return this; const p = (x, y, z) => new V(x ? x1 : x0, y ? y1 : y0, z ? z1 : z0); return this.face(p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)).face(p(1, 0, 0), p(0, 0, 0), p(0, 1, 0), p(1, 1, 0)).face(p(1, 0, 1), p(1, 0, 0), p(1, 1, 0), p(1, 1, 1)).face(p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0)).face(p(0, 1, 1), p(1, 1, 1), p(1, 1, 0), p(0, 1, 0)).face(p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1)); }
  slab(pts, d) { const up = pts.map((q) => q.clone()), lo = pts.map((q) => q.clone().add(new V(0, -d, 0))); this.face(...up).face(...lo.slice().reverse()); up.forEach((q, i) => { const j = (i + 1) % up.length; this.face(lo[i], lo[j], up[j], up[i]); }); return this; }
  mesh() { if (!this.p.length) return null; const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(this.t, 2)); const m = new T.Mesh(g, this.m); m.castShadow = this.o.cast !== false; m.receiveShadow = this.o.get !== false; return m; }
}

// ---- materials, painted here so nothing has to be downloaded
const R = random(7), cache = new Map(), hex = (c) => '#' + new T.Color(c).getHexString(), shade = (c, k) => { const x = new T.Color(c); return hex(x.offsetHSL(0, 0, k)); };
function paint(key, w, h, size, fn, o = {}) {
  if (cache.has(key)) return cache.get(key); const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d'); fn(g, w, h);
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(1 / size[0], 1 / size[1]); t.anisotropy = 8; t.colorSpace = T.SRGBColorSpace; const m = new T.MeshStandardMaterial({ map: t, roughness: .85, ...o }); cache.set(key, m); return m;
}
const flat = (key, color, o = {}) => { if (!cache.has(key)) cache.set(key, new T.MeshStandardMaterial({ color, roughness: .8, ...o })); return cache.get(key); };
const grain = (g, w, h, n, a) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${R() < .5 ? '0,0,0' : '255,255,255'},${R() * a})`; g.fillRect(R() * w, R() * h, 1 + R() * 2, 1 + R() * 2); } };
const boards = (key, color, n, up, size, gap = .1, o) => paint(key, 512, 512, size, (g, w, h) => { const s = w / n; for (let i = 0; i < n; i++) { g.fillStyle = shade(color, (R() - .5) * .07); up ? g.fillRect(i * s, 0, s, h) : g.fillRect(0, i * s, w, s); for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(0,0,0,${R() * .06})`; const p = i * s + R() * s; up ? g.fillRect(p, 0, 1, h) : g.fillRect(0, p, w, 1); } g.fillStyle = `rgba(0,0,0,${gap * 4})`; up ? g.fillRect(i * s, 0, 3, h) : g.fillRect(0, i * s, w, 3); } }, o);
const plaster = (key, color) => paint(key, 256, 256, [2, 2], (g, w, h) => { g.fillStyle = hex(color); g.fillRect(0, 0, w, h); grain(g, w, h, 2600, .05); }, { roughness: .95 });
const tiles = (key, color, n, size, o) => paint(key, 512, 512, size, (g, w, h) => { const s = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = shade(color, (R() - .5) * .05); g.fillRect(i * s, j * s, s - 3, s - 3); } }, o);
const floorboards = (key, color) => paint(key, 512, 512, [2.4, 1.2], (g, w, h) => { const n = 8, s = h / n; for (let j = 0; j < n; j++) { let x = -R() * 200; while (x < w) { const l = 150 + R() * 160; g.fillStyle = shade(color, (R() - .5) * .08); g.fillRect(x, j * s, l, s); g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x, j * s, 2, s); x += l; } g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(0, j * s, w, 2); } }, { roughness: .55 });
const clay = (key, color) => paint(key, 512, 512, [2.4, 2.4], (g, w, h) => { const n = 8, s = w / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = g.createLinearGradient(i * s, 0, i * s + s, 0), c = shade(color, (R() - .5) * .09); a.addColorStop(0, shade(c, -.16)); a.addColorStop(.35, shade(c, .05)); a.addColorStop(.75, c); a.addColorStop(1, shade(c, -.2)); g.fillStyle = a; g.fillRect(i * s, j * s, s, s); g.fillStyle = 'rgba(40,10,0,.38)'; g.fillRect(i * s, j * s + s - 5, s, 5); } });
const seam = (key, color) => paint(key, 512, 64, [1.8, 1], (g, w, h) => { g.fillStyle = hex(color); g.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(i * 128, 0, 5, h); g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(i * 128 + 5, 0, 5, h); } }, { roughness: .45, metalness: .35 });

export const THEMES = {
  modern: { name: 'Modern', note: 'Flat roof, timber and white walls', roof: 'flat', wall: () => plaster('w1', '#f1efe9'), accent: () => boards('a1', '#a8703f', 8, true, [1.1, 2.6]), top: () => flat('r1', '#3a3f45', { roughness: .7 }), frame: '#23272c', trim: '#2b3036', floor: () => floorboards('f1', '#c9a274'), post: '#23272c', deck: () => boards('d1', '#9b7350', 7, false, [2, 1]), door: '#8a5730' },
  farm: { name: 'Farmhouse', note: 'Steep roof and white boards', roof: 'gable', wall: () => boards('w2', '#f4f3ee', 4, true, [1.3, 2.6], .06), accent: () => boards('a2', '#e9e7df', 4, true, [1.3, 2.6], .07), top: () => seam('r2', '#363c42'), frame: '#1f2326', trim: '#fbfaf6', floor: () => floorboards('f2', '#a97c50'), post: '#fbfaf6', deck: () => boards('d2', '#8d7a66', 7, false, [2, 1]), door: '#2f4f4a' },
  sunny: { name: 'Mediterranean', note: 'Clay tiles and warm plaster', roof: 'hip', wall: () => plaster('w3', '#f0dfc2'), accent: () => paint('a3', 512, 256, [2.2, 1.1], (g, w, h) => { g.fillStyle = '#b9a98c'; g.fillRect(0, 0, w, h); for (let j = 0; j < 5; j++) { let x = -R() * 60; while (x < w) { const l = 50 + R() * 90; g.fillStyle = shade('#d3c1a0', (R() - .5) * .14); g.fillRect(x + 2, j * 51 + 2, l - 4, 47); x += l; } } }), top: () => clay('r3', '#b4552f'), frame: '#6b4a30', trim: '#7b5233', floor: () => tiles('f3', '#cf9a6d', 5, [2, 2], { roughness: .5 }), post: '#7b5233', deck: () => tiles('d3', '#c98f66', 5, [2, 2]), door: '#2c5f78' },
};
const DARK = new T.Color('#0c1424');

export function buildHouse(plan, theme) {
  const th = THEMES[theme], root = new T.Group(), many = plan.floors.length, parts = { floors: [], roof: new T.Group(), fit: [], ground: new T.Group() }, W = plan.w, H = plan.h;
  root.position.set(plan.x - plan.plot.w / 2, 0, plan.y - plan.plot.h / 2);
  const glass = cache.get('glass') ?? new T.MeshPhysicalMaterial({ color: '#a9c6d4', roughness: .06, metalness: 0, transparent: true, opacity: .32, envMapIntensity: 1.6, side: T.DoubleSide, depthWrite: false, emissive: '#ffc983', emissiveIntensity: 0 }); cache.set('glass', glass);
  const frame = flat('fr' + theme, th.frame, { roughness: .5 }), trim = flat('tr' + theme, th.trim), inner = flat('in', '#f6f3ec', { roughness: .95 }), wet = tiles('wet', '#dfe6e6', 6, [1.8, 1.8], { roughness: .3 }), wood = th.floor(), lit = th.accent();
  const front = plan.doors.find((d) => d.front), main = plan.floors[0].find((r) => r.kind === 'living');
  plan.floors.forEach((rooms, f) => {
    const y = FL + f * UP, g = new T.Group(), b = { out: new Batch(th.wall()), acc: new Batch(lit), in: new Batch(inner), fr: new Batch(frame), gl: new Batch(glass, { cast: false }), wood: new Batch(wood, { cast: false }), wet: new Batch(wet, { cast: false }), slab: new Batch(flat('slab', '#d9d5cc')), door: new Batch(flat('dr' + theme, th.door, { roughness: .5 })), idoor: new Batch(flat('idoor', '#e9e2d6', { roughness: .6 })) };
    const last = f === many - 1, top = y + (last ? HI : UP);
    // floors
    for (const r of rooms) { if (r.kind === 'stair' && f) continue; const x0 = Math.max(.13, r.x), z0 = Math.max(.13, r.y), x1 = Math.min(W - .13, r.x + r.w), z1 = Math.min(H - .13, r.y + r.h); if (f) b.slab.box(x0, y - .25, z0, x1, y - .02, z1); (['bath', 'ensuite', 'laundry'].includes(r.kind) ? b.wet : b.wood).box(x0, y - .02, z0, x1, y, z1); }
    const run = (from, to, holes, put, y0 = y, y1 = top) => { let a = from; for (const h of holes.filter((h) => h.pos >= from - .01 && h.pos + h.width <= to + .01).sort((p, q) => p.pos - q.pos)) { put(a, h.pos, y0, y1); put(h.pos, h.pos + h.width, y0, y + (h.sill ?? 0)); put(h.pos, h.pos + h.width, y + (h.top ?? 2.1), y1); a = h.pos + h.width; } put(a, to, y0, y1); };
    // outer walls in two skins: what the street sees and what the room sees
    for (const s of [{ v: true, at: 0, len: H }, { v: true, at: W, len: H }, { v: false, at: 0, len: W }, { v: false, at: H, len: W }]) {
      const holes = [...plan.windows, ...plan.doors.filter((d) => d.from === 'out' || d.glass)].filter((o) => o.floor === f && o.v === s.v && Math.abs(o.at - s.at) < .02), lowSide = s.at === 0, n0 = lowSide ? 0 : s.at - .12, n1 = lowSide ? .12 : s.at, i0 = lowSide ? .12 : s.at - .2, i1 = lowSide ? .2 : s.at - .12;
      // the living room wears the accent
      const cut = [0, s.len]; const o = f === 0 && theme !== 'farm' && (s.v ? (lowSide ? main.x < .02 : main.x + main.w > W - .02) : (lowSide ? main.y < .02 : main.y + main.h > H - .02)) ? (s.v ? [main.y, main.y + main.h] : [main.x, main.x + main.w]) : null; if (o) cut.push(...o);
      const c = [...new Set(cut)].sort((p, q) => p - q);
      for (let k = 1; k < c.length; k++) { const acc = o && c[k - 1] >= o[0] - .01 && c[k] <= o[1] + .01; run(c[k - 1], c[k], holes, (a, z, y0, y1) => (s.v ? (acc ? b.acc : b.out).box(n0, y0, a, n1, y1, z) : (acc ? b.acc : b.out).box(a, y0, n0, z, y1, n1)), f ? y - .25 : y - .06); }
      run(.12, s.len - .12, holes, (a, z, y0, y1) => (s.v ? b.in.box(i0, y0, a, i1, Math.min(y1, y + HI), z) : b.in.box(a, y0, i0, z, Math.min(y1, y + HI), i1)));
      for (const h of holes) { // frames, bars and glass
        const lo = y + (h.sill ?? 0), hi = y + (h.top ?? 2.1), at = lowSide ? .06 : s.at - .06, d = .07, put = (k, a, z, y0, y1, w = d) => (s.v ? b[k].box(at - w / 2, y0, a, at + w / 2, y1, z) : b[k].box(a, y0, at - w / 2, z, y1, at + w / 2)), p = h.pos, e = h.pos + h.width, t = .055;
        put('fr', p, p + t, lo, hi, .15); put('fr', e - t, e, lo, hi, .15); put('fr', p, e, hi - t, hi, .15); if (!h.front) put('fr', p, e, lo, lo + t, .15);
        if (h.front) { put('door', p + t, e - t, lo, hi - t, .05); const kx = p + h.width - .16; put('fr', kx, kx + .03, lo + .8, lo + 1.35, .15); if (h.width > .9) put('gl', p + .2, p + .36, lo + .3, hi - .3, .06); }
        else { put('gl', p + t, e - t, lo + t, hi - t, .012); const n = Math.max(1, Math.round(h.width / (h.glass ? 1.05 : .95))); for (let i = 1; i < n; i++) { const x = p + h.width * i / n; put('fr', x - .025, x + .025, lo, hi); } if (theme === 'farm' && !h.glass && hi - lo > 1) put('fr', p, e, (lo + hi) / 2 - .015, (lo + hi) / 2 + .015); if (!h.glass) { const e2 = theme === 'modern' ? 0 : .06; if (e2) { const o2 = lowSide ? -.05 : s.at; s.v ? b.fr.box(o2, lo - .06, p - .06, o2 + .05, lo, e + .06) : b.fr.box(p - .06, lo - .06, o2, e + .06, lo, o2 + .05); } } }
      }
      // shutters for the warm house
      if (theme === 'sunny') for (const h of holes) if (!h.front && !h.glass && h.width > .8) for (const e of [h.pos - .42, h.pos + h.width + .04]) if (e > .05 && e + .38 < s.len - .05) { const o2 = lowSide ? -.04 : s.at; s.v ? b.door.box(o2, y + h.sill, e, o2 + .04, y + h.top, e + .38) : b.door.box(e, y + h.sill, o2, e + .38, y + h.top, o2 + .04); }
    }
    for (const n of plan.walls.filter((n) => n.floor === f)) {
      const holes = plan.doors.filter((d) => d.floor === f && d.v === n.v && Math.abs(d.at - n.at) < .02), end = n.v ? H : W, a0 = Math.max(.2, n.from - .05), a1 = Math.min(end - .2, n.to + .05); run(a0, a1, holes, (a, z, y0, y1) => { y1 = Math.min(y1, y + HI); n.v ? b.in.box(n.at - .05, y0, a, n.at + .05, y1, z) : b.in.box(a, y0, n.at - .05, z, y1, n.at + .05); });
    }
    for (const d of plan.doors.filter((d) => d.floor === f && !d.front && !d.glass)) { // inside doors stand open
      const r = rooms.find((q) => q.key === d.into), dir = (d.v ? Math.sign(r.x + r.w / 2 - d.at) : Math.sign(r.y + r.h / 2 - d.at)) * (d.out ? -1 : 1), h = d.hinge ? d.pos + d.width - .04 : d.pos, a = d.at + (dir > 0 ? .05 : -.05 - d.width + .04), l = d.width - .04; d.v ? b.idoor.box(a, y + .01, h, a + l, y + 2.07, h + .04) : b.idoor.box(h, y + .01, a, h + .04, y + 2.07, a + l);
    }
    for (const k of Object.values(b)) { const m = k.mesh(); if (m) g.add(m); }
    if (f === 0 && many === 2) g.add(stairs(plan, wood, frame));
    if (f === 1) { const s = rooms.find((r) => r.kind === 'stair'); if (s) { const rail = new Batch(frame), v = plan.step.v, x = plan.step.at; const mid = v ? s.y + s.h / 2 : s.x + s.w / 2, near = x > (v ? s.x : s.y) + .1, a = near ? x - .05 : x + .05; for (let i = 0; i < 9; i++) { const u = (v ? s.y : s.x) + .1 + i * .11; if (u < mid - .02) v ? rail.box(a - .012, y, u, a + .012, y + .95, u + .024) : rail.box(u, y, a - .012, u + .024, y + .95, a + .012); } v ? rail.box(a - .025, y + .93, s.y + .05, a + .025, y + .98, mid) : rail.box(s.x + .05, y + .93, a - .025, mid, y + .98, a + .025); if (!near ? false : false) rail.box(0, 0, 0, 1, 1, 1); } }
    const fit = furniture(plan, f, y); g.add(fit); parts.fit.push(fit); root.add(g); parts.floors.push(g);
  });
  roof(plan, th, theme, parts, trim, lit); outside(plan, th, theme, parts, trim, frame, front); root.add(parts.roof, parts.ground);
  return { root, parts, glass };
}

function stairs(plan, wood, frame) {
  const s = plan.floors[0].find((r) => r.kind === 'stair'), b = new Batch(wood), rl = new Batch(frame), { at, D, W } = stairFrame(plan, s), n = STEPS, half = 8, land = .95, go = (D - land) / half, rise = UP / n, put = (k, a0, a1, b0, b1, y0, y1) => { const p = at(a0, b0), q = at(a1, b1); k.box(Math.min(p[0], q[0]), FL + y0, Math.min(p[1], q[1]), Math.max(p[0], q[0]), FL + y1, Math.max(p[1], q[1])); };
  for (let i = 0; i < half; i++) { put(b, i * go, (i + 1) * go + .02, .05, W / 2 - .03, Math.max(0, i * rise - .12), (i + 1) * rise); put(b, D - land - (i + 1) * go - .02, D - land - i * go, W / 2 + .03, W - .05, (half + i + 1) * rise - .14, (half + 2 + i) * rise - (i === half - 1 ? .001 : 0)); }
  put(b, D - land, D - .2, .05, W - .05, half * rise, (half + 1) * rise);
  for (let i = 0; i < half; i++) { put(rl, (i + .5) * go - .012, (i + .5) * go + .012, W / 2 - .05, W / 2 - .026, (i + 1) * rise, (i + 1) * rise + .9); }
  const g = new T.Group(); for (const k of [b, rl]) g.add(k.mesh()); return g;
}
/** Stairs in their own directions: a goes in from the first step, b goes across. */
export function stairFrame(plan, s) { const v = plan.step.v, far = plan.step.at > (v ? s.x : s.y) + .1, D = v ? s.w : s.h, W = v ? s.h : s.w; return { D, W, at: (a, b) => { const p = far ? D - a : a; return v ? [s.x + p, s.y + b] : [s.x + b, s.y + p]; }, to: (x, z) => { const p = v ? x - s.x : z - s.y; return [far ? D - p : p, v ? z - s.y : x - s.x]; } }; }
/** How high the stairs are at a place, for walking. */
export function climb(D, W, a, b) { const land = .95, L = D - land, t = Math.min(1, Math.max(0, a / L)), mid = UP * 9 / STEPS; return b < W / 2 ? t * mid : UP - t * (UP - mid); }

function roof(plan, th, theme, parts, trim, accent) {
  const g = parts.roof, W = plan.w, H = plan.h, y = FL + (plan.floors.length - 1) * UP + HI, top = new Batch(th.top()), tr = new Batch(trim), wall = new Batch(th.wall()), acc = new Batch(accent), p = (x, h, z) => new V(x, y + h, z), under = new Batch(flat('under' + theme, theme === 'modern' ? '#b07a4a' : '#e9e4d8'));
  const long = W >= H, L = long ? W : H, S = long ? H : W, at = (a, h, b) => (long ? p(a, h, b) : p(b, h, a)), face = (k, ...q) => (long ? k.face(...q) : k.face(...q.reverse()));
  const ceil = new Batch(flat('ceil', '#fbfaf6', { roughness: 1, emissive: '#fbfaf6', emissiveIntensity: .3 }), { cast: true }); ceil.box(.13, y, .13, W - .13, y + .06, H - .13);
  if (th.roof === 'flat') {
    const e = .7; tr.box(-e, y + .1, -e, W + e, y + .38, H + e); under.box(-e + .05, y + .065, -e + .05, W + e - .05, y + .1, H + e - .05); top.box(-e + .12, y + .38, -e + .12, W + e - .12, y + .4, H + e - .12);
    const r = plan.floors.at(-1).slice().sort((a, b) => b.w * b.h - a.w * a.h)[0], x0 = r.x + .5, x1 = r.x + r.w - .5, z0 = r.y + .5, z1 = r.y + r.h - .5; wall.box(x0, y + .38, z0, x1, y + .95, z1); tr.box(x0 - .2, y + .95, z0 - .2, x1 + .2, y + 1.08, z1 + .2);
    const pv = new Batch(flat('pv', '#14233f', { roughness: .15, metalness: .4 })); if (W * H > 60) { const [cx, cz] = [r.x + r.w / 2 > W / 2 ? W * .2 : W * .8, H * .5]; for (let i = -2; i < 2; i++) pv.slab([new V(cx - .8, y + .55, cz + i * 1.1 + 1), new V(cx + .8, y + .55, cz + i * 1.1 + 1), new V(cx + .8, y + .85, cz + i * 1.1 + .04), new V(cx - .8, y + .85, cz + i * 1.1 + .04)], .04); g.add(pv.mesh()); }
  } else if (th.roof === 'gable') {
    const e = .45, pitch = .78, r = S / 2 * pitch, d = .16, lift = d * 1.05, low = -e * pitch + lift;
    for (const s of [-1, 1]) { const b0 = s < 0 ? -e : S + e, q = [at(-e, low, b0), at(L + e, low, b0), at(L + e, r + lift, S / 2), at(-e, r + lift, S / 2)]; const o = s < 0 ? !long : long; const k = o ? q : q.slice().reverse(); top.slab(k, d); }
    for (const a of [0, L]) { const q = [at(a, -.02, 0), at(a, -.02, S), at(a, r, S / 2)], w = at(a ? a - .14 : a + .14, 0, 0); const n = new V().subVectors(q[1], q[0]).cross(new V().subVectors(q[2], q[0])), out = at(a, 0, 0).sub(w); const k = n.dot(out) > 0 ? q : [q[1], q[0], q[2]]; wall.face(...k); wall.face(...k.map((v) => v.clone().sub(out)).reverse());
      const fx = a ? a + .02 : a - .05, bz = S / 2; const o = (u, h) => at(fx, h, bz + u); const bx = (k2, u0, u1, h0, h1, t) => { const s0 = at(a ? a : a - t, h0, bz + u0), s1 = at(a ? a + t : a, h1, bz + u1); k2.box(Math.min(s0.x, s1.x), Math.min(s0.y, s1.y), Math.min(s0.z, s1.z), Math.max(s0.x, s1.x), Math.max(s0.y, s1.y), Math.max(s0.z, s1.z)); }; const fr = new Batch(flat('frfarm', '#1f2326')); if (r > 1.9) { bx(fr, -.45, .45, r * .3, r * .3 + 1, .05); const gl = new Batch(cache.get('glass'), { cast: false }); bx(gl, -.39, .39, r * .3 + .06, r * .3 + .94, .06); g.add(fr.mesh(), gl.mesh()); } }
    const cx = L * .22, c0 = at(cx - .35, r * .4, S * .32), c1 = at(cx + .35, r + .75, S * .32 + .6); wall.box(Math.min(c0.x, c1.x), c0.y, Math.min(c0.z, c1.z), Math.max(c0.x, c1.x), c1.y, Math.max(c0.z, c1.z)); tr.box(Math.min(c0.x, c1.x) - .06, c1.y, Math.min(c0.z, c1.z) - .06, Math.max(c0.x, c1.x) + .06, c1.y + .1, Math.max(c0.z, c1.z) + .06);
  } else {
    const e = .8, pitch = .46, S2 = S / 2 + e, r = S2 * pitch, lift = .1, a0 = -e, a1 = L + e, b0 = -e, b1 = S + e, m = S / 2, r0 = a0 + S2, r1 = a1 - S2, f = (...q) => { const n = new V().subVectors(q[1], q[0]).cross(new V().subVectors(q[2], q[0])); top.face(...(n.y > 0 ? q : q.reverse())); };
    f(at(a0, lift, b0), at(a1, lift, b0), at(r1, lift + r, m), at(r0, lift + r, m)); f(at(a0, lift, b1), at(a1, lift, b1), at(r1, lift + r, m), at(r0, lift + r, m)); f(at(a0, lift, b0), at(a0, lift, b1), at(r0, lift + r, m)); f(at(a1, lift, b0), at(a1, lift, b1), at(r1, lift + r, m));
    tr.box(-e, y + .07, -e, W + e, y + lift + .02, H + e); // eaves
    const ridge = (p0, p1) => { const d = new V().subVectors(p1, p0), len = d.length(), c = new T.Mesh(new T.CylinderGeometry(.1, .1, len, 8), th.top()); c.position.copy(p0).addScaledVector(d, .5); c.quaternion.setFromUnitVectors(new V(0, 1, 0), d.normalize()); c.castShadow = true; g.add(c); }; if (r1 - r0 > .1) ridge(at(r0, lift + r, m), at(r1, lift + r, m)); for (const [a, b, c] of [[a0, b0, r0], [a0, b1, r0], [a1, b0, r1], [a1, b1, r1]]) ridge(at(a, lift, b), at(c, lift + r, m));
    const c0 = at(L * .3, r * .5, S * .3), c1 = at(L * .3 + .7, r + .5, S * .3 + .6); wall.box(Math.min(c0.x, c1.x), c0.y, Math.min(c0.z, c1.z), Math.max(c0.x, c1.x), c1.y, Math.max(c0.z, c1.z)); top.box(Math.min(c0.x, c1.x) - .08, c1.y, Math.min(c0.z, c1.z) - .08, Math.max(c0.x, c1.x) + .08, c1.y + .1, Math.max(c0.z, c1.z) + .08);
  }
  for (const k of [top, tr, wall, acc, under, ceil]) { const m = k.mesh(); if (m) g.add(m); }
}

function outside(plan, th, theme, parts, trim, frame, front) {
  const g = parts.ground, W = plan.w, H = plan.h, base = new Batch(flat('base', '#8f8d88')), deck = new Batch(th.deck()), post = new Batch(flat('po' + theme, th.post)), top = new Batch(th.top()), stone = new Batch(tiles('stone', '#c4c0b7', 3, [1.8, 1.8])), pw = plan.plot.h - plan.y; base.box(.03, 0, .03, W - .03, FL - .05, H - .03);
  if (front) { // porch over the front door
    const c = front.pos + .5, w = 1.25, d = 1.5, v = front.v, s = front.at ? 1 : -1, B = (k, u0, u1, y0, y1, n0, n1) => { const a = front.at + s * n0, z = front.at + s * n1, lo = Math.min(a, z), hi = Math.max(a, z); v ? k.box(lo, y0, u0, hi, y1, u1) : k.box(u0, y0, lo, u1, y1, hi); };
    const lo = Math.max(c - w, plan.car && front.side === 'street' && plan.car.y >= H - .1 ? plan.car.x + plan.car.w : -.2), hi = Math.min(c + w, (v ? H : W) + .2);
    B(deck, lo, hi, 0, FL - .04, 0, d); B(stone, c - .7, c + .7, 0, .13, d, d + .35); if (theme === 'modern') { B(post, lo - .05, hi + .05, FL + 2.42, FL + 2.56, .02, d + .25); B(post, lo + .02, lo + .1, FL - .04, FL + 2.42, d - .1, d - .02); B(post, hi - .1, hi - .02, FL - .04, FL + 2.42, d - .1, d - .02); }
    else { for (const u of [lo + .04, hi - .18]) B(post, u, u + .14, FL - .04, FL + 2.3, d - .16, d - .02); B(post, lo, hi, FL + 2.3, FL + 2.42, 0, d); const y0 = FL + 2.42, q = (u, y, n) => (v ? new V(front.at + s * n, y, u) : new V(u, y, front.at + s * n)), r = [q(lo - .15, y0 + .02, d + .2), q(hi + .15, y0 + .02, d + .2), q(hi + .15, y0 + .5, 0), q(lo - .15, y0 + .5, 0)], n = new V().subVectors(r[1], r[0]).cross(new V().subVectors(r[2], r[0])); top.slab(n.y > 0 ? r : r.reverse(), .07); }
    if (front.side === 'street') for (let z = H + d + .5, i = 0; z < pw - .4; z += .72, i++) stone.box(c - .65, 0, z, c + .65, .05, z + .6);
  }
  const back = plan.doors.find((d) => d.glass); if (back) { const w = Math.min(W, back.width + 2.2), x0 = Math.max(0, Math.min(W - w, back.pos + back.width / 2 - w / 2)), d = Math.min(3, plan.y - .3); deck.box(x0, 0, -d, x0 + w, FL - .05, 0); deck.box(x0 + .3, 0, -d - .35, x0 + w - .3, .13, -d); const s = new Batch(flat('seat', '#7d8b86')), t = new Batch(flat('teak', '#8f6a47')); if (d > 2) { t.box(x0 + w / 2 - .5, FL, -d + .6, x0 + w / 2 + .5, FL + .38, -d + 1.2); for (const x of [x0 + .5, x0 + w - 1.2]) { s.box(x, FL, -d + .55, x + .7, FL + .4, -d + 1.25); s.box(x + (x > x0 + 1 ? .55 : 0), FL + .4, -d + .55, x + (x > x0 + 1 ? .7 : .15), FL + .75, -d + 1.25); } g.add(s.mesh(), t.mesh()); } }
  if (plan.car) { const c = plan.car, x0 = c.x, x1 = c.x + c.w, z0 = c.y, z1 = c.y + c.h, dr = new Batch(flat('drive', '#a9a69f', { roughness: .95 })); dr.box(x0, 0, z0, x1, .04, pw); g.add(dr.mesh()); const hh = 2.45; for (const x of c.x < 0 ? [x0 + .08] : c.x >= W - .1 ? [x1 - .2] : [x0 + .08, x1 - .2]) for (const z of [z0 + .3, z1 - .3]) post.box(x, 0, z, x + .12, hh, z + .12); if (c.y < H - .1) { for (const z of [z0 + .3, z1 - .3]) post.box(x0, hh, z, x1, hh + .12, z + .12); } post.box(x0 - .1, hh + .12, z0 - .1, x1 + .1, hh + .28, z1 + .25); g.add(car(x0 + c.w / 2, z0 + c.h / 2)); }
  for (const k of [base, deck, post, top, stone]) { const m = k.mesh(); if (m) g.add(m); }
}
function car(x, z) {
  const g = new T.Group(), body = flat('car', '#c9d0d6', { roughness: .25, metalness: .5 }), dark = flat('carglass', '#1b242d', { roughness: .1 }), tire = flat('tire', '#16181b');
  const side = (pts, w, m) => { const s = new T.Shape(pts.map((p) => new T.Vector2(...p))), e = new T.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 2 }); e.translate(0, 0, -w / 2); e.rotateY(Math.PI / 2); const q = new T.Mesh(e, m); q.castShadow = q.receiveShadow = true; g.add(q); };
  side([[-2.1, .3], [2.1, .3], [2.12, .72], [1.95, .9], [1, .98], [-2, 1.02], [-2.14, .7]], 1.66, body); side([[-1.95, 1], [1.05, .98], [.35, 1.42], [-1.35, 1.46]], 1.42, dark); side([[-1.35, 1.44], [.3, 1.41], [.2, 1.48], [-1.25, 1.51]], 1.36, body);
  for (const a of [-1.3, 1.3]) for (const b of [-.8, .8]) { const w = new T.Mesh(new T.CylinderGeometry(.32, .32, .2, 20), tire); w.rotation.z = Math.PI / 2; w.position.set(b, .34, a); w.castShadow = true; g.add(w); } g.position.set(x, .04, z); return g;
}

function furniture(plan, floor, y) {
  const g = new T.Group(), B = {}, c = (k, col, o) => (B[k] ??= new Batch(flat('ff' + k, col, o))), linen = () => c('linen', '#f2efe8', { roughness: .95 }), cloth = () => c('cloth', '#6f8790', { roughness: .95 }), oak = () => c('oak', '#b98d5f'), dark = () => c('dark', '#2a2f35', { roughness: .4 }), white = () => c('white', '#f7f7f5', { roughness: .25 }), rug = () => c('rug', '#d9cdb8', { roughness: 1 }), green = () => c('green', '#4c7a4b'), blanket = () => c('blanket', '#c98a5a', { roughness: .95 }), steel = () => c('steel', '#b7bdc1', { roughness: .3, metalness: .7 }), cab = () => c('cab', '#4d6469', { roughness: .6 }), stoneTop = () => c('stoneTop', '#ece9e2', { roughness: .3 });
  for (const i of furnish(plan).filter((i) => i.floor === floor)) {
    const { x, y: z, w, h, side } = i, v = side === 'left' || side === 'right', D = v ? w : h, L = v ? h : w;
    // u runs along the wall, d away from it
    const b = (k, u0, u1, d0, d1, y0, y1) => { const a0 = side === 'right' || side === 'street' ? D - d1 : d0, a1 = side === 'right' || side === 'street' ? D - d0 : d1; v ? k.box(x + a0, y + y0, z + u0, x + a1, y + y1, z + u1) : k.box(x + u0, y + y0, z + a0, x + u1, y + y1, z + a1); };
    switch (i.t) {
      case 'bed': b(oak(), 0, L, 0, .07, 0, 1); b(oak(), 0, L, .07, D, .08, .28); b(linen(), .04, L - .04, .08, D - .03, .28, .5); b(blanket(), .02, L - .02, D * .42, D - .01, .3, .53); for (const n of L > 1.5 ? [0, 1] : [0]) { const l = L / (L > 1.5 ? 2 : 1); b(white(), n * l + .1, n * l + l - .1, .12, .5, .5, .62); } break;
      case 'night': b(oak(), 0, L, 0, D, .1, .45); b(white(), L / 2 - .09, L / 2 + .09, D / 2 - .09, D / 2 + .09, .5, .72); break;
      case 'wardrobe': b(white(), 0, L, 0, D, 0, 2.2); for (let u = L / Math.round(L / .55); u < L - .1; u += L / Math.round(L / .55)) b(dark(), u - .004, u + .004, D - .01, D + .004, .05, 2.15); break;
      case 'desk': b(oak(), 0, L, 0, D, .71, .75); for (const u of [.03, L - .07]) b(dark(), u, u + .04, .04, D - .04, 0, .71); b(dark(), L / 2 - .28, L / 2 + .28, .08, .11, .85, 1.2); b(cloth(), L / 2 - .24, L / 2 + .24, D + .02, D + .45, .4, .48); break;
      case 'sofa': b(cloth(), 0, L, 0, D, .1, .42); b(cloth(), 0, L, 0, .24, .42, .82); for (const u of [0, L - .2]) b(cloth(), u, u + .2, .24, D, .42, .6); b(linen(), .28, .68, .26, .4, .44, .78); b(blanket(), L - .7, L - .3, .26, .4, .44, .78); break;
      case 'rug': rug().box(x, y, z, x + w, y + .015, z + h); break; case 'coffee': oak().box(x, y + .32, z, x + w, y + .38, z + h); dark().box(x + .08, y, z + .08, x + w - .08, y + .32, z + h - .08); break;
      case 'tv': b(oak(), 0, L, 0, D, .12, .48); b(dark(), .12, L - .12, .08, .12, .6, 1.35); break; case 'chair': b(blanket(), 0, L, 0, D, .12, .42); b(blanket(), 0, L, 0, .18, .42, .8); break;
      case 'plant': { const m = new T.Mesh(new T.IcosahedronGeometry(w * .62, 2), flat('ffgreen', '#4c7a4b')); m.scale.y = 1.35; m.position.set(x + w / 2, y + .85, z + h / 2); m.castShadow = true; g.add(m); white().box(x + w * .25, y, z + h * .25, x + w * .75, y + .4, z + h * .75); break; }
      case 'table': { oak().box(x, y + .7, z, x + w, y + .75, z + h); const a = w > h, n = Math.max(w, h) > 1.7 ? 3 : 2; for (const p of [.08, w - .14]) for (const q of [.08, h - .14]) oak().box(x + p, y, z + q, x + p + .06, y + .7, z + q + .06); for (let k = 0; k < n; k++) for (const e of [-1, 1]) { const u = (k + .5) / n, s = .42, cx = a ? x + w * u - s / 2 : e < 0 ? x - .34 : x + w - .08, cz = a ? (e < 0 ? z - .34 : z + h - .08) : z + h * u - s / 2; dark().box(cx, y + .42, cz, cx + s, y + .47, cz + s); a ? dark().box(cx, y + .47, e < 0 ? cz : cz + s - .04, cx + s, y + .88, e < 0 ? cz + .04 : cz + s) : dark().box(e < 0 ? cx : cx + s - .04, y + .47, cz, e < 0 ? cx + .04 : cx + s, y + .88, cz + s); for (const p of [.03, s - .06]) for (const q of [.03, s - .06]) dark().box(cx + p, y, cz + q, cx + p + .03, y + .42, cz + q + .03); } break; }
      case 'counter': b(cab(), 0, L, 0, D - .03, .08, .87); b(stoneTop(), 0, L, 0, D, .87, .91); b(steel(), L * .3, L * .3 + .5, .12, D - .12, .9, .915); b(dark(), L * .62, L * .62 + .55, .08, D - .08, .905, .92); break; case 'island': cab().box(x + .05, y + .08, z + .05, x + w - .05, y + .87, z + h - .05); stoneTop().box(x, y + .87, z, x + w, y + .92, z + h); break;
      case 'fridge': b(steel(), 0, L, 0, D, .02, 1.8); break; case 'shower': white().box(x, y, z, x + w, y + .06, z + h); b(steel(), L / 2 - .02, L / 2 + .02, .02, .06, .9, 2.05); b(c('mist', '#cfe3e8', { transparent: true, opacity: .35, roughness: .1 }), 0, L, D - .02, D, .06, 1.95); break;
      case 'toilet': b(white(), 0, L, 0, .2, .3, .8); b(white(), .03, L - .03, .16, D, 0, .42); break; case 'basin': b(oak(), 0, L, 0, D, .35, .78); b(white(), 0, L, 0, D, .78, .86); b(c('mirror', '#b9cdd6', { roughness: .05, metalness: .8 }), .05, L - .05, 0, .02, 1.15, 1.95); break;
      case 'washer': for (let u = 0; u < L - .3; u += .63) { b(white(), u, u + .6, 0, D, 0, .86); b(dark(), u + .15, u + .45, D, D + .01, .25, .55); } break; case 'shelf': b(oak(), 0, .03, 0, D, 0, 1.9); b(oak(), L - .03, L, 0, D, 0, 1.9); for (let k = 0; k < 5; k++) { b(oak(), 0, L, 0, D, .1 + k * .44, .13 + k * .44); if (k < 4) b(k % 2 ? cloth() : linen(), .08, L * (.4 + .12 * k), .04, D - .05, .13 + k * .44, .4 + k * .44); } break;
    }
  }
  for (const k of Object.values(B)) { const m = k.mesh(); if (m) g.add(m); } return g;
}

/** The land around the house: garden, trees, hedge, street and quiet neighbors. */
export function buildSite(plan) {
  const g = new T.Group(), w = plan.plot.w, h = plan.plot.h, r = random(Math.round(w * 31 + h * 7)), grass = paint('grass', 512, 512, [7, 7], (c, a, b) => { c.fillStyle = '#7f9c5a'; c.fillRect(0, 0, a, b); for (let i = 0; i < 9000; i++) { c.fillStyle = ['rgba(60,90,40,.25)', 'rgba(170,190,110,.22)', 'rgba(90,120,60,.25)'][i % 3]; c.fillRect(R() * a, R() * b, 1.5, 4); } }, { roughness: 1 }), far = flat('far', '#a9b88c', { roughness: 1 });
  const plane = (m, x0, z0, x1, z1, y) => { const b = new Batch(m, { cast: false }); b.face(new V(x0, y, z1), new V(x1, y, z1), new V(x1, y, z0), new V(x0, y, z0)); g.add(b.mesh()); }, S = 90; plane(far, -S, -S, S, S, -.03); plane(grass, -w / 2, -h / 2, w / 2, h / 2, 0);
  const walk = tiles('walk', '#cfcbc2', 2, [3, 3]), road = paint('road', 256, 256, [4, 4], (c, a, b) => { c.fillStyle = '#6d7075'; c.fillRect(0, 0, a, b); grain(c, a, b, 5000, .08); }); plane(walk, -S, h / 2, S, h / 2 + 1.8, .02); plane(road, -S, h / 2 + 1.8, S, h / 2 + 8.8, -.01); const line = new Batch(flat('paintline', '#f2efe6'), { cast: false }); for (let x = -S; x < S; x += 4) line.box(x, -.01, h / 2 + 5.22, x + 2, .003, h / 2 + 5.36); g.add(line.mesh()); plane(walk, -S, h / 2 + 8.8, S, h / 2 + 10.4, .02);
  const hedge = flat('hedge', '#5d7f49', { roughness: 1 }), hb = []; const tuft = (x, z, s, y = .5) => { const q = new T.IcosahedronGeometry(s, 3); const p = q.attributes.position; for (let i = 0; i < p.count; i++) { const f = 1 + (Math.sin(p.getX(i) * 9 + x) + Math.sin(p.getY(i) * 11 + z) + Math.sin(p.getZ(i) * 7)) * .06; p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f); } { const n = q.attributes.normal, a = new V(); for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(p, i).normalize(); n.setXYZ(i, a.x, a.y, a.z); } } q.translate(x, y, z); return q; };
  for (let x = -w / 2 + .4; x < w / 2; x += .75) hb.push(tuft(x, -h / 2 + .4, .55 + r() * .12)); for (const sx of [-1, 1]) for (let z = -h / 2 + 1; z < h / 2 - 3.2; z += .75) hb.push(tuft(sx * (w / 2 - .35), z, .48 + r() * .1, .42)); const hm = new T.Mesh(mergeGeometries(hb), hedge); hm.castShadow = hm.receiveShadow = true; g.add(hm);
  const leaves = [flat('leaf1', '#6d9150', { roughness: 1 }), flat('leaf2', '#86a35a', { roughness: 1 }), flat('leaf3', '#56804f', { roughness: 1 })], bark = flat('bark', '#7a5c43'); const tree = (x, z, s, k) => { const t = new T.Mesh(new T.CylinderGeometry(.08 * s, .14 * s, 2 * s, 7), bark); t.position.set(x, s, z); const l = [[0, 2.7, 0, 1.15], [.7, 2.3, .2, .8], [-.65, 2.4, -.3, .85], [.1, 2.3, .75, .75], [-.1, 3.4, -.1, .75]].map(([a, b, c, q]) => tuft(x + a * s, z + c * s, q * s, b * s)), m = new T.Mesh(mergeGeometries(l), leaves[k % 3]); for (const o of [t, m]) { o.castShadow = o.receiveShadow = true; g.add(o); } };
  const hx = plan.x - w / 2, hz = plan.y - h / 2, free = (x, z, m) => !(x > hx - m + Math.min(0, plan.car?.x ?? 0) && x < hx + plan.w + m + Math.max(0, plan.car ? plan.car.x + 3 - plan.w : 0) && z > hz - m) && Math.abs(x) < w / 2 - 1; let n = 0; for (let i = 0; i < 60 && n < 5; i++) { const x = (r() - .5) * w, z = -h / 2 + 1.4 + r() * Math.max(1, plan.y - 3.5); if (free(x, z, 2.6)) { tree(x, z, .8 + r() * .5, n++); i += 6; } } for (let x = -44; x < 46; x += 11) if (Math.abs(x) > w / 2 + 6) tree(x + r() * 2, h / 2 + 1.1 - 2.2, 1 + r() * .4, Math.floor(r() * 3)); for (let x = -46; x < 46; x += 8) tree(x + r() * 3, -h / 2 - 5 - r() * 9, 1.1 + r() * .7, Math.floor(r() * 3));
  const nb = new Batch(flat('nb', '#e4e3dc')), nr = new Batch(flat('nr', '#b9b6ae')); for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) { const cx = sx * (w / 2 + 11 + i * 17), a = 4.5 + r() * 1.5, d = 4 + r() * 1.5, z = h / 2 - 5 - d + r() * 2 - 1, y = r() < .5 ? 3 : 5.4; nb.box(cx - a, 0, z - d, cx + a, y, z + d); const p = (x, yy, zz) => new V(x, yy, zz), top = y + d * .6, e = .4; nr.slab([p(cx - a - e, y - .2, z + d + e), p(cx + a + e, y - .2, z + d + e), p(cx + a + e, top, z), p(cx - a - e, top, z)], .12).slab([p(cx + a + e, y - .2, z - d - e), p(cx - a - e, y - .2, z - d - e), p(cx - a - e, top, z), p(cx + a + e, top, z)], .12); for (const q of [-1, 1]) { const x = cx + q * a, t = [p(x, y, z + d), p(x, y, z - d), p(x, top, z)]; nb.face(...(q > 0 ? t : [t[1], t[0], t[2]])); } } for (let x = -40; x < 45; x += 16) { nb.box(x - 5, 0, h / 2 + 45, x + 5, 3.2, h / 2 + 53); const p = (a, b, c) => new V(a, b, c); nr.slab([p(x - 5.4, 3, h / 2 + 53.4), p(x + 5.4, 3, h / 2 + 53.4), p(x + 5.4, 5.6, h / 2 + 49), p(x - 5.4, 5.6, h / 2 + 49)], .12).slab([p(x + 5.4, 3, h / 2 + 44.6), p(x - 5.4, 3, h / 2 + 44.6), p(x - 5.4, 5.6, h / 2 + 49), p(x + 5.4, 5.6, h / 2 + 49)], .12); } g.add(nb.mesh(), nr.mesh());
  return g;
}
export const night = DARK;
export function clean(o) { o?.traverse((m) => m.geometry?.dispose()); }
