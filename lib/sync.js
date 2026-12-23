// Shared-editing layer for every site in this repo.
// Data = seed (shipped with the page) overlaid by Firestore documents of the same id.
// Nothing is ever hard-deleted: removing sets {del:true}, and each edit logs the previous version.
import { firebaseConfig } from './firebase-config.js';
const V = '12.0.0', CDN = `https://www.gstatic.com/firebasejs/${V}/`;

export const myName = {
  get() { try { return localStorage.getItem('site-name') || ''; } catch { return this._n || ''; } },
  set(n) { this._n = n; try { localStorage.setItem('site-name', n); } catch {} }
};
export const newId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// Anyone can write to the database, so never trust its shape: keep plain objects holding
// short strings, finite numbers, booleans, null or small number arrays. Drop everything else.
export function safeItem(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v) || typeof v.t !== 'string') return null;
  const out = {};
  for (const [k, x] of Object.entries(v).slice(0, 30)) {
    if (!/^[a-zA-Z][a-zA-Z0-9]{0,19}$/.test(k)) continue;
    if (typeof x === 'string') out[k] = x.slice(0, 2000);
    else if (typeof x === 'boolean' || x === null || (typeof x === 'number' && Number.isFinite(x))) out[k] = x;
    else if (Array.isArray(x) && x.length <= 4 && x.every(n => typeof n === 'number' && Number.isFinite(n))) out[k] = x;
  }
  return out;
}

export function openSite({ id, seed, onChange, onStatus, editable = true, valid = () => true }) {
  const remote = {};
  let F = null, db = null, ready = null, wait = 0;
  const all = () => {
    const m = { ...seed, ...remote }, out = {};
    for (const k in m) if (m[k] && !m[k].del) out[k] = m[k];
    return out;
  };
  const emit = () => onChange(all());
  emit();
  if (!editable || !firebaseConfig) onStatus('readonly');
  else {
    onStatus('connecting');
    ready = (async () => {
      const [A, f] = await Promise.all([import(CDN + 'firebase-app.js'), import(CDN + 'firebase-firestore.js')]);
      F = f;
      const app = A.initializeApp(firebaseConfig);
      try { db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) }); }
      catch { db = F.getFirestore(app); }
      F.onSnapshot(F.query(F.collection(db, 'sites', id, 'items'), F.limit(1500)), { includeMetadataChanges: true }, s => {
        s.docChanges().forEach(c => {
          try {
            const k = c.doc.id, v = safeItem(JSON.parse(c.doc.data().v));
            // an item that ships with the page can be edited but not turned into another type
            if (v && (!Object.hasOwn(seed, k) || seed[k].t === v.t) && (v.del || valid(v))) remote[k] = v;
          } catch {}
        });
        // The first snapshot always comes from cache; only call it offline if that lasts.
        clearTimeout(wait);
        if (s.metadata.fromCache) { onStatus('connecting'); wait = setTimeout(() => onStatus('offline'), navigator.onLine ? 6000 : 0); }
        else onStatus(s.metadata.hasPendingWrites ? 'saving' : 'live');
        emit();
      }, () => onStatus('error'));
    })().catch(() => { onStatus('error'); throw new Error('no-db'); });
    ready.catch(() => {});
  }
  // Resolves when the server has the change; the screen updates immediately.
  async function write(key, value) {
    if (!ready) throw new Error('readonly');
    await ready;
    const before = remote[key] ?? seed[key] ?? null, by = myName.get().slice(0, 30), at = F.serverTimestamp();
    const b = F.writeBatch(db);
    b.set(F.doc(db, 'sites', id, 'items', key), { v: JSON.stringify(value), by, at });
    b.set(F.doc(F.collection(db, 'sites', id, 'log')), { item: key, v: JSON.stringify(before), by, at });
    return b.commit();
  }
  return {
    all,
    put: (key, patch) => write(key, { ...(remote[key] ?? seed[key] ?? {}), ...patch }),
    remove: key => write(key, { ...(remote[key] ?? seed[key] ?? {}), del: true }),
    restore: (key, before) => write(key, before ?? { ...(remote[key] ?? {}), del: true }),
    async history(n = 40) {
      await ready;
      const s = await F.getDocs(F.query(F.collection(db, 'sites', id, 'log'), F.orderBy('at', 'desc'), F.limit(n)));
      return s.docs.map(d => { const x = d.data(); let b = null; try { b = safeItem(JSON.parse(x.v)); } catch {} return { item: String(x.item), before: b, by: String(x.by).slice(0, 30), at: x.at?.toDate?.() ?? new Date(), now: remote[x.item] ?? seed[x.item] }; });
    }
  };
}
