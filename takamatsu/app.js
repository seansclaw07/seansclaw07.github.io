import { openSite, myName, newId } from '../lib/sync.js';
import { SITE_ID, DAYS, KINDS, GROUPS, SEED } from './data.js';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const list = t => Object.entries(D).filter(([, v]) => v.t === t).map(([id, v]) => ({ id, ...v })).sort((a, b) => (a.o ?? 0) - (b.o ?? 0));
const stopsOf = d => list('stop').filter(s => s.day === d);
const num = n => Math.round(n).toLocaleString('en-US');
const money = (n, c) => (c === 'TWD' ? 'NT$' : '¥') + num(n);
const nav = s => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(s.q || s.n);

let D = {}, state = 'connecting', open = new Set(), map, layer, lastFit = -1;
const now = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
let cur = Math.max(0, DAYS.findIndex(d => d.date === now));

/* ---------- drawing ---------- */
function draw() {
  $('#tabs').innerHTML = DAYS.map((d, i) => `<button role="tab" data-day="${i}" aria-selected="${i === cur}">${d.d}<small>${d.w}</small></button>`).join('');
  drawDay(); drawLists(); drawMoney();
}
function keep(root, fn) { // re-render without losing what someone is typing
  const a = document.activeElement, key = a && root.contains(a) && a.dataset.keep, v = a?.value;
  const drafts = {}; root.querySelectorAll('[data-keep]').forEach(e => drafts[e.dataset.keep] = e.value);
  fn();
  root.querySelectorAll('[data-keep]').forEach(e => { if (drafts[e.dataset.keep]) e.value = drafts[e.dataset.keep]; });
  if (key) { const e = root.querySelector(`[data-keep="${CSS.escape(key)}"]`); if (e) { e.focus(); e.value = v; } }
}
function drawDay() {
  const ss = stopsOf(cur), el = $('#day'), cm = list('cmt');
  const way = ss.map(s => s.q || s.n);
  const dir = way.length > 1 ? `https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=${encodeURIComponent(way[0])}&destination=${encodeURIComponent(way.at(-1))}&waypoints=${way.slice(1, -1).slice(0, 9).map(encodeURIComponent).join('%7C')}` : '';
  keep(el, () => el.innerHTML = `<h2>${esc(D['day' + cur]?.title)}</h2>
   <div class="under">${dir ? `<a class="link" href="${dir}" target="_blank" rel="noopener">用 Google Maps 開整天路線</a>` : ''}<button class="link ed" data-title>改標題</button><button class="link ed" data-add>加一站</button></div>
   <ol>${ss.map((s, i) => {
    const c = cm.filter(x => x.stop === s.id);
    return `<li class="stop k-${esc(s.k)}" id="${s.id}"><span class="num">${i + 1}</span><div><div class="when">${esc(s.tm)}${s.tm ? '，' : ''}${KINDS[s.k] || ''}</div><h3>${esc(s.n)}</h3>
     <p>${esc(s.p)}</p>${s.f ? `<p class="warn">注意：${esc(s.f)}</p>` : ''}
     <div class="acts"><a class="link" href="${nav(s)}" target="_blank" rel="noopener">地圖</a><button class="link" data-talk="${s.id}" aria-expanded="${open.has(s.id)}">留言${c.length ? ` ${c.length}` : ''}</button><button class="link ed" data-edit="${s.id}">編輯</button></div>
     ${open.has(s.id) ? `<div class="talk"><ul>${c.map(x => `<li><b>${esc(x.by)}</b>${esc(x.x)} <button class="x ed" data-del="${x.id}">刪除</button></li>`).join('') || '<li>還沒有留言。</li>'}</ul><form class="row ed" data-cmt="${s.id}"><input data-keep="cmt-${s.id}" name="x" required maxlength="500" aria-label="留言" placeholder="寫點什麼"><button class="btn">留言</button></form></div>` : ''}
    </div></li>`; }).join('') || '<li>這天還沒有行程，按「加一站」開始。</li>'}</ol>`);
  drawMap(ss);
}
function drawMap(ss) {
  if (!window.L) return;
  if (!map) {
    map = L.map('map', { scrollWheelZoom: false, dragging: !matchMedia('(pointer: coarse)').matches });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
    layer = L.layerGroup().addTo(map);
  }
  layer.clearLayers();
  const prev = cur ? stopsOf(cur - 1).filter(s => s.ll).at(-1) : null, pts = ss.map((s, i) => ({ ...s, i })).filter(s => s.ll);
  L.polyline([...(prev ? [prev.ll] : []), ...pts.map(s => s.ll)], { color: '#1f6a96', weight: 3, dashArray: '2 8' }).addTo(layer);
  pts.forEach(s => L.marker(s.ll, { title: s.n, icon: L.divIcon({ className: '', html: `<div class="pin">${s.i + 1}</div>`, iconSize: [30, 30] }) }).on('click', () => $('#' + s.id)?.scrollIntoView({ block: 'center' })).addTo(layer));
  if (lastFit !== cur && pts.length) { map.fitBounds(pts.map(s => s.ll), { padding: [36, 36], maxZoom: 14 }); lastFit = cur; }
}
function drawLists() {
  const cs = list('check'), gs = [...new Set([...GROUPS, ...cs.map(c => c.g)])], el = $('#groups');
  keep(el, () => el.innerHTML = gs.map(g => `<div><h3>${esc(g)}</h3><ul>${cs.filter(c => c.g === g).map(c => `<li class="ck ${c.done ? 'done' : ''}"><label><input type="checkbox" data-ck="${c.id}" ${c.done ? 'checked' : ''}><span>${esc(c.x)}</span></label><button class="x ed" data-del="${c.id}" aria-label="刪除${esc(c.x)}">刪除</button></li>`).join('')}</ul>
   <form class="row ed" data-newck="${esc(g)}"><input name="x" data-keep="ck-${esc(g)}" required maxlength="120" aria-label="加到${esc(g)}" placeholder="加一項"><button class="btn">加入</button></form></div>`).join(''));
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
function say(m, ms) { clearTimeout(t0); held = !!ms; const e = $('#status'); e.textContent = m; e.hidden = !m; if (ms) t0 = setTimeout(() => { held = false; say(TXT[state]); }, ms); }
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
async function save(fn, msg = '已儲存') {
  if (!await who()) return false;
  const p = fn(); let done = false;
  p.then(() => { done = true; say(msg, 1800); }, e => { done = true; console.error(e); say('沒有存成功，請重新整理再試一次', 5000); });
  setTimeout(() => done || say(TXT.offline, 4000), 5000);
  return true;
}
const field = (l, n, v, a = '') => `<label ${a.includes('half') ? `class="h${a.includes('tall') ? ' t' : ''}"` : ''}><span class="l">${l}</span><input name="${n}" value="${esc(v)}" ${a.replace(/half|tall/g, '')}></label>`;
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
  if (r.act === 'del') return save(() => site.remove(id), '已刪除，可以在修改紀錄還原');
  const day = +r.day, ll = (r.ll.match(/-?\d+(\.\d+)?/g) || []).map(Number);
  let o = s.o;
  if (day !== s.day) o = (stopsOf(day).at(-1)?.o ?? 0) + 10;
  else if (r.after !== before) { const a = others.findIndex(x => x.id === r.after), lo = a < 0 ? (others[0]?.o ?? 10) - 20 : others[a].o, hi = others[a + 1]?.o ?? lo + 20; o = (lo + hi) / 2; }
  const v = { ...s, n: r.n.trim(), tm: r.tm.trim(), k: r.k, day, o, p: r.p.trim(), f: r.f.trim(), q: r.q.trim(), ll: ll.length === 2 && Math.abs(ll[0]) <= 90 && Math.abs(ll[1]) <= 180 ? ll : null };
  save(() => site.put(id || newId('s'), v));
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
  if (d.day !== undefined || d.port !== undefined) { cur = +(d.day ?? d.port); draw(); $('#plan').scrollIntoView(); }
  else if (d.talk) { open.has(d.talk) ? open.delete(d.talk) : open.add(d.talk); drawDay(); }
  else if (d.edit) editStop(d.edit);
  else if ('add' in d) editStop();
  else if ('title' in d) { const i = cur, r = await ask('改標題', field('當天標題', 'title', D['day' + i].title, 'required maxlength="60"')); if (r) save(() => site.put('day' + i, { title: r.title.trim() })); }
  else if (d.del) save(() => site.remove(d.del), '已刪除，可以在修改紀錄還原');
  else if ('members' in d) editMembers();
  else if (b.id === 'loadlog') showLog();
  else if (d.back) { const x = showLog.h[+d.back]; if (await save(() => site.restore(x.item, x.before), '已還原')) setTimeout(showLog, 900); }
});
document.addEventListener('keydown', e => { const p = e.target.closest?.('[data-port]'); if (p && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); p.dispatchEvent(new MouseEvent('click', { bubbles: true })); } });
document.addEventListener('change', async e => { const id = e.target.dataset.ck; if (id && !await save(() => site.put(id, { done: e.target.checked }))) drawLists(); });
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
const site = openSite({ id: SITE_ID, seed: SEED, valid: v => Object.hasOwn(SHAPE, v.t) && SHAPE[v.t](v), onStatus: status, onChange: d => { D = d; draw(); } });
