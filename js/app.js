import { BRIEF, STORY, design } from './plan.js';
import { open } from './openings.js';
import { inspect, reasons } from './inspect.js';
import { drawing, len, size, unit } from './draw.js';
import { movable, move } from './edit.js';
import { readNote } from './notes.js';
import { THEMES } from './house3d.js';
import { createScene } from './scene.js';
const $ = (s) => document.querySelector(s), esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const S = { brief: { ...BRIEF, setback: { ...BRIEF.setback } }, theme: 'modern', pick: 0, floor: 0, look: 'out', plans: [] };
const WISH = [['office', 'Office'], ['bigKitchen', 'Big kitchen'], ['closedKitchen', 'Closed kitchen'], ['parents', 'Parents’ room downstairs'], ['car', 'Carport']];
const stage = createScene($('#stage'), (room) => { $('#room').textContent = room; });
const undone = () => (plan().undo ??= []);
const plan = () => S.plans[S.pick], ft = 3.28084;

function group(el, items, on, set) { el.innerHTML = items.map(([k, html, label]) => `<button type="button" role="radio" aria-checked="${k === on()}" data-k="${k}"${label ? ` aria-label="${esc(label)}"` : ''}>${html}</button>`).join(''); el.onclick = (e) => { const b = e.target.closest('button'); if (b) { set(b.dataset.k); mark(el, on()); } }; el.onkeydown = (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const b = [...el.children], i = b.indexOf(document.activeElement), n = b[(i + d + b.length) % b.length]; const k = n.dataset.k; n.click(); el.querySelector(`[data-k="${k}"]`)?.focus(); }; mark(el, on()); }
const mark = (el, k) => { for (const b of el.children) { const on = b.dataset.k === String(k); b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; } };

function form() {
  for (const k of ['beds', 'baths', 'floors']) $('#' + k).value = S.brief[k]; for (const k of ['width', 'depth']) { const i = $('#' + k); i.value = unit.feet ? Math.round(S.brief[k] * ft) : S.brief[k]; i.min = unit.feet ? 26 : 8; i.max = unit.feet ? 164 : 50; i.step = unit.feet ? 1 : .5; } $('#unit').textContent = unit.feet ? 'feet' : 'meters';
  $('#wishes').innerHTML = WISH.map(([k, t]) => `<label><input type="checkbox" data-wish="${k}"${S.brief[k] ? ' checked' : ''}><span>${t}</span></label>`).join('') + `<label class="big"><span>Rooms</span><select id="size" aria-label="Room size"><option value="0.88">smaller</option><option value="1">normal</option><option value="1.18">larger</option></select></label>`; $('#size').value = String(S.brief.size); $('#size').onchange = (e) => change({ size: +e.target.value });
}
let timer; function change(o) { Object.assign(S.brief, o); form(); clearTimeout(timer); $('#wait').hidden = false; timer = setTimeout(make, 40); }
const check = (p) => inspect(open(p));
function make({ rise = true } = {}) {
  const got = design(S.brief, check, { seed: S.seed ?? 1 }); $('#wait').hidden = true; S.floor = 0; remember();
  if (!got.plans.length) return nothing(got); $('#none').hidden = true; document.body.classList.remove('empty'); S.plans = got.plans; S.pick = Math.min(S.pick, S.plans.length - 1); choices(); paint(); stage.show(plan(), S.theme, { rise }); syncLook();
}
function nothing(got) { // say why, and offer changes that are known to work
  S.plans = []; document.body.classList.add('empty'); $('#none').hidden = false; const b = S.brief; $('#nonehead').textContent = 'This does not fit on the plot'; $('#nonetext').textContent = `After the free space the house must keep on every side, there is ${len(Math.max(0, got.area.w))} × ${len(Math.max(0, got.area.h))}${unit.feet ? '' : ' m'} left to build on.`;
  const tries = [[{ floors: 2 }, 'Build two floors'], [{ car: false }, 'Leave out the carport'], [{ beds: b.beds - 1 }, `Make it ${b.beds - 1} bedrooms`], [{ size: .88 }, 'Use smaller rooms'], [{ parents: false }, 'Leave out the parents’ room'], [{ office: false }, 'Leave out the office']].filter(([o]) => { const [k, v] = Object.entries(o)[0]; return b[k] !== v && !(k === 'beds' && v < 2); }), ok = tries.filter(([o]) => design({ ...b, ...o }, check, { want: 1, tries: 9000 }).plans.length); let wide = null; if (!ok.length) for (const e of [1, 2, 3, 4, 6, 8]) if (design({ ...b, width: b.width + e, depth: b.depth + e }, check, { want: 1, tries: 9000 }).plans.length) { wide = e; break; }
  $('#fixes').innerHTML = [...ok.map(([o, t]) => `<button type="button" data-fix='${JSON.stringify(o)}'>${t}</button>`), ...(wide ? [`<button type="button" data-fix='${JSON.stringify({ width: b.width + wide, depth: b.depth + wide })}'>Try a plot of ${len(b.width + wide)} × ${len(b.depth + wide)}${unit.feet ? '' : ' m'}</button>`] : [])].join('');
}
$('#fixes').onclick = (e) => { const f = e.target.closest('[data-fix]'); if (f) change(JSON.parse(f.dataset.fix)); };
const area = (p) => p.floors.flat().reduce((t, r) => t + r.w * r.h, 0);
function choices() { group($('#choices'), S.plans.map((p, i) => [String(i), `${drawing(p, 0, { mini: true })}<span><b>${size(area(p))}</b>${esc(STORY[p.shape] ?? '')}</span>`]), () => String(S.pick), (k) => { S.pick = +k; S.floor = 0; paint(); stage.show(plan(), S.theme, { rise: true }); syncLook(); remember(); }); }
function paint() {
  const p = plan(), r = inspect(p), wrong = r.filter((c) => !c.ok), bad = [...new Set(wrong.filter((c) => c.must).flatMap((c) => c.rooms))]; $('#paper').innerHTML = drawing(p, S.floor, { bad }); const two = p.floors.length > 1, lv = $('#levels'); lv.hidden = !two; if (two) group(lv, [['0', 'Ground floor'], ['1', 'Upstairs']], () => String(S.floor), (k) => { S.floor = +k; stage.setFloor(S.floor); paint(); });
  const must = wrong.filter((c) => c.must); $('#verdict').textContent = must.length ? `${must.length} ${must.length > 1 ? 'things need' : 'thing needs'} fixing` : `The inspector found no problems`; $('#verdict').className = must.length ? 'no' : 'yes'; $('#checks').innerHTML = [...must, ...wrong.filter((c) => !c.must), ...r.filter((c) => c.ok)].map((c) => `<li class="${c.ok ? 'ok' : c.must ? 'no' : 'hm'}"><span class="sr">${c.ok ? 'Passed:' : c.must ? 'Problem:' : 'Could be better:'}</span> ${esc(c.text)}</li>`).join(''); $('#why').innerHTML = reasons(p).map((t) => `<li>${esc(t)}</li>`).join('');
  $('#tip').innerHTML = undone().length ? `<button type="button" id="undo">Undo the last move</button>${must.length ? ` <b>${esc(must[0].text)}</b>` : ''}` : 'Drag any inside wall. The house changes with it.'; $('#undo')?.addEventListener('click', () => { const s = undone().pop(); p.floors.forEach((f, i) => f.forEach((r, k) => Object.assign(r, s[i][k]))); open(p); paint(); mini(); stage.show(p, S.theme, { keep: true }); });
}
const mini = () => { const b = $('#choices').children[S.pick]; b.querySelector('svg').outerHTML = drawing(plan(), 0, { mini: true }); };
// ---- moving a wall
const save = () => plan().floors.map((f) => f.map(({ x, y, w, h }) => ({ x, y, w, h })));
let drag = null, queued = false; const later = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; stage.show(plan(), S.theme, { keep: true }); }); };
function shift(wall, to) { if (!move(wall, to)) return false; open(plan()); return true; }
$('#paper').addEventListener('pointerdown', (e) => { const g = e.target.closest('.grip'); if (!g) return; e.preventDefault(); const svg = $('#paper svg'), m = svg.getScreenCTM().inverse(), w = movable(plan(), S.floor).filter((x) => !x.locked)[+g.dataset.wall]; drag = { m, w, v: w.v, before: save(), start: w.at }; $('#paper').setPointerCapture(e.pointerId); document.body.classList.add('dragging'); });
$('#paper').addEventListener('pointermove', (e) => { if (!drag) return; const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(drag.m); if (shift(drag.w, (drag.v ? p.x : p.y) / 100)) { paint(); lit(drag.w); $('#tip').textContent = `Moved ${len(Math.abs(drag.w.at - drag.start))}${unit.feet ? '' : ' m'}` + problem(); later(); } });
const problem = () => { const c = inspect(plan()).find((c) => c.must && !c.ok); return c ? `. ${c.text}` : ''; };
const lit = (w) => { const i = movable(plan(), S.floor).filter((x) => !x.locked).findIndex((x) => x.v === w.v && Math.abs(x.at - w.at) < .01 && Math.min(x.to, w.to) - Math.max(x.from, w.from) > .05); const g = $(`#paper [data-wall="${i}"]`); g?.classList.add('on'); return g; };
const drop = () => { if (!drag) return; if (Math.abs(drag.w.at - drag.start) > .01) undone().push(drag.before); drag = null; document.body.classList.remove('dragging'); paint(); mini(); }; $('#paper').addEventListener('pointerup', drop); $('#paper').addEventListener('pointercancel', drop);
$('#paper').addEventListener('keydown', (e) => { const g = e.target.closest('.grip'), d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!g || !d) return; e.preventDefault(); const w = movable(plan(), S.floor).filter((x) => !x.locked)[+g.dataset.wall], b = save(); if (shift(w, w.at + d * .1)) { undone().push(b); paint(); mini(); later(); lit(w)?.focus(); } });
// ---- controls
for (const k of ['beds', 'baths', 'floors']) $('#' + k).onchange = (e) => change({ [k]: +e.target.value });
for (const k of ['width', 'depth']) $('#' + k).onchange = (e) => { const v = +e.target.value / (unit.feet ? ft : 1); change({ [k]: Math.min(50, Math.max(8, Number.isFinite(v) && v ? Math.round(v * 20) / 20 : S.brief[k])) }); };
$('#wishes').onchange = (e) => { const k = e.target.dataset.wish; if (k) change({ [k]: e.target.checked }); };
$('#note').onsubmit = (e) => { e.preventDefault(); const t = $('#text').value; if (!t.trim()) return; const n = readNote(t); if (n.set.width) { n.set.width = Math.min(50, Math.max(8, n.set.width)); n.set.depth = Math.min(50, Math.max(8, n.set.depth)); } $('#heard').innerHTML = (n.got.length ? `Understood: ${esc(n.got.join(', '))}.` : 'I did not find anything I can use in that.') + (n.left.length ? ` <span>Not used: ${esc(n.left.map((x) => `“${x}”`).join(', '))}.</span>` : ''); if (n.theme) { S.theme = n.theme; mark($('#themes'), S.theme); } if (n.got.length) change(n.set); };
$('#units').onclick = () => { unit.feet = !unit.feet; $('#units').textContent = unit.feet ? 'Use meters' : 'Use feet'; form(); if (plan()) { choices(); paint(); } };
const HOW = { out: 'Drag to look around, scroll to zoom', cut: 'The roof is off. Drag to turn the house', walk: 'Click where you want to go, drag to look. Arrow keys work too' };
function syncLook() { S.look = stage.mode; mark($('#looks'), S.look); $('#how').textContent = HOW[S.look]; $('#room').hidden = S.look !== 'walk'; $('#room').textContent = stage.you.room ?? ''; }
group($('#looks'), [['out', 'Outside'], ['cut', 'Roof off'], ['walk', 'Walk inside']], () => S.look, (k) => { S.look = k; stage.look(k); syncLook(); });
group($('#themes'), Object.entries(THEMES).map(([k, t]) => [k, t.name, `${t.name}: ${t.note}`]), () => S.theme, (k) => { S.theme = k; if (plan()) stage.show(plan(), k, { keep: true }); remember(); });
$('#hour').oninput = (e) => stage.setHour(+e.target.value);
$('#save').onclick = () => { if (!plan()) return; const a = document.createElement('a'); a.href = stage.picture(); a.download = `house-${S.theme}.png`; a.click(); };
$('#print').onclick = () => { if (!plan()) return; let d = $('#printed'); d?.remove(); d = Object.assign(document.createElement('div'), { id: 'printed' }); d.innerHTML = plan().floors.map((_, i) => `<figure><figcaption>${plan().floors.length > 1 ? ['Ground floor', 'Upstairs'][i] : 'Floor plan'}, ${size(plan().floors[i].reduce((t, r) => t + r.w * r.h, 0))}. Early design, not for building.</figcaption>${drawing(plan(), i, { whole: true })}</figure>`).join(''); document.body.append(d); print(); };
// ---- the address remembers what was asked for, so a link opens the same plans
function remember() { const b = S.brief, q = new URLSearchParams({ plot: `${b.width}x${b.depth}`, beds: b.beds, baths: b.baths, floors: b.floors, rooms: b.size, look: S.theme, plan: S.pick + 1 }); const w = WISH.filter(([k]) => b[k]).map(([k]) => k); if (w.length) q.set('with', w.join('-')); history.replaceState(null, '', '#' + q); }
{ const q = new URLSearchParams(location.hash.slice(1)), n = (k, lo, hi) => { const v = parseFloat(q.get(k)); return v >= lo && v <= hi ? v : undefined; }, [w, d] = (q.get('plot') ?? '').split('x').map(Number), o = { beds: n('beds', 2, 4), baths: n('baths', 1, 3), floors: n('floors', 1, 2), size: [.88, 1, 1.18].find((x) => x === n('rooms', .5, 2)), width: w >= 8 && w <= 50 ? w : undefined, depth: d >= 8 && d <= 50 ? d : undefined }; for (const [k, v] of Object.entries(o)) if (v !== undefined) S.brief[k] = k === 'width' || k === 'depth' || k === 'size' ? v : Math.round(v); for (const k of (q.get('with') ?? '').split('-')) if (WISH.some((x) => x[0] === k)) S.brief[k] = true; if (THEMES[q.get('look')]) S.theme = q.get('look'); S.pick = Math.round((n('plan', 1, 3) ?? 1) - 1); mark($('#themes'), S.theme); }
form(); setTimeout(() => make(), 30); window.planMaker = { S, stage, plan, movable: () => movable(plan(), S.floor), inspect: () => inspect(plan()) };
