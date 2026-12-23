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

export function openSite({ id, seed, onChange, onStatus, editable = true }) {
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
      F.onSnapshot(F.collection(db, 'sites', id, 'items'), { includeMetadataChanges: true }, s => {
        s.docChanges().forEach(c => { try { remote[c.doc.id] = JSON.parse(c.doc.data().v); } catch {} });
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
      return s.docs.map(d => { const x = d.data(); return { item: x.item, before: JSON.parse(x.v), by: x.by, at: x.at?.toDate?.() ?? new Date(), now: remote[x.item] ?? seed[x.item] }; });
    }
  };
}
