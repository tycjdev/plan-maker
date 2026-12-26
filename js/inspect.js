// The inspector. It does not know how a plan was made; it only looks at the finished rooms, doors and windows.
import { NEED, SLEEP, OPEN, buildable, touch } from './plan.js';
import { clear, drive } from './lot.js';
import { cars, garage, PORT, CAR } from './cars.js';
import { clash } from './openings.js';
import { covers } from './outline.js';
export const RISE = 2.95, STEPS = 17;
const area = (r) => r.w * r.h, list = (a) => a.length < 3 ? a.join(' and ') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`;

export function inspect(plan) {
  const out = [], all = plan.floors.flat(), b = plan.brief, by = new Map(all.map((r) => [r.key, r])), rule = (id, must, good, bad, rooms = []) => out.push({ id, must, ok: !rooms.length && !bad.length, text: rooms.length || bad.length ? bad : good, rooms: rooms.map((r) => r.key) });
  const named = (rs) => list([...new Set(rs.map((r) => r.name.toLowerCase()))]), check = (id, must, good, rooms, bad) => rule(id, must, good, rooms.length ? bad(named(rooms)) : '', rooms);
  // it fits
  const lot = buildable(b), eps = .011, inside = (x, y, w, h) => x >= lot.x - eps && y >= lot.y - eps && x + w <= lot.x + lot.w + eps && y + h <= lot.y + lot.h + eps;
  rule('plot', true, 'The house stands inside the building lines', (plan.free ? all.every((r) => (b.lot ? clear(b, plan.x + r.x, plan.y + r.y, r.w, r.h) : inside(plan.x + r.x, plan.y + r.y, r.w, r.h))) : b.lot ? clear(b, plan.x, plan.y, plan.w, plan.h) : inside(plan.x, plan.y, plan.w, plan.h)) ? '' : 'The house crosses the building lines');
  const wrong = plan.floors.some((f) => !plan.free && Math.abs(f.reduce((t, r) => t + area(r), 0) - plan.w * plan.h) > .05 || f.some((r) => r.x < -eps || r.y < -eps || r.x + r.w > plan.w + eps || r.y + r.h > plan.h + eps) || f.some((p, i) => f.slice(i + 1).some((q) => Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x) > .02 && Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y) > .02)));
  rule('walls', true, 'Walls line up, with no gaps and no overlaps', wrong ? 'Some rooms overlap or leave a gap' : '');
  if (plan.free && plan.floors.length > 1) { const air = plan.floors.slice(1).flat().filter((r) => { let n = 0, m = 0; for (let x = r.x + .15; x < r.x + r.w; x += .25) for (let y = r.y + .15; y < r.y + r.h; y += .25) { n++; if (!covers(plan, r.floor - 1, x, y)) m++; } return m > n * .02; }); check('over', true, 'Upper rooms stand on rooms below', air, (x) => `Nothing below to stand on: ${x}`); }
  // what was asked for
  const n = (k) => all.filter((r) => r.kind === k).length, sleep = all.filter((r) => SLEEP.has(r.kind)).length, bath = n('bath') + n('ensuite'), miss = [];
  if (sleep !== b.beds) miss.push('bedrooms'); if (bath < b.baths) miss.push('bathrooms'); if (b.parents && !all.some((r) => r.kind === 'parents' && r.floor === 0)) miss.push('parents’ room downstairs'); if (b.office && !n('office')) miss.push('office'); if (cars(b) && !b.garage && !plan.car) miss.push('carport'); if (cars(b) && b.garage && !n('garage')) miss.push('garage'); for (const k of plan.built ? ['living', 'kitchen'] : ['living', 'dining', 'kitchen']) if (!n(k)) miss.push(k === 'living' ? 'living room' : k); if (plan.built) { if (!sleep) miss.push('bedroom'); if (!bath) miss.push('bathroom'); }
  if (plan.built) rule('asked', false, 'It has everything a home needs', miss.length ? `A home usually also has a ${list(miss)}` : ''); else rule('asked', true, 'Everything you asked for is in the plan', miss.length ? `Missing: ${list(miss)}` : '');
  // you can get everywhere
  const links = new Map(all.map((r) => [r.key, new Set()])), join = (p, q) => { links.get(p)?.add(q); links.get(q)?.add(p); };
  for (const g of plan.gaps) if (g.to - g.from >= .7) join(g.a.key, g.b.key); for (const d of plan.doors) if (by.has(d.from) && by.has(d.into)) join(d.from, d.into);
  const st = all.filter((r) => r.kind === 'stair'); for (let i = 1; i < st.length; i++) join(st[i - 1].key, st[i].key);
  const front = plan.doors.find((d) => d.front), walk = (through) => { const seen = new Set(), q = front ? [front.into] : []; while (q.length) { const k = q.pop(); if (seen.has(k)) continue; seen.add(k); if (through(by.get(k))) q.push(...links.get(k)); } return seen; };
  const reach = walk(() => true), work = new Set(['laundry', 'garage']), plain = walk((r) => OPEN.has(r.kind) || r.kind === 'stair'), more = walk((r) => OPEN.has(r.kind) || r.kind === 'stair' || work.has(r.kind)), fair = new Set([...more].filter((k) => plain.has(k) || ['garage', 'store', 'laundry'].includes(by.get(k).kind))); // a garage may be entered through the laundry, and a store through the garage
  rule('front', true, front?.side === 'street' ? 'The front door faces the street' : 'There is a front door at the side', front ? '' : 'There is no place for a front door');
  check('reach', true, 'You can walk to every room', all.filter((r) => !reach.has(r.key)), (x) => `You cannot get to: ${x}`);
  check('through', true, 'Nobody walks through a bedroom to get somewhere else', all.filter((r) => reach.has(r.key) && !fair.has(r.key) && r.kind !== 'ensuite'), (x) => `Only reached through a private room: ${x}`);
  check('private', true, 'The private bath opens only to its bedroom', all.filter((r) => r.kind === 'ensuite' && ![...links.get(r.key)].every((k) => SLEEP.has(by.get(k).kind))), () => 'The private bath opens to the wrong room');
  check('smell', true, 'No bathroom opens into the kitchen or dining area', all.filter((r) => r.kind === 'bath' && [...links.get(r.key)].some((k) => ['kitchen', 'dining'].includes(by.get(k).kind))), (x) => `Opens where people eat: ${x}`);
  // rooms that work
  const glass = (r) => plan.windows.filter((w) => w.room === r.key).reduce((t, w) => t + w.width * (w.top - w.sill), 0) + plan.doors.filter((d) => d.glass && d.into === r.key).reduce((t, d) => t + d.width * 2.1, 0);
  check('light', true, 'Every bedroom, the living room and the kitchen have a window', all.filter((r) => NEED[r.kind][3] && glass(r) < .7), (x) => `No proper window: ${x}`);
  check('bright', false, 'Windows are big enough for the rooms', all.filter((r) => NEED[r.kind][3] && glass(r) >= .7 && glass(r) < area(r) * .08), (x) => `A bit dark: ${x}`);
  check('size', true, 'Every room is big enough to use', all.filter((r) => area(r) < NEED[r.kind][0] - .06 || Math.min(r.w, r.h) < NEED[r.kind][1] - .06 && r.kind !== 'stair'), (x) => `Too small: ${x}`);
  check('shape', false, 'No long, thin rooms', all.filter((r) => (OPEN.has(r.kind) ? r.kind !== 'hall' : true) && r.kind !== 'stair' && Math.max(r.w, r.h) / Math.min(r.w, r.h) > (NEED[r.kind][3] ? 2 : 3.2)), (x) => `Rather long and thin: ${x}`);
  const slept = new Set(plan.beds.map((d) => d.room)); check('bed', true, 'A bed fits in every bedroom, clear of the door', all.filter((r) => SLEEP.has(r.kind) && !slept.has(r.key)), (x) => `No good place for a bed: ${x}`);
  if (b.floors > 1) {
    const p = st[0], same = st.length === plan.floors.length && st.every((q, i) => q.floor === i && ['x', 'y', 'w', 'h'].every((k) => Math.abs(p[k] - q[k]) < .02)), deep = p ? Math.max(p.w, p.h) : 0, need = Math.ceil((STEPS - 1) / 2) * .25 + .95;
    rule('stairs', true, `The stairs line up and fit (${STEPS} steps of ${Math.round(RISE / STEPS * 1000) / 10} cm)`, !p ? 'There are no stairs to the upper floor' : !same ? 'The stairs do not line up between floors' : deep < need ? 'The stairs are too short' : '');
  }
  const room = garage(plan); if (room) { // the garage: enough space for every car, a wide door on the street, a way to drive in, and a door into the house
    const n = cars(b), doors = plan.doors.filter((d) => d.gate), wide = doors.reduce((t, d) => t + Math.floor((d.width + .1) / 2.4), 0), inn = [...links.get(room.key)].some((k) => OPEN.has(by.get(k).kind) || by.get(k).kind === 'laundry');
    rule('garage', true, `${n === 1 ? 'The car fits' : `All ${n} cars fit`} in the garage`, room.w < n * 2.6 + (plan.built ? .3 : .4) || room.h < CAR[1] + 1.2 ? 'The garage is too small for the cars' : wide < n || doors.some((d) => d.side !== 'street' || d.pos < room.x || d.pos + d.width > room.x + room.w) ? 'The garage door is too narrow' : '', []);
    rule('drivein', true, 'Cars drive straight in from the street', drive({ ...b, lot: b.lot ?? null }, plan.x + room.x, plan.y + room.y + room.h, room.w) && (plan.free ? !plan.floors[0].some((r) => r !== room && r.y > room.y + room.h - .1 && r.x < room.x + room.w - .02 && r.x + r.w > room.x + .02) : room.y + room.h > plan.h - .02) ? '' : 'Cars cannot reach the garage');
    rule('garagein', true, 'You can walk from the garage into the house', inn ? '' : 'There is no door from the garage into the house');
  }
  if (plan.car && (b.lot || plan.built)) rule('carlot', true, 'The carport stands on your own land', clear(b, plan.x + plan.car.x, plan.y + plan.car.y, plan.car.w, plan.car.h, 1.5) ? '' : 'The carport is too close to the edge of the lot');
  if (plan.car) { const c = plan.car, shut = plan.free && plan.floors[0].some((r) => r.y > c.y + c.h - .1 && r.x < c.x + c.w - .02 && r.x + r.w > c.x + .02), hit = front && front.side === 'street' && c.y >= plan.h - .1 && front.pos < c.x + c.w && front.pos + front.width > c.x; rule('car', true, `The car${cars(b) > 1 ? 's fit and do' : ' fits and does'} not block the front door`, c.w < PORT[cars(b)] - .3 || c.h < 5 || hit ? 'The car blocks the front door' : shut || plan.built && !drive({ ...b, lot: b.lot ?? null }, plan.x + c.x, plan.y + c.y + c.h, c.w) ? 'Cars cannot reach the carport' : ''); }
  const pair = plan.doors.flatMap((d, i) => plan.doors.slice(i + 1).filter((q) => clash(d, q, plan)).map((q) => [d, q]))[0], nm = (d) => (d.front ? 'the front door' : `the ${by.get(d.into).name.toLowerCase()} door`); rule('doors', false, 'No door hits another door', pair ? `Two doors hit each other: ${nm(pair[0])} and ${nm(pair[1])}` : '');
  const over = plan.windows.filter((w) => [...plan.windows, ...plan.doors.filter((d) => d.side)].some((o) => o !== w && o.floor === w.floor && o.side === w.side && Math.abs(o.at - w.at) < .02 && o.pos < w.pos + w.width + .08 && o.pos + o.width > w.pos - .08)).map((w) => by.get(w.room)); check('overlap', true, 'No window runs into a door or another window', [...new Set(over)], (x) => `A window overlaps another opening: ${x}`);
  const hallway = plan.doors.filter((d) => d.out && by.get(d.from)?.kind === 'hall').map((d) => by.get(d.into)); check('hallway', false, 'No door swings into the hall, where people walk', hallway, (x) => `Swings into the hall: ${x}`);
  // nicer when true
  const liv = all.find((r) => r.kind === 'living'), kit = all.find((r) => r.kind === 'kitchen'), din = all.find((r) => r.kind === 'dining');
  rule('serve', false, 'The kitchen is next to the dining area', kit && din && touch(kit, din) || plan.built && !(kit && din) ? '' : 'The kitchen is not next to the dining area');
  const wet = all.filter((r) => ['bath', 'ensuite', 'laundry', 'kitchen'].includes(r.kind)); check('pipes', false, 'Bathrooms share walls or stack, so pipes stay short', all.filter((r) => ['bath', 'ensuite'].includes(r.kind) && !wet.some((q) => q !== r && (q.floor === r.floor ? touch(q, r) : Math.min(q.x + q.w, r.x + r.w) - Math.max(q.x, r.x) > .3 && Math.min(q.y + q.h, r.y + r.h) - Math.max(q.y, r.y) > .3))), (x) => `On its own, needs longer pipes: ${x}`);
  return out;
}

/** Why the plan is the way it is, read back from the plan itself. */
export function reasons(plan) {
  const g = plan.floors[0], all = plan.floors.flat(), at = (r) => (r.y < .02 ? 'garden' : r.y + r.h > plan.h - .02 ? 'street' : 'side'), one = (k) => all.find((r) => r.kind === k), out = [], liv = one('living'), m = one('master'), p = one('parents');
  const beds = all.filter((r) => SLEEP.has(r.kind)), quiet = beds.filter((r) => at(r) !== 'street');
  if (plan.built && !beds.length) ; else if (quiet.length === beds.length) out.push('All bedrooms are away from the street, where it is quieter.'); else if (m && at(m) === 'garden') out.push('The main bedroom looks at the garden, away from the street.');
  if (plan.doors.some((d) => d.glass && !d.gate)) out.push(`Wide glass doors open the ${by(plan, plan.doors.find((d) => d.glass && !d.gate).into).name.toLowerCase()} to the garden.`);
  if (p) out.push('The parents’ room is on the ground floor, so there are no stairs to climb.');
  if (plan.shape === 'middle') out.push('The main bedroom has its own side of the house, with the living space between it and the other rooms.');
  if (plan.shape === 'end') out.push('One hall serves all the bedrooms, so noise from the living room stays at the other end.');
  if (plan.shape === 'along') out.push('The living space runs along one side and gets light from more than one direction.');
  if (plan.shape === 'stacked') out.push('Bedrooms are upstairs, so guests stay downstairs.');
  const hall = all.filter((r) => r.kind === 'hall').reduce((t, r) => t + area(r), 0) / all.reduce((t, r) => t + area(r), 0); if (hall < .1 && !plan.built) out.push(`Only ${Math.round(hall * 100)}% of the floor is hallway, so more of it is rooms.`);
  if (plan.car && plan.car.y < plan.h - .1) out.push('The carport is beside the house, a few steps from the door.');
  if (garage(plan)) out.push('The garage is part of the house, so you stay dry on the way in.');
  return out;
}
const by = (plan, k) => plan.floors.flat().find((r) => r.key === k);
