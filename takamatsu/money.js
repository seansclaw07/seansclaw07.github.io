// Expense charts: islands (area = amount) and daily columns. The record list below them is the table view.
import { tween, calm } from './fx.js?v=5';
const NS = 'http://www.w3.org/2000/svg';
export const GLYPH = {
  food: '<path d="M-15-1h30q-1 14-10 15H-5q-9-1-10-15z"/><path d="M-9-6q3-4 0-8M0-6q3-4 0-8M9-6q3-4 0-8" fill="none"/>',
  car: '<path d="M-17 6v-7l6-2 5-8H6l6 8 5 2v7z"/><circle cx="-8" cy="7" r="3.6"/><circle cx="9" cy="7" r="3.6"/>',
  stay: '<path d="M-15 0L0-13 15 0v13H-15z"/><path d="M-4 13V4h8v9" class="cut"/>',
  shop: '<path d="M-12-5h24l3 19h-30z"/><path d="M-6-4v-4q0-6 6-6t6 6v4" fill="none"/>',
  see: '<path d="M-17-13q17 5 34 0v5h-34zM-13-3h26v4h-26z"/><path d="M-10-8V14M10-8V14" fill="none"/>',
  etc: '<circle cx="-10" cy="0" r="3.5"/><circle r="3.5"/><circle cx="10" cy="0" r="3.5"/>'
};
export const glyph = k => `<svg class="gl" viewBox="-19 -17 38 34" aria-hidden="true">${GLYPH[k]}</svg>`;

// A coastline that is always the same for a category, scaled so its area is exactly pi*r*r.
function shape(k) {
  let s = [...k].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7); const rnd = () => (s = Math.imul(s ^ s >>> 15, 2246822519) + 13 | 0, (s >>> 0) / 2 ** 32);
  const w = [[2, .13], [3, .1], [5, .055], [7, .03]].map(([n, a]) => [n, a * (.6 + rnd() * .6), rnd() * 6.28]), N = 40;
  let p = [...Array(N)].map((_, i) => { const t = i / N * 2 * Math.PI, r = 1 + w.reduce((a, [n, m, f]) => a + m * Math.sin(n * t + f), 0); return [r * Math.cos(t), r * Math.sin(t)]; });
  const area = Math.abs(p.reduce((a, [x, y], i) => { const [u, v] = p[(i + 1) % N]; return a + x * v - u * y; }, 0) / 2), z = Math.sqrt(Math.PI / area);
  p = p.map(([x, y]) => [x * z, y * z]);
  const box = [-Math.min(...p.map(q => q[0])), Math.max(...p.map(q => q[0])), -Math.min(...p.map(q => q[1])), Math.max(...p.map(q => q[1]))].map(n => n * 1.13);
  const d = 'M' + p.map(([x, y], i) => { const a = p[(i + N - 1) % N], b = p[(i + 1) % N], c = p[(i + 2) % N]; const f = n => n.toFixed(3); return (i ? '' : `${f(x)} ${f(y)}`) + `C${f(x + (b[0] - a[0]) / 6)} ${f(y + (b[1] - a[1]) / 6)} ${f(b[0] - (c[0] - x) / 6)} ${f(b[1] - (c[1] - y) / 6)} ${f(b[0])} ${f(b[1])}`; }).join('') + 'z';
  return { d, box };
}
const SHAPES = {}, was = new Map();
const INSIDE = 80; // radius from which the label fits on the island itself

function place(items, W, H) {
  const sum = items.reduce((a, d) => a + d.v, 0), starts = [[.5, .5], [.3, .5], [.7, .5], [.5, .28], [.5, .72], [.3, .3], [.7, .3], [.32, .7], [.7, .7]];
  for (let R = Math.sqrt(W * H * .42 / Math.PI); R > 16; R *= .95) for (const [sx, sy] of starts) {
    const put = [];
    for (const d of items) {
      const r = Math.max(9, R * Math.sqrt(d.v / sum)), b = SHAPES[d.k].box, tag = r < INSIDE, lw = tag ? 50 : 0;
      const L = Math.max(b[0] * r, lw), Q = Math.max(b[1] * r, lw), up = b[2] * r, dn = b[3] * r + (tag ? 50 : 0);
      let hit = null;
      for (let i = 0; i < 700 && !hit; i++) {
        const a = i * 2.39996 + 2.6, q = Math.sqrt(i / 700), first = !put.length;
        const x = (first ? sx : .5) * W + q * W * .5 * Math.cos(a), y = (first ? sy : .5) * H + q * H * .5 * Math.sin(a);
        if (x - L < 12 || x + Q > W - 12 || y - up < 14 || y + dn > H - 14) continue;
        if (put.every(o => x + Q + 10 < o.x - o.L || x - L - 10 > o.x + o.Q || y + dn + 10 < o.y - o.up || y - up - 10 > o.y + o.dn)) hit = { ...d, r, x, y, L, Q, up, dn };
      }
      if (!hit) break; put.push(hit);
    }
    if (put.length < items.length) continue;
    // centre the whole group
    const dx = W / 2 - (Math.min(...put.map(o => o.x - o.L)) + Math.max(...put.map(o => o.x + o.Q))) / 2, dy = H / 2 - (Math.min(...put.map(o => o.y - o.up)) + Math.max(...put.map(o => o.y + o.dn))) / 2;
    return put.map(o => ({ ...o, x: o.x + dx, y: o.y + dy }));
  }
  return [];
}
let halt = () => {};
export function islands(svg, items, { sel, fmt, onPick }) {
  const W = svg.clientWidth, H = svg.clientHeight; if (!W) return;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  items.forEach(d => SHAPES[d.k] ??= shape(d.k));
  const sum = items.reduce((a, d) => a + d.v, 0), put = place([...items].sort((a, b) => b.v - a.v), W, H), g = svg.querySelector('.set'), focus = document.activeElement?.closest?.('.isle')?.dataset.k;
  g.replaceChildren(...put.map(d => {
    const e = document.createElementNS(NS, 'g'), on = d.r >= INSIDE, part = d.v / sum * 100, pct = part < 1 ? '不到 1%' : Math.round(part) + '%';
    e.setAttribute('class', 'isle' + (sel === d.k ? ' sel' : sel ? ' dim' : '')); e.dataset.k = d.k; e.setAttribute('role', 'button'); e.setAttribute('tabindex', 0); e.setAttribute('aria-pressed', sel === d.k);
    e.setAttribute('aria-label', `${d.name} ${fmt(d.v)}，佔 ${pct}`);
    const p = SHAPES[d.k].d, gz = Math.min(2, Math.max(.75, d.r / (on ? 54 : 44))), gy = on ? -d.r * .4 : 0;
    e.innerHTML = `<g class="body"><path class="shoal" d="${p}"/><path class="ground" d="${p}"/></g><circle class="hit" r="${Math.max(24, d.r)}"/>${d.r > 19 ? `<g class="mark" transform="translate(0 ${gy}) scale(${gz})">${GLYPH[d.k]}</g>` : ''}
      <text class="${on ? 'on' : 'off'}" text-anchor="middle" y="${on ? d.r * .1 + 8 : d.dn - 32}"><tspan x="0" class="nm">${d.name} ${pct}</tspan><tspan x="0" dy="1.35em" class="am">${fmt(d.v)}</tspan></text>`;
    e.onclick = () => onPick(d.k); e.onkeydown = v => { if (v.key === 'Enter' || v.key === ' ') { v.preventDefault(); onPick(d.k); } };
    return e;
  }));
  if (focus) g.querySelector(`[data-k="${focus}"]`)?.focus({ preventScroll: true });
  halt(); const from = put.map(d => was.get(d.k) ?? { x: d.x, y: d.y + 30, r: 0 });
  const step = t => put.forEach((d, i) => { const a = from[i], q = { x: a.x + (d.x - a.x) * t, y: a.y + (d.y - a.y) * t, r: a.r + (d.r - a.r) * t }, e = g.children[i]; was.set(d.k, q); e.setAttribute('transform', `translate(${q.x.toFixed(1)} ${q.y.toFixed(1)})`); e.firstElementChild.setAttribute('transform', `scale(${Math.max(.001, q.r).toFixed(3)})`); });
  step(0); halt = tween(750, step);
  for (const k of [...was.keys()]) if (!put.some(d => d.k === k)) was.delete(k);
}

// One column per day; each carries its own value, so there is no axis to read.
export function columns(el, days, { sel, fmt, onPick }) {
  const top = Math.max(1, ...days.map(d => d.v));
  if (el.children.length !== days.length) { el.innerHTML = days.map((d, i) => `<button type="button" class="col" data-i="${i}"><span class="cv"></span><span class="bar"></span><span class="cd">${d.name}</span></button>`).join(''); el.onclick = e => { const b = e.target.closest('.col'); if (b) onPick(+b.dataset.i); }; if (!calm) el.offsetHeight; }
  days.forEach((d, i) => { const b = el.children[i]; b.classList.toggle('sel', sel === i); b.classList.toggle('dim', sel !== null && sel !== i); b.setAttribute('aria-pressed', sel === i); b.setAttribute('aria-label', `${d.name} ${fmt(d.v)}`); b.style.setProperty('--h', d.v / top); b.firstElementChild.textContent = d.v ? fmt(d.v, true) : ''; });
}
