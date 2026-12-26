// Paint: every part takes a color, bad values are dropped, an unpainted house stays the same, and paint weighs nothing.
import assert from 'node:assert/strict'; import { STYLES, PAINTS, CHART, KITCHENS, paintName, styleOf, cleanLook } from '../js/style.js'; import { paintPart, pickPart, colorNow, shelfHtml, SHELF } from '../js/shelf.js';
import { BRIEF, design } from '../js/plan.js'; import { engineer, checker, ready, RULESET } from '../js/model.js'; import { pieces } from '../js/pieces.js';
const C = '#2c5f78', all = Object.keys(PAINTS);
for (const base of Object.keys(STYLES)) {
  const plain = { base, parts: {} }, before = styleOf(plain); assert.deepEqual(cleanLook(plain), plain); assert.deepEqual(cleanLook({ ...plain, colors: {} }), plain); assert.deepEqual(styleOf({ ...plain, colors: {} }), before);
  for (const k of all) {
    const l = paintPart(plain, k, C.toUpperCase()), Y = styleOf(l); assert.deepEqual(l.colors, { [k]: C }); assert.equal(colorNow(Y, k), C, `${base} ${k}`); assert.deepEqual(cleanLook(JSON.parse(JSON.stringify(l))), l); assert.deepEqual(paintPart(l, k, ''), plain);
    for (const o of all) if (o !== k && !(k === 'wall' && o === 'accent') && !(k === 'trim' && o === 'gate') && !(k === 'paint' && o === 'shutters')) assert.equal(colorNow(Y, o), colorNow(before, o), `${base}: ${k} also painted ${o}`);
    for (const m of ['wall', 'roofing', 'accent']) if (k === m) assert.equal(Y[m].key, undefined); if (k === 'tile') assert.equal(Y.bath.key, undefined); assert.equal(Y.dead, before.dead); assert.equal(Y.slope, before.slope);
  }
}
assert.equal(KITCHENS.sage.cab, '#4d6469'); // the catalog itself is never painted
assert.deepEqual(cleanLook({ base: 'farm', colors: { wall: 'red', accent: '#fff', trim: '#12345g', roofing: 5, frame: null, nothing: C, __proto__: { top: C }, constructor: C, tile: C } }), { base: 'farm', parts: {}, colors: { tile: C } });
for (const bad of [null, 'x', 7, [C]]) assert.deepEqual(cleanLook({ base: 'farm', colors: bad }), { base: 'farm', parts: {} });
assert.equal(paintPart('farm', 'nothing', C).colors, undefined); assert.deepEqual(paintPart({ base: 'farm', parts: {}, colors: { wall: C } }, 'wall', 'oops').colors, { wall: C });
const full = { base: 'modern', parts: {}, colors: Object.fromEntries(all.map((k) => [k, C])) }, picked = pickPart(full, 'kitchen', 'navy'); assert.ok(!picked.colors.kitchen && !picked.colors.top && picked.colors.wall); assert.equal(pickPart(full, 'windows', 'grid').colors.frame, C); assert.deepEqual(pickPart(full, 'style', 'farm'), { base: 'farm', parts: {} });
const names = Object.values(CHART).flatMap((f) => Object.entries(f)); assert.equal(names.length, 40); assert.equal(new Set(names.map((n) => n[0])).size, 40); assert.equal(new Set(names.map((n) => n[1])).size, 40); for (const [c, n] of names) { assert.match(c, /^#[0-9a-f]{6}$/); assert.equal(paintName(c), n); }
for (const tab of Object.keys(SHELF)) for (const l of ['modern', full]) assert.ok(!/undefined|NaN|\[object/.test(shelfHtml(tab, l)), tab);
const shown = new Set(Object.keys(SHELF).flatMap((t) => [...shelfHtml(t, { base: 'sunny', parts: {} }).matchAll(/data-box="(\w+)"/g)].map((m) => m[1]))); assert.deepEqual([...shown].sort(), all.slice().sort());
const p = design({ ...BRIEF }, checker(BRIEF.size), { seed: 1 }).plans[0]; ready(p); const beams = (look) => JSON.stringify(engineer(p, look, RULESET()).st); assert.equal(beams(full), beams({ base: 'modern', parts: {} }));
p.look = full; const kinds = new Set(pieces(p, 0).boxes.map((b) => b.k)); assert.ok(kinds.has(`cab:${C}`) && kinds.has(`stoneTop:${C}`) && kinds.has(`oak:${C}`));
console.log(`paint: ${all.length} parts in ${Object.keys(STYLES).length} styles, ${names.length} named paints, all good`);
