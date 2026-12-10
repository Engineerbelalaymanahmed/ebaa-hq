/* BELAL AUTOMATION LAB v1 - EBAA VIRTUAL HQ
   app.js - bootstrap. Opens the local database, seeds first-run data, handles the owner lock,
   runs startup rules once per day, then mounts the interface. */

import * as S from './store.js?v=11';
import * as C from './core.js?v=11';
import * as UI from './ui.js?v=11';
import * as SYNC from './sync.js?v=11';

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

function showLogin(prefs) {
  const lock = document.getElementById('lock');
  const shell = document.getElementById('shell');
  lock.classList.remove('hidden');
  lock.setAttribute('aria-hidden', 'false');
  shell.classList.add('hidden');
  const form = document.getElementById('lock-form');
  const input = document.getElementById('lock-code');
  const err = document.getElementById('lock-error');
  const btn = form.querySelector('button[type="submit"]');
  const localBtn = document.getElementById('lock-local');
  input.focus();

  const enter = async () => {
    sessionStorage.setItem('hq_unlocked', '1');
    lock.classList.add('hidden');
    lock.setAttribute('aria-hidden', 'true');
    shell.classList.remove('hidden');
    await boot();
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = input.value.trim();
    if (!code) return;
    err.textContent = '';
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'جارٍ التحقق…';
    const r = await SYNC.login(code);
    btn.disabled = false;
    btn.textContent = label;
    const offline = /تعذر الوصول|انتهت مدة|خطأ شبكة/.test(r.error || '');
    if (r.ok) {
      if (prefs.passcode) {
        const hash = await UI.hashPass(code, prefs.passcode.salt);
        if (hash !== prefs.passcode.hash) {
          err.textContent = 'الخادم قبل الرمز، لكنه مش رمز القفل المحلي.';
          return;
        }
      }
      input.value = '';
      await enter();
      return;
    }
    if (offline && prefs.passcode) {
      const hash = await UI.hashPass(code, prefs.passcode.salt);
      if (hash === prefs.passcode.hash) {
        input.value = '';
        await enter();
        return;
      }
    }
    err.textContent = r.error || 'رمز غير صحيح';
    if (offline && localBtn && !prefs.passcode) localBtn.classList.remove('hidden');
    input.value = '';
  });

  if (localBtn) {
    localBtn.addEventListener('click', async () => {
      if (prefs.passcode) {
        err.textContent = 'الخادم مش متاح. اكتب رمز القفل المحلي.';
        input.focus();
        return;
      }
      await enter();
    });
  }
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
    if (sessionStorage.getItem('hq_unlocked') !== '1') {
      showLogin(prefs);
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
