import { openSite, myName, newId } from '../lib/sync.js';
import { SITE_ID, DAYS, KINDS, GROUPS, SEED, CATS } from './data.js?v=7';
import { calm, anim, tween, coverCar, mapCar, swipe } from './fx.js?v=5';
import { islands, columns, glyph } from './money.js?v=5';
import { scene } from './art.js?v=5';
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
const from = /^#day([0-4])$/.exec(location.hash); // coming back from detail.html
let cur = from ? +from[1] : Math.max(0, DAYS.findIndex(d => d.date === now));

/* ---------- drawing ---------- */
function draw() {
  const tabs = $('#tabs');
  if (!tabs.children.length) tabs.innerHTML = DAYS.map((d, i) => `<button role="tab" data-day="${i}">${d.d}<small>${d.date === now ? '今天' : d.w}</small></button>`).join('') + '<i class="ink"></i>';
  tabs.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-selected', i === cur));
  tabs.style.setProperty('--i', cur);
  const art = $('#art'); if (art.dataset.i !== String(cur)) { art.dataset.i = cur; art.innerHTML = scene(cur); }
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
// A flight named like "JX300 台中到高松" with a time like "08:50 到 12:20" is shown as a boarding pass.
function pass(s) {
  const a = s.k === 'fly' && /^(\S+)\s+(.+?)到(.+)$/.exec(s.n), b = a && /(\d{1,2}:\d{2})\D+(\d{1,2}:\d{2})/.exec(s.tm || '');
  return b ? `<div class="pass"><div><b>${b[1]}</b>${esc(a[2])}</div><svg viewBox="0 0 120 40" aria-hidden="true"><path d="M4 30Q60-6 116 30" fill="none" stroke-dasharray="2 7"/><g transform="translate(60 12)"><path d="M-15 1q0-3 4-3h22q7 0 8 3-2 2-7 2h-22q-5 0-5-2zM-13-1l-5-8h5l7 8zM-2 2l-7 9h5L8 2z"/></g></svg><div><b>${b[2]}</b>${esc(a[3])}</div><span>${esc(a[1])}</span></div>` : '';
}
function drawDay() {
  const ss = stopsOf(cur), el = $('#day'), cm = list('cmt');
  const way = ss.filter(s => s.k !== 'fly').map(s => s.q || s.n);
  const dir = way.length > 1 ? `https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=${encodeURIComponent(way[0])}&destination=${encodeURIComponent(way.at(-1))}&waypoints=${way.slice(1, -1).slice(0, 9).map(encodeURIComponent).join('%7C')}` : '';
  keep(el, `<h2>${esc(D['day' + cur]?.title)}</h2>
   <div class="under">${dir ? `<a class="link" href="${dir}" target="_blank" rel="noopener">用 Google Maps 開整天路線</a>` : ''}<a class="link" href="detail.html#day${cur}">這天的詳細說明</a><button class="link ed" data-title>改標題</button><button class="link ed" data-add>加一站</button></div>
   <ol>${ss.map((s, i) => {
    const c = cm.filter(x => x.stop === s.id);
    return `<li class="stop k-${esc(s.k)}" id="${s.id}"><span class="num">${i + 1}</span><div><div class="when">${esc(s.tm)}${s.tm ? '，' : ''}${KINDS[s.k] || ''}</div><h3>${esc(s.n)}</h3>${pass(s)}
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
  if (dir) anim($('#art').firstElementChild, [{ transform: `translateX(${dir * 12}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 520 });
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
/* ---------- expenses ---------- */
let show = 'TWD', pick = null, pickDay = null, moneyKey, shown = 0, stopTotal = () => {};
try { if (localStorage.getItem('show-cur') === 'JPY') show = 'JPY'; } catch {}
const PDAYS = [{ d: '行前' }, ...DAYS];
const rate = () => D.rate?.v || 0.208;
const conv = e => e.cur === show ? e.amt : show === 'TWD' ? e.amt * rate() : e.amt / rate();
const fmt = (v, short) => short ? (v >= 1e5 ? (v / 1e4).toFixed(1) + '萬' : num(v)) : money(v, show);
const sum = a => a.reduce((t, e) => t + conv(e), 0);
function drawMoney(force) {
  const es = list('exp'), key = JSON.stringify([es, rate(), show, pick, pickDay]); if (key === moneyKey && !force) return; moneyKey = key;
  if (pick && !es.some(e => e.k === pick)) pick = null;
  const inDay = e => pickDay === null || e.day === pickDay - 1, inCat = e => !pick || e.k === pick, total = sum(es), big = [...es].sort((a, b) => conv(b) - conv(a))[0];
  stopTotal(); const a = shown; stopTotal = tween(700, t => { shown = a + (total - a) * t; $('#total').textContent = fmt(shown); });
  $('#facts').innerHTML = es.length ? `平均一天 ${fmt(total / DAYS.length)}<br>最大一筆是${esc(big.x)}，${fmt(conv(big))}` : '';
  document.querySelectorAll('[data-cur]').forEach(b => b.setAttribute('aria-pressed', b.dataset.cur === show));
  $('#rate').textContent = `以 1 日圓 = NT$${rate()} 換算，改匯率`;
  const left = es.filter(inDay);
  $('#calm').hidden = left.length > 0;
  islands($('#isles'), Object.entries(CATS).map(([k, name]) => ({ k, name, v: sum(left.filter(e => e.k === k)) })).filter(d => d.v > 0), { sel: pick, fmt, onPick: k => { pick = pick === k ? null : k; drawMoney(); } });
  columns($('#bars'), PDAYS.map((d, i) => ({ name: d.d, v: sum(es.filter(e => inCat(e) && e.day === i - 1)) })), { sel: pickDay, fmt, onPick: i => { pickDay = pickDay === i ? null : i; drawMoney(); } });
  const rows = es.filter(e => inDay(e) && inCat(e)), what = [pickDay !== null && PDAYS[pickDay].d, pick && CATS[pick]].filter(Boolean).join('的');
  $('#exhead').innerHTML = `<h3>${what || '全部'}明細</h3><b>${fmt(sum(rows))}</b>${what ? '<button class="link" data-all>看全部</button>' : ''}`;
  $('#exps').innerHTML = PDAYS.map((d, i) => { const r = rows.filter(e => e.day === i - 1); return r.length ? `<li class="dh">${d.d}</li>` + r.map(e => `<li id="${e.id}">${glyph(e.k)}<span>${esc(e.x)}<small>${CATS[e.k]}${e.cur !== show ? `，原價 ${money(e.amt, e.cur)}` : ''}</small></span><b>${fmt(conv(e))}</b><button class="x ed" data-exp="${e.id}" aria-label="編輯${esc(e.x)}">編輯</button></li>`).join('') : ''; }).join('') || '<li class="none">這裡還沒有花費。</li>';
  flash.forEach(id => { const li = document.getElementById(id); if (li && D[id]?.t === 'exp') { flash.delete(id); anim(li, [{ backgroundColor: '#ffd9d1' }, { backgroundColor: '#ffd9d100' }], { duration: 1800, easing: 'ease-out' }); } });
}
const catPick = k => `<fieldset class="cats w"><legend class="l">類別</legend>${Object.entries(CATS).map(([c, name]) => `<label><input type="radio" name="k" value="${c}" ${c === k ? 'checked' : ''}><span>${glyph(c)}${name}</span></label>`).join('')}</fieldset>`;
const dayOpts = day => PDAYS.map((d, i) => `<option value="${i - 1}" ${i - 1 === day ? 'selected' : ''}>${d.d}</option>`).join('');
async function editExp(id) {
  const e = D[id], r = await ask('編輯花費', field('花在哪裡', 'x', e.x, 'required maxlength="80"') + field('金額', 'amt', e.amt, 'half required type="number" min="1" max="99999999" step="1" inputmode="numeric"') +
    `<label class="h"><span class="l">幣別</span><select name="cur"><option value="JPY" ${e.cur === 'JPY' ? 'selected' : ''}>日圓</option><option value="TWD" ${e.cur === 'TWD' ? 'selected' : ''}>台幣</option></select></label>${catPick(e.k)}<label><span class="l">哪一天</span><select name="day">${dayOpts(e.day)}</select></label>`,
    '<button class="link" value="del" formnovalidate>刪除這筆</button>');
  if (!r) return; if (r.act === 'del') return drop(id);
  flash.add(id); save(() => site.put(id, { x: r.x.trim(), amt: +r.amt, cur: r.cur, k: r.k, day: +r.day }));
}
async function editRate() {
  const r = await ask('改匯率', field('1 日圓等於多少台幣', 'v', rate(), 'required type="number" min="0.05" max="1" step="any" inputmode="decimal"') + '<p class="note">預設是台灣銀行 2026/12/22 的現金賣出匯率。所有人看到的換算都會跟著改。</p>');
  if (r) save(() => site.put('rate', { t: 'rate', v: +r.v }));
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
async function showLog() {
  const el = $('#log'); el.innerHTML = '<li>讀取中</li>';
  try {
    const h = await site.history(), name = x => x?.n || x?.title || x?.x || '', kind = { stop: '行程', check: '清單', exp: '花費', cmt: '留言', rate: '匯率', member: '名單', day: '標題' };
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
  else if (d.exp) editExp(d.exp);
  else if (d.cur) { show = d.cur; try { localStorage.setItem('show-cur', show); } catch {} drawMoney(); }
  else if ('all' in d) { pick = pickDay = null; drawMoney(); }
  else if (b.id === 'rate') editRate();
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
  else if (f.id === 'exp') { const id = newId('e'); f.x.value = f.amt.value = ''; pick = pickDay = null; flash.add(id); save(() => site.put(id, { t: 'exp', x: v.x, amt: +v.amt, cur: v.cur, k: v.k, day: +v.day, o }), '已記下'); }
});
// Shape each type must have; anything else in the database is ignored.
const str = (...a) => a.every(x => x === undefined || typeof x === 'string'), n = x => typeof x === 'number';
const SHAPE = {
  stop: v => Number.isInteger(v.day) && v.day >= 0 && v.day < DAYS.length && n(v.o) && typeof v.n === 'string' && Object.hasOwn(KINDS, v.k) && str(v.tm, v.p, v.f, v.q)
    && (v.ll == null || (Array.isArray(v.ll) && v.ll.length === 2 && Math.abs(v.ll[0]) <= 90 && Math.abs(v.ll[1]) <= 180)),
  day: v => typeof v.title === 'string',
  check: v => str(v.g, v.x) && !!v.g && n(v.o),
  exp: v => typeof v.x === 'string' && n(v.amt) && v.amt > 0 && v.amt < 1e9 && ['JPY', 'TWD'].includes(v.cur) && Object.hasOwn(CATS, v.k) && Number.isInteger(v.day) && v.day >= -1 && v.day < DAYS.length && n(v.o),
  rate: v => n(v.v) && v.v >= .05 && v.v <= 1,
  cmt: v => str(v.x, v.by, v.stop) && n(v.o)
};
$('#excat').innerHTML = catPick('food'); $('#exp [name=day]').innerHTML = dayOpts(DAYS.findIndex(d => d.date === now));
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
  swipe($('#plan'), $('#day'), s => setDay(cur + s, false));
  let wait; const secs = ['plan', 'lists', 'money'].map(i => document.getElementById(i)), dock = [...document.querySelectorAll('.dock a')];
  const onScroll = () => { wait = 0; follow(); let k = -1; secs.forEach((s, i) => { if (s.getBoundingClientRect().top < innerHeight * .4) k = i; }); dock.forEach((a, i) => i === k ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')); };
  addEventListener('scroll', () => { wait ||= requestAnimationFrame(onScroll); }, { passive: true }); addEventListener('resize', onScroll); onScroll();
  let w = innerWidth; addEventListener('resize', () => { if (innerWidth !== w) { w = innerWidth; drawMoney(true); } });
}
if (from) $('#plan').scrollIntoView({ behavior: 'instant' });
