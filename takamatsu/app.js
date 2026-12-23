import { openSite, myName, newId } from '../lib/sync.js';
import { SITE_ID, DAYS, KINDS, GROUPS, SEED } from './data.js';
import { calm, anim, coverCar, mapCar, swipe } from './fx.js?v=4';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const list = t => Object.entries(D).filter(([, v]) => v.t === t).map(([id, v]) => ({ id, ...v })).sort((a, b) => (a.o ?? 0) - (b.o ?? 0));
const stopsOf = d => list('stop').filter(s => s.day === d);
const num = n => Math.round(n).toLocaleString('en-US');
const money = (n, c) => (c === 'TWD' ? 'NT$' : '¥') + num(n);
const nav = s => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(s.q || s.n);

let D = {}, state = 'connecting', open = new Set(), map, layer, lastFit = -1, car, mapKey, act = -1, drive;
const flash = new Set(), ticked = new Set(), full = new Map(); // what to animate after the next draw
const now = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
let cur = Math.max(0, DAYS.findIndex(d => d.date === now));

/* ---------- drawing ---------- */
function draw() {
  const tabs = $('#tabs');
  if (!tabs.children.length) tabs.innerHTML = DAYS.map((d, i) => `<button role="tab" data-day="${i}">${d.d}<small>${d.date === now ? '今天' : d.w}</small></button>`).join('') + '<i class="ink"></i>';
  tabs.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-selected', i === cur));
  tabs.style.setProperty('--i', cur);
  drawDay(); drawLists(); drawMoney();
}
function keep(root, html) { // re-render without losing what someone is typing; skip it if nothing changed
  if (root.lastHTML === html) return false;
  root.lastHTML = html;
  const a = document.activeElement, key = a && root.contains(a) && a.dataset.keep, v = a?.value;
  const drafts = {}; root.querySelectorAll('[data-keep]').forEach(e => drafts[e.dataset.keep] = e.value);
  root.innerHTML = html;
  root.querySelectorAll('[data-keep]').forEach(e => { if (drafts[e.dataset.keep]) e.value = drafts[e.dataset.keep]; });
  if (key) { const e = root.querySelector(`[data-keep="${CSS.escape(key)}"]`); if (e) { e.focus({ preventScroll: true }); e.value = v; } }
  return true;
}
function drawDay() {
  const ss = stopsOf(cur), el = $('#day'), cm = list('cmt');
  const way = ss.map(s => s.q || s.n);
  const dir = way.length > 1 ? `https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=${encodeURIComponent(way[0])}&destination=${encodeURIComponent(way.at(-1))}&waypoints=${way.slice(1, -1).slice(0, 9).map(encodeURIComponent).join('%7C')}` : '';
  keep(el, `<h2>${esc(D['day' + cur]?.title)}</h2>
   <div class="under">${dir ? `<a class="link" href="${dir}" target="_blank" rel="noopener">用 Google Maps 開整天路線</a>` : ''}<button class="link ed" data-title>改標題</button><button class="link ed" data-add>加一站</button></div>
   <ol>${ss.map((s, i) => {
    const c = cm.filter(x => x.stop === s.id);
    return `<li class="stop k-${esc(s.k)}" id="${s.id}"><span class="num">${i + 1}</span><div><div class="when">${esc(s.tm)}${s.tm ? '，' : ''}${KINDS[s.k] || ''}</div><h3>${esc(s.n)}</h3>
     <p>${esc(s.p)}</p>${s.f ? `<p class="warn">注意：${esc(s.f)}</p>` : ''}
     <div class="acts"><a class="link" href="${nav(s)}" target="_blank" rel="noopener">地圖</a><button class="link" data-talk="${s.id}" aria-expanded="${open.has(s.id)}">留言${c.length ? ` ${c.length}` : ''}</button><button class="link ed" data-edit="${s.id}">編輯</button></div>
     ${open.has(s.id) ? `<div class="talk"><ul>${c.map(x => `<li><b>${esc(x.by)}</b>${esc(x.x)} <button class="x ed" data-del="${x.id}">刪除</button></li>`).join('') || '<li>還沒有留言。</li>'}</ul><form class="row ed" data-cmt="${s.id}"><input data-keep="cmt-${s.id}" name="x" required maxlength="500" aria-label="留言" placeholder="寫點什麼"><button class="btn">留言</button></form></div>` : ''}
    </div></li>`; }).join('') || '<li>這天還沒有行程，按「加一站」開始。</li>'}</ol>`);
  flash.forEach(id => { const li = document.getElementById(id); if (li?.classList.contains('stop')) { flash.delete(id); anim(li, [{ backgroundColor: '#ffd9d1' }, { backgroundColor: '#ffd9d100' }], { duration: 1800, easing: 'ease-out' }); } });
  drawMap(ss); follow(true);
}
function setDay(i, scroll = true) {
  if (i < 0 || i >= DAYS.length) { anim($('#day'), [{ transform: 'none' }, { transform: `translateX(${i < 0 ? 18 : -18}px)` }, { transform: 'none' }], { duration: 260 }); return; }
  const dir = Math.sign(i - cur); cur = i; act = -1; draw(); drive?.(i);
  if (dir) [...$('#day').querySelectorAll('h2,.under,.stop')].slice(0, 8).forEach((x, k) => anim(x, [{ opacity: 0, transform: `translateX(${dir * 44}px)` }, { opacity: 1, transform: 'none' }], { delay: k * 35 }));
  if (scroll || $('#plan').getBoundingClientRect().top < 0) $('#plan').scrollIntoView();
}
// As the page scrolls: mark the stop being read, fill the line behind it, and drive the car there.
function follow(force) {
  const lis = [...document.querySelectorAll('#day .stop')], y = innerHeight * .45; let i = 0;
  lis.forEach((li, k) => { if (li.getBoundingClientRect().top < y) i = k; });
  if (!lis.length || (i === act && !force)) return; act = i;
  lis.forEach((li, k) => { li.classList.toggle('on', k === i); li.classList.toggle('past', k < i); });
  document.querySelectorAll('#map .pin').forEach(p => p.classList.toggle('on', +p.dataset.i === i));
  car?.go(car.at(i));
}
function drawMap(ss) {
  if (!window.L) return;
  if (!map) {
    map = L.map('map', { scrollWheelZoom: false, dragging: !matchMedia('(pointer: coarse)').matches });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
    layer = L.layerGroup().addTo(map);
  }
  const key = JSON.stringify([cur, ss.map(s => [s.id, s.n, s.ll])]); if (key === mapKey) return;
  const sameDay = lastFit === cur && car?.t; mapKey = key; layer.clearLayers(); car = null;
  const prev = cur ? stopsOf(cur - 1).filter(s => s.ll).at(-1) : null, pts = ss.map((s, i) => ({ ...s, i })).filter(s => s.ll);
  L.polyline([...(prev ? [prev.ll] : []), ...pts.map(s => s.ll)], { color: '#1f6a96', weight: 3, dashArray: '2 8' }).addTo(layer);
  pts.forEach(s => L.marker(s.ll, { title: s.n, icon: L.divIcon({ className: '', html: `<div class="pin" data-i="${s.i}">${s.i + 1}</div>`, iconSize: [30, 30] }) }).on('click', () => $('#' + s.id)?.scrollIntoView({ block: 'center' })).addTo(layer));
  if (pts.length) {
    const c = mapCar(L, layer, pts.map(s => s.ll), sameDay, ll => { if (map.options.dragging && !calm) map.panInside(ll, { padding: [70, 70] }); });
    // a stop without a map position keeps the car at the one before it
    car = { get t() { return c.t; }, at: i => Math.max(0, pts.findLastIndex(p => p.i <= i)), go: x => c.go(x) };
  }
  if (lastFit !== cur && pts.length) { map.fitBounds(pts.map(s => s.ll), { padding: [36, 36], maxZoom: 14 }); lastFit = cur; }
}
function drawLists() {
  const cs = list('check'), gs = [...new Set([...GROUPS, ...cs.map(c => c.g)])], el = $('#groups');
  const mine = g => cs.filter(c => c.g === g), done = g => mine(g).filter(c => c.done).length, all = g => mine(g).length > 0 && done(g) === mine(g).length;
  const changed = keep(el, gs.map(g => `<div class="grp"><h3><span>${esc(g)}</span><small>${done(g)}/${mine(g).length}</small></h3>${all(g) ? '<i class="stamp" aria-label="全部完成">完</i>' : ''}<ul>${mine(g).map(c => `<li class="ck ${c.done ? 'done' : ''}"><label><input type="checkbox" data-ck="${c.id}" ${c.done ? 'checked' : ''}><span>${esc(c.x)}</span></label><button class="x ed" data-del="${c.id}" aria-label="刪除${esc(c.x)}">刪除</button></li>`).join('')}</ul>
   <form class="row ed" data-newck="${esc(g)}"><input name="x" data-keep="ck-${esc(g)}" required maxlength="120" aria-label="加到${esc(g)}" placeholder="加一項"><button class="btn">加入</button></form></div>`).join(''));
  const left = cs.filter(c => !c.done).length; $('#left').textContent = left || ''; 
  if (!changed) return;
  [...el.children].forEach((box, k) => {
    const g = gs[k], p = mine(g).length ? done(g) / mine(g).length : 0, was = full.get(g), h = box.firstElementChild;
    h.style.setProperty('--p', p);
    if (was !== undefined && was !== p) {
      if (!calm) h.animate([{ '--p': was }, { '--p': p }], { duration: 500, easing: 'ease-out' });
      if (p === 1) anim(box.querySelector('.stamp'), [{ opacity: 0, transform: 'rotate(-30deg) scale(2.6)' }, { opacity: 1, transform: 'rotate(-12deg) scale(.92)', offset: .7 }, { transform: 'rotate(-12deg) scale(1)' }], { duration: 460, easing: 'ease-in' });
    }
    full.set(g, p);
  });
  ticked.forEach(id => anim(el.querySelector(`[data-ck="${id}"]`), [{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 300 })); ticked.clear();
}
export function settle(exps, members) {
  const out = [];
  for (const c of ['JPY', 'TWD']) {
    const es = exps.filter(e => e.cur === c); if (!es.length || !members.length) continue;
    const bal = Object.fromEntries(members.map(m => [m.id, 0]));
    es.forEach(e => { const share = e.amt / members.length; members.forEach(m => bal[m.id] -= share); bal[e.who] = (bal[e.who] ?? 0) + e.amt; });
    const neg = Object.entries(bal).filter(b => b[1] < -.5).sort((a, b) => a[1] - b[1]), pos = Object.entries(bal).filter(b => b[1] > .5).sort((a, b) => b[1] - a[1]);
    while (neg.length && pos.length) {
      const v = Math.min(-neg[0][1], pos[0][1]); out.push({ from: neg[0][0], to: pos[0][0], v, c });
      neg[0][1] += v; pos[0][1] -= v; if (neg[0][1] > -.5) neg.shift(); if (pos[0][1] < .5) pos.shift();
    }
  }
  return out;
}
function drawMoney() {
  const ms = list('member'), es = list('exp').reverse(), nm = id => D[id]?.n || '已移除的人', sel = $('#exp [name=who]'), v = sel.value;
  sel.innerHTML = ms.map(m => `<option value="${m.id}">${esc(m.n)}</option>`).join(''); if (ms.some(m => m.id === v)) sel.value = v;
  $('#members').innerHTML = `平均分給：${ms.map(m => esc(m.n)).join('、')} <button class="link ed" data-members>改名單</button>`;
  const r = settle(es, ms);
  $('#settle').innerHTML = !es.length ? '還沒有花費。加第一筆後，這裡會算出誰要給誰多少。' : r.length ? r.map(x => `${esc(nm(x.from))} 給 ${esc(nm(x.to))} ${money(x.v, x.c)}`).join('<br>') : '兩邊已經打平。';
  $('#exps').innerHTML = es.map(e => `<li><span>${esc(e.x)}<small>${esc(nm(e.who))} 先付</small></span><b>${money(e.amt, e.cur)}</b><button class="x ed" data-del="${e.id}" aria-label="刪除${esc(e.x)}">刪除</button></li>`).join('');
}

/* ---------- editing ---------- */
const TXT = { connecting: '連線中', live: '', saving: '儲存中', offline: '離線，恢復連線後會自動同步', error: '連不上資料庫，目前只能看', readonly: '目前只能看' };
let t0, held;
function say(m, ms, undo) { clearTimeout(t0); held = !!ms; const e = $('#status'); e.textContent = m; e.hidden = !m;
  if (undo) { const b = document.createElement('button'); b.textContent = '復原'; b.onclick = undo; e.append(b); }
  if (ms) t0 = setTimeout(() => { held = false; say(TXT[state]); }, ms); }
function status(s) { state = s; const ro = s === 'readonly' || s === 'error'; document.querySelectorAll('body').forEach(b => b.classList.toggle('ro', ro)); if (!held) say(TXT[s]); }
document.head.insertAdjacentHTML('beforeend', '<style>.ro .ed,.ro form.exp,.ro .log{display:none!important}.ro [data-ck]{pointer-events:none}</style>');

const dlg = $('#dlg');
function ask(title, body, foot = '') {
  return new Promise(res => {
    dlg.innerHTML = `<h2>${esc(title)}</h2><form method="dialog">${body}<div class="foot"><button class="btn" value="ok">儲存</button><button class="btn out" value="no" formnovalidate>取消</button>${foot}</div></form>`;
    dlg.returnValue = ''; dlg.showModal();
    dlg.onclose = () => res(['', 'no'].includes(dlg.returnValue) ? null : { act: dlg.returnValue, ...Object.fromEntries(new FormData(dlg.querySelector('form'))) });
  });
}
async function who() {
  if (myName.get()) return true;
  const r = await ask('你是誰？', '<label><span class="l">名字會顯示在留言和修改紀錄，只問一次</span><input name="n" required maxlength="20" autofocus></label>');
  if (!r?.n?.trim()) return false; myName.set(r.n.trim()); return true;
}
async function save(fn, msg = '已儲存', undo) {
  if (!await who()) return false;
  const p = fn(); let done = false;
  p.then(() => { done = true; say(msg, undo ? 7000 : 1800, undo); }, e => { done = true; console.error(e); say('沒有存成功，請重新整理再試一次', 5000); });
  setTimeout(() => done || say(TXT.offline, 4000), 5000);
  return true;
}
const field = (l, n, v, a = '') => `<label ${a.includes('half') ? `class="h${a.includes('tall') ? ' t' : ''}"` : ''}><span class="l">${l}</span><input name="${n}" value="${esc(v)}" ${a.replace(/half|tall/g, '')}></label>`;
// Delete right away, and offer to take it back.
function drop(id) { const before = D[id] && { ...D[id] }; return save(() => site.remove(id), '已刪除', () => { flash.add(id); save(() => site.restore(id, before), '已復原'); }); }
async function editStop(id) {
  const s = id ? D[id] : { t: 'stop', day: cur, k: 'see', o: (stopsOf(cur).at(-1)?.o ?? 0) + 10 };
  const others = stopsOf(s.day).filter(x => x.id !== id), before = id ? [...others].reverse().find(x => x.o < s.o)?.id ?? '' : others.at(-1)?.id ?? '';
  const r = await ask(id ? '編輯這一站' : '加一站',
    field('名稱', 'n', s.n, 'required maxlength="80"') + field('時間', 'tm', s.tm, 'half tall maxlength="40"') +
    `<label class="h"><span class="l">類型</span><select name="k">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}" ${k === s.k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
     <label class="h"><span class="l">哪一天</span><select name="day">${DAYS.map((d, i) => `<option value="${i}" ${i === s.day ? 'selected' : ''}>${d.d}</option>`).join('')}</select></label>
     <label><span class="l">排在哪站後面</span><select name="after"><option value="">當天第一站</option>${others.map(x => `<option value="${x.id}" ${x.id === before ? 'selected' : ''}>${esc(x.n)}</option>`).join('')}</select></label>
     <label><span class="l">說明</span><textarea name="p" maxlength="1200">${esc(s.p)}</textarea></label>` +
    field('要注意的事', 'f', s.f, 'maxlength="300"') + field('Google Maps 搜尋字（用日文店名最準）', 'q', s.q, 'maxlength="100"') +
    field('地圖標記座標，可不填（在 Google Maps 按右鍵複製）', 'll', s.ll?.join(', '), 'maxlength="50" placeholder="34.3378, 134.0508"'),
    id ? '<button class="link" value="del" formnovalidate>刪除這一站</button>' : '');
  if (!r) return;
  if (r.act === 'del') return drop(id);
  const day = +r.day, ll = (r.ll.match(/-?\d+(\.\d+)?/g) || []).map(Number);
  let o = s.o;
  if (day !== s.day) o = (stopsOf(day).at(-1)?.o ?? 0) + 10;
  else if (r.after !== before) { const a = others.findIndex(x => x.id === r.after), lo = a < 0 ? (others[0]?.o ?? 10) - 20 : others[a].o, hi = others[a + 1]?.o ?? lo + 20; o = (lo + hi) / 2; }
  const v = { ...s, n: r.n.trim(), tm: r.tm.trim(), k: r.k, day, o, p: r.p.trim(), f: r.f.trim(), q: r.q.trim(), ll: ll.length === 2 && Math.abs(ll[0]) <= 90 && Math.abs(ll[1]) <= 180 ? ll : null };
  const key = id || newId('s'); flash.add(key); save(() => site.put(key, v));
}
async function editMembers() {
  const ms = list('member'), r = await ask('分帳名單', `<label><span class="l">一行一個名字。改名請直接改那一行，順序不要動</span><textarea name="x" required>${esc(ms.map(m => m.n).join('\n'))}</textarea></label>`);
  if (!r) return; const ns = r.x.split('\n').map(x => x.trim().slice(0, 20)).filter(Boolean); if (!ns.length) return;
  save(() => Promise.all([...ns.map((n, i) => ms[i]?.n === n ? 0 : site.put(ms[i]?.id || newId('m'), { t: 'member', n, o: i })), ...ms.slice(ns.length).map(m => site.remove(m.id))]));
}
async function showLog() {
  const el = $('#log'); el.innerHTML = '<li>讀取中</li>';
  try {
    const h = await site.history(), name = x => x?.n || x?.title || x?.x || '', kind = { stop: '行程', check: '清單', exp: '花費', cmt: '留言', member: '分帳名單', day: '標題' };
    showLog.h = h;
    el.innerHTML = h.map((x, i) => { const v = x.now || x.before, a = !x.before ? '新增' : '修改'; return `<li><span>${esc(x.by || '有人')} ${a}了${kind[v?.t] || ''}「${esc(name(x.before) || name(v))}」<small>${x.at.toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</small></span><button class="link" data-back="${i}">${x.before ? '還原到這次修改前' : '取消新增'}</button></li>`; }).join('') || '<li>還沒有人改過。</li>';
  } catch { el.innerHTML = '<li>讀不到紀錄，請確認網路後再按一次。</li>'; }
}
document.addEventListener('click', async e => {
  const b = e.target.closest('button,[data-port]'); if (!b) return; const d = b.dataset;
  if (d.day !== undefined || d.port !== undefined) setDay(+(d.day ?? d.port));
  else if (d.talk) { open.has(d.talk) ? open.delete(d.talk) : open.add(d.talk); drawDay(); anim(document.getElementById(d.talk)?.querySelector('.talk'), [{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], { duration: 260 }); }
  else if (d.edit) editStop(d.edit);
  else if ('add' in d) editStop();
  else if ('title' in d) { const i = cur, r = await ask('改標題', field('當天標題', 'title', D['day' + i].title, 'required maxlength="60"')); if (r) save(() => site.put('day' + i, { title: r.title.trim() })); }
  else if (d.del) drop(d.del);
  else if ('members' in d) editMembers();
  else if (b.id === 'loadlog') showLog();
  else if (d.back) { const x = showLog.h[+d.back]; if (await save(() => site.restore(x.item, x.before), '已還原')) setTimeout(showLog, 900); }
});
document.addEventListener('keydown', e => { const p = e.target.closest?.('[data-port]'); if (p && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); p.dispatchEvent(new MouseEvent('click', { bubbles: true })); } });
document.addEventListener('change', async e => { const id = e.target.dataset.ck; if (!id) return; const box = e.target, on = box.checked; if (on) ticked.add(id); if (!await save(() => site.put(id, { done: on }))) box.checked = !on; });
document.addEventListener('submit', async e => {
  const f = e.target; if (f.method === 'dialog') return; e.preventDefault();
  const v = Object.fromEntries(new FormData(f)); if (!v.x?.trim()) return; v.x = v.x.trim();
  const o = Date.now(); let ok;
  const clear = () => { f.reset(); f.querySelectorAll('input').forEach(i => i.value = ''); };
  if (!await who()) return;
  if (f.dataset.cmt) { clear(); save(() => site.put(newId('t'), { t: 'cmt', stop: f.dataset.cmt, x: v.x, by: myName.get(), o }), '已留言'); }
  else if (f.dataset.newck) { clear(); save(() => site.put(newId('c'), { t: 'check', g: f.dataset.newck, x: v.x, done: false, o })); }
  else if (f.id === 'exp') { const w = v.who, c = v.cur; clear(); f.cur.value = c; f.who.value = w; save(() => site.put(newId('e'), { t: 'exp', x: v.x, amt: +v.amt, cur: c, who: w, o })); }
});
// Shape each type must have; anything else in the database is ignored.
const str = (...a) => a.every(x => x === undefined || typeof x === 'string'), n = x => typeof x === 'number';
const SHAPE = {
  stop: v => Number.isInteger(v.day) && v.day >= 0 && v.day < DAYS.length && n(v.o) && typeof v.n === 'string' && Object.hasOwn(KINDS, v.k) && str(v.tm, v.p, v.f, v.q)
    && (v.ll == null || (Array.isArray(v.ll) && v.ll.length === 2 && Math.abs(v.ll[0]) <= 90 && Math.abs(v.ll[1]) <= 180)),
  day: v => typeof v.title === 'string',
  check: v => str(v.g, v.x) && !!v.g && n(v.o),
  exp: v => typeof v.x === 'string' && n(v.amt) && v.amt > 0 && v.amt < 1e9 && ['JPY', 'TWD'].includes(v.cur) && typeof v.who === 'string' && n(v.o),
  member: v => typeof v.n === 'string' && n(v.o),
  cmt: v => str(v.x, v.by, v.stop) && n(v.o)
};
const site = openSite({ id: SITE_ID, seed: SEED, valid: v => Object.hasOwn(SHAPE, v.t) && SHAPE[v.t](v), onStatus: status, onChange: d => {
  // once connected, briefly highlight stops that someone just changed
  if (state === 'live') for (const k in d) if (d[k].t === 'stop' && JSON.stringify(d[k]) !== JSON.stringify(D[k])) flash.add(k);
  D = d; draw();
} });

/* ---------- motion ---------- */
{
  const day = 864e5, gap = Math.round((Date.parse(DAYS[0].date) - Date.parse(now)) / day), c = $('#count');
  c.innerHTML = gap > 0 ? `<b>${gap}</b> 天後出發` : gap > -DAYS.length ? `今天是第 <b>${1 - gap}</b> 天` : '旅程結束';
  drive = coverCar();
  if (gap <= 0 && gap > -DAYS.length) drive(cur);
  document.querySelectorAll('.port').forEach(p => p.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') drive(+p.dataset.port); }));
  swipe($('#day'), s => setDay(cur + s, false));
  let wait; const secs = ['plan', 'lists', 'money'].map(i => document.getElementById(i)), dock = [...document.querySelectorAll('.dock a')];
  const onScroll = () => { wait = 0; follow(); let k = -1; secs.forEach((s, i) => { if (s.getBoundingClientRect().top < innerHeight * .4) k = i; }); dock.forEach((a, i) => i === k ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')); };
  addEventListener('scroll', () => { wait ||= requestAnimationFrame(onScroll); }, { passive: true }); addEventListener('resize', onScroll); onScroll();
}
