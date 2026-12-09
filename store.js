/* BELAL AUTOMATION LAB v1 - EBAA VIRTUAL HQ
   store.js - data layer on IndexedDB.
   Persistence is browser-local (IndexedDB). There is no server in this build.
   Export / import JSON provides backup, restore and transfer between devices. */

export const DB_NAME = 'ebaa_hq';
export const DB_VERSION = 1;
export const STORES = [
  'agents', 'projects', 'tasks', 'deliverables', 'activity', 'knowledge',
  'workflows', 'runs', 'notifications', 'content', 'channels', 'chat',
  'integrations', 'models', 'audit', 'approvals', 'settings', 'backups'
];

let _dbPromise = null;

export function openDb() {
  if (_dbPromise) return _dbPromise;
  _dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB غير متاح في هذا المتصفح. الحفظ الدائم غير ممكن.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const name of STORES) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('فشل فتح قاعدة البيانات'));
    req.onblocked = () => reject(new Error('قاعدة البيانات مفتوحة في تبويب آخر'));
  });
  return _dbPromise;
}

export function uid(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function nowIso() { return new Date().toISOString(); }

function reqToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(store, mode) {
  const db = await openDb();
  return db.transaction(store, mode).objectStore(store);
}

export async function all(store) {
  const os = await tx(store, 'readonly');
  return (await reqToPromise(os.getAll())) || [];
}

export async function get(store, id) {
  const os = await tx(store, 'readonly');
  return (await reqToPromise(os.get(id))) || null;
}

export async function put(store, obj) {
  const rec = { ...obj };
  if (!rec.id) rec.id = uid(store.slice(0, 3));
  if (!rec.createdAt) rec.createdAt = nowIso();
  rec.updatedAt = nowIso();
  const os = await tx(store, 'readwrite');
  await reqToPromise(os.put(rec));
  return rec;
}

export async function bulkPut(store, arr) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, 'readwrite');
    const os = t.objectStore(store);
    for (const obj of arr) os.put(obj);
    t.oncomplete = () => resolve(arr.length);
    t.onerror = () => reject(t.error);
  });
}

export async function del(store, id) {
  const os = await tx(store, 'readwrite');
  await reqToPromise(os.delete(id));
  return true;
}

export async function clear(store) {
  const os = await tx(store, 'readwrite');
  await reqToPromise(os.clear());
}

export async function kvGet(key, fallback = null) {
  const rec = await get('settings', 'kv');
  const map = (rec && rec.map) || {};
  return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : fallback;
}

export async function kvSet(key, value) {
  const rec = (await get('settings', 'kv')) || { id: 'kv', map: {} };
  rec.map = rec.map || {};
  rec.map[key] = value;
  await put('settings', rec);
  return value;
}

export const bus = new EventTarget();
export function emit(name, detail) { bus.dispatchEvent(new CustomEvent(name, { detail })); }

/* Activity log: every entry is a real recorded event with source and time. */
export async function logEvent(type, message, extra = {}) {
  const evt = await put('activity', {
    id: uid('evt'), ts: nowIso(), type, message,
    entity: extra.entity || null, entityId: extra.entityId || null,
    actor: extra.actor || 'owner', meta: extra.meta || null
  });
  emit('activity', evt);
  return evt;
}

export async function audit(action, detail = {}) {
  return put('audit', { id: uid('aud'), ts: nowIso(), action, detail, actor: detail.actor || 'owner' });
}

/* ---------- backup / restore ---------- */

export async function exportAll() {
  const data = {};
  for (const s of STORES) {
    if (s === 'backups') continue;
    data[s] = await all(s);
  }
  return {
    app: 'BELAL AUTOMATION LAB v1', schema: DB_VERSION,
    exportedAt: nowIso(), data
  };
}

export async function importAll(payload, mode = 'merge') {
  if (!payload || payload.app !== 'BELAL AUTOMATION LAB v1' || !payload.data) {
    throw new Error('ملف النسخة الاحتياطية غير صالح (توقيع المنصة غير موجود).');
  }
  let written = 0;
  for (const s of STORES) {
    if (s === 'backups') continue;
    const rows = payload.data[s];
    if (!Array.isArray(rows)) continue;
    if (mode === 'replace') await clear(s);
    for (const row of rows) {
      if (mode === 'merge') {
        const existing = await get(s, row.id);
        if (existing && (existing.updatedAt || '') > (row.updatedAt || '')) continue;
      }
      await put(s, row);
      written++;
    }
  }
  await logEvent('data.import', `تم استيراد نسخة احتياطية (${written} سجل، الوضع: ${mode})`);
  return written;
}

export async function snapshot(label = 'auto') {
  const payload = await exportAll();
  const rec = await put('backups', { id: uid('bak'), label, ts: nowIso(), size: JSON.stringify(payload).length, payload });
  const list = (await all('backups')).sort((a, b) => (a.ts < b.ts ? 1 : -1));
  for (const old of list.slice(3)) await del('backups', old.id);
  return rec;
}

export async function listBackups() {
  const list = await all('backups');
  return list.sort((a, b) => (a.ts < b.ts ? 1 : -1)).map(({ payload, ...rest }) => rest);
}

export async function restoreBackup(id) {
  const rec = await get('backups', id);
  if (!rec) throw new Error('النسخة غير موجودة');
  return importAll(rec.payload, 'replace');
}

export function download(filename, text) {
  const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 500);
}
