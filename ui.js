/* BELAL AUTOMATION LAB v1 - EBAA VIRTUAL HQ
   ui.js - router, views, forms. Presentation only; all logic lives in core.js and store.js. */

import * as S from './store.js?v=11';
import * as C from './core.js?v=11';
import { Office3D, webglAvailable } from './office3d.js?v=11';
import * as SYNC from './sync.js?v=11';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const state = {
  agents: [], tasks: [], projects: [], deliverables: [], knowledge: [],
  workflows: [], runs: [], notifications: [], content: [], channels: [],
  integrations: [], models: [], approvals: [], activity: [], prefs: {}, profile: {},
  office: null, mode3d: true
};

export function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const dtf = new Intl.DateTimeFormat('ar-EG-u-ca-gregory-nu-latn', { day: '2-digit', month: '2-digit', year: 'numeric' });
const tmf = new Intl.DateTimeFormat('ar-EG-u-ca-gregory-nu-latn', { hour: '2-digit', minute: '2-digit' });
export function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d)) return '—';
  return dtf.format(d) + ' ' + tmf.format(d);
}
function fmtDay(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return isNaN(d) ? '—' : dtf.format(d);
}
function rel(iso) {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.round(diff / 60000);
  if (m < 1) return 'الآن';
  if (m < 60) return `قبل ${m} دقيقة`;
  const h = Math.round(m / 60);
  if (h < 24) return `قبل ${h} ساعة`;
  return `قبل ${Math.round(h / 24)} يوم`;
}
function isOverdue(t) { return t.dueAt && !['completed', 'cancelled'].includes(t.status) && new Date(t.dueAt).getTime() < Date.now(); }

export function toast(msg, kind = '') {
  const root = $('#toast-root');
  const d = document.createElement('div');
  d.className = 'toast ' + kind;
  d.textContent = msg;
  root.appendChild(d);
  setTimeout(() => d.remove(), 4200);
}

export function openModal(title, bodyHtml, opts = {}) {
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.innerHTML = `<div class="modal ${opts.wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="modal-h"><h2>${esc(title)}</h2><button class="icon-btn" data-close aria-label="إغلاق">✕</button></div>
    <div data-body>${bodyHtml}</div></div>`;
  $('#modal-root').appendChild(back);
  const close = () => back.remove();
  back.addEventListener('click', e => { if (e.target === back || e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', function onKey(e) {
    if (e.key === 'Escape') { close(); document.removeEventListener('keydown', onKey); }
  });
  if (opts.mount) opts.mount($('[data-body]', back), close);
  return { root: back, close };
}

function formModal(title, fieldsHtml, submitLabel, onSubmit, opts = {}) {
  const html = `<form class="stack" novalidate>
    <div class="form-grid">${fieldsHtml}</div>
    <p class="error" data-err role="alert"></p>
    <div class="row" style="justify-content:flex-end">
      <button type="button" class="btn ghost" data-close>إلغاء</button>
      <button type="submit" class="btn primary">${esc(submitLabel)}</button>
    </div></form>`;
  const m = openModal(title, html, { wide: opts.wide });
  const form = $('form', m.root);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('button[type=submit]', form);
    btn.disabled = true;
    try {
      const data = Object.fromEntries(new FormData(form).entries());
      await onSubmit(data, form);
      m.close();
    } catch (err) {
      $('[data-err]', form).textContent = err.message || String(err);
      btn.disabled = false;
    }
  });
  return m;
}

function field(label, name, opts = {}) {
  const id = 'f-' + name;
  if (opts.type === 'textarea') {
    return `<label class="f ${opts.full ? 'full' : ''}" for="${id}">${esc(label)}<textarea id="${id}" name="${name}" ${opts.required ? 'required' : ''} placeholder="${esc(opts.placeholder || '')}">${esc(opts.value || '')}</textarea></label>`;
  }
  if (opts.type === 'select') {
    const options = (opts.options || []).map(o => `<option value="${esc(o.value)}" ${String(o.value) === String(opts.value) ? 'selected' : ''}>${esc(o.label)}</option>`).join('');
    return `<label class="f ${opts.full ? 'full' : ''}" for="${id}">${esc(label)}<select id="${id}" name="${name}">${options}</select></label>`;
  }
  return `<label class="f ${opts.full ? 'full' : ''}" for="${id}">${esc(label)}<input id="${id}" name="${name}" type="${opts.type || 'text'}" ${opts.required ? 'required' : ''} value="${esc(opts.value || '')}" placeholder="${esc(opts.placeholder || '')}"></label>`;
}

const NAV = [
  { group: 'المقر' },
  { id: 'dashboard', label: 'لوحة القيادة', icon: '▦' },
  { id: 'ask', label: 'اسأل الذكاء', icon: '✦' },
  { id: 'office', label: 'المقر الافتراضي', icon: '◈' },
  { id: 'chat', label: 'مساحة المحادثة', icon: '✉' },
  { group: 'التشغيل' },
  { id: 'tasks', label: 'المهام', icon: '✓' },
  { id: 'projects', label: 'المشاريع', icon: '▤' },
  { id: 'agents', label: 'فريق الأدوار', icon: '⚉' },
  { id: 'approvals', label: 'الموافقات', icon: '⚖' },
  { id: 'notifications', label: 'الإشعارات', icon: '🔔' },
  { group: 'EBAA' },
  { id: 'brand', label: 'عمليات العلامة', icon: '✎' },
  { id: 'youtube', label: 'شبكة YouTube', icon: '▶' },
  { id: 'studio', label: 'الاستوديو الإبداعي', icon: '✧' },
  { group: 'المعرفة والأتمتة' },
  { id: 'knowledge', label: 'مركز المعرفة', icon: '📚' },
  { id: 'automation', label: 'مركز الأتمتة', icon: '⚙' },
  { id: 'reports', label: 'التقارير', icon: '📈' },
  { group: 'النظام' },
  { id: 'integrations', label: 'التكاملات', icon: '🔌' },
  { id: 'models', label: 'إدارة الموديلات', icon: '◍' },
  { id: 'permissions', label: 'الصلاحيات', icon: '🛡' },
  { id: 'settings', label: 'الإعدادات', icon: '⚒' },
  { id: 'tests', label: 'الاختبارات', icon: '🧪' },
  { id: 'more', label: 'كل الأقسام', icon: '≡' }
];

const TITLES = {
  dashboard: ['لوحة القيادة', 'ملخص تشغيلي من بيانات حقيقية'],
  ask: ['اسأل الذكاء الاصطناعي', 'Gemini عبر جسر المنصة'],
  office: ['المقر الافتراضي', 'EBAA VIRTUAL HQ'],
  agents: ['فريق الأدوار', 'ستة أدوار ومدير مركزي'],
  tasks: ['إدارة المهام', 'لوحة كانبان وسجل كامل'],
  projects: ['المشاريع', 'مساحة عمل لكل مشروع'],
  knowledge: ['مركز المعرفة', 'EBAA KNOWLEDGE CORE'],
  automation: ['مركز الأتمتة', 'قواعد تُنفذ داخل التطبيق'],
  reports: ['التقارير', 'مؤشرات محسوبة من السجلات'],
  brand: ['عمليات العلامة الشخصية', 'EBAA PERSONAL BRAND OPERATIONS'],
  youtube: ['شبكة YouTube', 'عشر قنوات'],
  studio: ['الاستوديو الإبداعي', 'Creative Studio'],
  chat: ['مساحة المحادثة', 'EBAA CORE (محرك قواعد)'],
  approvals: ['الموافقات', 'قرارات المالك'],
  notifications: ['الإشعارات', ''],
  integrations: ['التكاملات', 'الحالة الفعلية لكل أداة'],
  models: ['إدارة الموديلات', 'لا موديل متصل في هذه النسخة'],
  permissions: ['الصلاحيات', 'المالك والأدوار'],
  settings: ['الإعدادات', 'البيانات والنسخ الاحتياطي'],
  tests: ['الاختبارات', 'تشغيل حقيقي داخل المتصفح'],
  more: ['كل الأقسام', '']
};

export function setHeader(id) {
  const t = TITLES[id] || TITLES.dashboard;
  $('#page-title').textContent = t[0];
  $('#page-sub').textContent = t[1] || '';
  $$('#nav a').forEach(a => a.classList.toggle('active', a.dataset.nav === id));
  $$('.bottom-nav a').forEach(a => a.classList.toggle('active', a.dataset.nav === id));
  document.title = t[0] + ' | EBAA VIRTUAL HQ';
}

export function buildNav() {
  $('#nav').innerHTML = NAV.map(n => n.group
    ? `<div class="group-label">${esc(n.group)}</div>`
    : `<a href="#/${n.id}" data-nav="${n.id}"><span class="ico">${n.icon}</span>${esc(n.label)}</a>`).join('');
  $('#drawer-nav').innerHTML = `<div class="stack" style="gap:6px">${NAV.filter(n => !n.group).map(n =>
    `<a class="btn ghost" style="justify-content:flex-start" href="#/${n.id}" data-drawer-link>${n.icon} ${esc(n.label)}</a>`).join('')}</div>`;
}

export async function refreshData() {
  state.agents = await C.listAgents();
  state.tasks = (await S.all('tasks')).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  state.projects = await S.all('projects');
  state.deliverables = await S.all('deliverables');
  state.knowledge = await S.all('knowledge');
  state.workflows = await S.all('workflows');
  state.runs = (await S.all('runs')).sort((a, b) => (a.ts < b.ts ? 1 : -1));
  state.notifications = (await S.all('notifications')).filter(n => !n.dismissed).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  state.content = await S.all('content');
  state.channels = await S.all('channels');
  state.integrations = await S.all('integrations');
  state.models = await S.all('models');
  state.approvals = (await S.all('approvals')).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  state.activity = (await S.all('activity')).sort((a, b) => (a.ts < b.ts ? 1 : -1));
  state.prefs = (await S.kvGet('prefs', {})) || {};
  state.profile = (await S.kvGet('profile', {})) || {};
  const unread = state.notifications.filter(n => !n.read).length;
  const badge = $('#notif-badge');
  if (badge) badge.classList.toggle('hidden', unread === 0);
  const pending = state.approvals.filter(a => a.status === 'pending').length;
  $$('[data-nav="approvals"]').forEach(a => { a.dataset.count = pending; });
}

export async function render() {
  const hash = location.hash.replace(/^#\/?/, '') || 'dashboard';
  const [route, param] = hash.split('/');
  setHeader(route);
  if (state.office) { state.office.dispose(); state.office = null; }
  await refreshData();
  const view = $('#view');
  view.innerHTML = '<div class="empty">جارٍ التحميل…</div>';
  let out;
  switch (route) {
    case 'ask': out = await viewAsk(); break;
    case 'office': out = viewOffice(); break;
    case 'agents': out = param ? await viewAgentDetail(param) : viewAgents(); break;
    case 'tasks': out = viewTasks(); break;
    case 'projects': out = param ? await viewProjectDetail(param) : viewProjects(); break;
    case 'knowledge': out = viewKnowledge(); break;
    case 'automation': out = viewAutomation(); break;
    case 'reports': out = await viewReports(); break;
    case 'brand': out = viewBrand(); break;
    case 'youtube': out = viewYoutube(); break;
    case 'studio': out = viewStudio(); break;
    case 'chat': out = await viewChat(); break;
    case 'approvals': out = viewApprovals(); break;
    case 'notifications': out = viewNotifications(); break;
    case 'integrations': out = viewIntegrations(); break;
    case 'models': out = viewModels(); break;
    case 'permissions': out = await viewPermissions(); break;
    case 'settings': out = await viewSettings(); break;
    case 'tests': out = viewTests(); break;
    case 'more': out = viewMore(); break;
    default: out = await viewDashboard();
  }
  view.innerHTML = out.html;
  if (out.mount) await out.mount(view);
  view.focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
}

/* ---------------- shared bits ---------------- */

function agentName(id) {
  const a = state.agents.find(x => x.id === id);
  return a ? (a.ar || a.name) : 'غير مُسند';
}
function deptName(id) {
  const d = C.DEPARTMENTS.find(x => x.id === id);
  return d ? d.ar : (id || '—');
}
function taskPill(t) { return `<span class="pill ${t.status}">${C.STATUS[t.status] || t.status}</span>`; }
function prioPill(p) { return `<span class="pill ${p}">${C.PRIORITY[p] || p}</span>`; }
function statusDot(s) {
  const map = { available: '#63c05a', assigned: '#5c86e6', working: '#3f6fd8', waiting_review: '#e6c25a', blocked: '#c2454b', completed: '#4a9c3d', offline: '#6b7788' };
  return `<span class="dot" style="background:${map[s] || '#6b7788'}"></span>`;
}

function emptyState(text, actionHtml = '') {
  return `<div class="empty">${esc(text)}${actionHtml ? '<div style="margin-top:10px">' + actionHtml + '</div>' : ''}</div>`;
}

/* ---------------- dashboard ---------------- */

async function viewDashboard() {
  const stats = C.computeStats(state.tasks, state.projects);
  const report = await C.dailyReport();
  const open = state.tasks.filter(t => !['completed', 'cancelled'].includes(t.status));
  const byPrio = ['critical', 'high', 'medium', 'low'].map(p => ({
    p, items: open.filter(t => t.priority === p)
  }));
  const pendingApprovals = state.approvals.filter(a => a.status === 'pending');
  const connected = state.agents.filter(a => a.enabled && a.status !== 'offline').length;
  const offline = state.agents.filter(a => !a.enabled || a.status === 'offline').length;
  const recent = state.activity.slice(0, 12);

  const html = `
  <div class="grid k4">
    <div class="stat"><div class="n">${stats.open}</div><div class="l">مهام مفتوحة</div></div>
    <div class="stat"><div class="n">${stats.inProgress}</div><div class="l">قيد التنفيذ</div></div>
    <div class="stat warn"><div class="n">${stats.waitingReview}</div><div class="l">بانتظار المراجعة</div></div>
    <div class="stat ${stats.overdue ? 'bad' : ''}"><div class="n">${stats.overdue}</div><div class="l">متأخرة</div></div>
  </div>
  <div class="grid k4" style="margin-top:12px">
    <div class="stat good"><div class="n">${stats.completedToday}</div><div class="l">مكتملة اليوم</div></div>
    <div class="stat"><div class="n">${stats.activeProjects}</div><div class="l">مشاريع نشطة</div></div>
    <div class="stat"><div class="n">${connected}</div><div class="l">أدوار متاحة</div></div>
    <div class="stat"><div class="n">${offline}</div><div class="l">أدوار موقوفة</div></div>
  </div>

  <div class="row" style="margin-top:12px">
    <button class="btn primary" data-action="new-task">مهمة جديدة</button>
    <button class="btn" data-action="new-project">مشروع جديد</button>
    <button class="btn" data-action="new-agent">وكيل جديد</button>
    <button class="btn ghost" data-action="go-office">فتح المقر</button>
  </div>

  <a class="card ask-card" href="#/ask" style="display:block;margin-top:14px;text-decoration:none">
    <div class="card-h"><h2>اسأل الذكاء الاصطناعي</h2><span class="muted tiny">Gemini · جاهز</span></div>
    <p class="tiny muted" style="margin:0">اكتب سؤالك واضغط اسأل، والرد بيرجع من الخادم مباشرة — من غير أي إعدادات ولا مفاتيح.</p>
    <span class="btn primary" style="margin-top:10px;display:inline-block">افتح صندوق السؤال ←</span>
  </a>

  <div class="grid k2" style="margin-top:14px">
    <section class="card">
      <div class="card-h"><h2>مركز الأولويات</h2><span class="muted tiny">${open.length} مهمة مفتوحة</span></div>
      ${open.length ? byPrio.map(g => g.items.length ? `
        <div style="margin-bottom:10px">
          <div class="row" style="margin-bottom:6px">${prioPill(g.p)}<span class="muted tiny">${g.items.length}</span></div>
          <div class="list">${g.items.slice(0, 4).map(t => `
            <button class="item" data-action="open-task" data-id="${t.id}" style="width:100%;text-align:right;background:none;border:1px solid var(--line);cursor:pointer">
              <span class="grow"><span class="t">${esc(t.title)}</span><span class="s">${esc(deptName(t.dept))} · ${esc(agentName(t.assigneeId))}${isOverdue(t) ? ' · متأخرة' : ''}</span></span>
              ${taskPill(t)}
            </button>`).join('')}</div>
        </div>` : '').join('') : emptyState('لا مهام مفتوحة. ابدأ بمهمة جديدة.')}
    </section>

    <section class="card">
      <div class="card-h"><h2>قرارات المالك</h2><a href="#/approvals" class="tiny">الكل</a></div>
      ${pendingApprovals.length ? `<div class="list">${pendingApprovals.slice(0, 5).map(a => `
        <div class="item"><span class="grow"><span class="t">${esc(a.title)}</span><span class="s">${esc(a.kind)} · ${rel(a.createdAt)}</span></span>
        <button class="btn small" data-action="open-approval" data-id="${a.id}">مراجعة</button></div>`).join('')}</div>`
      : emptyState('لا قرارات معلقة.')}
      <hr class="sep">
      <div class="card-h"><h3>ملخص اليوم</h3></div>
      <ul class="tiny muted" style="margin:0;padding-inline-start:18px">${report.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>
    </section>
  </div>

  <section class="card" style="margin-top:12px">
    <div class="card-h"><h2>سجل النشاط</h2><span class="muted tiny">أحدث ${recent.length} حدثًا مسجلًا</span></div>
    ${recent.length ? `<div class="list">${recent.map(e => `
      <div class="item"><span class="grow"><span class="t">${esc(e.message)}</span><span class="s">${esc(e.type)} · ${fmtDate(e.ts)} · ${rel(e.ts)}</span></span></div>`).join('')}</div>`
    : emptyState('لا أحداث بعد. كل إجراء تقوم به سيُسجل هنا.')}
  </section>`;
  return { html };
}

/* ---------------- office ---------------- */

function viewOffice() {
  const usable = webglAvailable();
  const agents = state.agents;
  const html = `
  <div class="row between" style="margin-bottom:10px">
    <div class="row">
      <button class="btn small ${state.mode3d ? 'primary' : ''}" data-action="mode-3d">عرض 3D</button>
      <button class="btn small ${state.mode3d ? '' : 'primary'}" data-action="mode-2d">عرض 2D</button>
      <button class="btn small ghost" data-action="reset-camera">إعادة ضبط الكاميرا</button>
    </div>
    <span class="muted tiny">${usable ? 'WebGL متاح على هذا الجهاز' : 'WebGL غير متاح: تم التحويل إلى الوضع ثنائي الأبعاد'}</span>
  </div>
  ${state.mode3d && usable ? `
  <div class="office-wrap">
    <canvas id="office-canvas" aria-label="المقر الافتراضي ثلاثي الأبعاد"></canvas>
    <div class="office-hud">
      <div class="hud-box">اسحب للدوران · عجلة أو إصبعان للتقريب · اضغط على شخص أو قسم</div>
      <div class="hud-box">${agents.filter(a => a.status === 'working').length} يعمل · ${agents.filter(a => a.status === 'waiting_review').length} بانتظار مراجعة</div>
    </div>
  </div>
  <div class="office-legend">
    <span><span class="dot" style="background:#63c05a"></span>متاح</span>
    <span><span class="dot" style="background:#5c86e6"></span>مُسند</span>
    <span><span class="dot" style="background:#3f6fd8"></span>يعمل</span>
    <span><span class="dot" style="background:#e6c25a"></span>بانتظار مراجعة</span>
    <span><span class="dot" style="background:#c2454b"></span>متوقف</span>
    <span><span class="dot" style="background:#6b7788"></span>موقوف</span>
    <span class="muted">لون الحلقة يعكس الحالة المسجلة فقط. لا توجد حركة تعني تنفيذًا.</span>
  </div>` : `
  <div class="note warn">الوضع ثنائي الأبعاد يعمل بكل الوظائف. ${usable ? 'اخترت 2D أو أوقفت تجربة 3D من الإعدادات.' : 'المتصفح لا يوفر WebGL، لذلك هذا هو العرض المتاح.'}</div>`}

  <div class="section-h"><h2>أقسام المقر</h2><span class="muted tiny">${C.DEPARTMENTS.length} قسمًا</span></div>
  <div class="grid auto">
    ${C.DEPARTMENTS.map(d => {
      const members = agents.filter(a => a.dept === d.id);
      const deptTasks = state.tasks.filter(t => t.dept === d.id && !['completed', 'cancelled'].includes(t.status));
      return `<div class="card">
        <div class="card-h"><h3>${esc(d.ar)}</h3><span class="muted tiny">${esc(d.en)}</span></div>
        <div class="tiny muted">${members.length ? members.map(m => esc(m.ar || m.name)).join(' · ') : 'لا وكيل مسند لهذا القسم'}</div>
        <div class="row between" style="margin-top:8px">
          <span class="tiny">${deptTasks.length} مهمة مفتوحة</span>
          <button class="btn small ghost" data-action="focus-zone" data-dept="${d.id}">${state.mode3d && usable ? 'تكبير في 3D' : 'عرض المهام'}</button>
        </div>
      </div>`;
    }).join('')}
  </div>

  <div class="section-h"><h2>الأدوار في المقر</h2><a href="#/agents" class="tiny">إدارة الأدوار</a></div>
  <div class="grid auto">
    ${agents.map(a => `<button class="agent-card" data-action="open-agent" data-id="${a.id}" style="text-align:right;cursor:pointer">
      <span class="avatar" style="background:${esc(a.color || '#3f6fd8')}">${esc((a.name || '?').slice(0, 2))}</span>
      <span class="grow"><span class="t" style="font-weight:600">${esc(a.ar || a.name)}</span>
      <span class="s tiny muted" style="display:block">${esc(a.title || '')}</span>
      <span class="tiny">${statusDot(a.status)} ${esc(C.AGENT_STATUS[a.status] || a.status)}</span></span>
    </button>`).join('')}
  </div>`;

  return {
    html,
    mount: (root) => {
      if (!state.mode3d || !usable) return;
      const canvas = $('#office-canvas', root);
      if (!canvas) return;
      try {
        const office = new Office3D(canvas, {
          onAgent: (id) => openAgentSheet(id),
          onZone: (dept) => toast('قسم: ' + deptName(dept) + ' — ' + state.tasks.filter(t => t.dept === dept && !['completed', 'cancelled'].includes(t.status)).length + ' مهمة مفتوحة')
        });
        office.init(state.agents, C.DEPARTMENTS);
        state.office = office;
      } catch (err) {
        $('#office-canvas', root).parentElement.innerHTML = `<div class="empty">تعذر تشغيل العرض ثلاثي الأبعاد: ${esc(err.message)}. استخدم الوضع ثنائي الأبعاد.</div>`;
      }
    }
  };
}

/* ---------------- agents ---------------- */

function viewAgents() {
  const html = `
  <div class="row between" style="margin-bottom:10px">
    <p class="muted tiny" style="margin:0">كل دور له ملف تعريف وتعليمات وصلاحيات ومهام وسجل. التعديل متاح بالكامل.</p>
    <button class="btn primary" data-action="new-agent">وكيل جديد</button>
  </div>
  <div class="grid auto">
    ${state.agents.map(a => `
      <div class="card">
        <div class="row top">
          <span class="avatar" style="background:${esc(a.color || '#3f6fd8')}">${esc((a.name || '?').slice(0, 2))}</span>
          <div class="grow">
            <h3 style="margin:0">${esc(a.ar || a.name)} ${a.isCore ? '<span class="pill medium">CORE</span>' : ''}</h3>
            <div class="tiny muted">${esc(a.name)}</div>
            <div class="tiny muted">${esc(a.title || '')} · ${esc(deptName(a.dept))}</div>
          </div>
          ${a.enabled ? `<span class="pill completed">${esc(C.AGENT_STATUS[a.status] || a.status)}</span>` : '<span class="pill off">موقوف</span>'}
        </div>
        <div class="row tiny muted" style="margin-top:8px">
          <span>مفتوح: ${a.counters?.open || 0}</span>
          <span>مكتمل: ${a.counters?.completed || 0}</span>
          <span>${a.modelId ? 'موديل مرتبط' : 'بدون موديل'}</span>
        </div>
        <div class="row" style="margin-top:10px">
          <button class="btn small" data-action="open-agent" data-id="${a.id}">الملف</button>
          <button class="btn small ghost" data-action="assign-task-to" data-id="${a.id}">إسناد مهمة</button>
          ${a.isCore ? '' : `<button class="btn small ghost" data-action="toggle-agent" data-id="${a.id}">${a.enabled ? 'إيقاف' : 'تفعيل'}</button>`}
        </div>
      </div>`).join('')}
  </div>`;
  return { html };
}

async function viewAgentDetail(id) {
  const a = state.agents.find(x => x.id === id);
  if (!a) return { html: emptyState('الوكيل غير موجود.') };
  const tasks = state.tasks.filter(t => t.assigneeId === id);
  const open = tasks.filter(t => !['completed', 'cancelled'].includes(t.status));
  const done = tasks.filter(t => t.status === 'completed');
  const dels = state.deliverables.filter(d => tasks.some(t => t.id === d.taskId));
  const html = `
  <div class="row" style="margin-bottom:10px"><a href="#/agents" class="btn small ghost">رجوع إلى الفريق</a></div>
  <div class="card">
    <div class="row top">
      <span class="avatar lg" style="background:${esc(a.color || '#3f6fd8')}">${esc((a.name || '?').slice(0, 2))}</span>
      <div class="grow">
        <h2 style="margin:0">${esc(a.ar || a.name)}</h2>
        <div class="tiny muted">${esc(a.name)} · ${esc(a.title || '')}</div>
        <div class="tiny" style="margin-top:4px">${statusDot(a.status)} ${esc(C.AGENT_STATUS[a.status] || a.status)} · ${esc(deptName(a.dept))}</div>
      </div>
      <div class="row">
        <button class="btn small" data-action="edit-agent" data-id="${a.id}">تعديل</button>
        ${a.isCore ? '' : `<button class="btn small danger" data-action="delete-agent" data-id="${a.id}">حذف</button>`}
      </div>
    </div>
    <p class="tiny" style="margin-top:10px">${esc(a.desc || '')}</p>
    <dl class="kv" style="margin-top:8px">
      <dt>الموديل</dt><dd>${a.modelId ? esc(a.modelId) : 'غير متصل (لا يوجد موديل مرتبط)'}</dd>
      <dt>الأدوات المسموح بها</dt><dd>${(a.permissions || []).map(p => esc(p)).join(' · ') || 'لا شيء'}</dd>
      <dt>المهارات</dt><dd>${(a.skills || []).map(s => esc(s)).join(' · ') || '—'}</dd>
      <dt>المخرجات المتوقعة</dt><dd>${(a.outputs || []).map(s => esc(s)).join(' · ') || '—'}</dd>
      <dt>آخر نشاط</dt><dd>${a.updatedAt ? fmtDate(a.updatedAt) : '—'}</dd>
      <dt>التقييم</dt><dd>${a.quality?.reviews ? `${a.quality.reviews} مراجعة` : 'لا مراجعات مسجلة بعد'}</dd>
    </dl>
    <div class="note" style="margin-top:10px"><strong>تعليمات التشغيل:</strong> ${esc(a.instructions || 'لا تعليمات مسجلة')}</div>
  </div>

  <div class="grid k2" style="margin-top:12px">
    <section class="card">
      <div class="card-h"><h2>مهام مفتوحة (${open.length})</h2><button class="btn small primary" data-action="assign-task-to" data-id="${a.id}">إسناد</button></div>
      ${open.length ? `<div class="list">${open.map(t => `<button class="item" data-action="open-task" data-id="${t.id}" style="width:100%;text-align:right;background:none;cursor:pointer">
        <span class="grow"><span class="t">${esc(t.title)}</span><span class="s">${esc(deptName(t.dept))} · ${fmtDay(t.dueAt)}</span></span>${taskPill(t)}</button>`).join('')}</div>`
      : emptyState('لا مهام مفتوحة.')}
      <hr class="sep">
      <div class="card-h"><h3>مكتملة (${done.length})</h3></div>
      ${done.length ? `<div class="list">${done.slice(0, 6).map(t => `<div class="item"><span class="grow"><span class="t">${esc(t.title)}</span><span class="s">${fmtDate(t.updatedAt)}</span></span></div>`).join('')}</div>` : emptyState('لا مهام مكتملة.')}
    </section>
    <section class="card">
      <div class="card-h"><h2>آخر المخرجات</h2></div>
      ${dels.length ? `<div class="list">${dels.slice(0, 6).map(d => `<div class="item"><span class="grow"><span class="t">${esc(d.title)}</span><span class="s">${fmtDate(d.createdAt)}</span></span></div>`).join('')}</div>`
      : emptyState('لا مخرجات محفوظة لهذا الدور بعد.')}
      <hr class="sep">
      <div class="card-h"><h3>سجل الأخطاء</h3></div>
      ${(() => {
        const errs = state.activity.filter(e => e.type === 'error' && e.meta && e.meta.agentId === a.id);
        return errs.length ? `<div class="list">${errs.slice(0, 5).map(e => `<div class="item"><span class="grow"><span class="t">${esc(e.message)}</span><span class="s">${fmtDate(e.ts)}</span></span></div>`).join('')}</div>` : emptyState('لا أخطاء مسجلة.');
      })()}
    </section>
  </div>`;
  return { html };
}

export function openAgentSheet(id) {
  const a = state.agents.find(x => x.id === id);
  if (!a) return;
  openModal(a.ar || a.name, `
    <dl class="kv">
      <dt>الدور</dt><dd>${esc(a.title || '')}</dd>
      <dt>القسم</dt><dd>${esc(deptName(a.dept))}</dd>
      <dt>الحالة</dt><dd>${esc(C.AGENT_STATUS[a.status] || a.status)}</dd>
      <dt>مهام مفتوحة</dt><dd>${a.counters?.open || 0}</dd>
      <dt>مكتملة</dt><dd>${a.counters?.completed || 0}</dd>
      <dt>الموديل</dt><dd>${a.modelId ? esc(a.modelId) : 'غير متصل'}</dd>
    </dl>
    <div class="row" style="margin-top:12px">
      <a class="btn primary small" href="#/agents/${a.id}" data-close>فتح الملف الكامل</a>
      <button class="btn small" data-close data-action="assign-task-to" data-id="${a.id}">إسناد مهمة</button>
    </div>`);
}

/* ---------------- tasks ---------------- */

const taskFilter = { status: 'all', dept: 'all', agent: 'all', priority: 'all', q: '' };

function filteredTasks() {
  return state.tasks.filter(t => {
    if (taskFilter.status !== 'all' && t.status !== taskFilter.status) return false;
    if (taskFilter.dept !== 'all' && t.dept !== taskFilter.dept) return false;
    if (taskFilter.agent !== 'all' && t.assigneeId !== taskFilter.agent) return false;
    if (taskFilter.priority !== 'all' && t.priority !== taskFilter.priority) return false;
    if (taskFilter.q) {
      const q = taskFilter.q.toLowerCase();
      if (!(t.title + ' ' + (t.desc || '')).toLowerCase().includes(q)) return false;
    }
    return true;
  });
}

function viewTasks() {
  const list = filteredTasks();
  const cols = ['new', 'in_progress', 'waiting_review', 'blocked', 'completed'];
  const html = `
  <div class="row between" style="margin-bottom:10px">
    <div class="row">
      <input id="task-search" placeholder="بحث في المهام" value="${esc(taskFilter.q)}" style="max-width:220px" aria-label="بحث">
      <select id="f-status" aria-label="الحالة">
        <option value="all">كل الحالات</option>
        ${Object.entries(C.STATUS).map(([k, v]) => `<option value="${k}" ${taskFilter.status === k ? 'selected' : ''}>${v}</option>`).join('')}
      </select>
      <select id="f-dept" aria-label="القسم">
        <option value="all">كل الأقسام</option>
        ${C.DEPARTMENTS.map(d => `<option value="${d.id}" ${taskFilter.dept === d.id ? 'selected' : ''}>${esc(d.ar)}</option>`).join('')}
      </select>
      <select id="f-agent" aria-label="المسؤول">
        <option value="all">كل الأدوار</option>
        ${state.agents.map(a => `<option value="${a.id}" ${taskFilter.agent === a.id ? 'selected' : ''}>${esc(a.ar || a.name)}</option>`).join('')}
      </select>
    </div>
    <button class="btn primary" data-action="new-task">مهمة جديدة</button>
  </div>

  ${state.tasks.length === 0 ? emptyState('لا مهام بعد. أنشئ أول مهمة وسيسجلها النظام بخطة مقترحة من EBAA CORE.', '<button class="btn primary" data-action="new-task">مهمة جديدة</button>') : `
  <div class="kanban" id="kanban">
    ${cols.map(col => `
      <div class="col" data-col="${col}">
        <h4><span>${C.STATUS[col]}</span><span class="muted">${list.filter(t => t.status === col).length}</span></h4>
        ${list.filter(t => t.status === col).map(t => `
          <div class="tcard" draggable="true" data-task="${t.id}" tabindex="0" role="button" aria-label="${esc(t.title)}">
            <div class="tt">${esc(t.title)}</div>
            <div class="meta">
              ${prioPill(t.priority)}
              <span>${esc(deptName(t.dept))}</span>
              <span>${esc(agentName(t.assigneeId))}</span>
              ${t.dueAt ? `<span class="${isOverdue(t) ? 'error' : ''}">${fmtDay(t.dueAt)}</span>` : ''}
              ${t.deliverableId ? '<span class="pill completed">مخرج</span>' : ''}
            </div>
          </div>`).join('') || '<div class="tiny muted" style="padding:6px">—</div>'}
      </div>`).join('')}
  </div>
  <p class="muted tiny" style="margin-top:8px">اسحب البطاقة بين الأعمدة على الكمبيوتر، أو اضغط عليها واختر الحالة من داخل المهمة على الهاتف. الانتقالات غير المسموحة مرفوضة ومسجلة.</p>`}`;

  return {
    html,
    mount: (root) => {
      const search = $('#task-search', root);
      if (search) search.addEventListener('input', () => {
        taskFilter.q = search.value;
        render().then(() => {
          const again = $('#task-search');
          if (again) { again.focus(); again.setSelectionRange(again.value.length, again.value.length); }
        });
      });
      [['#f-status', 'status'], ['#f-dept', 'dept'], ['#f-agent', 'agent']].forEach(([sel, key]) => {
        const el = $(sel, root);
        if (el) el.addEventListener('change', () => { taskFilter[key] = el.value; render(); });
      });
      $$('.tcard', root).forEach(card => {
        card.addEventListener('dragstart', (e) => {
          e.dataTransfer.setData('text/plain', card.dataset.task);
          card.classList.add('dragging');
        });
        card.addEventListener('dragend', () => card.classList.remove('dragging'));
        card.addEventListener('click', () => openTaskModal(card.dataset.task));
        card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') openTaskModal(card.dataset.task); });
      });
      $$('.col', root).forEach(col => {
        col.addEventListener('dragover', (e) => { e.preventDefault(); col.classList.add('drag-over'); });
        col.addEventListener('dragleave', () => col.classList.remove('drag-over'));
        col.addEventListener('drop', async (e) => {
          e.preventDefault();
          col.classList.remove('drag-over');
          const id = e.dataTransfer.getData('text/plain');
          try {
            await C.transitionTask(id, col.dataset.col, { by: 'owner', note: 'نقل من لوحة كانبان' });
            toast('تم تحديث حالة المهمة', 'good');
          } catch (err) { toast(err.message, 'bad'); }
          render();
        });
      });
    }
  };
}

export function openTaskModal(id) {
  const t = state.tasks.find(x => x.id === id);
  if (!t) return;
  const dels = state.deliverables.filter(d => d.taskId === t.id);
  const allowed = C.TRANSITIONS[t.status] || [];
  const steps = (t.plan || []).map((p, i) => {
    const sub = p.taskId ? state.tasks.find(x => x.id === p.taskId) : null;
    return `<div class="item"><span class="grow"><span class="t">${p.order}. ${esc(p.title)}</span>
      <span class="s">${esc(p.role)}${sub ? ' · ' + esc(C.STATUS[sub.status]) : ''}</span></span>
      ${sub ? `<button class="btn small ghost" data-action="open-task" data-id="${sub.id}">فتح</button>` : ''}</div>`;
  }).join('');

  const html = `
    <div class="row between" style="margin-bottom:8px">
      <div class="row">${taskPill(t)}${prioPill(t.priority)}<span class="pill">${esc(deptName(t.dept))}</span></div>
      <span class="muted tiny">${esc(t.id)}</span>
    </div>
    <p>${esc(t.desc || 'لا وصف.')}</p>
    <dl class="kv">
      <dt>المسؤول</dt><dd>${esc(agentName(t.assigneeId))}</dd>
      <dt>المشروع</dt><dd>${t.projectId ? esc(state.projects.find(p => p.id === t.projectId)?.name || '—') : 'بدون مشروع'}</dd>
      <dt>المخرج المطلوب</dt><dd>${esc(t.requiredOutput || '—')}</dd>
      <dt>الموعد</dt><dd>${t.dueAt ? fmtDate(t.dueAt) : 'بدون موعد'} ${isOverdue(t) ? '<span class="pill blocked">متأخرة</span>' : ''}</dd>
      <dt>أُنشئت</dt><dd>${fmtDate(t.createdAt)}</dd>
      <dt>آخر تحديث</dt><dd>${fmtDate(t.updatedAt)}</dd>
      <dt>مرات الإرجاع</dt><dd>${t.returnCount || 0}</dd>
    </dl>

    <div class="section-h"><h3>خطة EBAA CORE</h3>${(t.plan && t.plan.length) ? '' : `<button class="btn small" data-action="handoff" data-id="${t.id}">تفكيك إلى خطوات</button>`}</div>
    ${steps || '<div class="tiny muted">لا خطة بعد. زر التفكيك ينشئ خطوات مسندة للأدوار بالترتيب مع اعتماديات.</div>'}

    <div class="section-h"><h3>المخرجات (${dels.length})</h3><button class="btn small" data-action="add-deliverable" data-id="${t.id}">إضافة مخرج</button></div>
    ${dels.length ? `<div class="list">${dels.map(d => `<div class="item"><span class="grow"><span class="t">${esc(d.title)}</span><span class="s">${fmtDate(d.createdAt)} · ${esc(d.type)}</span></span>
      <button class="btn small ghost" data-action="view-deliverable" data-id="${d.id}">عرض</button></div>`).join('')}</div>` : '<div class="tiny muted">لا مخرجات محفوظة.</div>'}

    <div class="section-h"><h3>تغيير الحالة</h3></div>
    <div class="row">
      ${allowed.length ? allowed.map(s => `<button class="btn small ${s === 'completed' ? 'primary' : ''}" data-action="move-task" data-id="${t.id}" data-to="${s}">${C.STATUS[s]}</button>`).join('') : '<span class="tiny muted">لا انتقالات متاحة</span>'}
    </div>

    <div class="section-h"><h3>ملاحظات</h3></div>
    <textarea id="task-notes" placeholder="ملاحظات داخلية على المهمة">${esc(t.notes || '')}</textarea>
    <div class="row" style="justify-content:flex-end"><button class="btn small" data-action="save-notes" data-id="${t.id}">حفظ الملاحظات</button></div>

    <div class="section-h"><h3>سجل التغييرات</h3></div>
    <div class="list">${(t.history || []).slice().reverse().map(h => `<div class="item"><span class="grow">
      <span class="t">${h.from ? `${esc(C.STATUS[h.from] || h.from)} ← ${esc(C.STATUS[h.to] || h.to)}` : esc(h.note || 'إنشاء')}</span>
      <span class="s">${fmtDate(h.ts)} · ${esc(h.by || 'owner')}${h.note ? ' · ' + esc(h.note) : ''}</span></span></div>`).join('')}</div>`;
  openModal(t.title, html, { wide: true });
}

/* ---------------- projects ---------------- */

function viewProjects() {
  const html = `
  <div class="row between" style="margin-bottom:10px">
    <p class="muted tiny" style="margin:0">مساحة عمل لكل مشروع: مراحل، مهام، مخرجات، تقرير.</p>
    <button class="btn primary" data-action="new-project">مشروع جديد</button>
  </div>
  ${state.projects.length ? `<div class="grid auto">${state.projects.map(p => {
    const tasks = state.tasks.filter(t => t.projectId === p.id);
    const done = tasks.filter(t => t.status === 'completed').length;
    return `<div class="card">
      <div class="card-h"><h3 style="margin:0">${esc(p.name)}</h3><span class="pill ${p.status === 'active' ? 'in_progress' : 'cancelled'}">${p.status === 'active' ? 'نشط' : 'مغلق'}</span></div>
      <p class="tiny muted">${esc(p.goal || p.desc || 'لا وصف')}</p>
      <div class="tiny">${done}/${tasks.length} مهمة مكتملة</div>
      <div class="row" style="margin-top:10px"><a class="btn small" href="#/projects/${p.id}">فتح</a></div>
    </div>`;
  }).join('')}</div>` : emptyState('لا مشاريع بعد.', '<button class="btn primary" data-action="new-project">مشروع جديد</button>')}`;
  return { html };
}

async function viewProjectDetail(id) {
  const p = state.projects.find(x => x.id === id);
  if (!p) return { html: emptyState('المشروع غير موجود.') };
  const tasks = state.tasks.filter(t => t.projectId === id);
  const dels = state.deliverables.filter(d => d.projectId === id);
  const done = tasks.filter(t => t.status === 'completed').length;
  const html = `
  <div class="row" style="margin-bottom:10px"><a href="#/projects" class="btn small ghost">رجوع</a></div>
  <div class="card">
    <div class="card-h"><h2 style="margin:0">${esc(p.name)}</h2><span class="pill ${p.status === 'active' ? 'in_progress' : 'cancelled'}">${p.status === 'active' ? 'نشط' : 'مغلق'}</span></div>
    <p class="tiny">${esc(p.desc || '')}</p>
    <div class="note">الهدف: ${esc(p.goal || 'غير محدد')}</div>
    <dl class="kv" style="margin-top:10px">
      <dt>البداية</dt><dd>${fmtDay(p.startAt)}</dd>
      <dt>الموعد النهائي</dt><dd>${p.dueAt ? fmtDay(p.dueAt) : 'بدون'}</dd>
      <dt>التقدم</dt><dd>${done}/${tasks.length} مهمة مكتملة</dd>
    </dl>
    <div class="row" style="margin-top:10px">
      <button class="btn small" data-action="new-task" data-project="${p.id}">مهمة في المشروع</button>
      <button class="btn small ghost" data-action="project-report" data-id="${p.id}">تقرير المشروع</button>
      <button class="btn small ghost" data-action="close-project" data-id="${p.id}">${p.status === 'active' ? 'إغلاق المشروع' : 'إعادة فتح'}</button>
    </div>
  </div>
  <div class="grid k2" style="margin-top:12px">
    <section class="card">
      <div class="card-h"><h3>المراحل</h3></div>
      ${(p.milestones || []).map((m, i) => `<div class="item"><span class="grow"><span class="t">${i + 1}. ${esc(m.title)}</span></span>
        <span class="pill ${m.state === 'done' ? 'completed' : 'new'}">${m.state === 'done' ? 'مكتملة' : 'قيد الانتظار'}</span>
        <button class="btn small ghost" data-action="toggle-milestone" data-id="${p.id}" data-idx="${i}">${m.state === 'done' ? 'إرجاع' : 'إكمال'}</button></div>`).join('') || '<div class="tiny muted">لا مراحل.</div>'}
    </section>
    <section class="card">
      <div class="card-h"><h3>المهام</h3></div>
      ${tasks.length ? `<div class="list">${tasks.map(t => `<button class="item" data-action="open-task" data-id="${t.id}" style="width:100%;text-align:right;background:none;cursor:pointer">
        <span class="grow"><span class="t">${esc(t.title)}</span><span class="s">${esc(agentName(t.assigneeId))}</span></span>${taskPill(t)}</button>`).join('')}</div>` : '<div class="tiny muted">لا مهام.</div>'}
      <hr class="sep">
      <div class="card-h"><h3>المخرجات</h3></div>
      ${dels.length ? `<div class="list">${dels.map(d => `<div class="item"><span class="grow"><span class="t">${esc(d.title)}</span><span class="s">${fmtDate(d.createdAt)}</span></span></div>`).join('')}</div>` : '<div class="tiny muted">لا مخرجات.</div>'}
    </section>
  </div>`;
  return { html };
}

/* ---------------- ask the model ---------------- */

function fmtAnswer(t) {
  return esc(t)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\n/g, '<br>');
}

function askLogHtml(log) {
  if (!log.length) return emptyState('لسه مفيش أسئلة.');
  return log.slice(0, 8).map(a => `<div class="item"><span class="grow">
    <span class="t">${esc(a.q)}</span>
    <span class="s">${esc((a.a || '').slice(0, 140))}${(a.a || '').length > 140 ? '…' : ''}</span>
    <span class="s">${esc(a.provider || '')} · ${esc(a.model || '')} · ${a.ms || 0}ms · ${fmtDate(a.at)}</span></span></div>`).join('');
}

function taskResultHtml(r) {
  const who = r.roles.map(x => x.ar).join(' + ');
  return `<div class="card" style="margin-top:12px;background:#101d33">
    <div class="card-h"><h3>خطة التنفيذ</h3><span class="muted tiny">${esc(who)} · ${r.totalMs}ms</span></div>
    ${r.roles.map(x => `<div style="margin-bottom:16px">
      <div class="row" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><strong>${esc(x.ar)}</strong>
      <span class="muted tiny">${x.ok ? esc(x.provider || '') + ' · ' + esc(x.model || '') + ' · ' + (x.ms || 0) + 'ms' : 'الدور ده ما قدرش ينفذ'}</span></div>
      <div class="answer">${x.ok ? fmtAnswer(x.text || '') : '<span class="muted">مفيش مخرج من الدور ده في المحاولة اللي فاتت. جرّب تاني، أو اقسم المهمة على جزء أصغر.</span>'}</div></div>`).join('')}
  </div>`;
}

async function viewAsk() {
  const log = (await S.kvGet('askLog', [])) || [];
  const html = `
  <div class="card">
    <div class="card-h"><h2>اسأل الذكاء الاصطناعي</h2><span class="muted tiny">Gemini · عبر جسر المنصة</span></div>
    <p class="tiny muted" style="margin:0 0 10px">خانة واحدة: اكتب سؤال واضغط «اسأل» للرد السريع، أو اكتب مهمة واضغط «نفّذ كمهمة» فيختار الأدوار المناسبة من فريقك، وكل دور ينفذ الجزء بتاعه، والمهمة تتسجل في المهام وتستنى اعتمادك قبل أي نشر.</p>
    <form id="ask-form" class="stack">
      <textarea id="ask-text" class="input" rows="4" placeholder="مثال: اكتبلي خطة محتوى أسبوع لصفحة EBAA على لينكدإن" aria-label="سؤالك"></textarea>
      <div class="row" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <button class="btn primary" type="submit" id="ask-send">اسأل</button>
        <button class="btn" type="button" id="ask-run">نفّذ كمهمة</button>
        <span class="tiny muted" id="ask-state"></span>
      </div>
    </form>
    <div id="ask-answer"></div>
  </div>
  <div class="card" style="margin-top:12px">
    <div class="card-h"><h2>آخر الأسئلة</h2><span class="muted tiny">${log.length}</span></div>
    <div class="list" id="ask-log">${askLogHtml(log)}</div>
  </div>`;
  return {
    html,
    mount: (root) => {
      const form = $('#ask-form', root);
      const box = $('#ask-text', root);
      const out = $('#ask-answer', root);
      const st = $('#ask-state', root);
      const btn = $('#ask-send', root);
      const run = $('#ask-run', root);
      run.addEventListener('click', async () => {
        const text = box.value.trim();
        if (!text) { box.focus(); return; }
        run.disabled = true;
        btn.disabled = true;
        st.textContent = 'الأدوار بتشتغل…';
        out.innerHTML = '';
        try {
          const r = await SYNC.runTask(text);
          out.innerHTML = taskResultHtml(r);
          const task = await C.createTask({ title: text.slice(0, 120), desc: text }, { source: 'ask' });
          const done = r.roles.filter(x => x.ok);
          for (const role of done) {
            await C.addDeliverable(task.id, { title: 'مخرج ' + role.ar, body: role.text || '', type: 'نص' });
          }
          await C.requestApproval('publish', 'اعتماد ونشر: ' + task.title,
            'مخرج جاهز من: ' + done.map(x => x.ar).join(' + ') + (done.length < r.roles.length ? ' · أدوار ما نفذتش: ' + r.roles.filter(x => !x.ok).map(x => x.ar).join('، ') : ''), { taskId: task.id });
          out.insertAdjacentHTML('beforeend', `<div class="note" style="margin-top:12px">اتسجلت في المهام باسم «${esc(task.title)}»، والمخرج مستني اعتمادك في صفحة الموافقات قبل أي نشر. <a href="#/tasks">المهام</a> · <a href="#/approvals">الموافقات</a></div>`);
          st.textContent = 'تم';
        } catch (err) {
          st.textContent = '';
          out.innerHTML = `<div class="note warn" style="margin-top:12px">${esc(err.message)}</div>`;
        } finally {
          run.disabled = false;
          btn.disabled = false;
        }
      });
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const text = box.value.trim();
        if (!text) { box.focus(); return; }
        btn.disabled = true;
        st.textContent = 'بيجيب الرد…';
        out.innerHTML = '';
        try {
          const r = await SYNC.askModel(text);
          out.innerHTML = `<div class="card" style="margin-top:12px;background:#101d33">
            <div class="card-h"><h3>الرد</h3><span class="muted tiny">${esc(r.provider)} · ${esc(r.model)} · ${r.latencyMs}ms</span></div>
            <div class="answer">${fmtAnswer(r.text)}</div></div>`;
          st.textContent = 'تم';
          const log = (await S.kvGet('askLog', [])) || [];
          log.unshift({ q: text, a: r.text, provider: r.provider, model: r.model, ms: r.latencyMs, at: S.nowIso() });
          await S.kvSet('askLog', log.slice(0, 20));
          const lg = $('#ask-log', root);
          if (lg) lg.innerHTML = askLogHtml(log);
        } catch (err) {
          st.textContent = '';
          out.innerHTML = `<div class="note warn" style="margin-top:12px">${esc(err.message)}</div>`;
        } finally {
          btn.disabled = false;
        }
      });
    }
  };
}

/* ---------------- knowledge ---------------- */

const K_CACHE = 'knowledgeIndex';
const SRC_LABEL = { notion: 'نوشن', drive: 'درايف', site: 'الموقع' };

async function loadKnowledgeIndex(force) {
  if (!force) {
    const c = await S.kvGet(K_CACHE, null);
    if (c && c.data && Array.isArray(c.data.items) && c.data.items.length) return c;
  }
  const r = await SYNC.fetchKnowledge();
  const rec = { data: r.data, bytes: r.bytes, servedAt: r.servedAt, fetchedAt: S.nowIso() };
  await S.kvSet(K_CACHE, rec);
  return rec;
}

function searchKnowledge(items, q, src) {
  const words = (q || '').toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter(it => {
    if (src && it.source_type !== src) return false;
    if (!words.length) return true;
    const hay = [it.title, it.summary_ar, (it.tags || []).join(' '), it.content].join(' ').toLowerCase();
    return words.every(w => hay.indexOf(w) !== -1);
  });
}

function kItemHtml(it) {
  const body = it.summary_ar || it.content || '';
  return `<div class="item"><span class="grow">
    <span class="t">${esc(it.title)}</span>
    <span class="s">${esc(body.slice(0, 170))}${body.length > 170 ? '…' : ''}</span>
    <span class="s">${esc(SRC_LABEL[it.source_type] || it.source_type || '')} · ${fmtDate(it.updated_at)}${(it.tags || []).length ? ' · ' + esc((it.tags || []).slice(0, 3).join('، ')) : ''}</span></span>
    <button class="btn small ghost" data-kopen="${esc(it.id)}">اقرأ</button>
    ${it.source_url ? `<a class="btn small ghost" href="${esc(it.source_url)}" target="_blank" rel="noopener">المصدر ↗</a>` : ''}</div>`;
}

function viewKnowledge() {
  const html = `
  <div class="card">
    <div class="card-h"><h2>فهرس المعرفة</h2><span class="muted tiny" id="k-meta">—</span></div>
    <p class="tiny muted" style="margin:0 0 10px">الفهرس بيتبني من نوشن والدرايف والموقع، وبيتقرأ من الخادم بعد الدخول. البحث بيغطي العنوان والملخص والنص والوسوم.</p>
    <form id="k-search" class="row" style="display:flex;gap:8px;flex-wrap:wrap;margin:0">
      <input id="k-q" class="input" placeholder="ابحث… كلمة أو جملة" aria-label="بحث" style="flex:1;min-width:190px">
      <select id="k-src" class="input" aria-label="المصدر">
        <option value="">كل المصادر</option>
        <option value="notion">نوشن</option>
        <option value="drive">درايف</option>
        <option value="site">الموقع</option>
      </select>
      <button class="btn primary" type="submit">بحث</button>
      <button class="btn ghost" type="button" id="k-refresh">تحديث من الخادم</button>
    </form>
    <div id="k-results" class="list" style="margin-top:12px"></div>
  </div>
  <div class="card" style="margin-top:12px">
    <div class="card-h"><h2>ملاحظات محلية</h2><span class="muted tiny">${state.knowledge.length}</span></div>
    ${state.knowledge.length ? `<div class="list">${state.knowledge.map(k => `
      <div class="item"><span class="grow"><span class="t">${esc(k.title)}</span>
      <span class="s">${esc((k.body || '').slice(0, 120))}${(k.body || '').length > 120 ? '…' : ''}</span></span>
      <button class="btn small ghost" data-action="view-knowledge" data-id="${k.id}">عرض</button>
      <button class="btn small ghost" data-action="delete-knowledge" data-id="${k.id}">حذف</button></div>`).join('')}</div>`
      : emptyState('مفيش ملاحظات محلية. الفهرس الكبير فوق جاي من الخادم.')}
    <button class="btn ghost tiny-btn" data-action="new-knowledge" style="margin-top:8px">ملاحظة محلية جديدة</button>
  </div>`;
  return {
    html,
    mount: async (root) => {
      const res = $('#k-results', root);
      const meta = $('#k-meta', root);
      const q = $('#k-q', root);
      const src = $('#k-src', root);
      const form = $('#k-search', root);
      const refresh = $('#k-refresh', root);
      let items = [];
      let timer = null;
      let ms = null;
      const buildIndex = async () => {
        try {
          const mod = await import('https://cdn.jsdelivr.net/npm/minisearch@7.2.0/dist/es/index.js');
          const MiniSearch = mod.default || mod.MiniSearch;
          ms = new MiniSearch({
            fields: ['title', 'summary_ar', 'content', 'tags'],
            storeFields: ['id'],
            searchOptions: { boost: { title: 3, tags: 2 }, fuzzy: 0.2, prefix: true }
          });
          ms.addAll(items.map(it => ({
            id: it.id, title: it.title || '', summary_ar: it.summary_ar || '',
            content: it.content || '', tags: (it.tags || []).join(' ')
          })));
        } catch (err) {
          ms = null;
        }
      };
      const paint = () => {
        const qv = q.value.trim();
        let hits;
        if (qv && ms) {
          const byId = new Map(items.map(it => [it.id, it]));
          hits = ms.search(qv)
            .map(r => byId.get(r.id))
            .filter(Boolean)
            .filter(it => !src.value || it.source_type === src.value);
        } else {
          hits = searchKnowledge(items, q.value, src.value);
        }
        res.innerHTML = hits.length
          ? hits.slice(0, 40).map(kItemHtml).join('')
          : emptyState(items.length ? 'مفيش نتائج للبحث ده.' : 'الفهرس لسه مجاش من الخادم.');
        if (items.length) meta.textContent = `${items.length} مدخل · ظاهر ${Math.min(hits.length, 40)}`;
      };
      const load = async (force) => {
        meta.textContent = 'بيجيب الفهرس من الخادم…';
        res.innerHTML = '';
        try {
          const rec = await loadKnowledgeIndex(force);
          items = (rec.data && rec.data.items) || [];
          const counts = (rec.data && rec.data.counts) || {};
          meta.textContent = `${items.length} مدخل · نوشن ${counts.notion || 0} · درايف ${counts.drive || 0} · الموقع ${counts.site || 0}`;
          await buildIndex();
          paint();
        } catch (err) {
          meta.textContent = 'تعذر تحميل الفهرس';
          res.innerHTML = `<div class="note warn">مش قدرت أجيب فهرس المعرفة: ${esc(err.message)}</div>`;
        }
      };
      form.addEventListener('submit', (e) => { e.preventDefault(); paint(); });
      q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(paint, 180); });
      src.addEventListener('change', paint);
      refresh.addEventListener('click', () => load(true));
      res.addEventListener('click', (e) => {
        const b = e.target.closest('[data-kopen]');
        if (!b) return;
        const it = items.find(x => x.id === b.dataset.kopen);
        if (!it) return;
        openModal(it.title, `<p class="tiny muted">${esc(SRC_LABEL[it.source_type] || it.source_type || '')} · ${fmtDate(it.updated_at)}</p>
          <div class="answer">${esc(it.content || it.summary_ar || '')}</div>
          ${it.source_url ? `<p><a href="${esc(it.source_url)}" target="_blank" rel="noopener">فتح المصدر ↗</a></p>` : ''}`);
      });
      await load(false);
    }
  };
}

/* ---------------- automation ---------------- */

function viewAutomation() {
  const html = `
  <div class="note">المحرك ينفّذ القواعد داخل التطبيق أثناء فتحه وبعد كل إجراء. لا يوجد تشغيل في الخلفية ولا مهام مجدولة على خادم، وهذا مذكور صراحة لأن المنصة تعمل بلا خادم.</div>
  <div class="row between" style="margin:12px 0">
    <h2 style="margin:0">القواعد (${state.workflows.length})</h2>
    <button class="btn small ghost" data-action="run-all-rules">تشغيل الفحص الآن</button>
  </div>
  <div class="grid auto">
    ${state.workflows.map(w => `
      <div class="card">
        <div class="card-h"><h3 style="margin:0">${esc(w.name)}</h3>
          <span class="pill ${w.status === 'active' ? 'completed' : 'off'}">${w.status === 'active' ? 'مفعلة' : 'موقوفة'}</span></div>
        <p class="tiny muted">${esc(w.desc)}</p>
        <dl class="kv tiny">
          <dt>المشغّل</dt><dd>${esc(w.trigger)}</dd>
          <dt>آخر تشغيل</dt><dd>${w.lastRun ? fmtDate(w.lastRun) : 'لم تعمل بعد'}</dd>
        </dl>
        <div class="row" style="margin-top:8px">
          <button class="btn small ghost" data-action="toggle-rule" data-id="${w.id}">${w.status === 'active' ? 'إيقاف' : 'تفعيل'}</button>
        </div>
      </div>`).join('')}
  </div>
  <div class="section-h"><h2>سجل التنفيذ</h2><span class="muted tiny">${state.runs.length} عملية</span></div>
  ${state.runs.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>القاعدة</th><th>المشغّل</th><th>النتيجة</th><th>الوقت</th></tr></thead>
    <tbody>${state.runs.slice(0, 40).map(r => `<tr><td>${esc(state.workflows.find(w => w.id === r.ruleId)?.name || r.ruleId)}</td><td>${esc(r.trigger)}</td>
      <td>${r.ok ? '<span class="pill completed">ناجحة</span>' : '<span class="pill blocked">فاشلة</span>'} ${esc(r.detail || '')}</td><td class="tiny">${fmtDate(r.ts)}</td></tr>`).join('')}</tbody></table></div>`
  : emptyState('لا تنفيذات مسجلة بعد.')}`;
  return { html };
}

/* ---------------- reports ---------------- */

async function viewReports() {
  const stats = C.computeStats(state.tasks, state.projects);
  const daily = await C.dailyReport();
  const perAgent = state.agents.map(a => {
    const mine = state.tasks.filter(t => t.assigneeId === a.id);
    return {
      name: a.ar || a.name, open: mine.filter(t => !['completed', 'cancelled'].includes(t.status)).length,
      completed: mine.filter(t => t.status === 'completed').length,
      returns: mine.reduce((n, t) => n + (t.returnCount || 0), 0)
    };
  });
  const contentByStatus = ['draft', 'approved', 'published'].map(s => ({ s, n: state.content.filter(c => c.status === s).length }));
  const failures = state.runs.filter(r => !r.ok);
  const html = `
  <div class="row between" style="margin-bottom:10px">
    <p class="muted tiny" style="margin:0">كل رقم هنا محسوب من سجلات المنصة. لا توجد أرقام تقديرية.</p>
    <button class="btn small" data-action="export-report">تصدير التقرير (JSON)</button>
  </div>
  <div class="grid k4">
    <div class="stat"><div class="n">${stats.completed}</div><div class="l">مهام مكتملة</div></div>
    <div class="stat warn"><div class="n">${stats.overdue}</div><div class="l">متأخرة</div></div>
    <div class="stat"><div class="n">${stats.reworkRate}%</div><div class="l">معدل الإرجاع</div></div>
    <div class="stat bad"><div class="n">${failures.length}</div><div class="l">عمليات أتمتة فاشلة</div></div>
  </div>

  <section class="card" style="margin-top:12px">
    <div class="card-h"><h2>التقرير اليومي</h2><span class="muted tiny">${fmtDate(daily.generatedAt)}</span></div>
    <ul class="tiny" style="margin:0;padding-inline-start:18px">${daily.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>
  </section>

  <section class="card" style="margin-top:12px">
    <div class="card-h"><h2>أداء الأدوار</h2></div>
    <table class="table"><thead><tr><th>الدور</th><th>مفتوح</th><th>مكتمل</th><th>إرجاع</th></tr></thead>
    <tbody>${perAgent.map(a => `<tr><td>${esc(a.name)}</td><td>${a.open}</td><td>${a.completed}</td><td>${a.returns}</td></tr>`).join('')}</tbody></table>
  </section>

  <div class="grid k2" style="margin-top:12px">
    <section class="card">
      <div class="card-h"><h2>إنتاج المحتوى</h2></div>
      <table class="table"><tbody>${contentByStatus.map(c => `<tr><td>${c.s === 'draft' ? 'مسودة' : c.s === 'approved' ? 'معتمد' : 'منشور'}</td><td>${c.n}</td></tr>`).join('')}</tbody></table>
      <div class="tiny muted" style="margin-top:6px">إجمالي المحتوى المسجل: ${state.content.length}</div>
    </section>
    <section class="card">
      <div class="card-h"><h2>شبكة YouTube</h2></div>
      <div class="tiny muted">القنوات المسجلة: ${state.channels.length}</div>
      <div class="tiny muted">فيديوهات مسجلة: ${state.channels.reduce((n, c) => n + (c.videos || 0), 0)}</div>
      <div class="tiny muted">منشورة: ${state.channels.reduce((n, c) => n + (c.published || 0), 0)}</div>
      <div class="note warn" style="margin-top:8px">الأرقام هنا من إدخال يدوي داخل المنصة. لا يوجد اتصال بـ YouTube API في هذه النسخة، فلا تُقرأ إحصاءات القنوات تلقائيًا.</div>
    </section>
  </div>

  <section class="card" style="margin-top:12px">
    <div class="card-h"><h2>فشل الأتمتة والتكاملات</h2></div>
    ${failures.length ? `<div class="list">${failures.slice(0, 10).map(f => `<div class="item"><span class="grow"><span class="t">${esc(f.detail || 'فشل')}</span><span class="s">${esc(f.trigger)} · ${fmtDate(f.ts)}</span></span></div>`).join('')}</div>` : emptyState('لا إخفاقات مسجلة.')}
  </section>`;
  return { html };
}

/* ---------------- brand + youtube + studio ---------------- */

function viewBrand() {
  const html = `
  <div class="row between" style="margin-bottom:10px">
    <p class="muted tiny" style="margin:0">محتوى العلامة الشخصية: بحث، مقالات، منشورات، فيديو، موقع. لكل محتوى سجل مستقل.</p>
    <button class="btn primary" data-action="new-content">محتوى جديد</button>
  </div>
  ${state.content.length ? `<div class="list">${state.content.map(c => `
    <div class="card">
      <div class="card-h"><h3 style="margin:0">${esc(c.title)}</h3>
        <span class="pill ${c.status === 'approved' ? 'completed' : c.status === 'published' ? 'in_progress' : 'new'}">${c.status === 'draft' ? 'مسودة' : c.status === 'approved' ? 'معتمد' : 'منشور'}</span></div>
      <div class="tiny muted">${esc(c.platform)} · ${esc(c.type)} · ${esc(c.topic || 'بدون موضوع')}</div>
      <div class="row" style="margin-top:8px">
        <button class="btn small ghost" data-action="edit-content" data-id="${c.id}">تحرير</button>
        ${c.status === 'draft' ? `<button class="btn small" data-action="approve-content" data-id="${c.id}">اعتماد</button>` : ''}
        ${c.status === 'approved' ? `<button class="btn small" data-action="mark-published" data-id="${c.id}">تسجيل رابط النشر</button>` : ''}
        <span class="tiny muted">${c.url ? 'الرابط: ' + esc(c.url) : 'لا رابط نشر'}</span>
      </div>
    </div>`).join('')}</div>`
  : emptyState('لا محتوى مسجل. ابدأ بمقال أو منشور أو سكربت.', '<button class="btn primary" data-action="new-content">محتوى جديد</button>')}
  <div class="note" style="margin-top:12px">النشر على المنصات إجراء خارجي: المنصة تسجل الرابط والحالة، ولا تنشر تلقائيًا. النشر التلقائي يحتاج تكاملًا معتمدًا وموافقة صريحة.</div>`;
  return { html };
}

function viewYoutube() {
  const html = `
  <p class="muted tiny">عشر قنوات: قناة EBAA وتسع قنوات مستقلة. البيانات هنا مسجلة يدويًا؛ لا اتصال بـ YouTube API في هذه النسخة.</p>
  <div class="grid auto">
    ${state.channels.map(ch => {
      const chTasks = state.tasks.filter(t => (t.channelId === ch.id));
      return `<div class="card">
        <div class="card-h"><h3 style="margin:0">${esc(ch.name)}</h3><span class="pill ${ch.kind === 'ebaa' ? 'medium' : 'new'}">${ch.kind === 'ebaa' ? 'EBAA' : 'شبكة'}</span></div>
        <div class="tiny muted">${esc(ch.handle || '')}</div>
        <p class="tiny" style="margin-top:6px">${esc(ch.focus || '')}</p>
        <div class="tiny muted">الحالة: ${esc(ch.status || '—')} · مهام مرتبطة: ${chTasks.length}</div>
        <div class="row" style="margin-top:8px"><button class="btn small ghost" data-action="edit-channel" data-id="${ch.id}">تحرير</button></div>
      </div>`;
    }).join('')}
  </div>
  <div class="section-h"><h2>مراحل إنتاج الفيديو</h2></div>
  <div class="card"><div class="chips">${['اختيار الموضوع', 'البحث', 'السكربت', 'المراجعة', 'التعليق الصوتي', 'الإنتاج البصري', 'المونتاج', 'الثمبنيل', 'الميتاداتا', 'مراجعة نهائية', 'النشر', 'التحقق', 'مراجعة الأداء'].map(s => `<span class="pill">${s}</span>`).join('')}</div>
  <p class="tiny muted" style="margin-top:8px">هذه المراحل تُدار كمهام داخل المنصة. الفيديو لا يُعد منشورًا إلا بعد تسجيل رابط النشر والتحقق منه يدويًا.</p></div>`;
  return { html };
}

function viewStudio() {
  const briefs = state.knowledge.filter(k => ['Creative Brief', 'Design Brief', 'Brand Guidelines', 'SOP'].includes(k.category));
  const dels = state.deliverables;
  const html = `
  <div class="row between" style="margin-bottom:10px">
    <p class="muted tiny" style="margin:0">مساحة الإنتاج: ملخصات إبداعية، سكربتات، أصول، قوائم جودة.</p>
    <button class="btn primary" data-action="new-knowledge" data-cat="Creative Brief">ملخص إبداعي</button>
  </div>
  <div class="grid k2">
    <section class="card">
      <div class="card-h"><h3>الملخصات والأدلة</h3></div>
      ${briefs.length ? `<div class="list">${briefs.map(b => `<div class="item"><span class="grow"><span class="t">${esc(b.title)}</span><span class="s">${esc(b.category)}</span></span>
        <button class="btn small ghost" data-action="view-knowledge" data-id="${b.id}">عرض</button></div>`).join('')}</div>` : '<div class="tiny muted">لا ملخصات. أنشئ واحدًا من زر الأعلى.</div>'}
    </section>
    <section class="card">
      <div class="card-h"><h3>الأصول والمخرجات (${dels.length})</h3></div>
      ${dels.length ? `<div class="list">${dels.slice(0, 8).map(d => `<div class="item"><span class="grow"><span class="t">${esc(d.title)}</span><span class="s">${esc(d.type)} · ${fmtDate(d.createdAt)}</span></span>
        <button class="btn small ghost" data-action="view-deliverable" data-id="${d.id}">عرض</button></div>`).join('')}</div>` : '<div class="tiny muted">لا مخرجات محفوظة بعد.</div>'}
    </section>
  </div>
  <section class="card" style="margin-top:12px">
    <div class="card-h"><h3>قائمة الجودة قبل التسليم</h3></div>
    <div class="list">
      ${['الفكرة واضحة', 'الرسالة قوية', 'المعلومات دقيقة ومصادرها مذكورة', 'اللغة سليمة', 'التكوين البصري متوازن', 'الهوية متسقة (EBAA بالحروف اللاتينية)', 'مناسب للمنصة', 'غير مكرر', 'يوجد مخرج نهائي قابل للاستخدام'].map((q, i) => `<label class="item" style="cursor:pointer"><input type="checkbox" data-qc="${i}"> <span class="grow tiny">${q}</span></label>`).join('')}
    </div>
  </section>`;
  return { html };
}

/* ---------------- chat ---------------- */

async function viewChat() {
  const msgs = (await S.all('chat')).sort((a, b) => (a.ts < b.ts ? -1 : 1));
  const html = `
  <div class="note warn">هذه المحادثة تعمل بمحرك قواعد داخل المتصفح. لا يوجد موديل ذكاء اصطناعي متصل، والردود مبنية على أوامر وكلمات مفتاحية معروفة فقط. ربط موديل حقيقي يحتاج خادمًا وسيطًا ومفتاحًا، وهو غير مفعّل في هذه النسخة.</div>
  <div class="chat-wrap" style="margin-top:10px">
    <div class="chat-log" id="chat-log">
      ${msgs.length ? msgs.map(m => `<div class="msg ${m.role === 'owner' ? 'me' : 'core'}"><span class="who">${m.role === 'owner' ? 'المالك' : 'EBAA CORE'} · ${fmtDate(m.ts)}</span>${esc(m.text)}</div>`).join('')
      : `<div class="msg core"><span class="who">EBAA CORE</span>مرحبًا. اكتب "مساعدة" لعرض الأوامر المتاحة، أو "مهمة: عنوان المهمة" لإنشاء مهمة فورًا.</div>`}
    </div>
    <form class="chat-input" id="chat-form">
      <input id="chat-text" placeholder="اكتب أمرًا… مثال: مهمة: تجهيز مقال عن ثغرات API" autocomplete="off" aria-label="نص الرسالة">
      <button class="btn primary" type="submit">إرسال</button>
    </form>
  </div>`;
  return {
    html,
    mount: (root) => {
      const log = $('#chat-log', root);
      const form = $('#chat-form', root);
      const input = $('#chat-text', root);
      log.scrollTop = log.scrollHeight;
      const add = (role, text) => {
        const d = document.createElement('div');
        d.className = 'msg ' + (role === 'owner' ? 'me' : 'core');
        d.innerHTML = `<span class="who">${role === 'owner' ? 'المالك' : 'EBAA CORE'} · ${fmtDate(S.nowIso())}</span>${esc(text)}`;
        log.appendChild(d);
        log.scrollTop = log.scrollHeight;
      };
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const text = input.value.trim();
        if (!text) return;
        input.value = '';
        add('owner', text);
        await C.postChat('owner', text);
        try {
          const reply = await C.coreReply(text);
          add('core', reply.text);
          await C.postChat('core', reply.text, { taskId: reply.taskId || null });
        } catch (err) {
          add('core', 'خطأ في تنفيذ الأمر: ' + err.message);
        }
        refreshData();
      });
    }
  };
}

/* ---------------- approvals ---------------- */

function viewApprovals() {
  const pending = state.approvals.filter(a => a.status === 'pending');
  const decided = state.approvals.filter(a => a.status !== 'pending');
  const html = `
  <div class="note">وضع الموافقات الحالي: <strong>${esc((state.prefs.approvalMode === 'draft' ? 'مسودة فقط' : state.prefs.approvalMode === 'autonomous' ? 'تنفيذ ذاتي للمهام الروتينية' : 'موافقة مطلوبة للإجراءات الخارجية'))}</strong>. لا توجد في هذه النسخة إجراءات خارجية قابلة للتنفيذ (نشر، إرسال، إنفاق)، لذلك تبقى الطلبات مسجلة وقراراتها محفوظة في سجل التدقيق.</div>
  <div class="section-h"><h2>طلبات معلقة (${pending.length})</h2></div>
  ${pending.length ? `<div class="list">${pending.map(a => `<div class="card">
      <div class="card-h"><h3 style="margin:0">${esc(a.title)}</h3><span class="pill waiting_review">${esc(a.kind)}</span></div>
      <p class="tiny">${esc(a.detail || '')}</p>
      <div class="tiny muted">طُلب: ${fmtDate(a.createdAt)}</div>
      <div class="row" style="margin-top:8px">
        <button class="btn small primary" data-action="decide-approval" data-id="${a.id}" data-decision="approved">موافقة</button>
        <button class="btn small danger" data-action="decide-approval" data-id="${a.id}" data-decision="rejected">رفض</button>
      </div></div>`).join('')}</div>` : emptyState('لا طلبات معلقة.')}
  <div class="section-h"><h2>قرارات سابقة (${decided.length})</h2></div>
  ${decided.length ? `<div class="list">${decided.map(a => `<div class="item"><span class="grow"><span class="t">${esc(a.title)}</span>
    <span class="s">${esc(a.kind)} · ${fmtDate(a.decidedAt)}${a.decisionNote ? ' · ' + esc(a.decisionNote) : ''}</span></span>
    <span class="pill ${a.status === 'approved' ? 'completed' : 'blocked'}">${a.status === 'approved' ? 'موافقة' : 'رفض'}</span></div>`).join('')}</div>`
  : emptyState('لا قرارات سابقة.')}`;
  return { html };
}

/* ---------------- notifications ---------------- */

function viewNotifications() {
  const types = ['task_assigned', 'task_completed', 'task_blocked', 'deliverable_ready', 'approval_required', 'integration_failed', 'workflow_failed', 'project_deadline', 'daily_report'];
  const prefs = state.prefs.notifications || {};
  const html = `
  <div class="row between" style="margin-bottom:10px">
    <h2 style="margin:0">الإشعارات (${state.notifications.length})</h2>
    <button class="btn small ghost" data-action="read-all">تعليم الكل كمقروء</button>
  </div>
  ${state.notifications.length ? `<div class="list">${state.notifications.map(n => `
    <div class="card" style="${n.read ? 'opacity:.72' : ''}">
      <div class="card-h"><h3 style="margin:0">${esc(n.title)}</h3><span class="pill ${n.read ? 'off' : 'in_progress'}">${n.read ? 'مقروء' : 'جديد'}</span></div>
      <p class="tiny">${esc(n.body)}</p>
      <div class="tiny muted">${esc(n.type)} · ${fmtDate(n.createdAt)}</div>
      <div class="row" style="margin-top:8px">
        ${n.meta?.taskId ? `<button class="btn small" data-action="open-task" data-id="${n.meta.taskId}">فتح المهمة</button>` : ''}
        ${n.meta?.approvalId ? `<a class="btn small" href="#/approvals">مراجعة الطلب</a>` : ''}
        <button class="btn small ghost" data-action="mark-notification" data-id="${n.id}">تعليم كمقروء</button>
        <button class="btn small ghost" data-action="dismiss-notification" data-id="${n.id}">إخفاء</button>
      </div>
    </div>`).join('')}</div>` : emptyState('لا إشعارات.')}
  <section class="card" style="margin-top:12px">
    <div class="card-h"><h3>إعدادات الإشعارات</h3></div>
    <div class="grid k2">
      ${types.map(t => `<label class="item" style="cursor:pointer"><input type="checkbox" data-notif="${t}" ${prefs[t] === false ? '' : 'checked'}> <span class="grow tiny">${esc(t)}</span></label>`).join('')}
    </div>
  </section>`;
  return {
    html,
    mount: (root) => {
      $$('[data-notif]', root).forEach(cb => cb.addEventListener('change', async () => {
        const p = { ...(state.prefs.notifications || {}) };
        p[cb.dataset.notif] = cb.checked;
        state.prefs.notifications = p;
        await S.kvSet('prefs', state.prefs);
        toast('تم حفظ إعداد الإشعار', 'good');
      }));
    }
  };
}

/* ---------------- integrations ---------------- */

function viewIntegrations() {
  const connected = state.integrations.filter(i => i.status === 'connected').length;
  const html = `
  <div class="note warn">${connected} من ${state.integrations.length} تكاملًا متصل. كل ما يظهر أدناه بحالة "غير متصل" هو غير متصل فعلًا، ولا تستخدمه المنصة ولا تدّعي نجاحه. التفعيل يحتاج مفتاحًا وخادمًا وسيطًا (النسخة الحالية بلا خادم).</div>
  <div class="grid auto" style="margin-top:12px">
    ${state.integrations.map(i => `
      <div class="card">
        <div class="card-h"><h3 style="margin:0">${esc(i.name)}</h3>
          <span class="pill off">غير متصل</span></div>
        <div class="tiny muted">${esc(i.category)}</div>
        <div class="tiny" style="margin-top:6px">الإجراءات المتاحة عند التفعيل: ${(i.actions || []).map(esc).join(' · ')}</div>
        <div class="tiny muted" style="margin-top:6px">آخر تشغيل ناجح: ${i.lastRun ? fmtDate(i.lastRun) : 'لا يوجد'} · آخر خطأ: ${i.lastError ? esc(i.lastError) : 'لا يوجد'}</div>
        <div class="row" style="margin-top:8px">
          <button class="btn small" data-action="integration-info" data-id="${i.id}">كيف أفعّله</button>
          <button class="btn small ghost" data-action="integration-test" data-id="${i.id}">اختبار الاتصال</button>
        </div>
      </div>`).join('')}
  </div>`;
  return { html };
}

/* ---------------- models ---------------- */

function viewModels() {
  const html = `
  <div class="note warn">لا يوجد موديل متصل بهذه النسخة. إضافة سجل موديل هنا تحفظ بياناته فقط، ولا تنشئ اتصالًا. أي اتصال حقيقي يحتاج خادمًا وسيطًا يحتفظ بالمفتاح خارج الواجهة.</div>
  <div class="row between" style="margin:12px 0">
    <h2 style="margin:0">الموديلات المسجلة (${state.models.length})</h2>
    <button class="btn primary" data-action="new-model">إضافة موديل</button>
  </div>
  <div class="grid auto">
    ${state.models.map(m => `<div class="card">
      <div class="card-h"><h3 style="margin:0">${esc(m.name)}</h3><span class="pill off">${esc(m.status === 'connected' ? 'متصل' : 'غير متصل')}</span></div>
      <dl class="kv tiny">
        <dt>المزود</dt><dd>${esc(m.provider)}</dd>
        <dt>الغرض</dt><dd>${esc(m.purpose || 'غير محدد')}</dd>
        <dt>حد الاستخدام</dt><dd>${m.limit ? esc(m.limit) : 'غير محدد'}</dd>
        <dt>الافتراضي</dt><dd>${m.default ? 'نعم' : 'لا'}</dd>
      </dl>
      <div class="row" style="margin-top:8px">
        <button class="btn small ghost" data-action="set-default-model" data-id="${m.id}">تعيين كافتراضي</button>
        <button class="btn small ghost" data-action="delete-model" data-id="${m.id}">حذف</button>
      </div>
    </div>`).join('')}
  </div>
  <section class="card" style="margin-top:12px">
    <div class="card-h"><h3>توجيه المهام (Model Routing)</h3></div>
    <p class="tiny muted" style="margin:0">قواعد التوجيه المحفوظة في المنصة: اختيار الموديل حسب نوع المهمة وتعقيدها. القواعد موجودة، لكنها لا تنفذ أي استدعاء حتى يتصل موديل حقيقي. في هذه النسخة يتم اختيار الدور والقسم بقواعد كلمات مفتاحية محلية.</p>
  </section>`;
  return { html };
}

/* ---------------- permissions + settings ---------------- */

export async function hashPass(code, salt) {
  const data = new TextEncoder().encode(salt + ':' + code);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

async function viewPermissions() {
  const auditRows = (await S.all('audit')).sort((a, b) => (a.ts < b.ts ? 1 : -1)).slice(0, 20);
  const html = `
  <div class="grid k2">
    <section class="card">
      <div class="card-h"><h2>وضع الموافقات</h2></div>
      <label class="f">الوضع الحالي
        <select id="approval-mode">
          <option value="draft" ${state.prefs.approvalMode === 'draft' ? 'selected' : ''}>Mode 1 — مسودة فقط (إنتاج وتجهيز)</option>
          <option value="approval_required" ${(state.prefs.approvalMode || 'approval_required') === 'approval_required' ? 'selected' : ''}>Mode 2 — موافقة مطلوبة (افتراضي)</option>
          <option value="autonomous" ${state.prefs.approvalMode === 'autonomous' ? 'selected' : ''}>Mode 3 — تنفيذ ذاتي للمهام الروتينية</option>
        </select>
      </label>
      <p class="tiny muted" style="margin-top:8px">في كل الأوضاع: لا حذف نهائي، ولا إرسال خارجي، ولا نشر، ولا إنفاق بدون صلاحية صريحة. هذه النسخة لا تنفذ إجراءات خارجية أصلًا.</p>
      <div class="row" style="margin-top:8px"><button class="btn small primary" data-action="save-approval-mode">حفظ الوضع</button></div>
    </section>
    <section class="card">
      <div class="card-h"><h2>قفل المالك</h2></div>
      <p class="tiny muted">قفل اختياري برمز دخول. الرمز يُحفظ كبصمة SHA-256 مع ملح، ولا يُخزن كنص. القفل يمنع الفتح العابر على نفس الجهاز، ولا يشفّر البيانات.</p>
      <div class="row"><button class="btn small" data-action="set-passcode">${state.prefs.passcode ? 'تغيير الرمز' : 'تعيين رمز'}</button>
        ${state.prefs.passcode ? '<button class="btn small ghost" data-action="remove-passcode">إزالة الرمز</button>' : ''}</div>
    </section>
  </div>

  <section class="card" style="margin-top:12px">
    <div class="card-h"><h2>صلاحيات الأدوار</h2></div>
    <table class="table"><thead><tr><th>الدور</th><th>الصلاحيات</th><th>الحالة</th></tr></thead>
    <tbody>${state.agents.map(a => `<tr><td>${esc(a.ar || a.name)}</td><td class="tiny">${(a.permissions || []).map(esc).join(' · ')}</td><td>${a.enabled ? 'مفعل' : 'موقوف'}</td></tr>`).join('')}</tbody></table>
  </section>

  <section class="card" style="margin-top:12px">
    <div class="card-h"><h2>سجل التدقيق</h2><span class="muted tiny">آخر ${auditRows.length} إجراء</span></div>
    ${auditRows.length ? `<table class="table"><thead><tr><th>الإجراء</th><th>التفاصيل</th><th>الوقت</th></tr></thead>
      <tbody>${auditRows.map(r => `<tr><td>${esc(r.action)}</td><td class="tiny">${esc(JSON.stringify(r.detail || {}).slice(0, 120))}</td><td class="tiny">${fmtDate(r.ts)}</td></tr>`).join('')}</tbody></table>`
    : emptyState('لا إجراءات حساسة مسجلة بعد.')}
  </section>`;
  return {
    html,
    mount: (root) => {
      const sel = $('#approval-mode', root);
      if (sel) sel.addEventListener('change', () => { state._approvalMode = sel.value; });
    }
  };
}

async function viewSettings() {
  let est = null;
  try { est = await navigator.storage?.estimate?.(); } catch (e) { est = null; }
  const backups = await S.listBackups();
  const html = `
  <div class="grid k2">
    <section class="card">
      <div class="card-h"><h2>العرض</h2></div>
      <label class="item" style="cursor:pointer"><input type="checkbox" id="pref-3d" ${state.prefs.mode3d === false ? '' : 'checked'}> <span class="grow tiny">تفعيل تجربة 3D (يمكن إيقافها في أي وقت، وكل الوظائف تبقى متاحة في 2D)</span></label>
      <div class="tiny muted" style="margin-top:8px">${webglAvailable() ? 'WebGL متاح على هذا الجهاز.' : 'WebGL غير متاح على هذا الجهاز، سيُستخدم الوضع 2D.'}</div>
    </section>
    <section class="card">
      <div class="card-h"><h2>حالة التخزين</h2></div>
      <dl class="kv tiny">
        <dt>النوع</dt><dd>IndexedDB داخل المتصفح (بلا خادم)</dd>
        <dt>الحفظ بعد التحديث والإغلاق</dt><dd>نعم، ما دام المتصفح يحتفظ ببيانات الموقع</dd>
        <dt>المساحة المستخدمة</dt><dd>${est && est.usage != null ? (est.usage / 1024 / 1024).toFixed(2) + ' ميجابايت' : 'غير متاح'}</dd>
        <dt>عدد النسخ الاحتياطية</dt><dd>${backups.length}</dd>
      </dl>
      <div class="note warn" style="margin-top:8px">مسح بيانات المتصفح أو وضع التصفح الخاص يمحو البيانات. صدّر نسخة احتياطية بانتظام.</div>
    </section>
  </div>

  <section class="card" style="margin-top:12px">
    <div class="card-h"><h2>النسخ الاحتياطي والاستعادة</h2></div>
    <div class="row">
      <button class="btn small primary" data-action="export-data">تصدير JSON</button>
      <button class="btn small" data-action="import-data">استيراد JSON</button>
      <button class="btn small" data-action="backup-now">نسخة داخلية</button>
    </div>
    ${backups.length ? `<table class="table" style="margin-top:10px"><thead><tr><th>النسخة</th><th>الوقت</th><th>الحجم</th><th></th></tr></thead>
      <tbody>${backups.map(b => `<tr><td>${esc(b.label)}</td><td class="tiny">${fmtDate(b.ts)}</td><td class="tiny">${(b.size / 1024).toFixed(1)} ك.ب</td>
      <td><button class="btn small ghost" data-action="restore-backup" data-id="${b.id}">استعادة</button></td></tr>`).join('')}</tbody></table>` : '<p class="tiny muted" style="margin-top:8px">لا نسخ داخلية بعد.</p>'}
  </section>

  <section class="card" style="margin-top:12px">
    <div class="card-h"><h2>إعادة الضبط</h2></div>
    <p class="tiny muted">إعادة الضبط تحذف كل البيانات المحلية وتعيد التهيئة الأولية (الأدوار، الأقسام، القنوات). لا يمكن التراجع. صدّر نسخة أولًا.</p>
    <button class="btn small danger" data-action="reset-data">إعادة ضبط كاملة</button>
  </section>

  <section class="card" style="margin-top:12px">
    <div class="card-h"><h2>عن المنصة</h2></div>
    <dl class="kv tiny">
      <dt>الاسم</dt><dd>BELAL AUTOMATION LAB v1</dd>
      <dt>المقر</dt><dd>EBAA VIRTUAL HQ</dd>
      <dt>المالك</dt><dd>${esc(state.profile.owner || 'Engineer Belal Ayman Ahmed')}</dd>
      <dt>الإصدار</dt><dd>v1.0</dd>
      <dt>الاستضافة</dt><dd>GitHub Pages (ملفات ثابتة)</dd>
      <dt>الخادم</dt><dd>لا يوجد. كل المنطق يعمل في المتصفح.</dd>
      <dt>الموديلات</dt><dd>لا موديل متصل</dd>
    </dl>
  </section>`;
  return {
    html,
    mount: (root) => {
      const cb = $('#pref-3d', root);
      if (cb) cb.addEventListener('change', async () => {
        state.prefs.mode3d = cb.checked;
        state.mode3d = cb.checked;
        await S.kvSet('prefs', state.prefs);
        updateModeButton();
        toast(cb.checked ? 'تم تفعيل 3D' : 'تم إيقاف 3D، الوضع 2D يعمل بكل الوظائف', 'good');
      });
    }
  };
}

function viewMore() {
  return {
    html: `<div class="grid k2">${NAV.filter(n => !n.group).map(n => `<a class="card" href="#/${n.id}" style="display:block">
      <div class="row"><span class="avatar" style="background:#1d3355;color:#cfe0ff">${n.icon}</span>
      <span class="grow"><strong>${esc(n.label)}</strong></span></div></a>`).join('')}</div>`
  };
}

/* ---------------- tests ---------------- */

export const lastTestRun = { at: null, results: [] };

function viewTests() {
  const html = `
  <div class="note">هذه الاختبارات تُنفَّذ فعليًا على قاعدة البيانات المحلية: تنشئ سجلات، تتحقق منها، ثم تحذف ما أنشأته. لا نتائج مُعلنة مسبقًا.</div>
  <div class="row" style="margin:12px 0">
    <button class="btn primary" data-action="run-tests">تشغيل الاختبارات</button>
    <span class="muted tiny">${lastTestRun.at ? 'آخر تشغيل: ' + fmtDate(lastTestRun.at) : 'لم تُشغّل بعد في هذه الجلسة'}</span>
  </div>
  <div id="test-results">${lastTestRun.results.length ? renderTestResults() : emptyState('اضغط "تشغيل الاختبارات" لبدء الفحص.')}</div>
  <section class="card" style="margin-top:12px">
    <div class="card-h"><h3>ملاحظات على التغطية</h3></div>
    <ul class="tiny muted" style="margin:0;padding-inline-start:18px">
      <li>اختبار الهاتف هنا فحص بنيوي (viewport، شريط تنقل سفلي، أحجام أزرار). الفحص البصري على جهاز حقيقي يبقى مطلوبًا.</li>
      <li>اختبار الحفظ عبر إعادة التحميل يحتاج إعادة تحميل واحدة: شغّل الاختبار، أعد تحميل الصفحة، ثم شغّله مرة أخرى.</li>
      <li>اختبار التكامل يتحقق من أن المنصة تُظهر الفشل ولا تدّعي نجاح اتصال غير موجود.</li>
    </ul>
  </section>`;
  return { html };
}

function renderTestResults() {
  const rows = lastTestRun.results;
  const pass = rows.filter(r => r.pass).length;
  return `<div class="row" style="margin-bottom:8px">
      <span class="pill ${pass === rows.length ? 'completed' : 'waiting_review'}">${pass}/${rows.length} ناجح</span>
    </div>
    <div class="list">${rows.map(r => `<div class="card">
      <div class="card-h"><h3 style="margin:0">${esc(r.id)} — ${esc(r.name)}</h3>
        <span class="pill ${r.pass ? 'completed' : 'blocked'}">${r.pass ? 'ناجح' : 'لم ينجح'}</span></div>
      <p class="tiny" style="margin:0">${esc(r.detail)}</p></div>`).join('')}</div>`;
}

export async function runTests() {
  const results = [];
  const tag = 'test-' + Date.now().toString(36);
  const record = (id, name, pass, detail) => results.push({ id, name, pass: !!pass, detail });
  let createdAgent = null, createdTask = null, createdDeliverable = null, createdApproval = null;

  // T01 agent creation
  try {
    createdAgent = await C.createAgent({ name: 'وكيل ' + tag, ar: 'وكيل اختبار', title: 'اختبار', dept: 'workspace' });
    const back = await S.get('agents', createdAgent.id);
    const inList = (await C.listAgents()).some(a => a.id === createdAgent.id);
    await C.updateAgent(createdAgent.id, { title: 'اختبار معدل' });
    const after = await S.get('agents', createdAgent.id);
    record('T01', 'إنشاء وكيل وحفظه وتعديله', !!(back && inList && after.title === 'اختبار معدل'),
      `أُنشئ الوكيل ${createdAgent.id}، ظهر في القائمة: ${inList}، وحُفظ التعديل: ${after?.title === 'اختبار معدل'}.`);
  } catch (err) { record('T01', 'إنشاء وكيل وحفظه وتعديله', false, err.message); }

  // T02 task assignment
  try {
    createdTask = await C.createTask({ title: 'مهمة اختبار الإسناد ' + tag, desc: 'بحث وتوثيق' });
    const research = state.agents.find(a => a.code === 'research');
    await C.assignTask(createdTask.id, research.id);
    const t = await S.get('tasks', createdTask.id);
    const agent = await S.get('agents', research.id);
    record('T02', 'إنشاء مهمة وإسنادها وتحديث حالة الدور', t.assigneeId === research.id && agent.counters.open >= 1,
      `المسؤول المحفوظ: ${agent.ar || agent.name}، مهام الدور المفتوحة: ${agent.counters.open}، القسم المقترح: ${t.dept}.`);
  } catch (err) { record('T02', 'إنشاء مهمة وإسنادها وتحديث حالة الدور', false, err.message); }

  // T03 workflow + deliverable
  try {
    const t = await C.createTask({ title: 'مهمة اختبار المسار ' + tag });
    await C.transitionTask(t.id, 'in_progress', { note: 'بدء' });
    createdDeliverable = await C.addDeliverable(t.id, { title: 'مخرج اختبار', body: 'نص مخرج الاختبار', type: 'نص' });
    const afterDeliverable = await S.get('tasks', t.id);
    const reviewState = afterDeliverable.status;
    await C.transitionTask(t.id, 'completed', { completionReason: 'اختبار: مخرج محفوظ ومراجعة مسجلة' });
    const final = await S.get('tasks', t.id);
    const events = (await S.all('activity')).filter(e => e.entityId === t.id);
    record('T03', 'مسار المهمة: تنفيذ ثم مراجعة ثم إكمال', final.status === 'completed' && events.length >= 3 && !!final.deliverableId,
      `بعد إضافة المخرج أصبحت الحالة: ${C.STATUS[reviewState]}، ثم ${C.STATUS[final.status]}، والأحداث المسجلة: ${events.length}.`);
    await S.del('tasks', t.id);
  } catch (err) { record('T03', 'مسار المهمة: تنفيذ ثم مراجعة ثم إكمال', false, err.message); }

  // T04 persistence across reload
  try {
    const marker = (await S.kvGet('persistMarker', null)) || null;
    const seeded = (await S.all('agents')).length;
    if (!marker) {
      await S.kvSet('persistMarker', { count: 1, firstAt: S.nowIso() });
      record('T04', 'بقاء البيانات بعد إعادة تحميل الصفحة', false,
        `تمت كتابة علامة الحفظ الآن (المحاولة 1) مع ${seeded} وكيلًا محفوظًا. أعد تحميل الصفحة ثم شغّل الاختبارات مرة أخرى ليتأكد البقاء.`);
    } else {
      const count = (marker.count || 1) + 1;
      await S.kvSet('persistMarker', { count, firstAt: marker.firstAt });
      record('T04', 'بقاء البيانات بعد إعادة تحميل الصفحة', seeded > 0,
        `العلامة موجودة من جلسة سابقة (${marker.firstAt}) وهذه المحاولة رقم ${count}، و${seeded} وكيلًا محفوظًا ما زال مقروءًا.`);
    }
  } catch (err) { record('T04', 'بقاء البيانات بعد إعادة تحميل الصفحة', false, err.message); }

  // T05 mobile structure
  try {
    const viewport = document.querySelector('meta[name=viewport]')?.content || '';
    const bottom = document.querySelector('.bottom-nav');
    const links = bottom ? bottom.querySelectorAll('a').length : 0;
    const btn = document.querySelector('.btn');
    const btnH = btn ? parseFloat(getComputedStyle(btn).minHeight || '0') : 0;
    const pass = viewport.includes('width=device-width') && links >= 4 && btnH >= 34;
    record('T05', 'جاهزية واجهة الهاتف (فحص بنيوي)', pass,
      `viewport: ${viewport.includes('width=device-width')} · روابط التنقل السفلي: ${links} · أقل ارتفاع للزر: ${btnH}px · عرض الشاشة الحالي: ${window.innerWidth}px.`);
  } catch (err) { record('T05', 'جاهزية واجهة الهاتف (فحص بنيوي)', false, err.message); }

  // T06 integration failure honesty
  try {
    const int = state.integrations[0];
    let threw = false;
    try { await attemptIntegration(int.id); } catch (e) { threw = true; }
    const after = await S.get('integrations', int.id);
    const errs = (await S.all('activity')).filter(e => e.type === 'integration.error' && e.entityId === int.id);
    record('T06', 'فشل تكامل: إظهار الخطأ دون ادعاء نجاح', threw && after.status !== 'connected' && errs.length > 0,
      `محاولة الاتصال بـ ${int.name} رمت خطأً: ${threw}، الحالة بقيت "${after.status}"، وسُجل ${errs.length} خطأ.`);
  } catch (err) { record('T06', 'فشل تكامل: إظهار الخطأ دون ادعاء نجاح', false, err.message); }

  // T07 approval gate
  try {
    createdApproval = await C.requestApproval('نشر', 'اختبار موافقة ' + tag, 'طلب اختباري للتحقق من بوابة الموافقة');
    const before = await S.get('approvals', createdApproval.id);
    const grantedBefore = (await S.all('activity')).some(e => e.type === 'approval.granted' && e.entityId === createdApproval.id);
    await C.decideApproval(createdApproval.id, 'approved', 'موافقة اختبارية');
    const after = await S.get('approvals', createdApproval.id);
    const audit = (await S.all('audit')).some(a => a.action === 'approval.approved' && a.detail && a.detail.approvalId === createdApproval.id);
    record('T07', 'بوابة الموافقة: لا تنفيذ قبل الموافقة', before.status === 'pending' && !grantedBefore && after.status === 'approved' && audit,
      `قبل القرار: ${before.status} وبلا تنفيذ مسجل، وبعد القرار: ${after.status} مع قيد تدقيق: ${audit}.`);
  } catch (err) { record('T07', 'بوابة الموافقة: لا تنفيذ قبل الموافقة', false, err.message); }

  // cleanup
  try {
    if (createdTask) await S.del('tasks', createdTask.id);
    if (createdDeliverable) await S.del('deliverables', createdDeliverable.id);
    if (createdApproval) await S.del('approvals', createdApproval.id);
    if (createdAgent) { await S.put('agents', { ...createdAgent, enabled: false }); await S.del('agents', createdAgent.id); }
    await C.refreshAgentCounters();
  } catch (e) { /* cleanup failures are reported through the results above */ }

  lastTestRun.at = S.nowIso();
  lastTestRun.results = results;
  await S.logEvent('tests.run', `تشغيل الاختبارات: ${results.filter(r => r.pass).length}/${results.length} ناجح`);
  return results;
}

async function attemptIntegration(id) {
  const int = await S.get('integrations', id);
  if (!int) throw new Error('التكامل غير موجود');
  if (int.status === 'connected') return { ok: true };
  const msg = 'لا يوجد اتصال فعلي: النسخة الحالية بلا خادم وسيط وبلا مفتاح، لذلك لا يمكن تنفيذ أي طلب.';
  await S.put('integrations', { ...int, lastError: msg });
  await S.logEvent('integration.error', `فشل اختبار تكامل ${int.name}: ${msg}`, { entity: 'integration', entityId: id });
  await C.notify('integration_failed', 'فشل تكامل', `${int.name}: ${msg}`, { integrationId: id });
  throw new Error(msg);
}

/* ---------------- forms ---------------- */

function closeAllModals() { $('#modal-root').innerHTML = ''; }

function newTaskForm(projectId = '', presetAssignee = '') {
  const html = `
    ${field('عنوان المهمة', 'title', { required: true, full: true, placeholder: 'مثال: تجهيز مقال تقني عن ثغرات API' })}
    ${field('الوصف', 'desc', { type: 'textarea', full: true })}
    ${field('القسم', 'dept', { type: 'select', value: '', options: [{ value: '', label: 'اقتراح تلقائي بقواعد EBAA CORE' }, ...C.DEPARTMENTS.map(d => ({ value: d.id, label: d.ar }))] })}
    ${field('المسؤول', 'assigneeId', { type: 'select', value: presetAssignee, options: [{ value: '', label: 'اقتراح تلقائي حسب القسم' }, ...state.agents.map(a => ({ value: a.id, label: a.ar || a.name }))] })}
    ${field('الأولوية', 'priority', { type: 'select', value: '', options: [{ value: '', label: 'اقتراح تلقائي' }, ...Object.entries(C.PRIORITY).map(([k, v]) => ({ value: k, label: v }))] })}
    ${field('الموعد النهائي', 'dueAt', { type: 'date' })}
    ${field('المخرج المطلوب', 'requiredOutput', { full: true, placeholder: 'مثال: مقال 1200 كلمة مع المصادر' })}
    ${field('المشروع', 'projectId', { type: 'select', value: projectId, options: [{ value: '', label: 'بدون مشروع' }, ...state.projects.map(p => ({ value: p.id, label: p.name }))] })}`;
  formModal('مهمة جديدة', html, 'إنشاء المهمة', async (data) => {
    const task = await C.createTask({
      title: data.title, desc: data.desc, dept: data.dept || undefined,
      assigneeId: data.assigneeId || undefined, priority: data.priority || undefined,
      dueAt: data.dueAt ? new Date(data.dueAt + 'T12:00:00').toISOString() : null,
      requiredOutput: data.requiredOutput, projectId: data.projectId || null
    });
    closeAllModals();
    await render();
    toast('أُنشئت المهمة: ' + task.title, 'good');
    openTaskModal(task.id);
  }, { wide: true });
}

function newProjectForm() {
  const html = `
    ${field('اسم المشروع', 'name', { required: true, full: true })}
    ${field('الهدف', 'goal', { full: true })}
    ${field('الوصف', 'desc', { type: 'textarea', full: true })}
    ${field('تاريخ البداية', 'startAt', { type: 'date' })}
    ${field('الموعد النهائي', 'dueAt', { type: 'date' })}`;
  formModal('مشروع جديد', html, 'إنشاء المشروع', async (data) => {
    const p = await C.createProject({
      name: data.name, goal: data.goal, desc: data.desc,
      startAt: data.startAt ? new Date(data.startAt + 'T12:00:00').toISOString() : S.nowIso(),
      dueAt: data.dueAt ? new Date(data.dueAt + 'T12:00:00').toISOString() : null
    });
    closeAllModals(); await render();
    toast('أُنشئ المشروع: ' + p.name, 'good');
  }, { wide: true });
}

function newAgentForm() {
  const html = `
    ${field('الاسم (لاتيني)', 'name', { required: true, placeholder: 'RESEARCH ASSISTANT' })}
    ${field('الاسم العربي', 'ar')}
    ${field('المسمى الوظيفي', 'title')}
    ${field('القسم', 'dept', { type: 'select', options: C.DEPARTMENTS.map(d => ({ value: d.id, label: d.ar })) })}
    ${field('الوصف', 'desc', { type: 'textarea', full: true })}
    ${field('تعليمات التشغيل', 'instructions', { type: 'textarea', full: true })}`;
  formModal('وكيل جديد', html, 'إنشاء الوكيل', async (data) => {
    await C.createAgent({ name: data.name, ar: data.ar, title: data.title, dept: data.dept, desc: data.desc, instructions: data.instructions });
    closeAllModals(); await render();
    toast('أُنشئ الوكيل', 'good');
  }, { wide: true });
}

function editAgentForm(id) {
  const a = state.agents.find(x => x.id === id);
  if (!a) return;
  const html = `
    ${field('الاسم (لاتيني)', 'name', { required: true, value: a.name })}
    ${field('الاسم العربي', 'ar', { value: a.ar })}
    ${field('المسمى الوظيفي', 'title', { value: a.title })}
    ${field('القسم', 'dept', { type: 'select', value: a.dept, options: C.DEPARTMENTS.map(d => ({ value: d.id, label: d.ar })) })}
    ${field('اللون', 'color', { type: 'color', value: a.color || '#3f6fd8' })}
    ${field('الوصف', 'desc', { type: 'textarea', full: true, value: a.desc })}
    ${field('تعليمات التشغيل', 'instructions', { type: 'textarea', full: true, value: a.instructions })}
    ${field('الصلاحيات (مفصولة بفاصلة)', 'permissions', { full: true, value: (a.permissions || []).join(', ') })}
    ${field('المهارات (مفصولة بفاصلة)', 'skills', { full: true, value: (a.skills || []).join(', ') })}`;
  formModal('تعديل وكيل', html, 'حفظ', async (data) => {
    await C.updateAgent(id, {
      name: data.name, ar: data.ar, title: data.title, dept: data.dept, color: data.color,
      desc: data.desc, instructions: data.instructions,
      permissions: data.permissions.split(',').map(s => s.trim()).filter(Boolean),
      skills: data.skills.split(',').map(s => s.trim()).filter(Boolean)
    });
    closeAllModals(); await render();
    toast('تم حفظ بيانات الوكيل', 'good');
  }, { wide: true });
}

function assignTaskForm(agentId) {
  const open = state.tasks.filter(t => !['completed', 'cancelled'].includes(t.status));
  const html = `
    ${field('المهمة', 'taskId', { type: 'select', full: true, options: [{ value: '', label: 'مهمة جديدة…' }, ...open.map(t => ({ value: t.id, label: t.title }))] })}
    ${field('عنوان مهمة جديدة (إن اخترت "مهمة جديدة")', 'newTitle', { full: true })}`;
  formModal('إسناد مهمة', html, 'تنفيذ', async (data) => {
    if (data.taskId) {
      await C.assignTask(data.taskId, agentId);
      toast('تم الإسناد', 'good');
    } else if (data.newTitle) {
      const t = await C.createTask({ title: data.newTitle, assigneeId: agentId });
      toast('أُنشئت المهمة وأُسندت: ' + t.title, 'good');
    } else {
      throw new Error('اختر مهمة أو اكتب عنوان مهمة جديدة');
    }
    closeAllModals(); await render();
  });
}

function addDeliverableForm(taskId) {
  const html = `
    ${field('عنوان المخرج', 'title', { required: true, full: true })}
    ${field('النوع', 'type', { type: 'select', options: ['نص', 'مقال', 'سكربت', 'تقرير', 'قائمة تحقق', 'تصميم (وصف)', 'أخرى'].map(v => ({ value: v, label: v })) })}
    ${field('النص / المحتوى', 'body', { type: 'textarea', required: true, full: true })}`;
  formModal('إضافة مخرج', html, 'حفظ المخرج', async (data) => {
    await C.addDeliverable(taskId, { title: data.title, type: data.type, body: data.body });
    closeAllModals(); await render();
    toast('تم حفظ المخرج', 'good');
    openTaskModal(taskId);
  }, { wide: true });
}

function newKnowledgeForm(category = '') {
  const cats = ['Brand Guidelines', 'SOP', 'Agent Instructions', 'Research Report', 'Technical Documentation', 'Client Information', 'Lessons Learned', 'Approved Templates', 'Creative Brief', 'Design Brief', 'Project Document'];
  const html = `
    ${field('العنوان', 'title', { required: true, full: true })}
    ${field('التصنيف', 'category', { type: 'select', value: category, options: cats.map(c => ({ value: c, label: c })) })}
    ${field('المصدر', 'source', { placeholder: 'من أين جاءت المعلومة؟' })}
    ${field('المحتوى', 'body', { type: 'textarea', required: true, full: true })}`;
  formModal('مدخل معرفة جديد', html, 'حفظ', async (data) => {
    await S.put('knowledge', { title: data.title, category: data.category, source: data.source, body: data.body });
    await S.logEvent('knowledge.created', `مدخل معرفة: ${data.title}`, { entity: 'knowledge' });
    closeAllModals(); await render();
    toast('تم الحفظ في مركز المعرفة', 'good');
  }, { wide: true });
}

function newContentForm() {
  const html = `
    ${field('العنوان', 'title', { required: true, full: true })}
    ${field('الموضوع', 'topic', { full: true })}
    ${field('المنصة', 'platform', { type: 'select', options: ['الموقع', 'LinkedIn', 'X', 'Facebook', 'Instagram', 'Threads', 'TikTok', 'YouTube'].map(v => ({ value: v, label: v })) })}
    ${field('النوع', 'type', { type: 'select', options: ['مقال', 'منشور', 'سكربت فيديو', 'ثمبنيل', 'حملة'].map(v => ({ value: v, label: v })) })}
    ${field('المسودة', 'draft', { type: 'textarea', full: true })}`;
  formModal('محتوى جديد', html, 'حفظ', async (data) => {
    await C.createContent(data);
    closeAllModals(); await render();
    toast('تم إنشاء المحتوى', 'good');
  }, { wide: true });
}

function editContentForm(id) {
  const c = state.content.find(x => x.id === id);
  if (!c) return;
  const html = `
    ${field('العنوان', 'title', { required: true, full: true, value: c.title })}
    ${field('النسخة النهائية', 'final', { type: 'textarea', full: true, value: c.final })}
    ${field('رابط النشر (بعد النشر يدويًا)', 'url', { full: true, value: c.url })}`;
  formModal('تحرير المحتوى', html, 'حفظ', async (data) => {
    await S.put('content', { ...c, title: data.title, final: data.final, url: data.url });
    await S.logEvent('content.updated', `تحديث محتوى: ${data.title}`, { entity: 'content', entityId: id });
    closeAllModals(); await render();
    toast('تم الحفظ', 'good');
  }, { wide: true });
}

function editChannelForm(id) {
  const ch = state.channels.find(x => x.id === id);
  if (!ch) return;
  const html = `
    ${field('الاسم', 'name', { required: true, value: ch.name })}
    ${field('المعرّف', 'handle', { value: ch.handle })}
    ${field('الجمهور', 'audience', { type: 'textarea', full: true, value: ch.audience })}
    ${field('استراتيجية المحتوى', 'strategy', { type: 'textarea', full: true, value: ch.strategy })}
    ${field('الحالة', 'status', { value: ch.status })}`;
  formModal('تحرير قناة', html, 'حفظ', async (data) => {
    await C.updateChannel(id, data);
    closeAllModals(); await render();
    toast('تم حفظ القناة', 'good');
  }, { wide: true });
}

function newModelForm() {
  const html = `
    ${field('اسم الموديل', 'name', { required: true, full: true, placeholder: 'gemini-2.5-pro' })}
    ${field('المزود', 'provider', { type: 'select', options: C.MODEL_PROVIDERS.map(p => ({ value: p, label: p })) })}
    ${field('الغرض', 'purpose', { full: true, placeholder: 'كتابة، تحليل، مراجعة…' })}
    ${field('حد الاستخدام', 'limit', { placeholder: 'مثال: 100 طلب يوميًا' })}`;
  formModal('إضافة موديل', html + '<div class="note warn full" style="grid-column:1/-1">الحفظ هنا يسجل بيانات الموديل فقط. الحالة ستبقى "غير متصل" حتى يوجد خادم وسيط يتحقق من الاتصال فعليًا.</div>', 'حفظ السجل', async (data) => {
    await S.put('models', { provider: data.provider, name: data.name, purpose: data.purpose, limit: data.limit, status: 'not_connected', default: false });
    await S.logEvent('model.added', `سجل موديل: ${data.name} (غير متصل)`);
    closeAllModals(); await render();
    toast('تم حفظ السجل. الموديل غير متصل.', 'good');
  });
}

function passcodeForm() {
  const html = `
    ${field('الرمز الجديد', 'code', { type: 'password', required: true })}
    ${field('تأكيد الرمز', 'code2', { type: 'password', required: true })}`;
  formModal('تعيين رمز الدخول', html, 'حفظ', async (data) => {
    if (!data.code || data.code.length < 4) throw new Error('الرمز يجب أن يكون 4 خانات على الأقل');
    if (data.code !== data.code2) throw new Error('الرمزان غير متطابقين');
    const salt = Math.random().toString(36).slice(2, 10);
    const hash = await hashPass(data.code, salt);
    state.prefs.passcode = { salt, hash };
    await S.kvSet('prefs', state.prefs);
    await S.audit('passcode.set', {});
    closeAllModals(); await render();
    toast('تم تعيين رمز الدخول', 'good');
  });
}

function resetForm() {
  formModal('إعادة ضبط كاملة', `<div class="note warn" style="grid-column:1/-1">سيُحذف كل شيء: المهام، المشاريع، الوكلاء المضافون، المعرفة، السجلات. اكتب كلمة "حذف" للتأكيد.</div>${field('التأكيد', 'confirm', { required: true, full: true })}`, 'حذف كل البيانات', async (data) => {
    if (data.confirm.trim() !== 'حذف') throw new Error('لم تُكتب كلمة التأكيد بشكل صحيح');
    for (const store of S.STORES) await S.clear(store);
    await S.audit('data.reset', {});
    closeAllModals();
    location.hash = '#/dashboard';
    location.reload();
  });
}

/* ---------------- actions ---------------- */

export function updateModeButton() {
  const btn = $('#mode-btn');
  if (btn) btn.textContent = state.mode3d ? '3D' : '2D';
}

export async function handleAction(action, el) {
  const id = el?.dataset?.id;
  const id2 = el?.dataset?.dept;
  switch (action) {
    case 'toggle-drawer': {
      const d = $('#drawer');
      d.classList.toggle('hidden');
      return;
    }
    case 'new-task': newTaskForm(el?.dataset?.project || '', el?.dataset?.agent || ''); return;
    case 'new-project': newProjectForm(); return;
    case 'new-agent': newAgentForm(); return;
    case 'go-office': location.hash = '#/office'; return;
    case 'open-agent': { closeAllModals(); location.hash = '#/agents/' + id; return; }
    case 'open-task': openTaskModal(id); return;
    case 'open-approval': location.hash = '#/approvals'; return;
    case 'assign-task-to': assignTaskForm(id); return;
    case 'toggle-agent': {
      const a = state.agents.find(x => x.id === id);
      await C.updateAgent(id, { enabled: !a.enabled });
      await C.refreshAgentCounters();
      await render(); toast(a.enabled ? 'تم إيقاف الوكيل' : 'تم تفعيل الوكيل', 'good'); return;
    }
    case 'edit-agent': editAgentForm(id); return;
    case 'delete-agent': {
      if (!confirm('حذف الوكيل نهائيًا؟')) return;
      try { await C.deleteAgent(id); await render(); toast('تم الحذف', 'good'); }
      catch (err) { toast(err.message, 'bad'); }
      return;
    }
    case 'mode-3d': state.mode3d = true; state.prefs.mode3d = true; await S.kvSet('prefs', state.prefs); updateModeButton(); await render(); return;
    case 'mode-2d': state.mode3d = false; state.prefs.mode3d = false; await S.kvSet('prefs', state.prefs); updateModeButton(); await render(); return;
    case 'toggle-mode': {
      state.mode3d = !state.mode3d;
      state.prefs.mode3d = state.mode3d;
      await S.kvSet('prefs', state.prefs);
      updateModeButton();
      if (location.hash.includes('office')) await render();
      toast(state.mode3d ? 'الوضع ثلاثي الأبعاد' : 'الوضع ثنائي الأبعاد', 'good');
      return;
    }
    case 'reset-camera': if (state.office) state.office.resetView(); return;
    case 'focus-zone': {
      if (state.office && state.mode3d) state.office.focusZone(id2);
      else { taskFilter.dept = id2; location.hash = '#/tasks'; }
      return;
    }
    case 'handoff': {
      try { const subs = await C.handoff(id); await render(); toast(`أنشأ EBAA CORE ${subs.length} خطوات`, 'good'); openTaskModal(id); }
      catch (err) { toast(err.message, 'bad'); }
      return;
    }
    case 'add-deliverable': addDeliverableForm(id); return;
    case 'view-deliverable': {
      const d = state.deliverables.find(x => x.id === id);
      if (d) openModal(d.title, `<div class="tiny muted">${fmtDate(d.createdAt)} · ${esc(d.type)}</div><pre style="white-space:pre-wrap;font-family:inherit;font-size:.88rem">${esc(d.body)}</pre>`);
      return;
    }
    case 'move-task': {
      try {
        await C.transitionTask(id, el.dataset.to, { by: 'owner', note: 'تغيير من داخل المهمة' });
        closeAllModals(); await render(); toast('تم تحديث الحالة', 'good');
      } catch (err) { toast(err.message, 'bad'); }
      return;
    }
    case 'save-notes': {
      const notes = $('#task-notes')?.value || '';
      await C.updateTask(id, { notes });
      toast('تم حفظ الملاحظات', 'good'); return;
    }
    case 'toggle-milestone': {
      const p = state.projects.find(x => x.id === id);
      const idx = Number(el.dataset.idx);
      const ms = p.milestones.map((m, i) => i === idx ? { ...m, state: m.state === 'done' ? 'new' : 'done' } : m);
      await C.updateProject(id, { milestones: ms });
      await render(); return;
    }
    case 'close-project': {
      const p = state.projects.find(x => x.id === id);
      await C.updateProject(id, { status: p.status === 'active' ? 'closed' : 'active' });
      await render(); return;
    }
    case 'project-report': {
      const p = state.projects.find(x => x.id === id);
      const tasks = state.tasks.filter(t => t.projectId === id);
      const done = tasks.filter(t => t.status === 'completed').length;
      openModal('تقرير المشروع: ' + p.name, `<ul class="tiny" style="padding-inline-start:18px">
        <li>إجمالي المهام: ${tasks.length}</li><li>مكتملة: ${done}</li>
        <li>مفتوحة: ${tasks.filter(t => !['completed', 'cancelled'].includes(t.status)).length}</li>
        <li>متأخرة: ${tasks.filter(isOverdue).length}</li>
        <li>مخرجات محفوظة: ${state.deliverables.filter(d => d.projectId === id).length}</li></ul>`);
      return;
    }
    case 'new-knowledge': newKnowledgeForm(el?.dataset?.cat || ''); return;
    case 'view-knowledge': {
      const k = state.knowledge.find(x => x.id === id);
      if (k) openModal(k.title, `<div class="tiny muted">${esc(k.category)} · المصدر: ${esc(k.source || 'غير محدد')} · ${fmtDate(k.updatedAt)}</div><pre style="white-space:pre-wrap;font-family:inherit;font-size:.88rem">${esc(k.body)}</pre>`, { wide: true });
      return;
    }
    case 'delete-knowledge': {
      if (!confirm('حذف المدخل؟')) return;
      await S.del('knowledge', id); await S.logEvent('knowledge.deleted', 'حذف مدخل معرفة', { entity: 'knowledge', entityId: id });
      await render(); return;
    }
    case 'toggle-rule': {
      const w = state.workflows.find(x => x.id === id);
      await S.put('workflows', { ...w, status: w.status === 'active' ? 'paused' : 'active' });
      await render(); toast('تم تحديث حالة القاعدة', 'good'); return;
    }
    case 'run-all-rules': {
      await C.scanOverdue();
      const res = await C.runRules('app.open', {});
      await render();
      toast(`فُحصت القواعد: ${res.length} قاعدة نُفذت`, 'good'); return;
    }
    case 'export-report': {
      const stats = C.computeStats(state.tasks, state.projects);
      const daily = await C.dailyReport();
      S.download('ebaa-report-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify({ stats, daily }, null, 2));
      return;
    }
    case 'new-content': newContentForm(); return;
    case 'edit-content': editContentForm(id); return;
    case 'approve-content': {
      try { await C.approveContent(id); await render(); toast('تم اعتماد المحتوى', 'good'); }
      catch (err) { toast(err.message, 'bad'); }
      return;
    }
    case 'mark-published': {
      const c = state.content.find(x => x.id === id);
      openModal('تسجيل النشر', `<form class="stack" id="pub-form">
        ${field('رابط النشر', 'url', { required: true, full: true, placeholder: 'https://…' })}
        <div class="note warn">تسجيل الرابط يعني أنك نشرت يدويًا. المنصة لا تنشر تلقائيًا.</div>
        <div class="row" style="justify-content:flex-end"><button class="btn primary" type="submit">حفظ</button></div></form>`, {
        mount: (root, close) => {
          $('#pub-form', root).addEventListener('submit', async (e) => {
            e.preventDefault();
            const url = $('#f-url', root).value.trim();
            await S.put('content', { ...c, url, status: 'published', publishedAt: S.nowIso(), verification: 'مسجل يدويًا' });
            await S.logEvent('content.published', `تسجيل رابط نشر: ${c.title}`, { entity: 'content', entityId: id });
            close(); await render(); toast('تم تسجيل النشر', 'good');
          });
        }
      });
      return;
    }
    case 'edit-channel': editChannelForm(id); return;
    case 'decide-approval': {
      try {
        await C.decideApproval(id, el.dataset.decision, '');
        await render(); toast('تم تسجيل القرار', 'good');
      } catch (err) { toast(err.message, 'bad'); }
      return;
    }
    case 'read-all': {
      for (const n of state.notifications) await C.markNotification(n.id, { read: true });
      await render(); return;
    }
    case 'mark-notification': await C.markNotification(id, { read: true }); await render(); return;
    case 'dismiss-notification': await C.markNotification(id, { dismissed: true }); await render(); return;
    case 'integration-info': {
      const i = state.integrations.find(x => x.id === id);
      openModal('تفعيل ' + i.name, `<p class="tiny">${esc(i.note)}</p>
        <div class="note warn">التفعيل الحقيقي يحتاج: مفتاح أو OAuth، وخادمًا وسيطًا يحتفظ بالسر خارج الواجهة، ثم اختبار اتصال ناجح يسجله النظام. أي طريقة أخرى ستكون ادعاءً.</div>
        <p class="tiny muted">في هذه النسخة يمكنك تسجيل الطلب فقط، وسيُحفظ في سجل التدقيق.</p>
        <button class="btn primary small" data-action="request-integration" data-id="${id}">تسجيل طلب تفعيل</button>`);
      return;
    }
    case 'request-integration': {
      const i = state.integrations.find(x => x.id === id);
      await C.requestApproval('تفعيل تكامل', 'تفعيل ' + i.name, 'طلب تفعيل تكامل يحتاج مفتاحًا وخادمًا وسيطًا.', { integrationId: id });
      closeAllModals(); toast('سُجل الطلب في الموافقات', 'good'); return;
    }
    case 'integration-test': {
      try { await attemptIntegration(id); toast('متصل', 'good'); }
      catch (err) { toast(err.message, 'bad'); await render(); }
      return;
    }
    case 'new-model': newModelForm(); return;
    case 'set-default-model': {
      for (const m of state.models) await S.put('models', { ...m, default: m.id === id });
      await render(); toast('تم التعيين (السجل غير متصل)', 'good'); return;
    }
    case 'delete-model': {
      await S.del('models', id); await render(); return;
    }
    case 'save-approval-mode': {
      const val = $('#approval-mode')?.value || state._approvalMode || 'approval_required';
      state.prefs.approvalMode = val;
      await S.kvSet('prefs', state.prefs);
      await S.audit('approval_mode.set', { mode: val });
      toast('تم حفظ وضع الموافقات', 'good'); return;
    }
    case 'set-passcode': passcodeForm(); return;
    case 'remove-passcode': {
      state.prefs.passcode = null;
      await S.kvSet('prefs', state.prefs);
      await S.audit('passcode.removed', {});
      sessionStorage.removeItem('hq_unlocked');
      await render(); toast('تم إزالة رمز الدخول', 'good'); return;
    }
    case 'export-data': {
      const payload = await S.exportAll();
      S.download('ebaa-hq-backup-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.json', JSON.stringify(payload, null, 2));
      await S.logEvent('data.export', 'تصدير نسخة احتياطية كاملة');
      toast('تم تنزيل النسخة', 'good'); return;
    }
    case 'import-data': {
      const input = document.createElement('input');
      input.type = 'file'; input.accept = 'application/json,.json';
      input.addEventListener('change', async () => {
        const file = input.files[0];
        if (!file) return;
        try {
          const text = await file.text();
          const payload = JSON.parse(text);
          const mode = confirm('اضغط موافق للدمج مع البيانات الحالية، أو إلغاء للاستبدال الكامل.') ? 'merge' : 'replace';
          const n = await S.importAll(payload, mode);
          await render(); toast(`تم استيراد ${n} سجلًا`, 'good');
        } catch (err) { toast('فشل الاستيراد: ' + err.message, 'bad'); }
      });
      input.click(); return;
    }
    case 'backup-now': {
      await S.snapshot('يدوي');
      await render(); toast('تم إنشاء نسخة داخلية', 'good'); return;
    }
    case 'restore-backup': {
      if (!confirm('استعادة هذه النسخة ستستبدل البيانات الحالية. متابعة؟')) return;
      try { await S.restoreBackup(id); await render(); toast('تمت الاستعادة', 'good'); }
      catch (err) { toast(err.message, 'bad'); }
      return;
    }
    case 'reset-data': resetForm(); return;
    case 'run-tests': {
      const btn = el; btn.disabled = true;
      try {
        await runTests();
        const box = $('#test-results');
        if (box) box.innerHTML = renderTestResults();
        const pass = lastTestRun.results.filter(r => r.pass).length;
        toast(`${pass}/${lastTestRun.results.length} اختبار ناجح`, pass === lastTestRun.results.length ? 'good' : 'bad');
      } catch (err) { toast('فشل تشغيل الاختبارات: ' + err.message, 'bad'); }
      btn.disabled = false;
      return;
    }
    case 'open-command': openCommandBar(); return;
    case 'open-notifications': location.hash = '#/notifications'; return;
    default: return;
  }
}

function openCommandBar() {
  openModal('شريط الأوامر', `<form class="stack" id="cmd-form">
      ${field('الأمر', 'cmd', { full: true, placeholder: 'مهمة: عنوان · تقرير · الوكلاء · مهمة جديدة · فتح المشاريع' })}
      <div class="row" style="justify-content:flex-end"><button class="btn primary" type="submit">تنفيذ</button></div>
    </form>`, {
    mount: (root, close) => {
      const input = $('#f-cmd', root);
      input.focus();
      $('#cmd-form', root).addEventListener('submit', async (e) => {
        e.preventDefault();
        const text = input.value.trim();
        close();
        if (!text) return;
        if (/^(مهمة جديدة|new task)$/i.test(text)) { newTaskForm(); return; }
        if (/^(مشروع جديد|new project)$/i.test(text)) { newProjectForm(); return; }
        if (/^فتح\s+(.+)/.test(text)) {
          const target = text.replace(/^فتح\s+/, '').trim();
          const found = NAV.find(n => n.id && (n.label.includes(target) || target.includes(n.label)));
          if (found) { location.hash = '#/' + found.id; return; }
        }
        if (/^(المهام|tasks)$/i.test(text)) { location.hash = '#/tasks'; return; }
        if (/^(المقر|office)$/i.test(text)) { location.hash = '#/office'; return; }
        const reply = await C.coreReply(text);
        toast(reply.text.split('\n')[0]);
        if (reply.taskId) { await render(); openTaskModal(reply.taskId); }
      });
    }
  });
}

export function bindGlobalActions() {
  document.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) {
      if (e.target.closest('[data-drawer-link]')) $('#drawer').classList.add('hidden');
      return;
    }
    if (el.closest('#drawer')) $('#drawer').classList.add('hidden');
    e.preventDefault();
    try { await handleAction(el.dataset.action, el); }
    catch (err) { toast(err.message || String(err), 'bad'); }
  });
  window.addEventListener('hashchange', () => { render(); });
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openCommandBar(); }
  });
         }
