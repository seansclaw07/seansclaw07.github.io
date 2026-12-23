// Motion helpers. Everything here is optional polish: the page works the same without it.
export const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const ease = t => t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
export function tween(ms, step, done) {
  let id, start;
  if (calm || document.hidden) { step(1); done?.(); return () => {}; }
  const f = now => { start ??= now; const t = Math.min(1, (now - start) / ms); step(ease(t)); t < 1 ? id = requestAnimationFrame(f) : done?.(); };
  id = requestAnimationFrame(f);
  return () => cancelAnimationFrame(id);
}
export const anim = (el, frames, o) => { if (el && !calm) el.animate(frames, { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards', ...o }); };

// The little car on the cover. `ends` = how far along the loop each day finishes (0 to 1).
export function coverCar() {
  const road = document.querySelector('.route'), car = document.querySelector('#car'), ports = [...document.querySelectorAll('.port')];
  const ends = road.dataset.ends.split(',').map(Number), len = road.getTotalLength();
  let at = 0, stop = () => {}, busy = true;
  const put = f => {
    const z = innerWidth <= 860 ? 1.4 : 1, p = road.getPointAtLength(f * len), q = road.getPointAtLength(Math.min(1, f + .004) * len);
    let left = q.x < p.x; if (f < at) left = !left;
    if (Math.abs(f - at) < 1e-6) left = car.dataset.left === '1';
    car.dataset.left = left ? '1' : '0'; at = f;
    car.setAttribute('transform', `translate(${p.x.toFixed(1)} ${(p.y - 25 * z).toFixed(1)}) scale(${left ? -z : z} ${z})`);
  };
  const mark = i => ports.forEach((p, k) => p.classList.toggle('here', k === i));
  road.style.animation = 'none'; put(0); car.style.opacity = 1;
  const go = (i, ms) => { mark(i); stop(); const a = at, b = ends[i]; stop = tween(ms ?? 500 + Math.abs(b - a) * 1800, t => put(a + (b - a) * t)); };
  let want = null;
  stop = tween(3600, t => { road.style.strokeDashoffset = 1 - t; put(t); mark(ends.findIndex(e => t <= e + 1e-4)); }, () => { busy = false; if (want !== null) go(want); else mark(-1); });
  return i => { want = i; if (!busy) go(i); };
}

// The car on the day map: `t` is a position along the list of stops, so it drives through each one.
export function mapCar(L, layer, track, from, onMove) {
  let t = Math.min(from ?? 0, track.length - 1), stop = () => {};
  const pos = x => { const i = Math.min(Math.floor(x), track.length - 1), a = track[i], b = track[Math.min(i + 1, track.length - 1)], k = x - i; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; };
  const m = L.marker(pos(t), { interactive: false, keyboard: false, zIndexOffset: 1000, icon: L.divIcon({ className: 'mcar', html: '<svg viewBox="-26 -20 52 36" width="46" height="32" aria-hidden="true"><path d="M-22 6v-9l7-2 6-10h16l8 10 7 2v9z"/><circle cx="-11" cy="7" r="5"/><circle cx="12" cy="7" r="5"/></svg>', iconSize: [46, 32], iconAnchor: [23, 48] }) }).addTo(layer);
  return { get t() { return t; }, go(to) {
    if (to === t || to < 0) return; stop(); const a = t, dx = pos(to)[1] - pos(a)[1];
    if (Math.abs(dx) > 1e-5) m.getElement()?.classList.toggle('left', dx < 0);
    stop = tween(Math.min(1400, 450 + Math.abs(to - a) * 250), k => { t = a + (to - a) * k; m.setLatLng(pos(t)); });
    onMove?.(track[to]);
  } };
}

// Swipe left/right to change day. Ignores form fields, pinches and the browser's own edge swipe.
export function swipe(zone, el, step) {
  let x, y, on = false, side = false;
  zone.addEventListener('touchstart', e => { const p = e.touches[0]; on = e.touches.length === 1 && !document.querySelector('dialog[open]') && p.clientX > 28 && p.clientX < innerWidth - 28 && !e.target.closest('input,textarea,select'); side = false; x = p.clientX; y = p.clientY; }, { passive: true });
  zone.addEventListener('touchmove', e => {
    if (!on) return; const p = e.touches[0], dx = p.clientX - x, dy = p.clientY - y;
    if (!side) { if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { on = false; return; } if (Math.abs(dx) > 14 && Math.abs(dx) > 1.8 * Math.abs(dy)) side = true; }
    if (side && !calm) el.style.transform = `translateX(${dx * .35}px)`;
  }, { passive: true });
  const end = e => { if (on && side) { const dx = e.changedTouches[0].clientX - x; el.style.transform = ''; if (e.type === 'touchend' && Math.abs(dx) > 64) step(dx < 0 ? 1 : -1); else anim(el, [{ transform: `translateX(${dx * .35}px)` }, { transform: 'none' }], { duration: 220 }); } on = false; };
  zone.addEventListener('touchend', end); zone.addEventListener('touchcancel', end);
}
