// Moving a wall. A wall belongs to every room that leans on it, so they all change together and no gap can appear.
const r2 = (x) => Math.round(x * 100) / 100, E = .02;
/** Every inside wall of a floor that can be moved: where it is, how long it is, and the rooms on both sides. */
export function movable(plan, floor) {
  const rooms = plan.floors[floor], out = [];
  for (const v of [true, false]) {
    const [p, s, q, l, full] = v ? ['x', 'w', 'y', 'h', plan.w] : ['y', 'h', 'x', 'w', plan.h], lines = new Map();
    for (const r of rooms) for (const [at, end] of [[r[p], 0], [r[p] + r[s], 1]]) { if (at < E || at > full - E) continue; const k = r2(at); let key = [...lines.keys()].find((x) => Math.abs(x - k) < E); if (key == null) lines.set(key = k, []); lines.get(key).push({ r, end, from: r[q], to: r[q] + r[l] }); }
    for (const [at, sides] of lines) {
      const left = new Set(sides);
      while (left.size) {
        const first = left.values().next().value, group = [first]; left.delete(first);
        for (let i = 0; i < group.length; i++) for (const e of [...left]) if (e.end !== group[i].end && Math.min(e.to, group[i].to) - Math.max(e.from, group[i].from) > .05) { group.push(e); left.delete(e); }
        const lo = Math.max(...group.filter((g) => g.end === 1).map((g) => g.r[p] + .9)), hi = Math.min(...group.filter((g) => g.end === 0).map((g) => g.r[p] + g.r[s] - .9));
        if (!Number.isFinite(lo) || !Number.isFinite(hi)) continue; // an outer wall of a house of any shape
        out.push({ v, at, from: Math.min(...group.map((g) => g.from)), to: Math.max(...group.map((g) => g.to)), group, lo, hi, locked: group.some((g) => g.r.kind === 'stair'), names: [...new Set(group.map((g) => g.r.name))] });
      }
    }
  }
  return out;
}
export function move(wall, to) {
  if (wall.locked) return false; const at = r2(Math.round(Math.min(wall.hi, Math.max(wall.lo, to)) * 20) / 20); if (Math.abs(at - wall.at) < .01) return false;
  const [p, s] = wall.v ? ['x', 'w'] : ['y', 'h'];
  for (const { r, end } of wall.group) if (end) r[s] = r2(at - r[p]); else { r[s] = r2(r[p] + r[s] - at); r[p] = at; }
  wall.at = at; return true;
}
