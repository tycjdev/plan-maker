// The catalog of parts. Choosing one changes the 3D house, the drawings, the amounts and the photos.
import { STYLES, PARTS, PAINT, FRAMES, INSIDE, styleOf } from './style.js';
import { FLOORS } from './house3d.js';
import { CATALOG, GROUPS } from './pieces.js';
import { size } from './draw.js';
export const SHELF = { style: ['House styles', 'A whole look at once'], roof: ['Roofs', ''], wall: ['Walls', ''], front: ['Front door', ''], windows: ['Windows', ''], inside: ['Inside doors', ''], kitchen: ['Kitchens', ''], bath: ['Bathrooms', ''], floor: ['Floors', ''], furniture: ['Furniture', ''] };
const IN = ['kitchen', 'bath', 'floor', 'inside']; /** Which side of the house shows this part best. */
export const bestView = (part) => (IN.includes(part) ? 'cut' : 'out');
const card = (part, key, name, on, note = '') => `<button type="button" class="card" data-part="${part}" data-key="${key}" aria-pressed="${on}"><img src="catalog/${part}-${key || 'same'}.jpg" alt="" loading="lazy" width="360" height="250"><b>${name}</b>${note ? `<span>${note}</span>` : ''}</button>`, dots = (part, list, v) => `<div class="dots">${Object.entries(list).map(([k, [n, c]]) => `<button type="button" data-part="${part}" data-key="${k}" aria-pressed="${k === v}"><i style="background:${c}"></i>${n}</button>`).join('')}</div>`;
export function shelfHtml(tab, look) {
  const Y = styleOf(look), id = Y.id, all = (part, skip = () => false) => `<div class="cards">${Object.entries(PARTS[part][1]).filter(([k]) => !skip(k)).map(([k, p]) => card(part, k, p.name ?? p[0], id[part] === k)).join('')}</div>`, own = typeof look === 'object' && Object.keys(look.parts ?? {}).length;
  const page = {
    style: () => `<div class="cards">${Object.entries(STYLES).map(([k, s]) => card('style', k, s.name, Y.base === k, s.note)).join('')}</div>`,
    roof: () => `<h3>Shape</h3>${all('roof')}<h3>Roofing</h3>${Y.roof.kind === 'flat' ? '<p>A flat roof has a watertight membrane. Choose another shape to use metal, tiles or shingles.</p>' : all('roofing', (k) => k === 'graphite')}`,
    wall: () => `<h3>All outer walls</h3>${all('wall')}<h3>Accent around the living room</h3>${all('accent')}`,
    front: () => `<h3>Type</h3>${all('front')}<h3>Color</h3>${dots('paint', PAINT, id.paint)}`,
    windows: () => `<h3>Type</h3>${all('windows')}<h3>Frame color</h3>${dots('frame', FRAMES, id.frame)}<h3>Shutters</h3><div class="dots"><button type="button" data-part="shutters" data-key="yes" aria-pressed="${id.shutters}">With shutters</button><button type="button" data-part="shutters" data-key="" aria-pressed="${!id.shutters}">Without</button></div><p>To change the size of one window, click it on the plan.</p>`,
    inside: () => all('inside'), kitchen: () => all('kitchen'), bath: () => all('bath'),
    floor: () => `<p>This is the floor for the whole house. For one room, click the room on the plan.</p><div class="cards">${Object.entries(FLOORS).map(([k, f]) => card('floor', k, f.name, id.floor === k)).join('')}</div>`,
    furniture: () => `<p>Pick a piece, then click the plan where it should stand.</p><p><label>Find a piece <input type="search" placeholder="couch, bath, kids bed" style="font:inherit;padding:6px 10px;border:1px solid #9aa6bd;border-radius:7px;margin-left:6px" oninput="import('./js/pieces.js').then((m) => { const s = new Set(m.find(this.value)), g = this.closest('.goods'); for (const c of g.querySelectorAll('.card')) c.style.display = s.has(c.dataset.key) ? '' : 'none'; for (const l of g.querySelectorAll('.cards')) l.style.display = l.previousElementSibling.style.display = [...l.children].some((c) => !c.style.display) ? '' : 'none'; g.querySelector('.none').hidden = s.size > 0; })"></label></p><p class="none" hidden>Nothing found. Try another word, such as sofa, lamp or garden.</p>${Object.entries(GROUPS).map(([g, l]) => `<h3>${g}</h3><div class="cards small">${l.map((k) => card('furniture', k, CATALOG[k][0], false)).join('')}</div>`).join('')}`,
  }[tab]();
  return `<div class="shelf"><div class="kinds" role="radiogroup" aria-label="Kind of part">${Object.entries(SHELF).map(([k, [t]]) => `<button type="button" role="radio" data-kind="${k}" aria-checked="${k === tab}">${t}</button>`).join('')}</div><div class="goods">${own && tab !== 'furniture' ? `<p class="mine">You changed ${Object.keys(look.parts).length === 1 ? 'one part' : `${Object.keys(look.parts).length} parts`} of the ${STYLES[Y.base].name} style. <button type="button" class="btn" data-plain="1">Back to the plain style</button></p>` : ''}${page}</div></div>`;
}
/** The new look after picking a part. */
export function pickPart(look, part, key) {
  if (part === 'style') return { base: key, parts: {} }; const base = typeof look === 'string' ? look : look.base, parts = { ...(look.parts ?? {}), [part]: part === 'shutters' ? key === 'yes' : key }; if (STYLES[base].parts[part] === parts[part]) delete parts[part]; return { base, parts };
}
