/* BELAL AUTOMATION LAB v1 - EBAA VIRTUAL HQ
   app.js - bootstrap. Opens the local database, seeds first-run data, handles the owner lock,
   runs startup rules once per day, then mounts the interface. */

import * as S from './store.js';
import * as C from './core.js';
import * as UI from './ui.js';
import * as SYNC from './sync.js';

function fail(message) {
  const view = document.getElementById('view');
  if (view) view.innerHTML = `<div class="card"><h2>تعذر تشغيل المنصة</h2><p class="tiny">${message}</p>
    <p class="tiny muted">هذه المنصة تحفظ بياناتها في IndexedDB داخل المتصفح. تأكد أنك لا تستخدم وضع تصفح خاص، وأن تخزين الموقع غير محظور.</p></div>`;
}

async function startupRules() {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const last = await S.kvGet('lastStartup', null);
    await C.scanOverdue();
    if (last !== today) {
      await S.kvSet('lastStartup', today);
      await C.runRules('app.open', {});
      await S.snapshot('تلقائي');
    }
    await C.refreshAgentCounters();
  } catch (err) {
    await S.logEvent('error', 'فشل قواعد بدء التشغيل: ' + err.message);
  }
}

function showLock(prefs) {
  const lock = document.getElementById('lock');
  const shell = document.getElementById('shell');
  lock.classList.remove('hidden');
  shell.classList.add('hidden');
  const form = document.getElementById('lock-form');
  const input = document.getElementById('lock-code');
  const err = document.getElementById('lock-error');
  input.focus();
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const hash = await UI.hashPass(input.value, prefs.passcode.salt);
    if (hash === prefs.passcode.hash) {
      sessionStorage.setItem('hq_unlocked', '1');
      lock.classList.add('hidden');
      shell.classList.remove('hidden');
      await boot();
    } else {
      err.textContent = 'رمز غير صحيح';
      input.value = '';
    }
  });
}

async function boot() {
  await S.openDb();
  await C.seedIfEmpty();
  const prefs = (await S.kvGet('prefs', {})) || {};
  UI.state.prefs = prefs;
  UI.state.mode3d = prefs.mode3d !== false;
  UI.buildNav();
  UI.updateModeButton();
  await UI.refreshData();
  await startupRules();
  await UI.render();
  await SYNC.init();
  const note = document.getElementById('storage-note');
  if (note) note.textContent = 'الحفظ: IndexedDB داخل المتصفح · بلا خادم';
}

async function main() {
  try {
    await S.openDb();
    const prefs = (await S.kvGet('prefs', {})) || {};
    UI.bindGlobalActions();
    if (prefs.passcode && sessionStorage.getItem('hq_unlocked') !== '1') {
      showLock(prefs);
      return;
    }
    await boot();
  } catch (err) {
    fail(err.message || String(err));
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', main);
} else {
  main();
}
