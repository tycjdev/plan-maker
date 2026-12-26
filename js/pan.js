// Moves and zooms the drawing in the middle: hold the left (or middle) button to move, turn the wheel to zoom. Both glide to a stop.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export function createPan(box, { free, bar }) {
  const now = { z: 1, x: 0, y: 0 }, to = { z: 1, x: 0, y: 0 }, calm = matchMedia('(prefers-reduced-motion: reduce)'); let grab = null, busy = false, last = 0, dragged = false;
  const art = () => box.querySelector(':scope > .plan, :scope > .page');
  const put = () => { const e = art(); if (e) { e.style.transformOrigin = '0 0'; e.style.transform = now.z === 1 && !now.x && !now.y ? '' : `translate(${now.x.toFixed(2)}px,${now.y.toFixed(2)}px) scale(${now.z.toFixed(4)})`; } bar.hidden = !e; const t = bar.querySelector('output'), p = Math.round(to.z * 100) + '%'; if (t.textContent !== p) t.textContent = p; box.classList.toggle('near', to.z > 1.01); };
  const keep = () => { const w = box.clientWidth, h = box.clientHeight, m = .3; to.z = clamp(to.z, .6, 10); to.x = clamp(to.x, Math.min(0, w * (1 - to.z)) - w * m, Math.max(0, w * (1 - to.z)) + w * m); to.y = clamp(to.y, Math.min(0, h * (1 - to.z)) - h * m, Math.max(0, h * (1 - to.z)) + h * m); };
  function run() { if (busy) return; busy = true; last = performance.now(); requestAnimationFrame(step); }
  function step(t) { const dt = Math.min(.05, (t - last) / 1000), k = calm.matches ? 1 : 1 - Math.exp(-dt * (grab?.on ? 40 : 11)); last = t; let more = false; for (const a of ['z', 'x', 'y']) { const d = to[a] - now[a]; if (Math.abs(d) < (a === 'z' ? .0004 : .08)) now[a] = to[a]; else { now[a] += d * k; more = true; } } put(); if (more || grab?.on) requestAnimationFrame(step); else busy = false; }
  /** Zooms toward a point on the screen, so what is under the mouse stays under the mouse. */
  function zoom(f, cx, cy) { const b = box.getBoundingClientRect(), z = clamp(to.z * f, .6, 10), g = z / to.z, px = (cx ?? b.left + b.width / 2) - b.left - box.clientLeft - pad().l, py = (cy ?? b.top + b.height / 2) - b.top - pad().t; to.x = px - (px - to.x) * g; to.y = py - (py - to.y) * g; to.z = z; keep(); run(); }
  const pad = () => { const s = getComputedStyle(box); return { l: parseFloat(s.paddingLeft), t: parseFloat(s.paddingTop) }; };
  const fit = (soft = true) => { Object.assign(to, { z: 1, x: 0, y: 0 }); if (!soft) Object.assign(now, to); run(); };
  box.addEventListener('wheel', (e) => { if (!art() || innerWidth <= 1100 && !e.ctrlKey) return; e.preventDefault(); const d = e.deltaY * (e.deltaMode === 1 ? 30 : 1); zoom(Math.exp(-clamp(d, -240, 240) * .0021), e.clientX, e.clientY); }, { passive: false });
  box.addEventListener('mousedown', (e) => { if (e.button === 1 && art()) e.preventDefault(); });
  box.addEventListener('pointerdown', (e) => { dragged = false; if (!art() || e.button > 1 || e.button === 0 && !free(e) || e.pointerType === 'touch' && to.z <= 1.01) return; grab = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), vx: 0, vy: 0, id: e.pointerId, on: false }; });
  box.addEventListener('pointermove', (e) => { if (!grab || e.pointerId !== grab.id) return; if (!grab.on) { if (Math.hypot(e.clientX - grab.sx, e.clientY - grab.sy) < 4) return; grab.on = dragged = true; box.setPointerCapture(e.pointerId); box.classList.add('moving'); Object.assign(to, { z: now.z, x: now.x, y: now.y }); }
    const t = performance.now(), dt = Math.max(1, t - grab.t), dx = e.clientX - grab.x, dy = e.clientY - grab.y; grab.vx = grab.vx * .6 + dx / dt * .4; grab.vy = grab.vy * .6 + dy / dt * .4; Object.assign(grab, { x: e.clientX, y: e.clientY, t }); to.x += dx; to.y += dy; keep(); run(); });
  const end = () => { if (!grab) return; const g = grab; grab = null; box.classList.remove('moving'); if (g.on && performance.now() - g.t < 60 && !calm.matches) { to.x += g.vx * 110; to.y += g.vy * 110; keep(); run(); } };
  box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
  box.addEventListener('dblclick', (e) => { if (!art() || !free(e)) return; if (to.z > 1.2) fit(); else zoom(2.4, e.clientX, e.clientY); });
  bar.addEventListener('click', (e) => { const k = e.target.dataset.zoom; if (k === 'fit') fit(); else if (k) zoom(k === 'in' ? 1.4 : 1 / 1.4); });
  new MutationObserver(put).observe(box, { childList: true }); put();
  return { fit, zoom, get dragged() { return dragged; }, get at() { return { ...now }; } };
}
