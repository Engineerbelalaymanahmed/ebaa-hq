/* BELAL AUTOMATION LAB v1 - EBAA VIRTUAL HQ
   core.js - EBAA CORE orchestrator, role definitions, task engine, automation, reports.
   All intelligence in this file is rule based and deterministic. No model is connected. */

import * as S from './store.js';

export const STATUS = {
  new: 'جديدة',
  in_progress: 'قيد التنفيذ',
  waiting_review: 'بانتظار المراجعة',
  completed: 'مكتملة',
  blocked: 'متوقفة',
  cancelled: 'ملغاة'
};

export const PRIORITY = { critical: 'حرجة', high: 'عالية', medium: 'متوسطة', low: 'منخفضة' };

export const AGENT_STATUS = {
  available: 'متاح', assigned: 'مُسند', working: 'يعمل', waiting_review: 'بانتظار مراجعة',
  blocked: 'متوقف', completed: 'أنجز', offline: 'غير متصل'
};

export const TRANSITIONS = {
  new: ['in_progress', 'cancelled'],
  in_progress: ['waiting_review', 'blocked', 'cancelled'],
  waiting_review: ['completed', 'in_progress', 'blocked'],
  blocked: ['in_progress', 'cancelled'],
  completed: ['in_progress'],
  cancelled: ['new']
};

export const DEPARTMENTS = [
  { id: 'reception', ar: 'الاستقبال', en: 'Reception' },
  { id: 'executive', ar: 'مكتب الإدارة', en: 'Executive Office' },
  { id: 'strategy', ar: 'قسم الاستراتيجية', en: 'Strategy Department' },
  { id: 'research', ar: 'مختبر البحث', en: 'Research Lab' },
  { id: 'cyber', ar: 'مختبر الأمن السيبراني', en: 'Cybersecurity Lab' },
  { id: 'creative', ar: 'استوديو الإنتاج الإبداعي', en: 'Creative Studio' },
  { id: 'marketing', ar: 'التسويق والمبيعات', en: 'Marketing & Sales' },
  { id: 'analytics', ar: 'التحليل وضمان الجودة', en: 'Analytics & QA' },
  { id: 'meeting', ar: 'غرفة الاجتماعات', en: 'Meeting Room' },
  { id: 'control', ar: 'غرفة القيادة', en: 'Operations Control Room' },
  { id: 'knowledge', ar: 'مكتبة المعرفة', en: 'Knowledge Library' },
  { id: 'workspace', ar: 'مساحة المشاريع', en: 'Project Workspace' }
];

export const ROLE_TEMPLATES = [
  {
    code: 'strategy', dept: 'strategy', color: '#3f6fd8',
    name: 'STRATEGY & OPERATIONS', ar: 'الاستراتيجية والعمليات',
    title: 'مدير الاستراتيجية والعمليات',
    desc: 'يحوّل أهداف المالك إلى مشاريع وخطط تنفيذ مرتبة الأولويات، ويتابع التقدم ويكشف التعارضات.',
    skills: ['تحليل الأهداف', 'تخطيط المشاريع', 'ترتيب الأولويات', 'إدارة الموارد', 'متابعة التقدم'],
    instructions: 'حوّل كل هدف إلى مشروع له مخرج واضح وموعد. رتّب الأولويات قبل التوزيع. لا تعتمد خطة بدون مهام قابلة للتنفيذ.',
    outputs: ['Strategy Brief', 'Project Roadmap', 'Daily Plan', 'Priority List', 'Execution Report'],
    permissions: ['read.projects', 'write.tasks', 'assign.tasks']
  },
  {
    code: 'research', dept: 'research', color: '#2f9e8f',
    name: 'RESEARCH & OSINT', ar: 'البحث والاستخبارات المفتوحة',
    title: 'باحث ومحلل معلومات مفتوحة',
    desc: 'يجمع المعلومات من المصادر المفتوحة، يوثّقها، ويقارنها ويفصل بين المؤكد والاستنتاج وغير المتحقق.',
    skills: ['بحث المصادر المفتوحة', 'التحقق من المعلومات', 'تحليل الموضوعات', 'رصد الاتجاهات', 'توثيق المصادر'],
    instructions: 'كل معلومة تحمل مصدرها. ميّز بوضوح بين مؤكد، واستنتاج، وغير متحقق. لا تكتب رقمًا بدون مرجعه.',
    outputs: ['Research Report', 'Source List', 'Intelligence Brief', 'Knowledge Entry', 'Opportunity Report'],
    permissions: ['read.projects', 'write.knowledge', 'write.tasks']
  },
  {
    code: 'cyber', dept: 'cyber', color: '#7d4fd8',
    name: 'CYBERSECURITY & TECHNICAL', ar: 'الأمن السيبراني والتقني',
    title: 'مهندس أمن سيبراني وتطوير',
    desc: 'يدعم مشاريع الأمن السيبراني والتطوير: تحليل المتطلبات، كتابة ومراجعة الكود، الاختبارات والتوثيق التقني.',
    skills: ['تحليل تقني', 'Python والأتمتة', 'مراجعة كود', 'قوائم تحقق أمنية', 'اختبارات وتوثيق'],
    instructions: 'اعمل داخل نطاق المشروع المصرح فقط. لا تنفذ أي اختبار على نظام لا تملك تفويضًا مكتوبًا به. وثّق كل خطوة.',
    outputs: ['Technical Report', 'Code Deliverable', 'Security Checklist', 'Test Report', 'Technical Documentation'],
    permissions: ['read.projects', 'write.deliverables', 'write.tasks']
  },
  {
    code: 'creative', dept: 'creative', color: '#c2456b',
    name: 'CONTENT & CREATIVE PRODUCTION', ar: 'الإنتاج الإبداعي والإعلامي',
    title: 'مدير الإنتاج الإبداعي',
    desc: 'يكتب المحتوى والسيناريوهات ويطور الأفكار والمواد البصرية مع الحفاظ على هوية EBAA.',
    skills: ['كتابة المحتوى', 'سيناريو فيديو', 'تطوير أفكار', 'إعداد تعليمات بصرية', 'مراجعة اللغة والأسلوب'],
    instructions: 'التزم بهوية EBAA: الاسم بالحروف اللاتينية EBAA، نبرة مهنية مباشرة، لا وعود نتائج، لا أسعار مخترعة. كل مخرج له نسخة نهائية قابلة للاستخدام.',
    outputs: ['Article', 'Script', 'Creative Brief', 'Design Brief', 'Video Plan', 'Content Package'],
    permissions: ['read.projects', 'write.deliverables', 'write.content']
  },
  {
    code: 'marketing', dept: 'marketing', color: '#d08a2c',
    name: 'MARKETING & SALES', ar: 'التسويق والمبيعات',
    title: 'مدير التسويق والمبيعات',
    desc: 'يبني استراتيجيات التسويق والحملات، ويدير العملاء المحتملين وعروض الخدمات ومتابعتهم.',
    skills: ['استراتيجية تسويق', 'إدارة حملات', 'تحليل جمهور', 'عروض خدمات', 'متابعة العملاء'],
    instructions: 'لا ترسل أي رسالة خارجية أو عرض سعر بدون موافقة المالك. كل حملة لها هدف ومؤشر قياس محدد.',
    outputs: ['Marketing Plan', 'Campaign Brief', 'Sales Proposal', 'Lead Report', 'Customer Follow-up Plan'],
    permissions: ['read.projects', 'write.tasks', 'request.approval']
  },
  {
    code: 'analytics', dept: 'analytics', color: '#4a9c3d',
    name: 'ANALYTICS & QUALITY CONTROL', ar: 'التحليل وضمان الجودة',
    title: 'مراجع جودة وتحليل أداء',
    desc: 'يراجع المخرجات ويتحقق من الاكتمال ويقيس الأداء ويكشف الأخطاء والتكرار. طبقة رقابة مستقلة.',
    skills: ['مراجعة جودة', 'تحقق من الاكتمال', 'تحليل أداء', 'كشف التكرار', 'تقارير تحسين'],
    instructions: 'لا تعتمد مخرجًا بدون دليل. راجع المخرج نفسه لا وصف منفذه. سجّل كل خطأ برقم المهمة وسببه.',
    outputs: ['QA Report', 'Performance Report', 'Error Log', 'Improvement Plan', 'Completion Verification'],
    permissions: ['read.projects', 'read.deliverables', 'write.tasks']
  }
];

export const CORE = {
  id: 'agent-core', code: 'core', dept: 'executive', color: '#e6c25a', isCore: true,
  name: 'EBAA CORE', ar: 'المدير المركزي', title: 'CENTRAL ORCHESTRATOR',
  desc: 'يستقبل أوامر المالك، يحلل المطلوب، يقسم المهمة، يحدد الأدوار، يوزع المهام، يتابع التقدم، يجمع النتائج ويطلب موافقة المالك عند الحاجة.',
  skills: ['تحليل الطلبات', 'تفكيك المهام', 'توزيع الأدوار', 'إدارة الاعتماديات', 'تجميع النتائج', 'طلب الموافقات'],
  instructions: 'لا تعلن مهمة مكتملة بدون مخرج أو دليل تنفيذ. لا تخفِ خطأ. ارفع للمالك أي قرار يتعلق بالنشر أو الحذف أو الإنفاق.',
  outputs: ['Execution Plan', 'Assignment Map', 'Final Report'],
  permissions: ['read.all', 'write.tasks', 'assign.tasks', 'request.approval'],
  status: 'available', enabled: true
};

export const INTEGRATIONS = [
  { id: 'int-gemini', name: 'Google Gemini', category: 'موديلات', actions: ['توليد نص', 'تحليل'], note: 'يحتاج مفتاح API وخادمًا وسيطًا لحماية المفتاح.' },
  { id: 'int-claude', name: 'Anthropic Claude', category: 'موديلات', actions: ['توليد نص', 'تحليل'], note: 'يحتاج مفتاح API وخادمًا وسيطًا.' },
  { id: 'int-openai', name: 'OpenAI', category: 'موديلات', actions: ['توليد نص', 'تحليل'], note: 'يحتاج مفتاح API وخادمًا وسيطًا.' },
  { id: 'int-github', name: 'GitHub', category: 'تطوير', actions: ['قراءة مستودعات', 'إصدارات'], note: 'يحتاج رمز وصول (token) بصلاحيات محددة.' },
  { id: 'int-drive', name: 'Google Drive', category: 'تخزين', actions: ['قراءة ملفات', 'رفع'], note: 'يحتاج OAuth من جهة الخادم.' },
  { id: 'int-gmail', name: 'Gmail', category: 'تواصل', actions: ['قراءة', 'إرسال'], note: 'إرسال بريد يحتاج صلاحية صريحة من المالك.' },
  { id: 'int-calendar', name: 'Calendar', category: 'تنظيم', actions: ['قراءة', 'إنشاء مواعيد'], note: 'يحتاج OAuth من جهة الخادم.' },
  { id: 'int-youtube', name: 'YouTube', category: 'إعلام', actions: ['قراءة إحصاءات', 'رفع'], note: 'يحتاج YouTube Data API ومراجعة حصص.' },
  { id: 'int-facebook', name: 'Facebook', category: 'نشر', actions: ['نشر صفحة'], note: 'نشر خارجي يحتاج موافقة المالك لكل مرة.' },
  { id: 'int-instagram', name: 'Instagram', category: 'نشر', actions: ['نشر'], note: 'نشر خارجي يحتاج موافقة المالك لكل مرة.' },
  { id: 'int-linkedin', name: 'LinkedIn', category: 'نشر', actions: ['نشر'], note: 'نشر خارجي يحتاج موافقة المالك لكل مرة.' },
  { id: 'int-tiktok', name: 'TikTok', category: 'نشر', actions: ['نشر'], note: 'نشر خارجي يحتاج موافقة المالك لكل مرة.' },
  { id: 'int-notion', name: 'Notion', category: 'معرفة', actions: ['قراءة صفحات', 'كتابة'], note: 'يحتاج تكامل داخلي (integration token).' },
  { id: 'int-website', name: 'الموقع (GitHub Pages)', category: 'موقع', actions: ['نشر صفحات'], note: 'النشر يحتاج مستودعًا ورمز وصول.' },
  { id: 'int-files', name: 'ملفات محلية', category: 'ملفات', actions: ['استيراد', 'تصدير'], note: 'متاح محليًا عبر استيراد وتصدير JSON فقط.' },
  { id: 'int-python', name: 'Python Runtime', category: 'تشغيل', actions: ['تشغيل سكربتات'], note: 'لا يوجد تنفيذ كود داخل المتصفح في هذه النسخة.' }
];

export const MODEL_PROVIDERS = ['Google Gemini', 'Anthropic Claude', 'OpenAI', 'OpenRouter', 'Local (Ollama)', 'أخرى'];

export const SEED_RULES = [
  { id: 'wf-project-stages', name: 'مراحل المشروع عند الإنشاء', trigger: 'project.created', action: 'create_milestones', desc: 'عند إنشاء مشروع تُنشأ مراحله الأساسية تلقائيًا.', status: 'active' },
  { id: 'wf-deliverable-review', name: 'تحويل المهمة للمراجعة عند التسليم', trigger: 'deliverable.added', action: 'move_to_review', desc: 'عند تسليم مخرج تنتقل المهمة إلى بانتظار المراجعة.', status: 'active' },
  { id: 'wf-overdue-alert', name: 'تنبيه التأخير', trigger: 'task.overdue', action: 'notify_owner', desc: 'عند تجاوز موعد مهمة يُسجّل تنبيه للمالك مرة واحدة.', status: 'active' },
  { id: 'wf-content-distribution', name: 'مهام التوزيع بعد اعتماد مقال', trigger: 'content.approved', action: 'create_distribution_tasks', desc: 'عند اعتماد محتوى تُنشأ مهام توزيع للمسؤول التسويقي.', status: 'active' },
  { id: 'wf-video-qa', name: 'مراجعة نهائية بعد اكتمال الفيديو', trigger: 'task.completed:video', action: 'create_qa_task', desc: 'عند اكتمال مهمة إنتاج فيديو تُنشأ مهمة مراجعة جودة نهائية.', status: 'active' },
  { id: 'wf-failure-retry', name: 'تسجيل الفشل وطلب إعادة المحاولة', trigger: 'task.blocked', action: 'log_and_request_retry', desc: 'عند توقف مهمة يُسجّل السبب ويُطلب قرار إعادة المحاولة.', status: 'active' },
  { id: 'wf-daily-report', name: 'تقرير يومي عند فتح المنصة', trigger: 'app.open', action: 'daily_report', desc: 'عند أول فتح للمنصة في اليوم يُنشأ تقرير تشغيل يومي من بيانات حقيقية.', status: 'active' }
];

/* ---------------- seeding ---------------- */

export async function seedIfEmpty() {
  const settings = await S.get('settings', 'kv');
  if (settings && settings.map && settings.map.seeded) return false;

  const agents = [];
  const coreRec = await S.put('agents', { ...CORE, counters: { completed: 0, open: 0 } });
  agents.push(coreRec);
  for (const tpl of ROLE_TEMPLATES) {
    const rec = await S.put('agents', {
      ...tpl, id: 'agent-' + tpl.code, status: 'available', enabled: true,
      modelId: null, counters: { completed: 0, open: 0 }, quality: { reviews: 0, returns: 0 }
    });
    agents.push(rec);
  }

  for (const int of INTEGRATIONS) {
    await S.put('integrations', { ...int, status: 'not_connected', lastRun: null, lastError: null, addedAt: S.nowIso() });
  }
  for (const p of MODEL_PROVIDERS) {
    await S.put('models', {
      id: 'model-' + p.replace(/[^a-z]/gi, '').toLowerCase(), provider: p, name: p,
      status: 'not_connected', default: false, limit: null, purpose: 'غير محدد'
    });
  }
  for (const rule of SEED_RULES) await S.put('workflows', { ...rule, lastRun: null, nextRun: null, history: [] });

  const channels = [
    { name: 'EBAA', handle: '@Engineer.BelalAymanAhmed', kind: 'ebaa', focus: 'الهوية الشخصية والمهنية، الأمن السيبراني والتسويق' },
    { name: 'وراء التاريخ', handle: '@WaraaElTarikh', kind: 'network', focus: 'تاريخ وحكايات موثقة' },
    { name: 'Egyptian Stories', handle: '@EgyptianStoriesEG', kind: 'network', focus: 'حكايات مصرية' },
    { name: 'ضحكة بالعربي', handle: '@DahkaBelArabi', kind: 'network', focus: 'كوميديا بشخصيات صوتية' },
    { name: 'رحّال عربي', handle: '@RahhalArabiTV', kind: 'network', focus: 'سفر ورحلات' },
    { name: 'سفرة وحكاية', handle: '@SofraWeHekaya', kind: 'network', focus: 'طبخ وأكل بيتي' },
    { name: 'بيت وحياة', handle: '@BeitWeHayah', kind: 'network', focus: 'بيت وأسرة' },
    { name: 'اعرف أكثر', handle: '@ErafAkthar', kind: 'network', focus: 'معلومات عامة' },
    { name: 'GameVerse Arabia', handle: '@GameVerseArabia', kind: 'network', focus: 'ألعاب' },
    { name: 'Future Byte', handle: '@FutureByteAR', kind: 'network', focus: 'تقنية ومستقبل' }
  ];
  for (const ch of channels) {
    await S.put('channels', {
      ...ch, status: 'قيد التجهيز', audience: '', strategy: '', pipeline: [], videos: 0, published: 0
    });
  }

  await S.kvSet('seeded', true);
  await S.kvSet('profile', { owner: 'Engineer Belal Ayman Ahmed', platform: 'BELAL AUTOMATION LAB v1', hq: 'EBAA VIRTUAL HQ' });
  await S.kvSet('prefs', { mode3d: true, notifications: {}, approvalMode: 'approval_required', passcode: null, lang: 'ar' });
  await S.logEvent('system.init', 'تهيئة أولية: تم إنشاء EBAA CORE وستة أدوار و' + DEPARTMENTS.length + ' قسمًا و' + channels.length + ' قناة.');
  return true;
}

/* ---------------- analysis (rule based) ---------------- */

const KEYWORDS = [
  { dept: 'research', role: 'research', words: ['بحث', 'مصدر', 'مصادر', 'استخبار', 'osint', 'تحقق', 'معلومات', 'اتجاه', 'منافس', 'research', 'source'] },
  { dept: 'cyber', role: 'cyber', words: ['أمن', 'امن', 'اختراق', 'سيبراني', 'كود', 'برمج', 'برمجة', 'سكربت', 'python', 'security', 'code', 'api', 'ثغرة', 'تطوير'] },
  { dept: 'creative', role: 'creative', words: ['مقال', 'محتوى', 'فيديو', 'سكربت', 'تصميم', 'شعار', 'هوية', 'كتابة', 'content', 'video', 'script', 'design', 'ثمبنيل', 'thumbnail', 'بوست'] },
  { dept: 'marketing', role: 'marketing', words: ['تسويق', 'حملة', 'إعلان', 'اعلان', 'عميل', 'عملاء', 'مبيعات', 'عرض', 'سعر', 'marketing', 'campaign', 'sales', 'lead'] },
  { dept: 'analytics', role: 'analytics', words: ['مراجعة', 'جودة', 'تحليل', 'قياس', 'أداء', 'اداء', 'خطأ', 'اختبار', 'qa', 'quality', 'review', 'test'] },
  { dept: 'strategy', role: 'strategy', words: ['خطة', 'استراتيجية', 'أولوية', 'اولوية', 'هدف', 'أهداف', 'اهداف', 'مشروع', 'plan', 'strategy', 'roadmap', 'ميزانية'] }
];

export function analyzeTask(title, desc = '') {
  const text = (title + ' ' + desc).toLowerCase();
  let dept = 'strategy', score = 0, firstAt = Infinity;
  for (const k of KEYWORDS) {
    let hits = 0, earliest = Infinity;
    for (const w of k.words) {
      const at = text.indexOf(w.toLowerCase());
      if (at >= 0) { hits++; earliest = Math.min(earliest, at); }
    }
    // اكثر الكلمات تطابقا يفوز، وعند التعادل تفوز الكلمة التي ظهرت اولا في النص
    if (hits > score || (hits === score && hits > 0 && earliest < firstAt)) {
      score = hits; dept = k.dept; firstAt = earliest;
    }
  }
  const urgent = /عاجل|urgent|critical|حرج|فور/.test(text);
  const high = /مهم|high|أولوية عالية|اسرع|سريع/.test(text);
  const priority = urgent ? 'critical' : high ? 'high' : 'medium';
  return { dept, priority, confidence: score ? Math.min(95, 55 + score * 15) : 40 };
}

const PLAN_MAP = {
  research: ['strategy', 'research', 'analytics'],
  cyber: ['strategy', 'cyber', 'analytics'],
  creative: ['strategy', 'research', 'creative', 'analytics'],
  marketing: ['strategy', 'marketing', 'analytics'],
  analytics: ['analytics'],
  strategy: ['strategy', 'analytics']
};

export function planFor(dept) {
  const chain = PLAN_MAP[dept] || ['strategy', 'analytics'];
  return chain.map((role, i) => ({
    order: i + 1, role,
    title: STEP_TITLES[role],
    state: i === 0 ? 'ready' : 'waiting'
  }));
}

const STEP_TITLES = {
  strategy: 'تحليل الهدف وبناء خطة التنفيذ',
  research: 'جمع المصادر والتحقق من المعلومات',
  cyber: 'التحليل التقني والمراجعة والاختبار',
  creative: 'إنتاج المخرج الإبداعي ومراجعته لغويًا',
  marketing: 'خطة التوزيع والرسائل',
  analytics: 'مراجعة الجودة والتحقق من الاكتمال'
};

/* ---------------- agents ---------------- */

export async function listAgents() {
  const list = await S.all('agents');
  return list.sort((a, b) => (a.isCore ? -1 : b.isCore ? 1 : a.code.localeCompare(b.code)));
}

export async function createAgent(input) {
  if (!input.name || !input.name.trim()) throw new Error('اسم الوكيل مطلوب');
  const rec = await S.put('agents', {
    name: input.name.trim(), ar: input.ar || input.name.trim(), title: input.title || 'وكيل مخصص',
    dept: input.dept || 'workspace', desc: input.desc || '', skills: input.skills || [],
    instructions: input.instructions || '', outputs: input.outputs || [],
    permissions: input.permissions || ['read.projects'], modelId: null,
    status: 'available', enabled: true, color: input.color || '#3f6fd8',
    counters: { completed: 0, open: 0 }, quality: { reviews: 0, returns: 0 }
  });
  await S.logEvent('agent.created', `تم إنشاء وكيل: ${rec.name}`, { entity: 'agent', entityId: rec.id });
  S.emit('agents');
  return rec;
}

export async function updateAgent(id, patch) {
  const cur = await S.get('agents', id);
  if (!cur) throw new Error('الوكيل غير موجود');
  const rec = await S.put('agents', { ...cur, ...patch, id });
  await S.logEvent('agent.updated', `تحديث بيانات الوكيل: ${rec.name}`, { entity: 'agent', entityId: id, meta: Object.keys(patch) });
  S.emit('agents');
  return rec;
}

export async function deleteAgent(id) {
  const cur = await S.get('agents', id);
  if (!cur) return false;
  if (cur.isCore) throw new Error('لا يمكن حذف EBAA CORE');
  const open = (await S.all('tasks')).filter(t => t.assigneeId === id && !['completed', 'cancelled'].includes(t.status));
  if (open.length) throw new Error(`لا يمكن الحذف: للوكيل ${open.length} مهمة مفتوحة. أعد إسنادها أولًا.`);
  await S.del('agents', id);
  await S.logEvent('agent.deleted', `تم حذف الوكيل: ${cur.name}`, { entity: 'agent', entityId: id });
  S.emit('agents');
  return true;
}

export async function agentByRole(code) {
  const list = await S.all('agents');
  return list.find(a => a.code === code) || list.find(a => !a.isCore) || null;
}

/* ---------------- tasks ---------------- */

export async function createTask(input, opts = {}) {
  if (!input.title || !input.title.trim()) throw new Error('عنوان المهمة مطلوب');
  const auto = analyzeTask(input.title, input.desc || '');
  const dept = input.dept || auto.dept;
  let assigneeId = input.assigneeId || null;
  if (!assigneeId) {
    const agent = await agentByRole(dept);
    assigneeId = agent ? agent.id : null;
  }
  const task = await S.put('tasks', {
    title: input.title.trim(), desc: input.desc || '', projectId: input.projectId || null,
    dept, assigneeId, priority: input.priority || auto.priority,
    status: 'new', dueAt: input.dueAt || null, requiredOutput: input.requiredOutput || '',
    deliverableId: null, files: [], dependsOn: input.dependsOn || [], parentId: input.parentId || null,
    plan: input.plan || planFor(dept), history: [{ ts: S.nowIso(), to: 'new', by: 'owner', note: 'إنشاء المهمة' }],
    notes: '', completionReason: '', reviewNote: '', returnCount: 0,
    source: opts.source || 'owner', autoAnalysis: auto
  });
  await S.logEvent('task.created', `مهمة جديدة: ${task.title}`, { entity: 'task', entityId: task.id, meta: { dept, priority: task.priority } });
  if (assigneeId) await S.logEvent('task.assigned', `إسناد "${task.title}" إلى ${(await S.get('agents', assigneeId))?.name || 'وكيل'}`, { entity: 'task', entityId: task.id });
  await refreshAgentCounters();
  await runRules('task.created', { task });
  S.emit('tasks');
  return task;
}

export async function updateTask(id, patch) {
  const cur = await S.get('tasks', id);
  if (!cur) throw new Error('المهمة غير موجودة');
  const rec = await S.put('tasks', { ...cur, ...patch, id });
  S.emit('tasks');
  return rec;
}

export async function assignTask(id, assigneeId, by = 'owner') {
  const cur = await S.get('tasks', id);
  if (!cur) throw new Error('المهمة غير موجودة');
  const agent = await S.get('agents', assigneeId);
  if (!agent) throw new Error('الوكيل غير موجود');
  const prev = cur.assigneeId;
  const rec = await S.put('tasks', { ...cur, assigneeId, history: [...(cur.history || []), { ts: S.nowIso(), type: 'assign', from: prev, to: assigneeId, by }] });
  await S.logEvent('task.assigned', `إسناد "${cur.title}" إلى ${agent.name}`, { entity: 'task', entityId: id, meta: { from: prev } });
  await refreshAgentCounters();
  S.emit('tasks');
  return rec;
}

export async function transitionTask(id, to, opts = {}) {
  const cur = await S.get('tasks', id);
  if (!cur) throw new Error('المهمة غير موجودة');
  if (!TRANSITIONS[cur.status] || !TRANSITIONS[cur.status].includes(to)) {
    throw new Error(`انتقال غير مسموح: من "${STATUS[cur.status]}" إلى "${STATUS[to] || to}"`);
  }
  if (to === 'completed') {
    const hasDeliverable = !!cur.deliverableId || (opts.deliverableId ? true : false);
    const reason = (opts.completionReason || cur.completionReason || '').trim();
    if (!hasDeliverable && reason.length < 10) {
      throw new Error('لا يمكن إكمال مهمة بدون مخرج محفوظ أو سبب مكتمل موثّق (10 أحرف على الأقل).');
    }
  }
  if (to === 'waiting_review' && !cur.deliverableId && !(opts.reviewNote || '').trim() && !opts.deliverableId) {
    throw new Error('أضف مخرجًا أو ملاحظة تسليم قبل تحويل المهمة للمراجعة.');
  }
  const history = [...(cur.history || []), {
    ts: S.nowIso(), from: cur.status, to, by: opts.by || 'owner',
    note: opts.note || '', deliverableId: opts.deliverableId || null
  }];
  const patch = { status: to, history };
  if (opts.deliverableId) patch.deliverableId = opts.deliverableId;
  if (opts.completionReason) patch.completionReason = opts.completionReason;
  if (opts.reviewNote) patch.reviewNote = opts.reviewNote;
  if (to === 'in_progress' && cur.status === 'waiting_review') patch.returnCount = (cur.returnCount || 0) + 1;
  const rec = await S.put('tasks', { ...cur, ...patch, id });
  await S.logEvent('task.' + to, `"${cur.title}": ${STATUS[cur.status]} ← ${STATUS[to]}`, { entity: 'task', entityId: id, meta: { note: opts.note || '' } });
  await refreshAgentCounters();
  await runRules('task.' + to, { task: rec });
  S.emit('tasks');
  return rec;
}

export async function addDeliverable(taskId, input) {
  const task = await S.get('tasks', taskId);
  if (!task) throw new Error('المهمة غير موجودة');
  if (!input.title || !input.body) throw new Error('عنوان المخرج ونصه مطلوبان');
  const d = await S.put('deliverables', {
    taskId, projectId: task.projectId || null, title: input.title, body: input.body,
    type: input.type || 'نص', files: input.files || [], approved: false, agentId: task.assigneeId
  });
  await S.put('tasks', { ...task, deliverableId: d.id, updatedAt: S.nowIso() });
  await S.logEvent('deliverable.added', `مخرج محفوظ للمهمة "${task.title}": ${d.title}`, { entity: 'deliverable', entityId: d.id });
  await runRules('deliverable.added', { task, deliverable: d });
  S.emit('tasks');
  return d;
}

export async function handoff(taskId) {
  const task = await S.get('tasks', taskId);
  if (!task) throw new Error('المهمة غير موجودة');
  const plan = task.plan && task.plan.length ? task.plan : planFor(task.dept);
  const created = [];
  let prevId = null;
  for (const step of plan) {
    const agent = await agentByRole(step.role);
    const sub = await S.put('tasks', {
      title: step.title, desc: `خطوة ${step.order} من خطة EBAA CORE للمهمة: ${task.title}`,
      projectId: task.projectId, dept: agent ? agent.dept : task.dept, assigneeId: agent ? agent.id : null,
      priority: task.priority, status: 'new', dueAt: null, requiredOutput: step.title,
      deliverableId: null, files: [], dependsOn: prevId ? [prevId] : [], parentId: task.id,
      plan: [], history: [{ ts: S.nowIso(), to: 'new', by: 'core', note: 'خطوة من خطة EBAA CORE' }],
      notes: '', completionReason: '', reviewNote: '', returnCount: 0, source: 'core'
    });
    created.push(sub);
    prevId = sub.id;
  }
  await S.put('tasks', { ...task, plan: plan.map((p, i) => ({ ...p, taskId: created[i].id })), updatedAt: S.nowIso() });
  await S.logEvent('core.plan', `EBAA CORE أنشأ ${created.length} خطوات للمهمة "${task.title}"`, { entity: 'task', entityId: task.id });
  await refreshAgentCounters();
  S.emit('tasks');
  return created;
}

export async function refreshAgentCounters() {
  const agents = await S.all('agents');
  const tasks = await S.all('tasks');
  for (const a of agents) {
    const mine = tasks.filter(t => t.assigneeId === a.id);
    const open = mine.filter(t => !['completed', 'cancelled'].includes(t.status));
    let status = 'available';
    if (!a.enabled) status = 'offline';
    else if (open.some(t => t.status === 'in_progress')) status = 'working';
    else if (open.some(t => t.status === 'waiting_review')) status = 'waiting_review';
    else if (open.some(t => t.status === 'blocked')) status = 'blocked';
    else if (open.length) status = 'assigned';
    else if (mine.some(t => t.status === 'completed')) status = 'available';
    await S.put('agents', {
      ...a, status, counters: { completed: mine.filter(t => t.status === 'completed').length, open: open.length }
    });
  }
}

/* ---------------- projects ---------------- */

export async function createProject(input) {
  if (!input.name || !input.name.trim()) throw new Error('اسم المشروع مطلوب');
  const proj = await S.put('projects', {
    name: input.name.trim(), desc: input.desc || '', goal: input.goal || '',
    startAt: input.startAt || S.nowIso(), dueAt: input.dueAt || null,
    status: 'active', milestones: input.milestones || [
      { title: 'تحديد النطاق', state: 'new' }, { title: 'التنفيذ', state: 'new' }, { title: 'المراجعة والتسليم', state: 'new' }
    ],
    memberIds: input.memberIds || [], template: input.template || null
  });
  await S.logEvent('project.created', `مشروع جديد: ${proj.name}`, { entity: 'project', entityId: proj.id });
  await runRules('project.created', { project: proj });
  S.emit('projects');
  return proj;
}

export async function updateProject(id, patch) {
  const cur = await S.get('projects', id);
  if (!cur) throw new Error('المشروع غير موجود');
  const rec = await S.put('projects', { ...cur, ...patch, id });
  await S.logEvent('project.updated', `تحديث مشروع: ${rec.name}`, { entity: 'project', entityId: id });
  S.emit('projects');
  return rec;
}

export async function deleteProject(id) {
  const tasks = (await S.all('tasks')).filter(t => t.projectId === id);
  if (tasks.length) throw new Error('لا يمكن حذف مشروع له مهام. أغلق المهام أو انقلها أولًا.');
  await S.del('projects', id);
  await S.logEvent('project.deleted', 'حذف مشروع فارغ', { entity: 'project', entityId: id });
  S.emit('projects');
}

/* ---------------- automation ---------------- */

export async function runRules(trigger, payload = {}) {
  const rules = (await S.all('workflows')).filter(r => r.status === 'active');
  const results = [];
  for (const rule of rules) {
    const match = rule.trigger === trigger ||
      (rule.trigger.startsWith(trigger + ':') && (payload.task?.dept === rule.trigger.split(':')[1] || payload.kind === rule.trigger.split(':')[1]));
    if (!match) continue;
    try {
      const out = await applyRule(rule, payload);
      results.push({ rule: rule.id, out });
      await S.put('runs', { id: S.uid('run'), ruleId: rule.id, trigger, ts: S.nowIso(), ok: true, detail: out || '' });
      await S.put('workflows', { ...rule, lastRun: S.nowIso(), history: [...(rule.history || []).slice(-19), { ts: S.nowIso(), ok: true, detail: out || '' }] });
    } catch (err) {
      await S.put('runs', { id: S.uid('run'), ruleId: rule.id, trigger, ts: S.nowIso(), ok: false, detail: err.message });
      await S.put('workflows', { ...rule, lastRun: S.nowIso(), history: [...(rule.history || []).slice(-19), { ts: S.nowIso(), ok: false, detail: err.message }] });
      await S.logEvent('error', `فشل قاعدة أتمتة ${rule.name}: ${err.message}`, { meta: { rule: rule.id } });
    }
  }
  return results;
}

async function applyRule(rule, payload) {
  switch (rule.action) {
    case 'create_milestones': return 'المراحل الافتراضية أُنشئت مع المشروع';
    case 'move_to_review': {
      const t = await S.get('tasks', payload.task.id);
      if (t && t.status === 'in_progress') {
        await transitionTask(t.id, 'waiting_review', { by: 'core', note: 'تحويل تلقائي بعد تسليم مخرج', deliverableId: payload.deliverable?.id });
        return 'المهمة نُقلت إلى بانتظار المراجعة';
      }
      return 'لا تغيير: حالة المهمة لا تسمح';
    }
    case 'notify_owner': {
      await notify('task_overdue', 'مهمة متأخرة', `المهمة "${payload.task.title}" تجاوزت موعدها.`, { taskId: payload.task.id });
      return 'تم إنشاء تنبيه';
    }
    case 'create_distribution_tasks': {
      const agent = await agentByRole('marketing');
      await S.put('tasks', {
        title: `توزيع المحتوى: ${payload.content?.title || 'محتوى معتمد'}`,
        desc: 'إعداد خطة توزيع ورسائل المنصات للمحتوى المعتمد.',
        dept: 'marketing', assigneeId: agent?.id || null, priority: 'medium', status: 'new',
        projectId: payload.content?.projectId || null, requiredOutput: 'خطة توزيع', deliverableId: null,
        files: [], dependsOn: [], plan: [], history: [{ ts: S.nowIso(), to: 'new', by: 'core', note: 'قاعدة أتمتة' }],
        notes: '', completionReason: '', reviewNote: '', returnCount: 0, source: 'automation'
      });
      await S.logEvent('task.created', 'قاعدة أتمتة: إنشاء مهمة توزيع محتوى', { entity: 'content', entityId: payload.content?.id });
      return 'أُنشئت مهمة توزيع';
    }
    case 'create_qa_task': {
      const agent = await agentByRole('analytics');
      await S.put('tasks', {
        title: `مراجعة نهائية: ${payload.task.title}`, desc: 'مراجعة جودة نهائية قبل النشر.',
        dept: 'analytics', assigneeId: agent?.id || null, priority: 'high', status: 'new',
        projectId: payload.task.projectId || null, requiredOutput: 'QA Report', deliverableId: null,
        files: [], dependsOn: [payload.task.id], plan: [], history: [{ ts: S.nowIso(), to: 'new', by: 'core', note: 'قاعدة أتمتة' }],
        notes: '', completionReason: '', reviewNote: '', returnCount: 0, source: 'automation'
      });
      return 'أُنشئت مهمة مراجعة جودة';
    }
    case 'log_and_request_retry': {
      await notify('task_blocked', 'مهمة متوقفة', `المهمة "${payload.task.title}" توقفت. راجع السبب وقرر إعادة المحاولة.`, { taskId: payload.task.id });
      return 'سُجل التوقف وطُلب قرار';
    }
    case 'daily_report': {
      const rep = await dailyReport();
      await notify('daily_report', 'التقرير اليومي جاهز', `مهام اليوم: ${rep.todayCreated}، مكتملة: ${rep.completed}، متأخرة: ${rep.overdue}.`, {});
      return 'تقرير يومي أُنشئ';
    }
    default: return 'لا إجراء';
  }
}

/* ---------------- notifications ---------------- */

export async function notify(type, title, body, meta = {}) {
  const prefs = (await S.kvGet('prefs', {})) || {};
  if (prefs.notifications && prefs.notifications[type] === false) return null;
  const n = await S.put('notifications', { type, title, body, read: false, dismissed: false, meta });
  S.emit('notifications');
  return n;
}

export async function markNotification(id, patch = {}) {
  const cur = await S.get('notifications', id);
  if (!cur) return null;
  const rec = await S.put('notifications', { ...cur, ...patch, id });
  S.emit('notifications');
  return rec;
}

/* ---------------- approvals ---------------- */

export async function requestApproval(kind, title, detail, meta = {}) {
  const rec = await S.put('approvals', {
    kind, title, detail, status: 'pending', requestedAt: S.nowIso(),
    decidedAt: null, decidedBy: null, decisionNote: '', meta
  });
  await S.logEvent('approval.requested', `طلب موافقة: ${title}`, { entity: 'approval', entityId: rec.id });
  await notify('approval_required', 'موافقة مطلوبة', title, { approvalId: rec.id });
  S.emit('approvals');
  return rec;
}

export async function decideApproval(id, decision, note = '') {
  const cur = await S.get('approvals', id);
  if (!cur) throw new Error('الطلب غير موجود');
  if (cur.status !== 'pending') throw new Error('تم البت في هذا الطلب بالفعل');
  const rec = await S.put('approvals', { ...cur, status: decision, decidedAt: S.nowIso(), decidedBy: 'owner', decisionNote: note });
  await S.logEvent(decision === 'approved' ? 'approval.granted' : 'approval.rejected', `${decision === 'approved' ? 'موافقة' : 'رفض'}: ${cur.title}`, { entity: 'approval', entityId: id });
  await S.audit('approval.' + decision, { approvalId: id, title: cur.title, note });
  S.emit('approvals');
  return rec;
}

/* ---------------- overdue scan + reports ---------------- */

export async function scanOverdue() {
  const tasks = await S.all('tasks');
  const now = Date.now();
  let count = 0;
  for (const t of tasks) {
    if (!t.dueAt || ['completed', 'cancelled'].includes(t.status) || t.overdueNotified) continue;
    if (new Date(t.dueAt).getTime() < now) {
      await S.put('tasks', { ...t, overdueNotified: true });
      await runRules('task.overdue', { task: t });
      count++;
    }
  }
  return count;
}

export function computeStats(tasks, projects) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const isToday = d => d && new Date(d).getTime() >= today.getTime();
  const open = tasks.filter(t => !['completed', 'cancelled'].includes(t.status));
  const overdue = open.filter(t => t.dueAt && new Date(t.dueAt).getTime() < Date.now());
  const returns = tasks.reduce((n, t) => n + (t.returnCount || 0), 0);
  return {
    total: tasks.length,
    todayCreated: tasks.filter(t => isToday(t.createdAt)).length,
    inProgress: tasks.filter(t => t.status === 'in_progress').length,
    waitingReview: tasks.filter(t => t.status === 'waiting_review').length,
    completed: tasks.filter(t => t.status === 'completed').length,
    completedToday: tasks.filter(t => t.status === 'completed' && isToday(t.updatedAt)).length,
    blocked: tasks.filter(t => t.status === 'blocked').length,
    open: open.length,
    overdue: overdue.length,
    reworkRate: tasks.length ? Math.round((returns / tasks.length) * 100) : 0,
    activeProjects: projects.filter(p => p.status === 'active').length
  };
}

export async function dailyReport() {
  const tasks = await S.all('tasks');
  const projects = await S.all('projects');
  const agents = await S.all('agents');
  const activity = await S.all('activity');
  const stats = computeStats(tasks, projects);
  const today = new Date().toISOString().slice(0, 10);
  const todayEvents = activity.filter(e => (e.ts || '').slice(0, 10) === today);
  return {
    ...stats, date: today,
    events: todayEvents.length,
    connectedAgents: agents.filter(a => a.enabled && a.status !== 'offline').length,
    offlineAgents: agents.filter(a => !a.enabled || a.status === 'offline').length,
    generatedAt: S.nowIso(),
    lines: [
      `مهام أُنشئت اليوم: ${stats.todayCreated}`,
      `قيد التنفيذ: ${stats.inProgress}، بانتظار المراجعة: ${stats.waitingReview}`,
      `مكتملة اليوم: ${stats.completedToday}، متأخرة: ${stats.overdue}`,
      `مشاريع نشطة: ${stats.activeProjects}`,
      `أحداث مسجلة اليوم: ${todayEvents.length}`
    ]
  };
}

/* ---------------- chat (rule based) ---------------- */

export async function coreReply(text) {
  const t = (text || '').trim();
  const low = t.toLowerCase();
  if (!t) return { text: 'اكتب طلبك: مهمة، أو تقرير، أو حالة، أو اسأل عن وكيل.' };

  if (/^(مساعدة|help|أوامر|اوامر)/.test(low)) {
    return { text: 'أوامر يفهمها المحرك الآن: "مهمة: ..." لإنشاء مهمة، "المهام" لعرض المفتوح، "تقرير" للتقرير اليومي، "الوكلاء" لحالة الأدوار، "خطة: ..." لتفكيك مهمة إلى خطوات، "الحالة" لملخص سريع. كل هذا منطق قواعد داخل المتصفح، بدون أي موديل ذكاء اصطناعي متصل.' };
  }
  if (/^(مهمة|task|أضف مهمة|اضف مهمة)[:\s]/.test(low)) {
    const title = t.replace(/^(مهمة|task|أضف مهمة|اضف مهمة)[:\s]+/i, '');
    const task = await createTask({ title }, { source: 'core-chat' });
    return { text: `أُنشئت المهمة: ${task.title}\nالقسم المقترح بقواعد الكلمات المفتاحية: ${DEPARTMENTS.find(d => d.id === task.dept)?.ar || task.dept}\nالأولوية: ${PRIORITY[task.priority]}\nالحالة: جديدة. افتح لوحة المهام للإسناد والتشغيل.`, taskId: task.id };
  }
  if (/^(خطة|plan)[:\s]/.test(low)) {
    const title = t.replace(/^(خطة|plan)[:\s]+/i, '');
    const auto = analyzeTask(title);
    const plan = planFor(auto.dept);
    return { text: `خطة مقترحة بقواعد القرار:\n` + plan.map(p => `${p.order}. ${STEP_TITLES[p.role]} (${p.role})`).join('\n') + `\nهذه خطة قواعد وليست تحليلًا من موديل.`, plan };
  }
  if (/(المهام|مهامي|tasks)/.test(low)) {
    const tasks = (await S.all('tasks')).filter(x => !['completed', 'cancelled'].includes(x.status));
    if (!tasks.length) return { text: 'لا توجد مهام مفتوحة الآن. أنشئ مهمة بـ "مهمة: العنوان".' };
    return { text: 'المهام المفتوحة:\n' + tasks.slice(0, 10).map(x => `- ${x.title} [${STATUS[x.status]}]`).join('\n') };
  }
  if (/(تقرير|report)/.test(low)) {
    const r = await dailyReport();
    return { text: 'التقرير اليومي (من بيانات حقيقية):\n' + r.lines.join('\n') };
  }
  if (/(الوكلاء|agents|الفريق)/.test(low)) {
    const agents = await listAgents();
    return { text: 'حالة الأدوار:\n' + agents.map(a => `- ${a.name}: ${AGENT_STATUS[a.status] || a.status} (مفتوح: ${a.counters?.open || 0}، مكتمل: ${a.counters?.completed || 0})`).join('\n') };
  }
  if (/(الحالة|status)/.test(low)) {
    const r = await dailyReport();
    return { text: `ملخص: مفتوح ${r.open}، قيد التنفيذ ${r.inProgress}، مراجعة ${r.waitingReview}، متأخر ${r.overdue}، مكتمل ${r.completed}.` };
  }
  const auto = analyzeTask(t);
  return {
    text: `لم أطابق أمرًا معروفًا. أقرب قسم بقواعد الكلمات المفتاحية: ${DEPARTMENTS.find(d => d.id === auto.dept)?.ar}.\nلو أردت مهمة اكتب: مهمة: ${t.slice(0, 60)}\nتنبيه: هذا محرك قواعد داخل المتصفح، ولا يوجد موديل ذكاء اصطناعي متصل بهذه النسخة.`
  };
}

export async function postChat(role, text, meta = {}) {
  const msg = await S.put('chat', { id: S.uid('msg'), role, text, meta, ts: S.nowIso() });
  S.emit('chat');
  return msg;
}

/* ---------------- content + channels ---------------- */

export async function createContent(input) {
  if (!input.title || !input.title.trim()) throw new Error('عنوان المحتوى مطلوب');
  const rec = await S.put('content', {
    title: input.title.trim(), topic: input.topic || '', platform: input.platform || 'الموقع',
    type: input.type || 'مقال', draft: input.draft || '', final: '', asset: '',
    status: 'draft', url: '', publishedAt: null, verification: 'غير منشور'
  });
  await S.logEvent('content.created', `محتوى جديد: ${rec.title}`, { entity: 'content', entityId: rec.id });
  S.emit('content');
  return rec;
}

export async function approveContent(id) {
  const cur = await S.get('content', id);
  if (!cur) throw new Error('المحتوى غير موجود');
  if (!cur.final || cur.final.trim().length < 10) throw new Error('لا يمكن اعتماد محتوى بدون نسخة نهائية.');
  const rec = await S.put('content', { ...cur, status: 'approved' });
  await S.logEvent('content.approved', `اعتماد محتوى: ${cur.title}`, { entity: 'content', entityId: id });
  await runRules('content.approved', { content: rec });
  S.emit('content');
  return rec;
}

export async function updateChannel(id, patch) {
  const cur = await S.get('channels', id);
  if (!cur) throw new Error('القناة غير موجودة');
  const rec = await S.put('channels', { ...cur, ...patch, id });
  S.emit('channels');
  return rec;
    }
