'use strict';
/* ================= حسابات ضمان — برنامج الحسابات =================
   بيانات محلية على الموبايل (localStorage). مفيش أي حاجة بتطلع من الجهاز.
   ================================================================ */

/* ---------- أدوات صغيرة ---------- */
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));
const uid = () => 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const num = v => { const n = parseFloat(String(v == null ? '' : v).replace(/[^\d.\-]/g, '')); return isFinite(n) ? n : 0; };
const AR_D = '٠١٢٣٤٥٦٧٨٩';
const arD = v => String(v == null ? '' : v).replace(/[0-9]/g, d => AR_D.charAt(+d));
const money = n => arD((Math.round((n || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const money0 = n => arD(Math.round(n || 0).toLocaleString('en-US'));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad4 = n => String(n).padStart(4, '0');
const todayISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const dateAr = iso => { if (!iso) return ''; const p = String(iso).split('-'); return p.length === 3 ? arD(p[2] + '/' + p[1] + '/' + p[0]) : iso; };
const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const monthAr = ym => { const p = String(ym).split('-'); return AR_MONTHS[parseInt(p[1], 10) - 1] + ' ' + arD(p[0]); };
const thisMonth = () => todayISO().slice(0, 7);
const addMonth = (ym, d) => { const p = ym.split('-').map(Number); const dt = new Date(p[0], p[1] - 1 + d, 1); return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0'); };

/* ---------- التخزين ---------- */
const DB_KEY = 'daman_hesabat_v1';
const BAK_KEY = 'daman_hesabat_prev';

function seedDB() {
  return { v: 1, items: [], customers: [], suppliers: [], sales: [], purchases: [], payments: [], expenses: [] };
}

let db = null;
function loadDB() {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) { const p = JSON.parse(raw); if (p && p.items && p.customers) { db = p; return; } }
  } catch (e) { /* ابدأ من جديد */ }
  db = seedDB();
  saveDB();
}
function saveDB() {
  try {
    const old = localStorage.getItem(DB_KEY);
    if (old) localStorage.setItem(BAK_KEY, old);
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch (e) { toast('مساحة التخزين على الموبايل مش كفاية'); }
}

/* ---------- حسابات ---------- */
const itemById = id => db.items.find(i => i.id === id);
const itemName = id => { const i = itemById(id); return i ? i.name : '—'; };
const itemBpc = id => { const i = itemById(id); return i ? num(i.bpc) || 1 : 1; };
const lastPrice = id => { const i = itemById(id); if (!i) return 0; return (i.lastPrice != null && i.lastPrice !== '') ? num(i.lastPrice) : num(i.price); };
const linePieces = l => itemBpc(l.itemId) * num(l.cartons);
const lineTotal = l => num(l.price) * itemBpc(l.itemId) * num(l.cartons);
const invSubtotal = inv => (inv.lines || []).reduce((s, l) => s + lineTotal(l), 0);
const invTotal = inv => invSubtotal(inv) - num(inv.discount);

const customerById = id => db.customers.find(c => c.id === id);
const supplierById = id => db.suppliers.find(s => s.id === id);

function custSales(id, skipId) { return db.sales.filter(s => s.customerId === id && s.id !== skipId); }
function custBalance(id, skipId) {
  const c = customerById(id); if (!c) return 0;
  let bal = num(c.opening);
  custSales(id, skipId).forEach(s => { bal += invTotal(s) - num(s.paid); });
  db.payments.forEach(p => {
    if (p.party === 'customer' && p.partyId === id) bal -= num(p.amount);
  });
  return bal;
}
function suppBalance(id, skipId) {
  const s0 = supplierById(id); if (!s0) return 0;
  let bal = num(s0.opening);
  db.purchases.forEach(p => { if (p.supplierId === id && p.id !== skipId) bal += invTotal(p) - num(p.paid); });
  db.payments.forEach(p => { if (p.party === 'supplier' && p.partyId === id) bal -= num(p.amount); });
  return bal;
}
function nextNo(list) {
  let mx = 0;
  list.forEach(x => { const n = parseInt(String(x.no).replace(/\D/g, ''), 10); if (isFinite(n) && n > mx) mx = n; });
  return pad4(mx + 1);
}

/* ---------- الراوتر ---------- */
const ui = { q: '', month: thisMonth(), draft: null, lastShare: null };
let route = { name: 'home', p: {} };
const NAV = [
  ['home', 'الرئيسية'],
  ['sales', 'الفواتير'],
  ['customers', 'العملاء'],
  ['more', 'المزيد']
];
const TAB_OF = {
  home: 'home', sales: 'sales', saleForm: 'sales', saleView: 'sales',
  customers: 'customers', customer: 'customers',
  payments: 'more', purchases: 'more', purchaseForm: 'more', purchaseView: 'more',
  suppliers: 'more', supplier: 'more', expenses: 'more', reports: 'more'
};
const TITLES = {
  home: 'الرئيسية', sales: 'الفواتير', customers: 'العملاء',
  payments: 'الدفعات', purchases: 'المشتريات', suppliers: 'الموردون',
  expenses: 'المصروفات', reports: 'التقارير', items: 'الأصناف'
};

function go(name, p) { route = { name: name, p: p || {} }; render(); window.scrollTo(0, 0); }
function pageTitle() {
  const n = route.name;
  if (n === 'saleForm') return (ui.draft && ui.draft.id) ? 'تعديل فاتورة' : 'فاتورة جديدة';
  if (n === 'purchaseForm') return (ui.draft && ui.draft.id) ? 'تعديل مشتريات' : 'فاتورة مشتريات';
  if (n === 'saleView') return 'عرض الفاتورة';
  if (n === 'purchaseView') return 'عرض المشتريات';
  if (n === 'customer') return 'كشف حساب عميل';
  if (n === 'supplier') return 'كشف حساب مورد';
  return TITLES[n] || 'ضمان';
}
function render() {
  renderNav();
  const t = $('#pageTitle'); if (t) t.textContent = pageTitle();
  const fn = VIEWS[route.name] || VIEWS.home;
  $('#view').innerHTML = fn(route.p);
}
function renderNav() {
  const on = TAB_OF[route.name] || 'home';
  $('#tabs').innerHTML = NAV.map(t => '<button class="bn-item' + (t[0] === on ? ' on' : '') + '" data-act="' + (t[0] === 'more' ? 'more' : 'tab') + '" data-v="' + t[0] + '" aria-label="' + t[1] + '"><i class="dot"></i><span>' + t[1] + '</span></button>').join('');
}
function moreSheet() {
  const items = [
    ['items', 'الأصناف'], ['payments', 'الدفعات'], ['purchases', 'المشتريات'], ['suppliers', 'الموردون'],
    ['expenses', 'المصروفات'], ['reports', 'التقارير']
  ];
  openSheet('<h3>المزيد</h3><div class="more-list">' +
    items.map(x => '<button class="more-item" data-act="tab" data-v="' + x[0] + '"><span>' + x[1] + '</span><span>‹</span></button>').join('') +
    '</div><div class="btn-row" style="margin-top:12px"><button class="btn btn-ghost btn-full" data-act="close-sheet">قفل</button></div>');
}

/* ---------- توست ومودال ---------- */
let toastT = null;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), 2400);
}
function openSheet(html) { $('#toast').classList.add('hidden'); $('#sheet-inner').innerHTML = html; $('#sheet').classList.remove('hidden'); $('#sheet').setAttribute('aria-hidden', 'false'); }
function closeSheet() { $('#sheet').classList.add('hidden'); $('#sheet').setAttribute('aria-hidden', 'true'); $('#sheet-inner').innerHTML = ''; }
let askYes = null;
function ask(msg, onYes, yesLabel) {
  askYes = onYes;
  openSheet('<h3>' + msg + '</h3><div class="btn-row" style="margin-top:14px">' +
    '<button class="btn btn-bad" data-act="ask-yes">' + (yesLabel || 'أيوه') + '</button>' +
    '<button class="btn btn-ghost" data-act="ask-no">إلغاء</button></div>');
}

/* ================= الواجهات ================= */
const VIEWS = {};

/* ---------- الرئيسية ---------- */
function activityFeed(n) {
  const items = [];
  db.sales.forEach(s => items.push({ d: s.date, t: 'sale', id: s.id, title: 'فاتورة بيع ' + s.no, sub: (customerById(s.customerId) || {}).name || '—', v: invTotal(s) }));
  db.purchases.forEach(p => items.push({ d: p.date, t: 'purchase', id: p.id, title: 'فاتورة مشتريات ' + p.no, sub: (supplierById(p.supplierId) || {}).name || '—', v: invTotal(p) }));
  db.payments.forEach(p => items.push({
    d: p.date, t: 'payment', id: p.id,
    title: p.kind === 'deduction' ? 'خصم / مرتجع' : (p.party === 'customer' ? 'دفعة من عميل' : 'دفعة لمورد'),
    sub: p.party === 'customer' ? ((customerById(p.partyId) || {}).name || '—') : ((supplierById(p.partyId) || {}).name || '—'),
    v: num(p.amount)
  }));
  db.expenses.forEach(e => items.push({ d: e.date, t: 'expense', id: e.id, title: 'مصروف: ' + e.title, sub: e.category || '', v: num(e.amount) }));
  items.sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0));
  return items.slice(0, n || 6);
}
function feedRow(x) {
  const cls = (x.t === 'payment' || x.t === 'expense') ? 'neg' : 'pos';
  const sign = (x.t === 'payment' || x.t === 'expense') ? '−' : '';
  const act = x.t === 'sale' ? 'open-sale' : x.t === 'purchase' ? 'open-purchase' : x.t === 'payment' ? 'edit-pay' : 'edit-expense';
  return '<div class="row" data-act="' + act + '" data-id="' + x.id + '"><div class="row-main"><div class="row-t">' + esc(x.title) + '</div><div class="row-s">' + esc(x.sub) + ' · ' + dateAr(x.d) + '</div></div>' +
    '<div class="row-v ' + cls + '">' + sign + money(x.v) + '</div></div>';
}
function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}
function installTopHTML() {
  if (isStandalone()) return '';
  return '<div class="install-top"><div class="it-txt"><b>ثبّت البرنامج على شاشتك</b><span>يفتح بضغطة واحدة ويشتغل من غير نت</span></div>' +
    '<button class="btn btn-orange" data-act="install">ثبّت دلوقتي</button></div>';
}
function installSheet() {
  openSheet('<h3>تثبيت البرنامج على الشاشة الرئيسية</h3>' +
    '<div class="small" style="line-height:2.1">' +
    '١. افتح اللينك في <b>كروم</b> على الأندرويد<br>' +
    '٢. دوس على النقط التلاتة <b>⋮</b> فوق على اليمين<br>' +
    '٣. اختار <b>«تثبيت التطبيق»</b> أو <b>«إضافة إلى الشاشة الرئيسية»</b><br>' +
    '٤. دوس <b>«تثبيت»</b> واستنى الأيقونة تنزل على الشاشة' +
    '</div>' +
    '<div class="tiny muted" style="margin-top:8px">بعد التثبيت هتلاقي أيقونة «ضمان» مع تطبيقاتك، وتفتح من غير نت.</div>' +
    '<div class="btn-row" style="margin-top:12px"><button class="btn btn-orange" data-act="copy-link">انسخ لينك البرنامج</button>' +
    '<button class="btn btn-ghost" data-act="close-sheet">قفل</button></div>');
}
function installCardHTML() {
  const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  if (standalone) return '';
  return '<div class="card" id="installCard"><div class="card-t">ثبّت البرنامج على الشاشة الرئيسية</div>' +
    '<div class="small muted" style="margin-bottom:10px">كده هيفتح بضغطة من غير متصفح، ويشتغل من غير نت.</div>' +
    '<div class="small" style="line-height:1.9">' +
    '١. افتح اللينك في <b>كروم</b><br>' +
    '٢. دوس على النقط التلاتة <b>⋮</b> فوق على اليمين<br>' +
    '٣. اختار <b>«تثبيت التطبيق»</b> أو <b>«إضافة إلى الشاشة الرئيسية»</b><br>' +
    '٤. دوس <b>«تثبيت»</b> واستنى الأيقونة تنزل على الشاشة' +
    '</div>' +
    '<div class="btn-row" style="margin-top:12px">' +
    '<button class="btn btn-orange' + (deferredPrompt ? '' : ' hidden') + '" id="installBtn" data-act="install">ثبّت البرنامج دلوقتي</button>' +
    '<button class="btn btn-ghost btn-sm" data-act="copy-link">انسخ لينك البرنامج</button></div>' +
    '<div class="tiny muted" style="margin-top:8px">لو مش لاقي «تثبيت» في القائمة: اقفل الصفحة وافتحها تاني من كروم، أو من ⋮ اختار «تحديث».</div></div>';
}
function termsHTML() {
  return '<div class="card"><div class="card-t">شروط الشغل</div><div class="small" style="line-height:1.95">' +
    '• البيع <b>بالجملة للموزعين فقط</b>.<br>' +
    '• الموزع الجديد: <b>90% كاش و10% آجل</b> في أول فاتورة، وبعد كده <b>50/50</b>.<br>' +
    '• <b>ضمان سنتين</b>: استبدال أو خصم من الفاتورة حسب الموزع.<br>' +
    '• التوصيل بعربية الشركة لمخزن الموزع، والمرتجع مع نفس العربية.' +
    '</div></div>';
}

VIEWS.home = function () {
  const recv = db.customers.reduce((s, c) => s + Math.max(0, custBalance(c.id)), 0);
  const payable = db.suppliers.reduce((s, x) => s + Math.max(0, suppBalance(x.id)), 0);
  const ym = thisMonth();
  const mSalesList = db.sales.filter(s => String(s.date).slice(0, 7) === ym);
  const msales = mSalesList.reduce((a, s) => a + invTotal(s), 0);
  const mExpList = db.expenses.filter(e => String(e.date).slice(0, 7) === ym);
  const mexp = mExpList.reduce((a, e) => a + num(e.amount), 0);
  const last = db.sales.slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).slice(0, 4);
  const lastRows = last.map(s => {
    const c = customerById(s.customerId) || {};
    return '<div class="row" data-act="open-sale" data-id="' + s.id + '">' +
      '<div class="row-main"><div class="row-t">فاتورة رقم ' + arD(s.no) + ' — ' + esc(c.name || '—') + '</div>' +
      '<div class="row-s">' + dateAr(s.date) + '</div></div>' +
      '<div class="row-v pos">' + money(invTotal(s)) + ' ج.م</div></div>';
  }).join('');
  return '' +
    installTopHTML() +
    '<div class="kpis">' +
    '<button class="kpi" data-act="tab" data-v="sales"><div class="kpi-l">مبيعات الشهر</div>' +
    '<div class="kpi-v mono">' + money(msales) + '<small>ج.م</small></div>' +
    '<div class="kpi-n">' + arD(mSalesList.length) + ' فاتورة</div></button>' +
    '<button class="kpi" data-act="tab" data-v="customers"><div class="kpi-l">المستحق على العملاء</div>' +
    '<div class="kpi-v mono">' + money(recv) + '<small>ج.م</small></div>' +
    '<div class="kpi-n">' + arD(db.customers.length) + ' عميل</div></button>' +
    '<button class="kpi" data-act="more" data-v="suppliers"><div class="kpi-l">المستحق للموردين</div>' +
    '<div class="kpi-v mono">' + money(payable) + '<small>ج.م</small></div>' +
    '<div class="kpi-n">' + arD(db.suppliers.length) + ' مورد</div></button>' +
    '<button class="kpi" data-act="more" data-v="expenses"><div class="kpi-l">مصروفات الشهر</div>' +
    '<div class="kpi-v mono">' + money(mexp) + '<small>ج.م</small></div>' +
    '<div class="kpi-n">' + arD(mExpList.length) + ' مصروف</div></button>' +
    '</div>' +
    '<div class="stack">' +
    '<button class="btn btn-orange btn-lg btn-full" data-act="new-sale">فاتورة جديدة</button>' +
    '<button class="btn btn-navy btn-lg btn-full" data-act="new-payment">تسجيل دفعة</button>' +
    '</div>' +
    '<div class="card"><div class="card-t">آخر الفواتير</div>' +
    (lastRows || '<div class="empty">لسه مفيش فواتير</div>') +
    '</div>' +
    '<div class="card"><div class="card-t">نسخة احتياطية</div><div class="small muted" style="margin-bottom:10px">نزّل نسخة من كل بياناتك على الموبايل، وارجع استرجعها في أي وقت.</div>' +
    '<div class="btn-row"><button class="btn btn-navy" data-act="export">تصدير نسخة</button><button class="btn btn-ghost" data-act="import">استرجاع نسخة</button></div></div>' +
    termsHTML();
};

/* ---------- قائمة فواتير البيع ---------- */
VIEWS.sales = function () {
  const q = ui.q.trim();
  let list = db.sales.slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  if (q) list = list.filter(s => {
    const c = customerById(s.customerId) || {};
    return String(c.name || '').indexOf(q) >= 0 || String(s.no).indexOf(q) >= 0 || dateAr(s.date).indexOf(q) >= 0;
  });
  const sum = list.reduce((a, s) => a + invTotal(s), 0);
  const rows = list.map(s => {
    const c = customerById(s.customerId) || {};
    const t = invTotal(s), paid = num(s.paid), rem = t - paid;
    return '<div class="inv-item" data-act="open-sale" data-id="' + s.id + '">' +
      '<div class="ii-top"><span class="ii-no">فاتورة ' + arD(s.no) + '</span><span class="ii-date">' + dateAr(s.date) + '</span></div>' +
      '<div class="ii-cust">' + esc(c.name || '—') + '</div>' +
      '<div class="ii-grid">' +
      '<div><span>الإجمالي</span><b>' + money(t) + ' ج.م</b></div>' +
      '<div><span>مدفوع</span><b class="paid">' + money(paid) + '</b></div>' +
      '<div><span>متبقي</span><b class="' + (rem > 0.009 ? 'rem' : 'done') + '">' + (rem > 0.009 ? money(rem) + ' ج.م' : 'مدفوعة بالكامل') + '</b></div>' +
      '</div></div>';
  }).join('');
  return '<div class="field"><input class="inp" id="q" placeholder="ابحث برقم الفاتورة أو اسم العميل" value="' + esc(ui.q) + '" data-k="q"></div>' +
    '<div class="tiny muted" style="margin:-4px 2px 10px">' + arD(list.length) + ' فاتورة · إجمالي ' + money(sum) + ' ج.م</div>' +
    (rows || '<div class="empty">مفيش فواتير' + (q ? ' بالبحث ده' : '') + '</div>') +
    '<button class="btn btn-orange btn-lg btn-full" data-act="new-sale" style="margin-top:6px">+ فاتورة جديدة</button>';
};

/* ---------- فاتورة بيع / مشتريات: عرض ---------- */
function invoiceSheetHTML(inv, type) {
  const isSale = type !== 'purchase';
  const party = isSale ? customerById(inv.customerId) : supplierById(inv.supplierId);
  const prev = isSale ? custBalance(inv.customerId, inv.id) : 0;
  const total = invTotal(inv);
  const due = prev + total;
  const remain = isSale ? due - num(inv.paid) : total - num(inv.paid);
  const rows = (inv.lines || []).map(l => '<tr>' +
    '<td class="c-name">' + esc(itemName(l.itemId)) + '</td>' +
    '<td class="c-qty"><span>' + arD(num(l.cartons)) + ' كرتونة</span><span>= ' + arD(linePieces(l)) + ' قطعة</span></td>' +
    '<td class="c-price">' + money(l.price) + '</td>' +
    '<td class="c-total">' + money(lineTotal(l)) + '</td></tr>').join('');
  const tRow = (label, val, cls) => '<div class="t' + (cls ? ' ' + cls : '') + '"><span>' + label + '</span><b>' + money(val) + ' ج.م</b></div>';
  const area = (party || {}).area;
  return '<div class="inv-wrap">' +
    '<div class="inv-top">' +
    '<img class="inv-logo" src="logo-daman.png" alt="ضمان">' +
    '<div class="inv-co"><div class="n1">شركة ضمان للإضاءة</div><div class="n2">لمبات LED وبلفونيرات · جملة للموزعين</div><div class="n2">01123017766</div></div>' +
    '</div>' +
    '<div class="inv-body" style="padding:14px 14px 0">' +
    '<div class="inv-head">' +
    '<div><div class="inv-no">فاتورة رقم ' + arD(inv.no) + '</div>' +
    '<div class="inv-cust">' + (isSale ? 'العميل' : 'المورد') + ': ' + esc((party || {}).name || '—') + (area ? ' · ' + esc(area) : '') + '</div></div>' +
    '<div class="inv-date">' + dateAr(inv.date) + '</div>' +
    '</div>' +
    '<table class="inv-table"><thead><tr>' +
    '<th class="c-name">الصنف</th><th class="c-qty">العدد</th><th class="c-price">السعر (الفئة)</th><th class="c-total">الإجمالي</th>' +
    '</tr></thead><tbody>' + rows + '</tbody></table>' +
    '<div class="inv-totals">' +
    tRow('إجمالي الفاتورة', total, 'grand') +
    (num(inv.discount) > 0 ? tRow('خصم', inv.discount) : '') +
    (isSale && Math.abs(prev) > 0.009 ? tRow('الحساب القديم', prev) : '') +
    (isSale ? tRow('إجمالي المستحق', due, 'due') : '') +
    tRow('الدفعة اللي وصل', inv.paid, 'paid') +
    tRow('المتبقي', remain, 'remain') +
    '</div>' +
    '</div>' +
    '<div class="inv-foot">للموزعين وتجار الجملة فقط · 01123017766</div>' +
    '</div>';
}

VIEWS.saleView = function (p) {
  const inv = db.sales.find(s => s.id === p.id);
  if (!inv) return '<div class="empty">الفاتورة مش موجودة</div>';
  return '<div class="back-line"><button class="back-link" data-act="tab" data-v="sales">رجوع للفواتير</button></div>' +
    invoiceSheetHTML(inv, 'sale') +
    '<button class="btn btn-green btn-lg btn-full" data-act="share-sale" data-id="' + inv.id + '" style="margin-top:12px">إرسال صورة الفاتورة واتساب</button>' +
    '<div class="btn-row" style="margin-top:10px">' +
    '<button class="btn btn-navy" data-act="print-sale" data-id="' + inv.id + '">طباعة</button>' +
    '<button class="btn btn-ghost" data-act="edit-sale" data-id="' + inv.id + '">تعديل</button>' +
    '<button class="btn btn-bad" data-act="del-sale" data-id="' + inv.id + '">حذف</button>' +
    '</div>' + (inv.note ? '<div class="card small muted">ملاحظة: ' + esc(inv.note) + '</div>' : '');
};

/* ---------- فاتورة: إنشاء/تعديل ---------- */
function blankLine() { const it = db.items[0]; return { itemId: it ? it.id : '', cartons: '', price: it ? lastPrice(it.id) : '' }; }
function newDraft(type) {
  const isSale = type === 'sale';
  const parties = isSale ? db.customers : db.suppliers;
  return {
    type: type, id: null, no: null, date: todayISO(),
    partyId: parties[0] ? parties[0].id : '',
    lines: [blankLine()], discount: 0, paid: '', note: ''
  };
}
function draftFrom(type, inv) {
  return {
    type: type, id: inv.id, no: inv.no, date: inv.date,
    partyId: type === 'sale' ? inv.customerId : inv.supplierId,
    lines: (inv.lines || []).map(l => ({ itemId: l.itemId, cartons: l.cartons, price: l.price })),
    discount: inv.discount || 0, paid: inv.paid, note: inv.note || ''
  };
}

function formHTML(type) {
  const d = ui.draft;
  const isSale = type === 'sale';
  const parties = isSale ? db.customers : db.suppliers;
  const title = d.id ? (isSale ? 'تعديل فاتورة ' + d.no : 'تعديل مشتريات ' + d.no) : (isSale ? 'فاتورة بيع جديدة' : 'فاتورة مشتريات جديدة');
  const partyOpts = parties.map(p => '<option value="' + p.id + '"' + (p.id === d.partyId ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('');
  const itemOpts = sel => db.items.map(i => '<option value="' + i.id + '"' + (i.id === sel ? ' selected' : '') + '>' + esc(i.name) + ' — ' + i.bpc + ' قطعة/كرتونة</option>').join('');
  const linesHTML = d.lines.map((l, i) => '<div class="line-card">' +
    '<div class="line-top"><select class="inp" data-k="itemId" data-i="' + i + '">' + itemOpts(l.itemId) + '</select>' +
    '<button class="line-x" data-act="del-line" data-i="' + i + '" aria-label="حذف السطر">×</button></div>' +
    '<div class="line-nums">' +
    '<div><label class="tiny muted">عدد الكراتين</label><input class="inp mono" type="number" inputmode="decimal" min="0" step="any" data-k="cartons" data-i="' + i + '" value="' + esc(l.cartons) + '" placeholder="0"></div>' +
    '<div><label class="tiny muted">السعر للقطعة</label><input class="inp mono" type="number" inputmode="decimal" min="0" step="any" data-k="price" data-i="' + i + '" value="' + esc(l.price) + '" placeholder="0.00"></div>' +
    '</div>' +
    '<div class="line-calc"><span id="ln-pieces-' + i + '">' + arD(linePieces(l)) + ' قطعة</span><span>الإجمالي: <b class="mono" id="ln-total-' + i + '">' + money(lineTotal(l)) + '</b></span></div>' +
    '</div>').join('');
  const party = isSale ? customerById(d.partyId) : supplierById(d.partyId);
  const prev = isSale ? custBalance(d.partyId, d.id) : suppBalance(d.partyId, d.id);
  const sub = invSubtotal(d);
  const total = sub - num(d.discount);
  const due = prev + total;
  const remain = due - num(d.paid);
  const first = isSale && d.partyId ? db.sales.filter(s => s.customerId === d.partyId && s.id !== d.id).length === 0 : false;
  if (!db.items.length) return '<div class="sec-title"><h2>' + esc(title) + '</h2><button class="btn btn-ghost btn-sm" data-act="cancel-form">رجوع</button></div>' +
    '<div class="card"><div class="small muted" style="margin-bottom:12px">لسه مفيش أصناف. ضيف أصنافك الأول (الاسم، قطع الكرتونة، السعر) وبعدها اعمل الفاتورة.</div>' +
    '<button class="btn btn-orange btn-full" data-act="tab" data-v="items">افتح الأصناف</button></div>';
  return '<div class="sec-title"><h2>' + esc(title) + '</h2><button class="btn btn-ghost btn-sm" data-act="cancel-form">رجوع</button></div>' +
    '<div class="card">' +
    '<div class="field"><label>' + (isSale ? 'العميل' : 'المورد') + '</label>' +
    (parties.length ? '<select class="inp" data-k="partyId">' + partyOpts + '</select>' : '<div class="small muted">لسه مفيش ' + (isSale ? 'عملاء' : 'موردين') + ' — ضيف واحد الأول.</div>') +
    '</div>' +
    '<div class="two"><div class="field"><label>التاريخ</label><div class="date-wrap"><input class="inp date-native" type="date" data-k="date" value="' + esc(d.date) + '"><span class="date-show">' + dateAr(d.date) + '</span></div></div>' +
    '<div class="field"><label>رقم الفاتورة</label><input class="inp mono" value="' + esc(d.no || 'تلقائي') + '" disabled></div></div>' +
    '</div>' +
    '<div class="sec-title"><h2>الأصناف</h2><button class="btn btn-ghost btn-sm" data-act="add-line">＋ سطر</button></div>' +
    linesHTML +
    '<div class="sum">' +
    '<div class="sum-line"><span>الإجمالي قبل الخصم</span><b class="mono" id="sum-sub">' + money(sub) + '</b></div>' +
    (isSale ? '<div class="sum-line"><span>خصم</span><input class="inp mono" style="max-width:130px;padding:8px 10px;text-align:left" type="number" inputmode="decimal" min="0" step="any" data-k="discount" value="' + esc(d.discount || '') + '" placeholder="0"></div>' : '') +
    '<div class="sum-line"><span>إجمالي الفاتورة</span><b class="mono" id="sum-total">' + money(total) + '</b></div>' +
    (isSale ? '<div class="sum-line"><span>الحساب القديم' + (party ? ' (' + esc(party.name) + ')' : '') + '</span><b class="mono" id="sum-prev">' + money(prev) + '</b></div>' : '') +
    (isSale ? '<div class="sum-line big"><span>إجمالي المستحق</span><b class="mono" id="sum-due">' + money(due) + '</b></div>' : '') +
    '<div class="sum-line"><span>الدفعة المستلمة</span><input class="inp mono" style="max-width:150px;padding:8px 10px;text-align:left" type="number" inputmode="decimal" min="0" step="any" data-k="paid" value="' + esc(d.paid) + '" placeholder="0.00"></div>' +
    '<div class="sum-line big"><span>المتبقي</span><b class="mono" id="sum-remain">' + money(remain) + '</b></div>' +
    (isSale ? '<div class="btn-row" style="margin-top:8px"><button class="btn btn-ghost btn-sm" data-act="fill-paid" data-pct="' + (first ? '0.9' : '0.5') + '">' + (first ? 'املأ 90% كاش (موزع جديد)' : 'املأ 50% كاش') + '</button></div>' +
      '<div class="tiny muted" style="margin-top:8px">' + (first ? 'أول فاتورة للموزع: 90% كاش و10% آجل.' : 'الموزع بيدفع 50% كاش و50% آجل.') + '</div>' : '') +
    '</div>' +
    '<div class="field" style="margin-top:12px"><label>ملاحظة (اختياري)</label><input class="inp" data-k="note" value="' + esc(d.note) + '" placeholder=""></div>' +
    '<button class="btn btn-orange btn-full" data-act="save-inv" style="margin-top:6px">حفظ الفاتورة</button>' +
    '<div style="height:10px"></div>';
}

VIEWS.saleForm = function () { if (!ui.draft) ui.draft = newDraft('sale'); return formHTML('sale'); };
VIEWS.purchaseForm = function () { if (!ui.draft) ui.draft = newDraft('purchase'); return formHTML('purchase'); };

/* ---------- العملاء ---------- */
VIEWS.items = function () {
  const rows = db.items.map(i => '<div class="row" data-act="edit-item" data-id="' + i.id + '">' +
    '<div class="row-main"><div class="row-t">' + esc(i.name) + '</div><div class="row-s">' + arD(i.bpc) + ' قطعة في الكرتونة</div></div>' +
    '<div class="row-v">' + money(i.price) + '</div></div>').join('');
  return '<div class="btn-row" style="margin-bottom:12px"><button class="btn btn-orange btn-full" data-act="new-item">+ صنف جديد</button></div>' +
    (rows || '<div class="empty">لسه مفيش أصناف — ضيف أول صنف</div>');
};

function itemSheet(it) {
  const isNew = !it;
  it = it || { id: '', name: '', bpc: '', price: '' };
  openSheet('<h3>' + (isNew ? 'صنف جديد' : 'تعديل صنف') + '</h3>' +
    '<div class="field"><label>اسم الصنف</label><input class="inp" data-sf="name" value="' + esc(it.name) + '" placeholder="اسم المنتج"></div>' +
    '<div class="two"><div class="field"><label>قطع في الكرتونة</label><input class="inp mono" type="number" inputmode="numeric" min="1" step="1" data-sf="bpc" value="' + esc(it.bpc) + '" placeholder="50"></div>' +
    '<div class="field"><label>سعر القطعة</label><input class="inp mono" type="number" inputmode="decimal" min="0" step="any" data-sf="price" value="' + esc(it.price) + '" placeholder="0.00"></div></div>' +
    '<div class="btn-row"><button class="btn btn-orange" data-act="save-item" data-id="' + esc(it.id) + '">حفظ</button>' +
    '<button class="btn btn-ghost" data-act="close-sheet">إلغاء</button>' +
    (isNew ? '' : '<button class="btn btn-bad" data-act="del-item" data-id="' + esc(it.id) + '">حذف</button>') +
    '</div>');
}

VIEWS.customers = function () {
  const q = ui.q.trim();
  let list = db.customers.slice().sort((a, b) => custBalance(b.id) - custBalance(a.id));
  if (q) list = list.filter(c => (c.name || '').indexOf(q) >= 0 || (c.area || '').indexOf(q) >= 0 || (c.phone || '').indexOf(q) >= 0);
  const rows = list.map(c => {
    const b = custBalance(c.id);
    return '<div class="row" data-act="open-cust" data-id="' + c.id + '">' +
      '<div class="row-main"><div class="row-t">' + esc(c.name) + '</div><div class="row-s">' + esc(c.area || '') + (c.phone ? ' · ' + esc(c.phone) : '') + '</div></div>' +
      '<div class="row-v ' + (b > 0 ? 'pos' : 'neg') + '">' + money(b) + '</div></div>';
  }).join('');
  const total = db.customers.reduce((s, c) => s + Math.max(0, custBalance(c.id)), 0);
  return '<div class="btn-row" style="margin-bottom:12px"><button class="btn btn-orange btn-full" data-act="new-cust">+ عميل جديد</button></div>' +
    '<div class="card"><div class="kpi-l">إجمالي المستحق عند العملاء</div><div class="kpi-v orange mono">' + money(total) + '</div></div>' +
    '<div class="field"><input class="inp" id="q" placeholder="دور على عميل" value="' + esc(ui.q) + '" data-k="q"></div>' +
    (rows || '<div class="empty">مفيش عملاء' + (q ? ' بالبحث ده' : '') + '</div>');
};

function statementData(partyId, isSale) {
  const out = [];
  if (isSale) {
    db.sales.filter(s => s.customerId === partyId).forEach(s => {
      out.push({ date: s.date, label: 'فاتورة ' + s.no, debit: invTotal(s), credit: 0 });
      if (num(s.paid) > 0) out.push({ date: s.date, label: 'دفعة على فاتورة ' + s.no, debit: 0, credit: num(s.paid) });
    });
    db.payments.filter(p => p.party === 'customer' && p.partyId === partyId).forEach(p => {
      out.push({ date: p.date, label: p.kind === 'deduction' ? 'خصم / مرتجع' : 'دفعة', debit: 0, credit: num(p.amount) });
    });
  } else {
    db.purchases.filter(s => s.supplierId === partyId).forEach(s => {
      out.push({ date: s.date, label: 'مشتريات ' + s.no, debit: invTotal(s), credit: 0 });
      if (num(s.paid) > 0) out.push({ date: s.date, label: 'دفعة على مشتريات ' + s.no, debit: 0, credit: num(s.paid) });
    });
    db.payments.filter(p => p.party === 'supplier' && p.partyId === partyId).forEach(p => {
      out.push({ date: p.date, label: 'دفعة لمورد', debit: 0, credit: num(p.amount) });
    });
  }
  out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return out;
}

VIEWS.customer = function (p) {
  const c = customerById(p.id);
  if (!c) return '<div class="empty">العميل مش موجود</div>';
  const bal = custBalance(c.id);
  const st = statementData(c.id, true);
  let run = num(c.opening);
  const rows = ['<div class="row"><div class="row-main"><div class="row-t">رصيد افتتاحي</div><div class="row-s">' + dateAr(c.createdAt || '') + '</div></div><div class="row-v">' + money(run) + '</div></div>'];
  st.forEach(x => {
    run += num(x.debit) - num(x.credit);
    rows.push('<div class="row"><div class="row-main"><div class="row-t">' + esc(x.label) + '</div><div class="row-s">' + dateAr(x.date) + '</div></div>' +
      '<div class="row-v ' + (x.debit ? 'pos' : 'neg') + '">' + (x.debit ? '+' : '−') + money(x.debit || x.credit) + '</div></div>');
  });
  const invs = db.sales.filter(s => s.customerId === c.id).sort((a, b) => (a.date < b.date ? 1 : -1));
  return '<div class="sec-title"><h2>' + esc(c.name) + '</h2><button class="btn btn-ghost btn-sm" data-act="tab" data-v="customers">رجوع</button></div>' +
    '<div class="hero"><div class="hero-label">الرصيد الحالي</div><div class="hero-num mono">' + money(bal) + '<span>ج.م</span></div>' +
    '<div class="hero-foot"><div>المنطقة: <b>' + esc(c.area || '—') + '</b></div>' + (c.phone ? '<div>تليفون: <b>' + esc(c.phone) + '</b></div>' : '') + '</div></div>' +
    '<div class="btn-row"><button class="btn btn-orange" data-act="cust-sale" data-id="' + c.id + '">فاتورة بيع</button>' +
    '<button class="btn btn-navy" data-act="cust-pay" data-id="' + c.id + '">دفعة</button>' +
    '<button class="btn btn-ghost" data-act="cust-edit" data-id="' + c.id + '">تعديل</button></div>' +
    '<div class="btn-row" style="margin-top:8px"><button class="btn btn-ghost btn-sm" data-act="cust-statement" data-id="' + c.id + '">إرسال كشف الحساب</button></div>' +
    '<div class="sec-title"><h2>كشف الحساب</h2><span class="tiny muted">' + arD(st.length) + ' حركة</span></div>' + rows.join('') +
    '<div class="sec-title"><h2>فواتيره</h2><span class="tiny muted">' + arD(invs.length) + '</span></div>' +
    (invs.map(s => '<div class="row" data-act="open-sale" data-id="' + s.id + '"><div class="row-main"><div class="row-t">فاتورة ' + esc(s.no) + '</div><div class="row-s">' + dateAr(s.date) + '</div></div><div class="row-v pos">' + money(invTotal(s)) + '</div></div>').join('') || '<div class="empty">مفيش فواتير</div>');
};

/* ---------- الدفعات ---------- */
function paymentRows() {
  const rows = [];
  db.sales.forEach(s => { if (num(s.paid) > 0) rows.push({ date: s.date, id: s.id, kind: 'inv', label: 'دفعة على فاتورة ' + s.no, who: (customerById(s.customerId) || {}).name || '—', amount: num(s.paid), party: 'customer' }); });
  db.purchases.forEach(s => { if (num(s.paid) > 0) rows.push({ date: s.date, id: s.id, kind: 'inv', label: 'دفعة على مشتريات ' + s.no, who: (supplierById(s.supplierId) || {}).name || '—', amount: num(s.paid), party: 'supplier' }); });
  db.payments.forEach(p => rows.push({
    date: p.date, id: p.id, kind: 'pay',
    label: p.kind === 'deduction' ? 'خصم / مرتجع' : 'دفعة',
    who: p.party === 'customer' ? ((customerById(p.partyId) || {}).name || '—') : ((supplierById(p.partyId) || {}).name || '—'),
    amount: num(p.amount), party: p.party
  }));
  rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return rows;
}
VIEWS.payments = function () {
  const rows = paymentRows();
  const total = rows.reduce((s, r) => s + r.amount, 0);
  return '<div class="btn-row" style="margin-bottom:12px"><button class="btn btn-orange btn-full" data-act="new-payment">+ دفعة جديدة</button></div>' +
    '<div class="card"><div class="kpi-l">إجمالي المدفوع (الكل)</div><div class="kpi-v good mono">' + money(total) + '</div></div>' +
    (rows.map(r => '<div class="row" data-act="' + (r.kind === 'inv' ? (r.party === 'customer' ? 'open-sale' : 'open-purchase') : 'edit-pay') + '" data-id="' + r.id + '">' +
      '<div class="row-main"><div class="row-t">' + esc(r.label) + '</div><div class="row-s">' + esc(r.who) + ' · ' + dateAr(r.date) + '</div></div>' +
      '<div class="row-v neg">' + money(r.amount) + '</div></div>').join('') || '<div class="empty">مفيش دفعات</div>');
};

/* ---------- المشتريات ---------- */
VIEWS.purchases = function () {
  const list = db.purchases.slice().sort((a, b) => (a.date < b.date ? 1 : -1));
  return '<div class="btn-row" style="margin-bottom:12px"><button class="btn btn-orange btn-full" data-act="new-purchase">+ فاتورة مشتريات</button></div>' +
    (list.map(s => {
      const sup = supplierById(s.supplierId) || {};
      return '<div class="row" data-act="open-purchase" data-id="' + s.id + '"><div class="row-main"><div class="row-t">' + esc(sup.name || '—') + '</div>' +
        '<div class="row-s">مشتريات ' + esc(s.no) + ' · ' + dateAr(s.date) + '</div></div><div class="row-v pos">' + money(invTotal(s)) + '</div></div>';
    }).join('') || '<div class="empty">مفيش مشتريات</div>');
};
VIEWS.purchaseView = function (p) {
  const inv = db.purchases.find(x => x.id === p.id);
  if (!inv) return '<div class="empty">الفاتورة مش موجودة</div>';
  return '<div class="sec-title"><h2>مشتريات ' + esc(inv.no) + '</h2><button class="btn btn-ghost btn-sm" data-act="tab" data-v="purchases">رجوع</button></div>' +
    invoiceSheetHTML(inv, 'purchase') +
    '<div class="btn-row" style="margin-top:12px"><button class="btn btn-navy" data-act="print-purchase" data-id="' + inv.id + '">طباعة</button>' +
    '<button class="btn btn-ghost" data-act="edit-purchase" data-id="' + inv.id + '">تعديل</button>' +
    '<button class="btn btn-bad" data-act="del-purchase" data-id="' + inv.id + '">حذف</button></div>';
};

/* ---------- الموردون ---------- */
VIEWS.suppliers = function () {
  const list = db.suppliers.slice().sort((a, b) => suppBalance(b.id) - suppBalance(a.id));
  const total = db.suppliers.reduce((s, x) => s + Math.max(0, suppBalance(x.id)), 0);
  return '<div class="btn-row" style="margin-bottom:12px"><button class="btn btn-orange btn-full" data-act="new-supp">+ مورد جديد</button></div>' +
    '<div class="card"><div class="kpi-l">إجمالي المستحق للموردين</div><div class="kpi-v mono">' + money(total) + '</div></div>' +
    (list.map(s => {
      const b = suppBalance(s.id);
      return '<div class="row" data-act="open-supp" data-id="' + s.id + '"><div class="row-main"><div class="row-t">' + esc(s.name) + '</div>' +
        '<div class="row-s">' + esc(s.phone || '') + '</div></div><div class="row-v ' + (b > 0 ? 'pos' : 'neg') + '">' + money(b) + '</div></div>';
    }).join('') || '<div class="empty">مفيش موردين</div>');
};
VIEWS.supplier = function (p) {
  const s0 = supplierById(p.id);
  if (!s0) return '<div class="empty">المورد مش موجود</div>';
  const bal = suppBalance(s0.id);
  const st = statementData(s0.id, false);
  let run = num(s0.opening);
  const rows = ['<div class="row"><div class="row-main"><div class="row-t">رصيد افتتاحي</div></div><div class="row-v">' + money(run) + '</div></div>'];
  st.forEach(x => {
    run += num(x.debit) - num(x.credit);
    rows.push('<div class="row"><div class="row-main"><div class="row-t">' + esc(x.label) + '</div><div class="row-s">' + dateAr(x.date) + '</div></div>' +
      '<div class="row-v ' + (x.debit ? 'pos' : 'neg') + '">' + (x.debit ? '+' : '−') + money(x.debit || x.credit) + '</div></div>');
  });
  return '<div class="sec-title"><h2>' + esc(s0.name) + '</h2><button class="btn btn-ghost btn-sm" data-act="tab" data-v="suppliers">رجوع</button></div>' +
    '<div class="hero"><div class="hero-label">المستحق للمورد</div><div class="hero-num mono">' + money(bal) + '<span>ج.م</span></div></div>' +
    '<div class="btn-row"><button class="btn btn-orange" data-act="supp-purchase" data-id="' + s0.id + '">مشتريات</button>' +
    '<button class="btn btn-navy" data-act="supp-pay" data-id="' + s0.id + '">دفعة</button>' +
    '<button class="btn btn-ghost" data-act="supp-edit" data-id="' + s0.id + '">تعديل</button></div>' +
    '<div class="sec-title"><h2>كشف الحساب</h2></div>' + rows.join('');
};

/* ---------- المصروفات ---------- */
const EXP_CATS = ['نقل وشحن', 'تعبئة وتغليف', 'إيجار', 'مرتبات', 'كهربا ومياه', 'صيانة', 'أخرى'];
VIEWS.expenses = function () {
  const list = db.expenses.slice().sort((a, b) => (a.date < b.date ? 1 : -1));
  const ym = thisMonth();
  const mt = list.filter(e => String(e.date).slice(0, 7) === ym).reduce((s, e) => s + num(e.amount), 0);
  return '<div class="btn-row" style="margin-bottom:12px"><button class="btn btn-orange btn-full" data-act="new-expense">+ مصروف جديد</button></div>' +
    '<div class="card"><div class="kpi-l">مصروفات ' + monthAr(ym) + '</div><div class="kpi-v mono">' + money(mt) + '</div></div>' +
    (list.map(e => '<div class="row" data-act="edit-expense" data-id="' + e.id + '"><div class="row-main"><div class="row-t">' + esc(e.title) + '</div>' +
      '<div class="row-s">' + esc(e.category || '') + ' · ' + dateAr(e.date) + '</div></div><div class="row-v neg">' + money(e.amount) + '</div></div>').join('') ||
      '<div class="empty">مفيش مصروفات</div>');
};

/* ---------- التقارير ---------- */
VIEWS.reports = function () {
  const ym = ui.month;
  const inM = d => String(d || '').slice(0, 7) === ym;
  const sales = db.sales.filter(s => inM(s.date));
  const purchases = db.purchases.filter(s => inM(s.date));
  const exps = db.expenses.filter(e => inM(e.date));
  const pays = db.payments.filter(p => inM(p.date));
  const sTot = sales.reduce((a, s) => a + invTotal(s), 0);
  const pTot = purchases.reduce((a, s) => a + invTotal(s), 0);
  const eTot = exps.reduce((a, e) => a + num(e.amount), 0);
  const coll = sales.reduce((a, s) => a + num(s.paid), 0) + pays.filter(p => p.party === 'customer' && p.kind !== 'deduction').reduce((a, p) => a + num(p.amount), 0);
  const ded = pays.filter(p => p.kind === 'deduction').reduce((a, p) => a + num(p.amount), 0);
  const net = sTot - pTot - eTot;
  const byCust = {};
  sales.forEach(s => { byCust[s.customerId] = (byCust[s.customerId] || 0) + invTotal(s); });
  const topCust = Object.keys(byCust).map(id => ({ name: (customerById(id) || {}).name || '—', v: byCust[id] })).sort((a, b) => b.v - a.v).slice(0, 5);
  const byItem = {};
  sales.forEach(s => (s.lines || []).forEach(l => { byItem[l.itemId] = (byItem[l.itemId] || 0) + num(l.cartons); }));
  const topItem = Object.keys(byItem).map(id => ({ name: itemName(id), v: byItem[id] })).sort((a, b) => b.v - a.v).slice(0, 5);
  return '<div class="card" style="display:flex;align-items:center;justify-content:space-between;gap:8px">' +
    '<button class="btn btn-ghost btn-sm" data-act="month-prev">‹ السابق</button>' +
    '<div style="font-weight:800;font-size:16px">' + monthAr(ym) + '</div>' +
    '<button class="btn btn-ghost btn-sm" data-act="month-next">التالي ›</button></div>' +
    '<div class="kpis">' +
    '<div class="kpi"><div class="kpi-l">المبيعات</div><div class="kpi-v orange mono">' + money(sTot) + '</div></div>' +
    '<div class="kpi"><div class="kpi-l">المشتريات</div><div class="kpi-v mono">' + money(pTot) + '</div></div>' +
    '<div class="kpi"><div class="kpi-l">المصروفات</div><div class="kpi-v bad mono">' + money(eTot) + '</div></div>' +
    '<div class="kpi"><div class="kpi-l">الصافي</div><div class="kpi-v ' + (net >= 0 ? 'good' : 'bad') + ' mono">' + money(net) + '</div></div>' +
    '</div>' +
    '<div class="card"><div class="card-t">ملخص الشهر</div>' +
    '<div class="sum-line"><span>عدد فواتير البيع</span><b>' + arD(sales.length) + '</b></div>' +
    '<div class="sum-line"><span>عدد فواتير المشتريات</span><b>' + arD(purchases.length) + '</b></div>' +
    '<div class="sum-line"><span>التحصيل من العملاء</span><b>' + money(coll) + '</b></div>' +
    '<div class="sum-line"><span>خصم / مرتجعات</span><b>' + money(ded) + '</b></div>' +
    '<div class="sum-line big"><span>صافي الشهر (مبيعات − مشتريات − مصروفات)</span><b>' + money(net) + '</b></div>' +
    '</div>' +
    '<div class="sec-title"><h2>أكبر العملاء</h2></div>' +
    (topCust.map(x => '<div class="row"><div class="row-main"><div class="row-t">' + esc(x.name) + '</div></div><div class="row-v pos">' + money(x.v) + '</div></div>').join('') || '<div class="empty">مفيش مبيعات الشهر ده</div>') +
    '<div class="sec-title"><h2>أكثر الأصناف مبيعًا</h2><span class="tiny muted">بالكرتونة</span></div>' +
    (topItem.map(x => '<div class="row"><div class="row-main"><div class="row-t">' + esc(x.name) + '</div></div><div class="row-v">' + arD(x.v) + ' كرتونة</div></div>').join('') || '<div class="empty">—</div>') +
    '<div class="btn-row" style="margin-top:12px"><button class="btn btn-navy btn-full" data-act="share-report">إرسال التقرير واتساب</button></div>';
};

/* ================= نماذج سريعة (مودال) ================= */
function customerSheet(c) {
  const isNew = !c;
  c = c || { id: '', name: '', area: '', phone: '', opening: '', note: '' };
  openSheet('<h3>' + (isNew ? 'عميل جديد' : 'تعديل عميل') + '</h3>' +
    '<div class="field"><label>اسم العميل</label><input class="inp" data-sf="name" value="' + esc(c.name) + '" placeholder="اسم العميل"></div>' +
    '<div class="two"><div class="field"><label>المنطقة</label><input class="inp" data-sf="area" value="' + esc(c.area) + '" placeholder="المنطقة"></div>' +
    '<div class="field"><label>التليفون</label><input class="inp" data-sf="phone" inputmode="tel" value="' + esc(c.phone) + '" placeholder="01..."></div></div>' +
    '<div class="field"><label>رصيد افتتاحي (لو عليه حساب قديم)</label><input class="inp mono" type="number" inputmode="decimal" step="any" data-sf="opening" value="' + esc(c.opening) + '" placeholder="0.00"></div>' +
    '<div class="field"><label>ملاحظة</label><input class="inp" data-sf="note" value="' + esc(c.note || '') + '"></div>' +
    '<div class="btn-row"><button class="btn btn-orange" data-act="save-cust" data-id="' + esc(c.id) + '">حفظ</button>' +
    '<button class="btn btn-ghost" data-act="close-sheet">إلغاء</button></div>');
}
function supplierSheet(s) {
  const isNew = !s;
  s = s || { id: '', name: '', phone: '', opening: '', note: '' };
  openSheet('<h3>' + (isNew ? 'مورد جديد' : 'تعديل مورد') + '</h3>' +
    '<div class="field"><label>اسم المورد</label><input class="inp" data-sf="name" value="' + esc(s.name) + '"></div>' +
    '<div class="field"><label>التليفون</label><input class="inp" data-sf="phone" inputmode="tel" value="' + esc(s.phone || '') + '"></div>' +
    '<div class="field"><label>رصيد افتتاحي</label><input class="inp mono" type="number" inputmode="decimal" step="any" data-sf="opening" value="' + esc(s.opening) + '" placeholder="0.00"></div>' +
    '<div class="field"><label>ملاحظة</label><input class="inp" data-sf="note" value="' + esc(s.note || '') + '"></div>' +
    '<div class="btn-row"><button class="btn btn-orange" data-act="save-supp" data-id="' + esc(s.id) + '">حفظ</button>' +
    '<button class="btn btn-ghost" data-act="close-sheet">إلغاء</button></div>');
}
function expenseSheet(e) {
  const isNew = !e;
  e = e || { id: '', title: '', amount: '', date: todayISO(), category: EXP_CATS[0], note: '' };
  openSheet('<h3>' + (isNew ? 'مصروف جديد' : 'تعديل مصروف') + '</h3>' +
    '<div class="field"><label>المصروف</label><input class="inp" data-sf="title" value="' + esc(e.title) + '" placeholder="مثال: نقل بضاعة"></div>' +
    '<div class="two"><div class="field"><label>المبلغ</label><input class="inp mono" type="number" inputmode="decimal" step="any" data-sf="amount" value="' + esc(e.amount) + '" placeholder="0.00"></div>' +
    '<div class="field"><label>التاريخ</label><input class="inp" type="date" data-sf="date" value="' + esc(e.date) + '"></div></div>' +
    '<div class="field"><label>النوع</label><select class="inp" data-sf="category">' + EXP_CATS.map(c => '<option' + (c === e.category ? ' selected' : '') + '>' + c + '</option>').join('') + '</select></div>' +
    '<div class="field"><label>ملاحظة</label><input class="inp" data-sf="note" value="' + esc(e.note || '') + '"></div>' +
    '<div class="btn-row"><button class="btn btn-orange" data-act="save-expense" data-id="' + esc(e.id) + '">حفظ</button>' +
    (isNew ? '' : '<button class="btn btn-bad" data-act="del-expense" data-id="' + esc(e.id) + '">حذف</button>') +
    '<button class="btn btn-ghost" data-act="close-sheet">إلغاء</button></div>');
}
function paymentSheet(p, preset) {
  const isNew = !p;
  p = p || { id: '', party: (preset && preset.party) || 'customer', partyId: (preset && preset.partyId) || '', kind: 'payment', amount: '', date: todayISO(), note: '' };
  const custOpts = db.customers.map(c => '<option value="' + c.id + '"' + (c.id === p.partyId && p.party === 'customer' ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('');
  const suppOpts = db.suppliers.map(s => '<option value="' + s.id + '"' + (s.id === p.partyId && p.party === 'supplier' ? ' selected' : '') + '>' + esc(s.name) + '</option>').join('');
  openSheet('<h3>' + (isNew ? 'تسجيل دفعة' : 'تعديل دفعة') + '</h3>' +
    '<div class="field"><label>الدفعة من / لمين</label><select class="inp" data-pf="party">' +
    '<option value="customer"' + (p.party === 'customer' ? ' selected' : '') + '>عميل (دفعة واصلة)</option>' +
    '<option value="supplier"' + (p.party === 'supplier' ? ' selected' : '') + '>مورد (دفعة خارجة)</option></select></div>' +
    '<div class="field" id="payPartyWrap"><label>الاسم</label><select class="inp" data-pf="partyId">' +
    (p.party === 'customer' ? (custOpts || '<option value="">مفيش عملاء</option>') : (suppOpts || '<option value="">مفيش موردين</option>')) + '</select></div>' +
    '<div class="field"><label>نوع الحركة</label><select class="inp" data-pf="kind">' +
    '<option value="payment"' + (p.kind === 'payment' ? ' selected' : '') + '>دفعة</option>' +
    '<option value="deduction"' + (p.kind === 'deduction' ? ' selected' : '') + '>خصم / مرتجع (بيقلل حساب العميل)</option></select></div>' +
    '<div class="two"><div class="field"><label>المبلغ</label><input class="inp mono" type="number" inputmode="decimal" step="any" data-pf="amount" value="' + esc(p.amount) + '" placeholder="0.00"></div>' +
    '<div class="field"><label>التاريخ</label><input class="inp" type="date" data-pf="date" value="' + esc(p.date) + '"></div></div>' +
    '<div class="field"><label>ملاحظة</label><input class="inp" data-pf="note" value="' + esc(p.note || '') + '"></div>' +
    '<div class="btn-row"><button class="btn btn-orange" data-act="save-pay" data-id="' + esc(p.id) + '">حفظ</button>' +
    (isNew ? '' : '<button class="btn btn-bad" data-act="del-pay" data-id="' + esc(p.id) + '">حذف</button>') +
    '<button class="btn btn-ghost" data-act="close-sheet">إلغاء</button></div>');
}

/* ================= صورة الفاتورة (PNG) ================= */
function loadImg(src) { return new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; }); }
function shareText(inv, type) {
  const isSale = type !== 'purchase';
  const party = isSale ? customerById(inv.customerId) : supplierById(inv.supplierId);
  const total = invTotal(inv);
  const prev = isSale ? custBalance(inv.customerId, inv.id) : 0;
  const remain = prev + total - num(inv.paid);
  return 'فاتورة ضمان رقم ' + inv.no + ' — ' + ((party || {}).name || '') + '\n' +
    'التاريخ: ' + dateAr(inv.date) + '\n' +
    'إجمالي الفاتورة: ' + money(total) + ' ج.م\n' +
    'المدفوع: ' + money(inv.paid) + ' ج.م\n' +
    (isSale ? 'المتبقي: ' + money(remain) + ' ج.م' : '');
}

function wrap2(x, text, maxW) {
  const words = String(text).split(' ');
  const lines = [];
  let cur = '';
  for (let i = 0; i < words.length; i++) {
    const t = cur ? cur + ' ' + words[i] : words[i];
    if (x.measureText(t).width <= maxW || !cur) { cur = t; }
    else { lines.push(cur); cur = words[i]; }
  }
  if (cur) lines.push(cur);
  if (lines.length <= 2) return lines;
  const out = [lines[0]];
  let rest = lines.slice(1).join(' ');
  while (x.measureText(rest).width > maxW && rest.length > 4) rest = rest.slice(0, rest.length - 1);
  out.push(rest.replace(/[\s-]+$/, '') + '…');
  return out;
}
async function invoiceBlob(inv, type) {
  const isSale = type !== 'purchase';
  const party = isSale ? customerById(inv.customerId) : supplierById(inv.supplierId);
  const prev = isSale ? custBalance(inv.customerId, inv.id) : 0;
  const total = invTotal(inv);
  const due = prev + total;
  const remain = isSale ? due - num(inv.paid) : total - num(inv.paid);
  const lines = inv.lines || [];
  const W = 1080, PAD = 56, HEAD = 206, META = 154, TH = 68, RH = 124, FOOT = 96;
  let totRows = 3 + (num(inv.discount) > 0 ? 1 : 0) + (isSale && Math.abs(prev) > 0.009 ? 1 : 0) + (isSale ? 1 : 0);
  const TOTH = totRows * 64 + 30;
  const H = HEAD + META + TH + lines.length * RH + TOTH + FOOT;
  let cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const x = cv.getContext('2d');
  try { x.direction = 'rtl'; } catch (e) { }
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, W, H);
  const F = '"Noto Kufi Arabic","Noto Naskh Arabic",Tahoma,Arial,sans-serif';
  const LINE = '#e3e9f3', LINE_S = '#eef2f8', INK = '#0f172a', MUT = '#64748b';

  // ===== الهيدر =====
  x.fillStyle = '#0b2a5b'; x.fillRect(0, 0, W, HEAD);
  x.fillStyle = '#f58220'; x.fillRect(0, HEAD - 5, W, 5);
  const logo = await loadImg('logo-daman.png');
  if (logo) { const lh = 130, lw = lh * logo.width / logo.height; x.drawImage(logo, PAD, (HEAD - lh) / 2, lw, lh); }
  x.textAlign = 'right'; x.textBaseline = 'alphabetic';
  x.fillStyle = '#ffffff'; x.font = 'bold 40px ' + F;
  x.fillText(isSale ? 'فاتورة بيع' : 'فاتورة مشتريات', W - PAD, 84);
  x.fillStyle = '#ff8c2b'; x.font = 'bold 30px ' + F;
  x.fillText('رقم ' + arD(inv.no), W - PAD, 130);
  x.fillStyle = '#c3d3ea'; x.font = '26px ' + F;
  x.fillText(dateAr(inv.date), W - PAD, 172);

  // ===== بيانات الفاتورة =====
  const yM = HEAD;
  x.fillStyle = '#f7f9fc'; x.fillRect(0, yM, W, META);
  x.fillStyle = LINE; x.fillRect(0, yM + META - 2, W, 2);
  const my = yM + 58;
  x.textAlign = 'right'; x.fillStyle = INK; x.font = 'bold 29px ' + F;
  x.fillText((isSale ? 'العميل: ' : 'المورد: ') + ((party || {}).name || '—'), W - PAD, my);
  x.font = '25px ' + F; x.fillStyle = MUT;
  x.fillText('المنطقة: ' + ((party || {}).area || '—'), W - PAD, my + 48);
  x.textAlign = 'left';
  x.font = 'bold 25px ' + F; x.fillStyle = '#334155';
  x.fillText('شركة ضمان للإضاءة', PAD, my);
  x.font = '25px ' + F; x.fillStyle = MUT;
  x.fillText('01123017766', PAD, my + 48);
  x.textAlign = 'right';

  // ===== الجدول =====
  const yT = HEAD + META;
  const cNameR = W - PAD, qtyR = 585, priceR = 415, totR = 235;
  const bx1 = 600, bx2 = 430, bx3 = 250;
  x.fillStyle = '#0b2a5b'; x.fillRect(0, yT, W, TH);
  x.fillStyle = '#ffffff'; x.font = 'bold 22px ' + F; x.textBaseline = 'middle';
  x.fillText('الصنف', cNameR, yT + TH / 2);
  x.fillText('العدد', qtyR, yT + TH / 2);
  x.fillText('السعر (الفئة)', priceR, yT + TH / 2);
  x.fillText('الإجمالي', totR, yT + TH / 2);
  x.textBaseline = 'alphabetic';

  let ry = yT + TH;
  lines.forEach((l, i) => {
    if (i % 2 === 1) { x.fillStyle = '#fafcff'; x.fillRect(0, ry, W, RH); }
    x.textAlign = 'right';
    // اسم الصنف: سطر أو سطرين
    x.fillStyle = INK; x.font = 'bold 25px ' + F;
    const nameLines = wrap2(x, itemName(l.itemId), 404);
    const nameTop = ry + RH / 2 - (nameLines.length === 1 ? 9 : 26);
    nameLines.forEach((ln, k) => x.fillText(ln, cNameR, nameTop + k * 33));
    // العدد: «5 كرتونة» وتحتها «= 250 قطعة»
    x.fillStyle = '#475569'; x.font = '21px ' + F;
    x.fillText(arD(num(l.cartons)) + ' كرتونة', qtyR, ry + RH / 2 - 10);
    x.fillStyle = '#8595ab'; x.font = '20px ' + F;
    x.fillText('= ' + arD(linePieces(l)) + ' قطعة', qtyR, ry + RH / 2 + 24);
    // السعر والإجمالي
    x.fillStyle = '#334155'; x.font = '23px ' + F;
    x.fillText(money(l.price), priceR, ry + RH / 2 + 9);
    x.fillStyle = INK; x.font = 'bold 26px ' + F;
    x.fillText(money(lineTotal(l)), totR, ry + RH / 2 + 9);
    // خطوط فاصلة
    x.strokeStyle = LINE; x.lineWidth = 2;
    x.beginPath(); x.moveTo(0, ry + RH); x.lineTo(W, ry + RH); x.stroke();
    ry += RH;
  });

  // ===== الإجماليات =====
  let ty = ry + 34;
  const rowT = (label, val, opts) => {
    opts = opts || {};
    x.textAlign = 'right';
    x.fillStyle = opts.big ? INK : '#475569';
    x.font = (opts.big ? 'bold 29px ' : '26px ') + F;
    x.fillText(label, W - PAD, ty);
    x.fillStyle = opts.color || (opts.big ? '#0b2a5b' : INK);
    x.font = (opts.big ? 'bold 31px ' : 'bold 26px ') + F;
    x.fillText(val, 620, ty);
    x.strokeStyle = LINE; x.lineWidth = 2;
    x.beginPath(); x.moveTo(PAD, ty + 22); x.lineTo(W - PAD, ty + 22); x.stroke();
    ty += 64;
  };
  rowT('إجمالي الفاتورة', money(total), { big: true, color: '#0b2a5b' });
  if (num(inv.discount) > 0) rowT('خصم', money(inv.discount));
  if (isSale && Math.abs(prev) > 0.009) rowT('الحساب القديم', money(prev));
  if (isSale) rowT('إجمالي المستحق', money(due), { big: true, color: '#f58220' });
  rowT('الدفعة اللي وصل', money(inv.paid), { color: '#1eb257' });
  rowT('المتبقي', money(remain), { big: true, color: '#0b2a5b' });

  // ===== الفوتر =====
  const fy = H - FOOT;
  x.fillStyle = '#0b2a5b'; x.fillRect(0, fy, W, FOOT);
  x.fillStyle = '#f58220'; x.font = '25px ' + F; x.textAlign = 'center';
  x.fillText('للموزعين وتجار الجملة فقط · 01123017766', W / 2, fy + FOOT / 2 + 9);

  // ===== قص أي فراغ أبيض تحت المحتوى =====
  const px = x.getImageData(0, 0, W, H).data;
  let last = H - 1;
  for (; last > 0; last--) {
    let nw = false;
    for (let xx = 0; xx < W; xx += 3) { const i = (last * W + xx) * 4; if (px[i] < 250 || px[i + 1] < 250 || px[i + 2] < 250) { nw = true; break; } }
    if (nw) break;
  }
  if (last + 1 < H) { const c2 = document.createElement('canvas'); c2.width = W; c2.height = last + 1; c2.getContext('2d').drawImage(cv, 0, 0); cv = c2; }

  return await new Promise(res => cv.toBlob(b => res(b), 'image/png'));
}

async function shareInvoice(inv, type) {
  toast('بجهّز صورة الفاتورة…');
  const blob = await invoiceBlob(inv, type);
  if (!blob) { toast('مش عارف أعمل الصورة'); return; }
  const fname = 'فواتير-ضمان-' + inv.no + '.png';
  const file = new File([blob], fname, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'فاتورة ضمان ' + inv.no, text: shareText(inv, type) });
      return;
    } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(blob);
  openSheet('<h3>صورة الفاتورة</h3>' +
    '<img class="share-img" src="' + url + '" alt="فاتورة">' +
    '<div class="btn-row"><a class="btn btn-orange" href="' + url + '" download="' + fname + '">حفظ الصورة</a>' +
    '<a class="btn btn-navy" href="https://wa.me/?text=' + encodeURIComponent(shareText(inv, type)) + '" target="_blank" rel="noopener">افتح واتساب</a></div>' +
    '<div class="tiny muted" style="margin-top:10px">احفظ الصورة الأول، وبعدين ابعتها من الواتساب لأي عميل.</div>' +
    '<button class="btn btn-ghost btn-full" style="margin-top:10px" data-act="close-sheet">قفل</button>');
}

/* ================= أحداث ================= */
var deferredPrompt = null;

function setText(sel, txt) { const n = $(sel); if (n) n.textContent = txt; }
function recalcDraftForm() {
  const d = ui.draft; if (!d) return;
  const isSale = d.type === 'sale';
  const sub = invSubtotal(d), total = sub - num(d.discount);
  const prev = isSale ? custBalance(d.partyId, d.id) : 0;
  const due = prev + total, remain = due - num(d.paid);
  setText('#sum-sub', money(sub));
  setText('#sum-total', money(total));
  if (isSale) { setText('#sum-prev', money(prev)); setText('#sum-due', money(due)); }
  setText('#sum-remain', money(remain));
  d.lines.forEach((l, i) => {
    setText('#ln-pieces-' + i, arD(linePieces(l)) + ' قطعة');
    setText('#ln-total-' + i, money(lineTotal(l)));
  });
}
function sheetVals(prefix) {
  const out = {};
  $$('#sheet-inner [data-' + prefix + ']').forEach(n => { out[n.getAttribute('data-' + prefix)] = n.value; });
  return out;
}
function onInput(e) {
  const t = e.target; if (!t || !t.getAttribute) return;
  const k = t.getAttribute('data-k');
  if (k === 'q') {
    ui.q = t.value; render();
    const q = $('#q'); if (q) { q.focus(); try { q.setSelectionRange(q.value.length, q.value.length); } catch (err) { } }
    return;
  }
  const pf = t.getAttribute('data-pf');
  if (pf === 'party') {
    const v = sheetVals('pf');
    paymentSheet({ id: v.id || '', party: t.value, partyId: '', kind: v.kind, amount: v.amount, date: v.date, note: v.note });
    return;
  }
  if (!k || !ui.draft) return;
  const d = ui.draft;
  const idxRaw = t.getAttribute('data-i');
  if (idxRaw !== null && idxRaw !== '') {
    const idx = parseInt(idxRaw, 10), line = d.lines[idx];
    if (!line) return;
    if (k === 'itemId') { line.itemId = t.value; line.price = lastPrice(t.value); render(); return; }
    if (k === 'cartons') { line.cartons = t.value; recalcDraftForm(); return; }
    if (k === 'price') { line.price = t.value; recalcDraftForm(); return; }
    return;
  }
  if (k === 'partyId') { d.partyId = t.value; render(); return; }
  if (k === 'date') { d.date = t.value; const ds = document.querySelector('.date-show'); if (ds) ds.textContent = dateAr(t.value); return; }
  if (k === 'discount') { d.discount = t.value; recalcDraftForm(); return; }
  if (k === 'paid') { d.paid = t.value; recalcDraftForm(); return; }
  if (k === 'note') { d.note = t.value; return; }
}

function printInvoice(inv, type) {
  $('#printArea').innerHTML = invoiceSheetHTML(inv, type);
  setTimeout(() => { try { window.print(); } catch (e) { } }, 120);
}
function exportJSON() {
  const blob = new Blob([JSON.stringify(db, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'hesabat-daman-' + todayISO() + '.json';
  document.body.appendChild(a); a.click(); a.remove();
  toast('تم تنزيل النسخة الاحتياطية');
}
function importJSON() {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = function () {
    const f = inp.files && inp.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = function () {
      try {
        const p = JSON.parse(String(r.result));
        if (!p || !p.items || !p.customers || !p.sales) throw new Error('bad');
        db = p; saveDB(); render(); toast('تم استرجاع النسخة');
      } catch (e) { toast('الملف ده مش نسخة احتياطية صحيحة'); }
    };
    r.readAsText(f);
  };
  inp.click();
}
function copyLink() {
  const url = location.origin + location.pathname;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(() => toast('تم نسخ اللينك'), () => toast(url));
  } else { toast(url); }
}
function shareTextOnly(title, txt) {
  if (navigator.share) {
    navigator.share({ title: title, text: txt }).catch(() => { });
    return;
  }
  openSheet('<h3>' + esc(title) + '</h3><textarea class="inp" rows="12" style="min-height:240px">' + esc(txt) + '</textarea>' +
    '<div class="btn-row" style="margin-top:10px"><a class="btn btn-orange" href="https://wa.me/?text=' + encodeURIComponent(txt) + '" target="_blank" rel="noopener">افتح واتساب</a>' +
    '<button class="btn btn-ghost" data-act="close-sheet">قفل</button></div>');
}
function shareStatement(c) {
  let txt = 'كشف حساب — ' + c.name + '\nشركة ضمان للإضاءة\n';
  let run = num(c.opening);
  txt += 'رصيد افتتاحي: ' + money(run) + '\n';
  statementData(c.id, true).forEach(x => {
    run += num(x.debit) - num(x.credit);
    txt += dateAr(x.date) + ' — ' + x.label + ': ' + (x.debit ? '+' + money(x.debit) : '−' + money(x.credit)) + ' · الرصيد ' + money(run) + '\n';
  });
  txt += '\nالرصيد الحالي: ' + money(custBalance(c.id)) + ' ج.م';
  shareTextOnly('كشف حساب ' + c.name, txt);
}
function shareReport() {
  const ym = ui.month;
  const inM = d => String(d || '').slice(0, 7) === ym;
  const sales = db.sales.filter(s => inM(s.date));
  const sTot = sales.reduce((a, s) => a + invTotal(s), 0);
  const pTot = db.purchases.filter(s => inM(s.date)).reduce((a, s) => a + invTotal(s), 0);
  const eTot = db.expenses.filter(e => inM(e.date)).reduce((a, e) => a + num(e.amount), 0);
  const coll = sales.reduce((a, s) => a + num(s.paid), 0) + db.payments.filter(p => inM(p.date) && p.party === 'customer' && p.kind !== 'deduction').reduce((a, p) => a + num(p.amount), 0);
  const txt = 'تقرير ' + monthAr(ym) + ' — شركة ضمان للإضاءة\n' +
    'المبيعات: ' + money(sTot) + ' ج.م (' + sales.length + ' فاتورة)\n' +
    'التحصيل: ' + money(coll) + ' ج.م\n' +
    'المشتريات: ' + money(pTot) + ' ج.م\n' +
    'المصروفات: ' + money(eTot) + ' ج.م';
  shareTextOnly('تقرير ' + monthAr(ym), txt);
}
function saveInvoice() {
  const d = ui.draft; if (!d) return;
  const isSale = d.type === 'sale';
  if (!d.partyId) { toast('اختار ' + (isSale ? 'العميل' : 'المورد') + ' الأول'); return; }
  const lines = d.lines.filter(l => num(l.cartons) > 0);
  if (!lines.length) { toast('ضيف صنف بكمية'); return; }
  const rec = {
    id: d.id || uid(),
    no: d.no || nextNo(isSale ? db.sales : db.purchases),
    date: d.date || todayISO(),
    lines: lines.map(l => ({ itemId: l.itemId, cartons: num(l.cartons), price: num(l.price) })),
    discount: num(d.discount), paid: num(d.paid), note: d.note || ''
  };
  if (isSale) rec.customerId = d.partyId; else rec.supplierId = d.partyId;
  const list = isSale ? db.sales : db.purchases;
  const at = list.findIndex(x => x.id === rec.id);
  if (at >= 0) list[at] = rec; else list.push(rec);
  rec.lines.forEach(l => { const it = itemById(l.itemId); if (it) it.lastPrice = l.price; });
  saveDB();
  ui.draft = null;
  toast('تم حفظ الفاتورة ' + rec.no);
  go(isSale ? 'saleView' : 'purchaseView', { id: rec.id });
}

document.addEventListener('click', function (e) {
  if (e.target && e.target.id === 'sheet') { closeSheet(); return; }
  const b = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
  if (!b) return;
  const act = b.getAttribute('data-act');
  const id = b.getAttribute('data-id');
  switch (act) {
    case 'tab': ui.q = ''; go(b.getAttribute('data-v')); break;
    case 'more': { const v = b.getAttribute('data-v'); if (v && v !== 'more') { ui.q = ''; go(v); } else { moreSheet(); } break; }
    case 'close-sheet': closeSheet(); break;
    case 'ask-yes': { const f = askYes; askYes = null; closeSheet(); if (f) f(); break; }
    case 'ask-no': askYes = null; closeSheet(); break;

    case 'new-sale': ui.draft = newDraft('sale'); go('saleForm'); break;
    case 'open-sale': go('saleView', { id: id }); break;
    case 'edit-sale': { const inv = db.sales.find(s => s.id === id); if (inv) { ui.draft = draftFrom('sale', inv); go('saleForm'); } break; }
    case 'del-sale': {
      const inv = db.sales.find(s => s.id === id); if (!inv) break;
      ask('تحذف فاتورة ' + inv.no + '؟ رصيد العميل هيتعدل لوحده.', function () {
        db.sales = db.sales.filter(s => s.id !== id); saveDB(); toast('تم حذف الفاتورة'); go('sales');
      }, 'أيوه احذف');
      break;
    }
    case 'share-sale': { const inv = db.sales.find(s => s.id === id); if (inv) shareInvoice(inv, 'sale'); break; }
    case 'print-sale': { const inv = db.sales.find(s => s.id === id); if (inv) printInvoice(inv, 'sale'); break; }
    case 'add-line': if (ui.draft) { ui.draft.lines.push(blankLine()); render(); } break;
    case 'del-line': if (ui.draft) { ui.draft.lines.splice(parseInt(b.getAttribute('data-i'), 10), 1); if (!ui.draft.lines.length) ui.draft.lines.push(blankLine()); render(); } break;
    case 'save-inv': saveInvoice(); break;
    case 'cancel-form': { const t = ui.draft ? ui.draft.type : 'sale'; ui.draft = null; go(t === 'sale' ? 'sales' : 'purchases'); break; }
    case 'fill-paid': {
      if (!ui.draft) break;
      const pct = num(b.getAttribute('data-pct')) || 0.5;
      const total = invSubtotal(ui.draft) - num(ui.draft.discount);
      ui.draft.paid = Math.round(total * pct * 100) / 100;
      render();
      break;
    }

    case 'new-purchase': ui.draft = newDraft('purchase'); go('purchaseForm'); break;
    case 'open-purchase': go('purchaseView', { id: id }); break;
    case 'edit-purchase': { const inv = db.purchases.find(s => s.id === id); if (inv) { ui.draft = draftFrom('purchase', inv); go('purchaseForm'); } break; }
    case 'del-purchase': {
      const inv = db.purchases.find(s => s.id === id); if (!inv) break;
      ask('تحذف مشتريات ' + inv.no + '؟', function () { db.purchases = db.purchases.filter(s => s.id !== id); saveDB(); toast('تم الحذف'); go('purchases'); }, 'أيوه احذف');
      break;
    }
    case 'print-purchase': { const inv = db.purchases.find(s => s.id === id); if (inv) printInvoice(inv, 'purchase'); break; }

    case 'new-item': itemSheet(null); break;
    case 'edit-item': itemSheet(itemById(id)); break;
    case 'save-item': {
      const v = sheetVals('sf');
      if (!v.name || !v.name.trim()) { toast('اكتب اسم الصنف'); break; }
      const bpc = Math.max(1, num(v.bpc) || 1);
      if (id) {
        const it = itemById(id);
        if (it) { it.name = v.name.trim(); it.bpc = bpc; it.price = num(v.price); }
      } else {
        db.items.push({ id: uid(), name: v.name.trim(), bpc: bpc, price: num(v.price) });
      }
      saveDB(); closeSheet(); render(); toast('تم الحفظ');
      break;
    }
    case 'del-item': ask('تحذف الصنف ده؟', function () { db.items = db.items.filter(z => z.id !== id); saveDB(); closeSheet(); render(); toast('تم الحذف'); }, 'أيوه احذف'); break;

    case 'new-cust': customerSheet(null); break;
    case 'open-cust': go('customer', { id: id }); break;
    case 'cust-edit': customerSheet(customerById(id)); break;
    case 'cust-sale': { ui.draft = newDraft('sale'); ui.draft.partyId = id; go('saleForm'); break; }
    case 'cust-pay': paymentSheet(null, { party: 'customer', partyId: id }); break;
    case 'cust-statement': { const c = customerById(id); if (c) shareStatement(c); break; }
    case 'save-cust': {
      const v = sheetVals('sf');
      if (!v.name || !v.name.trim()) { toast('اكتب اسم العميل'); break; }
      if (id) {
        const c = customerById(id);
        Object.assign(c, { name: v.name.trim(), area: (v.area || '').trim(), phone: (v.phone || '').trim(), opening: num(v.opening), note: v.note || '' });
      } else {
        db.customers.push({ id: uid(), name: v.name.trim(), area: (v.area || '').trim(), phone: (v.phone || '').trim(), opening: num(v.opening), note: v.note || '', createdAt: todayISO() });
      }
      saveDB(); closeSheet(); render(); toast('تم الحفظ');
      break;
    }

    case 'new-supp': supplierSheet(null); break;
    case 'open-supp': go('supplier', { id: id }); break;
    case 'supp-edit': supplierSheet(supplierById(id)); break;
    case 'supp-purchase': { ui.draft = newDraft('purchase'); ui.draft.partyId = id; go('purchaseForm'); break; }
    case 'supp-pay': paymentSheet(null, { party: 'supplier', partyId: id }); break;
    case 'save-supp': {
      const v = sheetVals('sf');
      if (!v.name || !v.name.trim()) { toast('اكتب اسم المورد'); break; }
      if (id) {
        const s0 = supplierById(id);
        Object.assign(s0, { name: v.name.trim(), phone: (v.phone || '').trim(), opening: num(v.opening), note: v.note || '' });
      } else {
        db.suppliers.push({ id: uid(), name: v.name.trim(), phone: (v.phone || '').trim(), opening: num(v.opening), note: v.note || '', createdAt: todayISO() });
      }
      saveDB(); closeSheet(); render(); toast('تم الحفظ');
      break;
    }

    case 'new-expense': expenseSheet(null); break;
    case 'edit-expense': { const ex = db.expenses.find(z => z.id === id); if (ex) expenseSheet(ex); break; }
    case 'save-expense': {
      const v = sheetVals('sf');
      if (!v.title || !v.title.trim()) { toast('اكتب اسم المصروف'); break; }
      if (num(v.amount) <= 0) { toast('اكتب المبلغ'); break; }
      if (id) {
        const ex = db.expenses.find(z => z.id === id);
        Object.assign(ex, { title: v.title.trim(), amount: num(v.amount), date: v.date || todayISO(), category: v.category, note: v.note || '' });
      } else {
        db.expenses.push({ id: uid(), title: v.title.trim(), amount: num(v.amount), date: v.date || todayISO(), category: v.category, note: v.note || '' });
      }
      saveDB(); closeSheet(); render(); toast('تم الحفظ');
      break;
    }
    case 'del-expense': ask('تحذف المصروف ده؟', function () { db.expenses = db.expenses.filter(z => z.id !== id); saveDB(); closeSheet(); render(); toast('تم الحذف'); }, 'أيوه احذف'); break;

    case 'new-payment': paymentSheet(null, { party: 'customer', partyId: (db.customers[0] || {}).id }); break;
    case 'edit-pay': { const p = db.payments.find(z => z.id === id); if (p) paymentSheet(p); break; }
    case 'save-pay': {
      const v = sheetVals('pf');
      if (!v.partyId) { toast('اختار الاسم'); break; }
      if (num(v.amount) <= 0) { toast('اكتب المبلغ'); break; }
      if (id) {
        const p = db.payments.find(z => z.id === id);
        Object.assign(p, { party: v.party, partyId: v.partyId, kind: v.kind, amount: num(v.amount), date: v.date || todayISO(), note: v.note || '' });
      } else {
        db.payments.push({ id: uid(), party: v.party, partyId: v.partyId, kind: v.kind, amount: num(v.amount), date: v.date || todayISO(), note: v.note || '' });
      }
      saveDB(); closeSheet(); render(); toast('تم تسجيل الدفعة');
      break;
    }
    case 'del-pay': ask('تحذف الدفعة دي؟', function () { db.payments = db.payments.filter(z => z.id !== id); saveDB(); closeSheet(); render(); toast('تم الحذف'); }, 'أيوه احذف'); break;

    case 'export': exportJSON(); break;
    case 'import': importJSON(); break;
    case 'copy-link': copyLink(); break;
    case 'install': {
      if (deferredPrompt) { deferredPrompt.prompt(); deferredPrompt = null; }
      else { installSheet(); }
      break;
    }
    case 'month-prev': ui.month = addMonth(ui.month, -1); render(); break;
    case 'month-next': ui.month = addMonth(ui.month, 1); render(); break;
    case 'share-report': shareReport(); break;
    default: break;
  }
});
document.addEventListener('input', onInput);
document.addEventListener('change', onInput);

/* ================= تشغيل ================= */
function setupEnv() {
  const ua = navigator.userAgent || '';
  const inApp = /FBAN|FBAV|FB_IAB|Instagram|Line\/|WhatsApp|Snapchat/i.test(ua);
  if (inApp) {
    const url = location.href.split('#')[0];
    const intent = 'intent://' + url.replace(/^https?:\/\//, '') + '#Intent;scheme=https;package=com.android.chrome;end';
    const a = $('#inappOpen'); if (a) a.setAttribute('href', intent);
    const box = $('#inapp'); if (box) box.classList.remove('hidden');
  }
  window.addEventListener('appinstalled', function () { try { render(); } catch (err) { } });
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault(); deferredPrompt = e;
    const btn = $('#installBtn'); if (btn) btn.classList.remove('hidden');
  });
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () { }); });
  }
}

loadDB();
setupEnv();
render();
