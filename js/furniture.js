// Puts simple furniture in every room, along walls, never in front of a door. Used by the drawing and by the 3D house.
import { SLEEP } from './plan.js';
import { isOuter } from './outline.js';
import { parked } from './cars.js';
const hit = (a, b, m = 0) => a.x < b.x + b.w - .005 + m && b.x < a.x + a.w - .005 + m && a.y < b.y + b.h - .005 + m && b.y < a.y + a.h - .005 + m;
/** Furniture the person has moved stays where they put it: each piece keeps its distance to the nearest walls of its room. */
export function pin(plan) { if (!plan.items) plan.items = furnish(plan).map((i, n) => anchor({ ...i, id: n + 1 }, plan.floors[i.floor].find((r) => r.key === i.room))); return plan.items; }
export function anchor(i, r) { const l = i.x - r.x, k = r.x + r.w - i.x - i.w, t = i.y - r.y, b = r.y + r.h - i.y - i.h; i.ax = l <= k ? ['l', l] : ['r', k]; i.ay = t <= b ? ['t', t] : ['b', b]; return i; }
export function furnish(plan) {
  if (plan.items) return sinks(plan.items.flatMap((i) => { if (i.room === 'out') return [{ ...i }]; const r = plan.floors[i.floor]?.find((q) => q.key === i.room); return r ? [{ ...i, x: i.ax[0] === 'l' ? r.x + i.ax[1] : r.x + r.w - i.ax[1] - i.w, y: i.ay[0] === 't' ? r.y + i.ay[1] : r.y + r.h - i.ay[1] - i.h }] : []; }));
  const out = [];
  plan.floors.forEach((rooms, floor) => {
    const clear = plan.doors.filter((d) => d.floor === floor).map((d) => { const k = d.glass ? .5 : d.width; return d.v ? { x: d.at - k, y: d.pos, w: 2 * k, h: d.width } : { x: d.pos, y: d.at - k, w: d.width, h: 2 * k }; });
    for (const g of plan.gaps.filter((g) => g.floor === floor && ![g.a, g.b].some((r) => r.kind === 'hall' && false))) if ([g.a, g.b].some((r) => ['hall', 'stair'].includes(r.kind))) clear.push(g.v ? { x: g.at - .8, y: g.from, w: 1.6, h: g.to - g.from } : { x: g.from, y: g.at - .8, w: g.to - g.from, h: 1.6 });
    for (const r of rooms) {
      const mine = [], q = .12, solid = (side) => plan.walls.some((n) => n.floor === floor && (n.a === r || n.b === r) && on(n, side)) || edge(side), edge = (s) => isOuter(r, plan, s);
      const on = (n, s) => (s === 'left' ? n.v && Math.abs(n.at - r.x) < .02 : s === 'right' ? n.v && Math.abs(n.at - r.x - r.w) < .02 : s === 'garden' ? !n.v && Math.abs(n.at - r.y) < .02 : !n.v && Math.abs(n.at - r.y - r.h) < .02);
      const glass = (s, low) => plan.windows.some((w) => w.room === r.key && w.side === s && w.sill < low) || plan.doors.some((d) => d.glass && d.into === r.key && d.side === s);
      const add = (t, box, side) => { const i = { t, floor, room: r.key, side, ...box }; mine.push(i); out.push(i); return i; };
      /** along a wall: w is the length, d is how far it stands out */
      const place = (t, w, d, { tall = 0, sides = ['left', 'right', 'garden', 'street'], at = [0, 1, .5, .25, .75], wall = true } = {}) => {
        for (const s of sides) { if (wall && !solid(s) || tall && glass(s, tall)) continue; const side = s === 'left' || s === 'right', bw = side ? d : w, bh = side ? w : d, sx = r.w - 2 * q - bw, sy = r.h - 2 * q - bh; if (sx < 0 || sy < 0) continue;
          for (const k of at) { const b = { x: r.x + q + (s === 'left' ? 0 : s === 'right' ? sx : sx * k), y: r.y + q + (s === 'garden' ? 0 : s === 'street' ? sy : sy * k), w: bw, h: bh }; if (!clear.some((c) => hit(b, c)) && !mine.some((m) => hit(b, m))) return add(t, b, s); } } return null;
      };
      const middle = (t, w, h) => { if (r.w < r.h !== w < h) [w, h] = [h, w]; if (w + 1 > r.w || h + 1 > r.h) return null; for (const [a, c] of [[.5, .5], [.3, .5], [.7, .5], [.5, .3], [.5, .7]]) { const b = { x: r.x + (r.w - w) * a, y: r.y + (r.h - h) * c, w, h }; if (!clear.some((z) => hit(b, z)) && !mine.some((m) => hit(b, m, .35))) return add(t, b, 'none'); } return null; };
      const back = { left: 'right', right: 'left', garden: 'street', street: 'garden' };
      if (SLEEP.has(r.kind)) {
        const b = plan.beds.find((d) => d.room === r.key);
        if (b) { add('bed', { x: b.x, y: b.y, w: b.w, h: b.h }, b.head); const v = b.head === 'left' || b.head === 'right'; for (const e of [-1, 1]) { const s = .42, n = v ? { x: b.head === 'left' ? b.x : b.x + b.w - s, y: e < 0 ? b.y - s - .05 : b.y + b.h + .05, w: s, h: s } : { y: b.head === 'garden' ? b.y : b.y + b.h - s, x: e < 0 ? b.x - s - .05 : b.x + b.w + .05, w: s, h: s }; if (n.x > r.x + .08 && n.y > r.y + .08 && n.x + s < r.x + r.w - .08 && n.y + s < r.y + r.h - .08 && !clear.some((c) => hit(n, c))) add('night', n, b.head); } }
        for (const w of [2.2, 1.6, 1.1]) if (place('wardrobe', w, .6, { tall: 2, at: [0, 1, .5] })) break; if (r.w * r.h > 12) place('desk', 1.1, .5, { at: [0, 1, .5] });
      } else if (r.kind === 'living') {
        const long = ['left', 'right', 'garden', 'street'].filter((s) => solid(s)).sort((a, b) => glass(a, 1) - glass(b, 1)), sofa = place('sofa', Math.min(2.4, Math.max(r.w, r.h) - 1), .95, { sides: long, at: [.5, .25, .75, 0, 1] }) ?? middle('sofa', 2.1, .95);
        if (sofa) { const v = sofa.w < sofa.h, s = sofa.side === 'none' ? (v ? 'left' : 'garden') : sofa.side; sofa.side = s; const f = { left: [1, 0], right: [-1, 0], garden: [0, 1], street: [0, -1] }[s], rug = { w: v ? 1.9 : 2.8, h: v ? 2.8 : 1.9 }, cx = sofa.x + sofa.w / 2 + f[0] * 1.35, cy = sofa.y + sofa.h / 2 + f[1] * 1.35; const t = { w: v ? .55 : 1.05, h: v ? 1.05 : .55 }; const inn = (b) => b.x > r.x + .1 && b.y > r.y + .1 && b.x + b.w < r.x + r.w - .1 && b.y + b.h < r.y + r.h - .1;
          const g = { x: cx - rug.w / 2, y: cy - rug.h / 2, ...rug }; if (inn(g)) out.push({ t: 'rug', floor, room: r.key, side: s, ...g }); const c = { x: cx - t.w / 2, y: cy - t.h / 2, ...t }; if (inn(c) && !clear.some((z) => hit(c, z))) add('coffee', c, s); place('tv', 1.6, .4, { tall: 1.6, sides: [back[s], ...long], at: [.5, .25, .75, 0, 1] }) ?? place('tv', 1.3, .4, { tall: 1, sides: [back[s], ...long], at: [.5, .25, .75, 0, 1] }) ?? place('tv', 1.3, .4, { wall: false, sides: [back[s], ...long], at: [.5, .25, .75, 0, 1] }); }
        place('chair', .8, .8, { wall: false, at: [0, 1] }); place('plant', .45, .45, { wall: false, at: [0, 1] });
      } else if (r.kind === 'dining') { middle('table', r.w * r.h > 9 ? 2 : 1.6, .9) ?? middle('table', 1.2, .8); place('plant', .4, .4, { wall: false, at: [0, 1] }); } else if (r.kind === 'kitchen') {
        const s = ['garden', 'street', 'left', 'right'].filter(solid).sort((a, b) => (b === 'garden' || b === 'street' ? r.w : r.h) - (a === 'garden' || a === 'street' ? r.w : r.h)); let main; for (const w of [3.6, 3, 2.4, 1.8]) if ((main = place('counter', Math.min(w, Math.max(r.w, r.h) - .3), .62, { sides: s, at: [0, 1, .5] }))) break;
        place('fridge', .7, .68, { tall: 1.8, sides: s, at: [0, 1, .25, .75, .5] }); for (const w of [2.2, 1.6]) if (place('counter', w, .62, { sides: s.filter((x) => x !== main?.side), at: [0, 1, .5] })) break; if (Math.min(r.w, r.h) > 3) middle('island', 1.7, .8);
      } else if (r.kind === 'bath' || r.kind === 'ensuite') { place('shower', 1, .9, { tall: 1, at: [0, 1] }) ?? place('shower', .85, .8, { at: [0, 1] }); place('toilet', .42, .68, { at: [0, 1, .5, .25, .75] }); place('basin', .8, .46, { at: [0, 1, .5] }) ?? place('basin', .5, .4, { at: [0, 1, .5, .25, .75] }) ?? place('basin', .4, .3, { at: [0, 1, .5, .15, .3, .7, .85] }); } else if (r.kind === 'laundry') { place('washer', 1.25, .62, { at: [0, 1, .5] }) ?? place('washer', .62, .62); place('shelf', 1, .35, { tall: 2 }); } else if (r.kind === 'garage') { if (r.floor === 0) for (const k of parked(plan)) clear.push({ x: k.x - 1.1, y: k.y - 2.3, w: 2.2, h: 5 }); place('shelf', 1.8, .4, { tall: 2, sides: ['garden', 'left', 'right'] }) ?? place('shelf', 1, .35, { tall: 2, sides: ['garden', 'left', 'right'] }); } else if (r.kind === 'store') { place('shelf', 1.6, .4, { tall: 2 }) ?? place('shelf', .9, .35); } else if (r.kind === 'office') { place('desk', 1.5, .65, { at: [.5, 0, 1] }); place('shelf', 1.4, .35, { tall: 2 }); } else if (r.kind === 'family') { place('sofa', 2, .9, { at: [.5, 0, 1] }); place('tv', 1.4, .4, { tall: 1.6, at: [.5, 0, 1] }); place('shelf', 1.4, .35, { tall: 2 }); }
    }
  });
  // nothing stands inside the thick outer walls
  for (const i of out) { if (i.t === 'rug') continue; const r = plan.floors[i.floor].find((q) => q.key === i.room), g = (o) => (o ? .205 : .06), o = (s) => isOuter(r, plan, s), x0 = r.x + g(o('left')), x1 = r.x + r.w - g(o('right')) - i.w, y0 = r.y + g(o('garden')), y1 = r.y + r.h - g(o('street')) - i.h; if (x1 > x0) i.x = Math.min(x1, Math.max(x0, i.x)); if (y1 > y0) i.y = Math.min(y1, Math.max(y0, i.y)); }
  return sinks(out);
}
/** Only the first counter of a kitchen has the sink and the stove. */
const sinks = (l) => { const seen = new Set(); for (const i of l) { i.main = i.t === 'counter' && !seen.has(i.room); if (i.main) seen.add(i.room); } return l; };
