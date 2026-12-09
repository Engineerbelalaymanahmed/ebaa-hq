/* BELAL AUTOMATION LAB v1 - EBAA VIRTUAL HQ
   sync.js - the bridge to Instinct through a Google Sheet (Apps Script Web App).

   Honesty rules this file enforces:
   - The app never shows "متصل" unless a real request came back with ok:true.
   - A failed call is shown as failed, with the server's own error text.
   - Tasks made while the bridge is unreachable go into a queue and are pushed later.
   - Every attempt is written to a visible log (last 40 entries). */

import * as S from './store.js';

const CFG_KEY = 'bridge';
const QUEUE_KEY = 'bridgeQueue';
const LOG_KEY = 'bridgeLog';
const PULL_KEY = 'bridgePulledAt';

export const state = {
  status: 'off',        // off | checking | online | offline | error | pending
  message: 'الجسر غير مُعد',
  lastOkAt: null,
  lastError: null,
  providers: [],
  busy: false
};

let cfgCache = null;
let pushTimer = null;

export async function init() {
  cfgCache = (await S.kvGet(CFG_KEY, null)) || { endpoint: '', token: '', auto: true };
  mountUi();
  await renderState();
  if (cfgCache.endpoint) ping().catch(() => {});
  S.bus.addEventListener('tasks', () => schedulePush());
}

export async function getConfig() {
  if (!cfgCache) cfgCache = (await S.kvGet(CFG_KEY, null)) || { endpoint: '', token: '', auto: true };
  return cfgCache;
}

export async function setConfig(cfg) {
  cfgCache = { ...(await getConfig()), ...cfg };
  await S.kvSet(CFG_KEY, cfgCache);
  await renderState();
}

/* ---------------- transport ---------------- */

function buildUrl(cfg, params) {
  const u = new URL(cfg.endpoint);
  Object.entries(params).forEach(([k, v]) => u.searchParams.set(k, v));
  u.searchParams.set('token', cfg.token || '');
  return u.toString();
}

async function call(params, timeoutMs = 20000) {
  const cfg = await getConfig();
  if (!cfg.endpoint) throw new Error('لم يتم إدخال رابط الجسر بعد');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let text;
  try {
    const res = await fetch(buildUrl(cfg, params), { method: 'GET', signal: ctrl.signal, redirect: 'follow' });
    text = await res.text();
    if (!res.ok) throw new Error('HTTP ' + res.status);
  } catch (err) {
    clearTimeout(timer);
    if (err.name === 'AbortError') throw new Error('انتهت مدة الانتظار');
    throw new Error('تعذر الوصول إلى الجسر: ' + (err.message || 'خطأ شبكة'));
  }
  clearTimeout(timer);
  let json;
  try {
    json = JSON.parse(text);
  } catch (err) {
    throw new Error('رد غير مفهوم من الجسر');
  }
  if (!json.ok) {
    const map = {
      unauthorized: 'التوكن غير صحيح',
      server_not_configured: 'الخادم غير مُعد (TOKEN أو SHEET_ID ناقص)',
      unknown_action: 'إجراء غير معروف على الجسر',
      all_providers_failed: 'كل مزوّدي الذكاء الاصطناعي فشلوا'
    };
    throw new Error(map[json.error] || json.error || 'خطأ من الجسر');
  }
  return json;
}

export async function ping() {
  state.status = 'checking';
  state.message = 'جارٍ التحقق…';
  await renderState();
  try {
    const json = await call({ action: 'ping' }, 12000);
    state.status = 'online';
    state.message = 'متصل بإنستنكت';
    state.lastOkAt = new Date().toISOString();
    state.lastError = null;
    state.providers = json.providers || [];
    await log('ok', 'اتصال ناجح');
  } catch (err) {
    state.status = 'offline';
    state.message = err.message;
    state.lastError = err.message;
    await log('error', err.message);
  }
  await renderState();
  return state;
}

/* ---------------- queue + log ---------------- */

export async function getQueue() { return (await S.kvGet(QUEUE_KEY, [])) || []; }
export async function getLog() { return (await S.kvGet(LOG_KEY, [])) || []; }

async function log(kind, text) {
  const entries = await getLog();
  entries.unshift({ ts: new Date().toISOString(), kind, text });
  await S.kvSet(LOG_KEY, entries.slice(0, 40));
  await renderState();
}

async function enqueue(ids) {
  const q = await getQueue();
  const set = new Set(q);
  ids.forEach((id) => set.add(id));
  await S.kvSet(QUEUE_KEY, [...set]);
}

async function dequeue(ids) {
  const q = await getQueue();
  const set = new Set(q);
  ids.forEach((id) => set.delete(id));
  await S.kvSet(QUEUE_KEY, [...set]);
}

/* ---------------- mapping between the app task and the sheet row ---------------- */

export function toRow(task) {
  return {
    id: task.id,
    title: task.title || '',
    department: task.dept || '',
    priority: task.priority || '',
    status: task.status || '',
    created_at: task.createdAt || '',
    updated_at: task.updatedAt || S.nowIso(),
    notes: task.notes || task.desc || '',
    result: task.result || '',
    link: task.link || '',
    source: task.source || 'app'
  };
}

function fromRow(row, local) {
  const patch = { id: row.id };
  if (row.status) patch.status = row.status;
  if (row.result) patch.result = row.result;
  if (row.notes && row.notes !== local.notes) patch.notes = row.notes;
  if (row.link) patch.link = row.link;
  return patch;
}

/* ---------------- push / pull ---------------- */

/* A Google web app takes its parameters in the query string, and the URL has a
   hard length limit: a long Arabic result pushed one big row past it and the
   server answered "no_rows". So the short fields go in one call and every long
   field travels in its own call. */
const LONG_FIELDS = ['notes', 'result', 'link'];
const SHORT_FIELDS = ['title', 'department', 'priority', 'status', 'created_at', 'updated_at', 'source'];
const MAX_ENCODED = 1400;

function encodedLength(payload) {
  return encodeURIComponent(JSON.stringify(payload)).length;
}

function planCalls(rows) {
  const full = JSON.stringify(rows);
  if (encodeURIComponent(full).length <= MAX_ENCODED) return [rows];
  const short = rows.map((row) => {
    const out = { id: row.id };
    SHORT_FIELDS.forEach((f) => { if (row[f]) out[f] = row[f]; });
    return out;
  });
  const calls = [short];
  rows.forEach((row) => {
    LONG_FIELDS.forEach((f) => {
      if (!row[f]) return;
      const part = { id: row.id };
      part[f] = row[f];
      calls.push([part]);
    });
  });
  return calls;
}

export async function pushTasks(ids) {
  const tasks = await S.all('tasks');
  const wanted = ids && ids.length ? tasks.filter((t) => ids.includes(t.id)) : tasks;
  if (!wanted.length) return { ok: true, pushed: 0 };
  const rows = wanted.map(toRow);
  const calls = planCalls(rows);
  for (const batch of calls) {
    await call({ action: 'upsert', rows: JSON.stringify(batch) }, 25000);
  }
  const json = { calls: calls.length };
  await log('ok', `تم إرسال ${rows.length} مهمة إلى الجسر في ${calls.length} نداء`);
  state.status = 'online';
  state.lastOkAt = new Date().toISOString();
  await renderState();
  return { ok: true, pushed: rows.length, calls: calls.length };
}

export async function pullTasks() {
  const since = (await S.kvGet(PULL_KEY, '')) || '';
  const json = await call({ action: 'tasks', since }, 20000);
  const rows = json.rows || [];
  let applied = 0;
  for (const row of rows) {
    if (!row.id) continue;
    const local = await S.get('tasks', row.id);
    if (!local) continue;
    const patch = fromRow(row, local);
    if (Object.keys(patch).length > 1) {
      await S.put('tasks', { ...local, ...patch });
      applied += 1;
    }
  }
  if (json.server_time) await S.kvSet(PULL_KEY, json.server_time);
  await log('ok', `تمت قراءة ${rows.length} صف، تحدّث ${applied} مهمة`);
  state.status = 'online';
  state.lastOkAt = new Date().toISOString();
  await renderState();
  S.emit('tasks');
  return { ok: true, rows: rows.length, applied };
}

export async function syncNow() {
  if (state.busy) return state;
  state.busy = true;
  state.status = 'checking';
  state.message = 'جارٍ المزامنة…';
  await renderState();
  try {
    const q = await getQueue();
    if (q.length) await pushTasks(q);
    await pullTasks();
    state.status = 'online';
    state.message = 'متصل بإنستنكت';
  } catch (err) {
    state.status = (await getQueue()).length ? 'pending' : 'offline';
    state.message = err.message;
    state.lastError = err.message;
    await log('error', err.message);
  } finally {
    state.busy = false;
    await renderState();
  }
  return state;
}

function schedulePush() {
  if (!cfgCache || !cfgCache.auto || !cfgCache.endpoint) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(async () => {
    try {
      await pushTasks();
    } catch (err) {
      const tasks = await S.all('tasks');
      await enqueue(tasks.map((t) => t.id));
      state.status = 'pending';
      state.message = 'في انتظار المزامنة: ' + err.message;
      await log('error', 'فشل الإرسال، المهام في الطابور: ' + err.message);
      await renderState();
    }
  }, 4000);
}

/* ---------------- UI ---------------- */

const STATUS_LABEL = {
  off: 'غير مُعد',
  checking: 'جارٍ التحقق',
  online: 'متصل',
  offline: 'غير متصل',
  error: 'خطأ',
  pending: 'في انتظار المزامنة'
};

function el(tag, attrs, children) {
  const node = document.createElement(tag);
  Object.entries(attrs || {}).forEach(([k, v]) => {
    if (k === 'text') node.textContent = v;
    else if (k === 'class') node.className = v;
    else node.setAttribute(k, v);
  });
  (children || []).forEach((c) => node.appendChild(c));
  return node;
}

function mountUi() {
  const foot = document.querySelector('.side-foot');
  if (!foot || document.getElementById('bridge-btn')) return;
  const btn = el('button', { class: 'btn ghost tiny-btn', id: 'bridge-btn', 'data-bridge': 'open', text: 'الجسر: —' });
  foot.insertBefore(btn, foot.firstChild);
}

export async function renderState() {
  const btn = document.getElementById('bridge-btn');
  const q = await getQueue();
  if (btn) btn.textContent = 'الجسر: ' + (STATUS_LABEL[state.status] || state.status) + (q.length ? ` · ${q.length} في الانتظار` : '');
  const box = document.getElementById('bridge-panel');
  if (box) await paintPanel(box);
}

export async function openPanel() {
  let root = document.getElementById('bridge-panel');
  if (root) { root.remove(); return; }
  root = el('div', { id: 'bridge-panel', class: 'card', style: 'position:fixed;inset:auto 12px 76px 12px;max-height:70vh;overflow:auto;z-index:60' });
  document.body.appendChild(root);
  await paintPanel(root);
}

async function paintPanel(root) {
  const cfg = await getConfig();
  const q = await getQueue();
  const entries = await getLog();
  root.innerHTML = '';
  root.appendChild(el('h3', { text: 'الجسر إلى إنستنكت' }));
  root.appendChild(el('p', { class: 'tiny muted', text: 'المنصة ترسل المهام إلى شيت جوجل المشترك وتقرأ ردود إنستنكت منه. الحالة تُقرأ من الخادم، لا تُفترض.' }));

  const status = el('p', { class: 'tiny' });
  status.appendChild(el('strong', { text: 'الحالة: ' + (STATUS_LABEL[state.status] || state.status) }));
  if (state.message) status.appendChild(el('span', { class: 'muted', text: ' — ' + state.message }));
  root.appendChild(status);

  const ep = el('input', { class: 'input', id: 'bridge-endpoint', placeholder: 'رابط الـWeb App (…/exec)', value: cfg.endpoint || '' });
  const tk = el('input', { class: 'input', id: 'bridge-token', placeholder: 'التوكن', type: 'password', value: cfg.token || '' });
  root.appendChild(el('label', { class: 'tiny muted', text: 'رابط الجسر' }));
  root.appendChild(ep);
  root.appendChild(el('label', { class: 'tiny muted', text: 'التوكن' }));
  root.appendChild(tk);

  const row = el('div', { class: 'row', style: 'display:flex;gap:8px;flex-wrap:wrap;margin:8px 0' });
  const save = el('button', { class: 'btn primary tiny-btn', text: 'حفظ' });
  save.onclick = async () => {
    await setConfig({ endpoint: ep.value.trim(), token: tk.value.trim() });
    await log('info', 'تم حفظ إعدادات الجسر');
    await ping();
    await paintPanel(root);
  };
  const test = el('button', { class: 'btn ghost tiny-btn', text: 'اختبار الاتصال' });
  test.onclick = async () => { await ping(); await paintPanel(root); };
  const sync = el('button', { class: 'btn ghost tiny-btn', text: 'مزامنة الآن' });
  sync.onclick = async () => { await syncNow(); await paintPanel(root); };
  const close = el('button', { class: 'btn ghost tiny-btn', text: 'إغلاق' });
  close.onclick = () => root.remove();
  [save, test, sync, close].forEach((b) => row.appendChild(b));
  root.appendChild(row);

  root.appendChild(el('p', { class: 'tiny muted', text: `في الطابور: ${q.length} مهمة` }));
  if (state.providers.length) {
    const list = el('div', { class: 'tiny' });
    list.appendChild(el('strong', { text: 'مزوّدو الذكاء الاصطناعي:' }));
    state.providers.forEach((p) => {
      list.appendChild(el('div', {
        class: 'tiny muted',
        text: `${p.priority}. ${p.label} (${p.model}) — ${p.has_key ? 'مفتاح موجود' : 'بلا مفتاح'}${p.cooldown_until ? ' · تهدئة حتى ' + p.cooldown_until : ''}`
      }));
    });
    root.appendChild(list);
  }

  root.appendChild(el('p', { class: 'tiny muted', text: 'آخر المحاولات:' }));
  if (!entries.length) root.appendChild(el('p', { class: 'tiny muted', text: 'لا توجد محاولات بعد.' }));
  entries.slice(0, 12).forEach((e) => {
    root.appendChild(el('div', { class: 'tiny ' + (e.kind === 'error' ? 'error' : 'muted'), text: `${new Date(e.ts).toLocaleString('ar-EG')} · ${e.text}` }));
  });
}

document.addEventListener('click', (e) => {
  const t = e.target.closest && e.target.closest('[data-bridge="open"]');
  if (t) { e.preventDefault(); openPanel(); }
});
