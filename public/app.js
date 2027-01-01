'use strict';
/* =====================================================================
   مكتبتي الذكية — التطبيق الأساسي (الأرشيف، المجلدات، العرض التلقائي، الجدول)
   كل البيانات تُخزَّن محلياً في IndexedDB داخل المتصفح.
   ===================================================================== */

/* ---------------- وضع تطبيق أندرويد (Capacitor) ---------------- */
/* ---- وضع الملف المحلي: عند فتح index.html مباشرة نتصل بالخادم المحلي برمز ربط ---- */
const FILE_MODE = location.protocol === 'file:';
const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* */ } };
if (FILE_MODE) {
  const m = /[#&]pair=([0-9a-f]{32})/.exec(location.hash), pm = /[#&]port=(\d{2,5})/.exec(location.hash);
  if (m) { lsSet('sl-token', m[1]); if (pm) lsSet('sl-port', pm[1]); try { history.replaceState(null, '', location.pathname + location.search); } catch { /* */ } }
}
async function api(path, opts = {}) {
  if (!FILE_MODE) return fetch(path, opts);
  const P = window.SL_PAIR || {}, tok = P.token || lsGet('sl-token');
  if (!tok) throw new Error('هذه الميزة تحتاج الخادم المحلي: شغّل start.bat ثم حدّث الصفحة (F5).');
  try { return await fetch('http://127.0.0.1:' + (P.port || lsGet('sl-port') || 3000) + path, { ...opts, headers: { ...(opts.headers || {}), 'X-Pair-Token': tok } }); }
  catch { throw new Error('تعذّر الاتصال بالخادم المحلي. شغّل start.bat ثم أعد المحاولة.'); }
}
const NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const CAPP = (n) => (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins[n]) || null;

/* ---------------- أدوات مساعدة ---------------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const PROPS = new Set(['value', 'checked', 'selected', 'disabled', 'muted', 'controls', 'autoplay', 'loop', 'playsInline', 'htmlFor']);

/** إنشاء عناصر DOM بأمان (بدون innerHTML) */
function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2).toLowerCase(), v);
    else if (PROPS.has(k)) e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  const add = (k) => {
    if (k == null || k === false) return;
    if (Array.isArray(k)) k.forEach(add);
    else e.append(k.nodeType ? k : document.createTextNode(String(k)));
  };
  kids.forEach(add);
  return e;
}
function sel(options, value, onChange) {
  const s = h('select', { onChange: () => onChange(s.value) }, options.map(([v, l]) => h('option', { value: v }, l)));
  s.value = value;
  return s;
}
const ICONS = {
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
  play: '<polygon points="6 4 20 12 6 20 6 4"/>',
  pause: '<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M18 6L6 18M6 6l12 12"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
  upload: '<path d="M12 15V3M7 8l5-5 5 5M5 21h14"/>',
  rotL: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  rotR: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  flipH: '<path d="M12 3v18"/><path d="M8 7L3 12l5 5V7zM16 7l5 5-5 5V7z"/>',
  type: '<path d="M4 7V4h16v3M9 20h6M12 4v16"/>',
  blur: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>',
  video: '<rect x="2" y="5" width="14" height="14" rx="2"/><path d="M22 8l-6 4 6 4z"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  link: '<path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  tag: '<path d="M20 12l-8 8-9-9V3h8z"/><circle cx="7.5" cy="7.5" r="1.2"/>',
  sparkle: '<path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z"/>',
  skipL: '<path d="M19 20L9 12l10-8zM5 19V5"/>',
  skipR: '<path d="M5 4l10 8-10 8zM19 5v14"/>',
  volume: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
  mute: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19"/><path d="M22 9l-6 6M16 9l6 6"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
  chevron: '<polyline points="6 9 12 15 18 9"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5V21h16"/>',
};
function icon(name, size = 18) {
  const s = document.createElement('span');
  s.className = 'ic';
  s.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`;
  return s;
}
function btn(label, o = {}) {
  return h('button', { class: 'btn ' + (o.cls || ''), title: o.title, disabled: o.disabled, onClick: o.onClick }, o.ic ? icon(o.ic, o.size || 16) : null, label);
}
function ibtn(ic, title, onClick, cls = '') {
  return h('button', { class: 'icon-btn ' + cls, title, 'aria-label': title, onClick }, icon(ic, 17));
}
const fmtBytes = (n) => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(0) + ' KB' : n < 1073741824 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1073741824).toFixed(2) + ' GB';
const fmtClock = (s) => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
const fmtDur = (s) => { s = Math.round(s || 0); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const dayKey = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const WEEK_ORDER = [6, 0, 1, 2, 3, 4, 5];
const toMin = (t) => { const [a, b] = String(t || '0:0').split(':').map(Number); return (a || 0) * 60 + (b || 0); };

function toast(msg, kind = 'info', ms = 3400) {
  const t = h('div', { class: 'toast ' + kind }, msg);
  $('#toasts').append(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, ms);
}
function modal(title, body, o = {}) {
  const back = h('div', { class: 'modal-back' });
  const close = () => { back.remove(); document.removeEventListener('keydown', esc); if (o.onClose) o.onClose(); };
  const esc = (e) => { if (e.key === 'Escape' && $$('.modal-back').pop() === back) close(); };
  const box = h('div', { class: 'modal' + (o.wide ? ' wide' : '') + (o.full ? ' full' : '') },
    h('div', { class: 'modal-h' }, h('h3', {}, title), h('button', { class: 'icon-btn', title: 'إغلاق', onClick: close }, icon('x'))),
    h('div', { class: 'modal-b' }, body));
  back.append(box);
  if (!o.noBackClose) back.addEventListener('pointerdown', (e) => { if (e.target === back) close(); });
  document.addEventListener('keydown', esc);
  document.body.append(back);
  return { close, el: box };
}
function empty(title, text) { return h('div', { class: 'empty' }, h('b', {}, title), text); }

/* ---------------- التخزين المحلي (IndexedDB) ---------------- */
const DB = {
  db: null,
  open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('smart-library', 1);
      r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('items', { keyPath: 'id' }); d.createObjectStore('kv'); };
      r.onsuccess = () => { this.db = r.result; res(); };
      r.onerror = () => rej(r.error);
    });
  },
  tx(store, mode, fn) {
    return new Promise((res, rej) => {
      const t = this.db.transaction(store, mode);
      const rq = fn(t.objectStore(store));
      t.oncomplete = () => res(rq && rq.result);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    });
  },
  all: (store) => DB.tx(store, 'readonly', (s) => s.getAll()),
  get: (store, k) => DB.tx(store, 'readonly', (s) => s.get(k)),
  put: (store, v, k) => DB.tx(store, 'readwrite', (s) => (k === undefined ? s.put(v) : s.put(v, k))),
  del: (store, k) => DB.tx(store, 'readwrite', (s) => s.delete(k)),
  clear: (store) => DB.tx(store, 'readwrite', (s) => s.clear()),
};

/* ---------------- الحالة والبيانات الافتراضية ---------------- */
const S = {
  items: [], tree: { cats: [] }, cats: [], tasks: [], progress: {}, settings: {},
  view: 'library', q: '', fType: 'all', fCat: 'all', fPlace: 'all', schedMode: 'day', schedRef: new Date(), shareId: null, cleanup: null,
};
const defSchedule = () => ({ mode: 'always', from: '08:00', to: '22:00', days: Array.from({ length: 7 }, () => ({ on: true, from: '08:00', to: '22:00' })) });
const defHero = () => ({ image: { speed: 5, schedule: defSchedule() }, video: { schedule: defSchedule() } });
const DEFAULT_CATS = [
  { id: 'nature', name: 'طبيعة', kw: ['nature', 'forest', 'mountain', 'sea', 'beach', 'sky', 'flower', 'sunset', 'طبيعة', 'سماء', 'بحر', 'جبل', 'شجر', 'زهور', 'غروب'] },
  { id: 'people', name: 'أشخاص', kw: ['portrait', 'people', 'person', 'face', 'selfie', 'girl', 'boy', 'man', 'woman', 'family', 'شخص', 'وجه', 'عائلة'] },
  { id: 'food', name: 'طعام', kw: ['food', 'recipe', 'cook', 'pizza', 'burger', 'cake', 'coffee', 'طعام', 'وصفة', 'أكل', 'قهوة', 'حلى'] },
  { id: 'animals', name: 'حيوانات', kw: ['animal', 'cat', 'dog', 'bird', 'horse', 'lion', 'حيوان', 'قط', 'كلب', 'طير', 'حصان'] },
  { id: 'cars', name: 'سيارات', kw: ['car', 'auto', 'vehicle', 'bike', 'motor', 'سيارة', 'دراجة'] },
  { id: 'city', name: 'مدن وعمارة', kw: ['city', 'building', 'architecture', 'street', 'tower', 'mosque', 'مدينة', 'عمارة', 'برج', 'مسجد', 'شارع'] },
  { id: 'tech', name: 'تقنية', kw: ['tech', 'code', 'software', 'computer', 'phone', 'robot', 'تقنية', 'برمجة', 'هاتف', 'حاسوب'] },
  { id: 'sport', name: 'رياضة', kw: ['sport', 'football', 'soccer', 'gym', 'run', 'match', 'رياضة', 'كرة', 'تمرين'] },
  { id: 'art', name: 'فن وتصميم', kw: ['art', 'design', 'paint', 'drawing', 'illustration', 'poster', 'فن', 'تصميم', 'رسم'] },
  { id: 'edu', name: 'تعليمي', kw: ['tutorial', 'lesson', 'course', 'learn', 'lecture', 'education', 'شرح', 'درس', 'دورة', 'تعلم', 'محاضرة'] },
  { id: 'screens', name: 'لقطات شاشة', kw: ['screenshot', 'screen', 'لقطة'] },
  { id: 'other', name: 'أخرى', kw: [] },
];
const save = (k) => DB.put('kv', S[k], k);
const catName = (id) => (S.cats.find((c) => c.id === id) || { name: id }).name;

async function loadAll() {
  S.items = (await DB.all('items')).sort((a, b) => b.added - a.added);
  S.cats = (await DB.get('kv', 'cats')) || DEFAULT_CATS.map((c) => ({ ...c, builtin: true }));
  S.tasks = (await DB.get('kv', 'tasks')) || [];
  S.progress = (await DB.get('kv', 'progress')) || {};
  S.settings = Object.assign({ autoClassify: true }, (await DB.get('kv', 'settings')) || {});
  S.tree = (await DB.get('kv', 'tree')) || { cats: [] };
  if (!S.settings.hero) S.settings.hero = defHero();
  if (!S.settings.hero.folders) S.settings.hero.folders = { speed: 5, schedule: defSchedule() };
  if (!S.settings.migratedTree) await migrateOld();
  try { S.dirHandle = (await Promise.race([DB.get('kv', 'dirHandle'), new Promise((r) => setTimeout(() => r(null), 3000))])) || null; } catch { S.dirHandle = null; }
}
/** ترحيل مرة واحدة من النموذج القديم: المجلدان المختاران ◂ نجمة على العنصر، والمجلدات المخصصة ◂ تصنيف «مجلدات قديمة» */
async function migrateOld() {
  const old = await DB.get('kv', 'folders'), touched = new Set();
  if (Array.isArray(old)) {
    for (const f of old) {
      const kind = f.id === 'fav-img' ? 'image' : f.id === 'fav-vid' ? 'video' : '';
      if (!kind) continue;
      if (f.speed) S.settings.hero.image.speed = kind === 'image' ? f.speed : S.settings.hero.image.speed;
      if (f.schedule) S.settings.hero[kind].schedule = f.schedule;
      for (const id of f.itemIds || []) { const it = S.items.find((i) => i.id === id); if (it) { it.fav = true; touched.add(it); } }
    }
    const custom = old.filter((f) => !f.builtin && (f.itemIds || []).length);
    if (custom.length) {
      const cat = { id: 'c_' + uid(), name: 'مجلدات قديمة', topics: [] };
      for (const f of custom) {
        const t = { id: 't_' + uid(), name: f.name }; cat.topics.push(t);
        for (const id of f.itemIds) { const it = S.items.find((i) => i.id === id); if (it && !it.place) { it.place = { c: cat.id, t: t.id }; touched.add(it); } }
      }
      S.tree.cats.push(cat);
    }
    for (const it of touched) await DB.put('items', it);
    await DB.put('kv', S.tree, 'tree');
  }
  S.settings.migratedTree = true;
  await DB.put('kv', S.settings, 'settings');
}

/* ---------------- التعرّف والتصنيف التلقائي ---------------- */
// تعرّف محلي بالكامل على الجهاز: كلمات مفتاحية من الاسم/الرابط/العنوان + تحليل ألوان الصورة.
function pixelStats(src, sw, sh) {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(src, 0, 0, sw, sh, 0, 0, 32, 32);
  const d = x.getImageData(0, 0, 32, 32).data;
  let br = 0, sat = 0, green = 0, blue = 0, skin = 0, warm = 0;
  const n = d.length / 4;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), s = mx ? (mx - mn) / mx : 0;
    br += mx / 255; sat += s;
    if (g > r * 1.05 && g >= b * 0.95 && s > 0.15) green++;
    else if (b > r * 1.1 && b >= g * 0.95 && s > 0.15) blue++;
    if (r > 95 && g > 40 && b > 20 && r > g && r > b && (r - mn) > 15 && Math.abs(r - g) > 15) skin++;
    if (r > g && r > b && s > 0.4) warm++;
  }
  return { bright: br / n, sat: sat / n, green: green / n, blue: blue / n, skin: skin / n, warm: warm / n };
}
function classifyItem(item, st) {
  const text = [item.name, item.src, item.title].join(' ').toLowerCase();
  const tokens = new Set(text.split(/[^a-z0-9؀-ۿ]+/).filter(Boolean));
  const scores = [];
  for (const c of S.cats) {
    let sc = 0;
    for (const k of c.kw || []) {
      const kk = k.toLowerCase();
      if (/[؀-ۿ]/.test(kk) ? text.includes(kk) : (tokens.has(kk) || tokens.has(kk + 's'))) sc++;
    }
    if (sc) scores.push([c.id, sc]);
  }
  scores.sort((a, b) => b[1] - a[1]);
  let cats = scores.slice(0, 2).map((s) => s[0]);
  if (!cats.length && st) {
    if (item.type === 'image' && st.skin > 0.22) cats = ['people'];
    else if (st.green + st.blue > 0.5) cats = ['nature'];
    else if (st.warm > 0.45 && st.sat > 0.35) cats = ['food'];
  }
  if (!cats.length) cats = ['other'];
  cats = cats.filter((id) => S.cats.some((c) => c.id === id));
  if (!cats.length && S.cats.length) cats = [S.cats[S.cats.length - 1].id];
  item.cats = cats; item.auto = true;
  const tags = [({ video: 'فيديو', doc: 'مستند' })[item.type] || 'صورة'];
  if (item.w && item.h) {
    const r = item.w / item.h;
    tags.push(r > 1.1 ? 'أفقي' : r < 0.9 ? 'عمودي' : 'مربع');
    if (Math.max(item.w, item.h) >= 1920) tags.push('دقة عالية');
  }
  if (st) tags.push(st.bright < 0.35 ? 'داكن' : st.bright > 0.7 ? 'فاتح' : 'متوازن', ...(st.sat > 0.5 ? ['زاهي'] : []));
  item.tags = tags;
}
function drawThumb(src, w, h2) {
  const k = Math.min(1, 360 / Math.max(w, h2));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h2 * k));
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.78);
}
async function probe(blob, type) {
  const url = URL.createObjectURL(blob);
  try {
    if (type === 'image') {
      const img = new Image(); img.src = url;
      await img.decode();
      const w = img.naturalWidth, hh = img.naturalHeight;
      return { w, h: hh, dur: 0, thumb: drawThumb(img, w, hh), stats: pixelStats(img, w, hh) };
    }
    const v = document.createElement('video');
    v.muted = true; v.preload = 'auto'; v.playsInline = true; v.src = url;
    await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = () => rej(new Error('تعذّر قراءة الفيديو')); });
    const dur = isFinite(v.duration) ? v.duration : 0;
    if (dur > 1) { v.currentTime = Math.min(1, dur / 3); await new Promise((r) => { v.onseeked = r; setTimeout(r, 2500); }); }
    const w = v.videoWidth, hh = v.videoHeight;
    return { w, h: hh, dur, thumb: drawThumb(v, w, hh), stats: pixelStats(v, w, hh) };
  } finally { URL.revokeObjectURL(url); }
}
const cleanName = (n) => String(n || 'ملف').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 120);
const DOC_EXT = new Set(['pdf', 'txt', 'md', 'rtf', 'doc', 'docx', 'odt', 'csv', 'xls', 'xlsx', 'ppt', 'pptx']);
const DOC_MIME = /^(application\/(pdf|msword|rtf|vnd\.(openxmlformats|ms-|oasis)\S*)|text\/(plain|markdown|csv|rtf))$/i;
const EXT_MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', ogv: 'video/ogg', pdf: 'application/pdf', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv' };
const extOf = (n) => { const m = /\.([a-z0-9]{1,6})$/i.exec(String(n || '')); return m ? m[1].toLowerCase() : ''; };
/** نوع الملف: image | video | doc (حسب النوع والامتداد) أو null إن لم يكن مدعوماً */
function kindOf(blob, name) {
  const t = blob.type || EXT_MIME[extOf(name)] || '';
  if (t === 'image/svg+xml') return null;
  if (t.startsWith('image/')) return 'image';
  if (t.startsWith('video/')) return 'video';
  return DOC_EXT.has(extOf(name)) || DOC_MIME.test(t) ? 'doc' : null;
}
function docThumb(ext) {
  const c = document.createElement('canvas'); c.width = 320; c.height = 240; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 320, 240); g.addColorStop(0, '#242a55'); g.addColorStop(1, '#141836'); x.fillStyle = g; x.fillRect(0, 0, 320, 240);
  x.fillStyle = '#eef0ff'; x.beginPath(); x.moveTo(110, 36); x.lineTo(190, 36); x.lineTo(222, 68); x.lineTo(222, 204); x.lineTo(110, 204); x.closePath(); x.fill();
  x.fillStyle = '#b9bdea'; x.beginPath(); x.moveTo(190, 36); x.lineTo(190, 68); x.lineTo(222, 68); x.closePath(); x.fill();
  x.fillStyle = '#c9cdf5'; for (let i = 0; i < 4; i++) x.fillRect(126, 112 + i * 16, i === 3 ? 50 : 80, 6);
  x.fillStyle = '#7c6cff'; x.fillRect(110, 78, 62, 22);
  x.fillStyle = '#fff'; x.font = '700 14px Tahoma, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText((ext || 'doc').toUpperCase().slice(0, 5), 141, 89);
  return c.toDataURL('image/png');
}
async function ingest(blob, name, src = '', title = '', place = null) {
  const nm = cleanName(name || title);
  const kind = kindOf(blob, nm);
  if (!kind) throw new Error('نوع الملف غير مدعوم. المدعوم: صور وفيديو ومستندات (PDF وTXT وDOCX وXLSX وPPTX…)');
  const ext = extOf(nm), mime = blob.type || EXT_MIME[ext] || 'application/octet-stream';
  if (!blob.type && EXT_MIME[ext]) blob = new Blob([blob], { type: mime });
  let m;
  if (kind === 'doc') m = { w: 0, h: 0, dur: 0, thumb: docThumb(ext), stats: null };
  else {
    try { m = await probe(blob, kind); } catch (e) { throw new Error(e && e.message && /فيديو/.test(e.message) ? e.message : 'تعذّر قراءة الملف أو أن صيغته غير مدعومة في هذا المتصفح'); }
  }
  const item = { id: uid(), name: nm, type: kind, mime, blob, size: blob.size, w: m.w, h: m.h, dur: m.dur, thumb: m.thumb, src, title, added: Date.now(), cats: [], tags: [], auto: true, place: place || null, fav: false };
  if (S.settings.autoClassify) classifyItem(item, m.stats); else { item.cats = []; item.auto = false; }
  await DB.put('items', item);
  S.items.unshift(item);
  autoWrite(item);
  return item;
}
const b64utf8 = (s) => { let t = ''; new TextEncoder().encode(s).forEach((x) => { t += String.fromCharCode(x); }); return btoa(t); };
const blobB64 = (b) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(r.error); r.readAsDataURL(b); });
let sessionPass = '';
function normServer(u) { try { const x = new URL(String(u || '').trim()); return x.protocol === 'https:' ? x.origin : ''; } catch { return ''; } }
function askServer() {
  return new Promise((resolve, reject) => {
    const url = h('input', { type: 'text', dir: 'ltr', placeholder: 'https://اسم-تطبيقك.onrender.com', value: S.settings.serverUrl || '' });
    const pass = h('input', { type: 'password', dir: 'ltr', placeholder: 'كلمة المرور', value: sessionPass || S.settings.savedPass || '' });
    const rem = h('input', { type: 'checkbox', checked: !!S.settings.savedPass });
    let ok = false;
    const m = modal('الاتصال بالخادم', h('div', {},
      h('p', { class: 'mut' }, 'يُستخدم الخادم فقط لجلب الصور والفيديو من الروابط. أرشيفك يبقى على هذا الجهاز.'),
      h('div', { class: 'field' }, h('span', {}, 'عنوان الخادم (https)'), url),
      h('div', { class: 'field' }, h('span', {}, 'كلمة المرور'), pass),
      h('label', { class: 'chk', style: { margin: '6px 0 14px' } }, rem, 'تذكّر كلمة المرور على هذا الجهاز'),
      btn('حفظ ومتابعة', { cls: 'primary', onClick: async () => {
        const u = normServer(url.value);
        if (!u) { toast('أدخل عنوان خادم يبدأ بـ https://', 'warn'); return; }
        if (!pass.value) { toast('أدخل كلمة المرور', 'warn'); return; }
        S.settings.serverUrl = u; sessionPass = pass.value;
        if (rem.checked) S.settings.savedPass = pass.value; else delete S.settings.savedPass;
        await save('settings'); ok = true; m.close(); resolve({ url: u, pass: sessionPass });
      } })), { onClose: () => { if (!ok) reject(new Error('أُلغي الاتصال بالخادم')); } });
  });
}
async function apiFetch(u) {
  if (!NATIVE) return api('/api/fetch?url=' + encodeURIComponent(u));
  for (let attempt = 0; attempt < 2; attempt++) {
    const url = normServer(S.settings.serverUrl), pass = sessionPass || S.settings.savedPass || '';
    const cfg = (!url || !pass || attempt > 0) ? await askServer() : { url, pass };
    let r;
    try { r = await fetch(cfg.url + '/api/fetch?url=' + encodeURIComponent(u), { headers: { Authorization: 'Basic ' + b64utf8('u:' + cfg.pass) } }); }
    catch { throw new Error('تعذّر الوصول إلى الخادم. تحقق من العنوان ومن اتصال الإنترنت (قد يحتاج الخادم المجاني دقيقة ليستيقظ).'); }
    if (r.status !== 401) return r;
    sessionPass = ''; delete S.settings.savedPass; await save('settings'); toast('كلمة المرور غير صحيحة', 'bad');
  }
  throw new Error('فشل التحقق من كلمة المرور');
}
/** حفظ/مشاركة ملف: في التطبيق تظهر قائمة المشاركة (حفظ في الملفات، واتساب…)، وفي المتصفح تنزيل مباشر */
async function saveBlobFile(blob, name) {
  const FS = CAPP('Filesystem'), SH = CAPP('Share');
  if (NATIVE && FS && SH) {
    try {
      const path = 'export/' + safeName(name), CH = 3 * 1024 * 1024;
      let uri = '';
      for (let o = 0; o < blob.size; o += CH) {
        const data = await blobB64(blob.slice(o, o + CH));
        if (!o) uri = (await FS.writeFile({ path, data, directory: 'CACHE', recursive: true })).uri;
        else await FS.appendFile({ path, data, directory: 'CACHE' });
      }
      await SH.share({ title: name, url: uri, dialogTitle: 'حفظ أو مشاركة' });
    } catch (e) { if (!/cancel/i.test(String((e && e.message) || e))) toast('تعذّر الحفظ: ' + ((e && e.message) || e), 'bad', 5000); }
    return;
  }
  const u = URL.createObjectURL(blob), a = h('a', { href: u, download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 10000);
}

/** جلب مباشر من المتصفح (احتياطي): يستخدم شبكتك أنت، فيعمل مع المواقع التي تحظر عناوين الخوادم، لكن بشرط أن يسمح الموقع بـ CORS */
async function directFetch(u) {
  const r = await fetch(u, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const blob = await r.blob();
  if (blob.size > 300 * 1024 * 1024) throw new Error('الملف كبير');
  let name = 'media'; try { name = decodeURIComponent(new URL(u).pathname.split('/').pop() || '') || 'media'; } catch { /* */ }
  const ct = (r.headers.get('content-type') || blob.type || '').split(';')[0].trim();
  if (ct && !/^(image|video)\//.test(ct) && ct !== 'application/pdf' && ct !== 'text/plain' && ct !== 'application/octet-stream') throw new Error('not media');
  if (ct && blob.type !== ct) return { blob: new Blob([blob], { type: ct }), name };
  return { blob, name };
}
async function addFromUrl(u, place) {
  let r, err = null;
  try {
    r = await apiFetch(u);
    if (!r.ok) { let m = 'تعذّر الجلب'; try { m = (await r.json()).error || m; } catch { /* */ } err = new Error(m); }
  } catch (e) { err = e; }
  if (!err) {
    const blob = await r.blob();
    const name = decodeURIComponent(r.headers.get('X-Filename') || '') || 'media';
    const title = decodeURIComponent(r.headers.get('X-Title') || '');
    return ingest(blob, name, u, title, place);
  }
  // الاحتياط: جلب مباشر من المتصفح، إلا إذا رفض الخادم الرابط لأسباب أمنية أو كان الخطأ من التطبيق نفسه
  if (S.settings.directFallback !== false && /^https?:\/\//i.test(u) && !/داخلي|محلي|غير مسموحة|كلمة المرور/.test(err.message)) {
    try { const d = await directFetch(u); toast('تعذّر الجلب عبر الخادم، فجُلب الملف مباشرة من متصفحك', 'info', 4000); return await ingest(d.blob, d.name, u, '', place); } catch { /* نُظهر خطأ الخادم الأصلي */ }
  }
  throw err;
}
/** نافذة أخطاء الجلب: بدل رسالة عابرة، تُعرض الأسباب والحلول */
function showFetchErrors(fails) {
  const body = h('div', {},
    fails.map((f) => h('div', { class: 'ferr' }, h('div', { class: 'ferr-u', dir: 'ltr', translate: 'no' }, f.url), h('div', { class: 'ferr-m' }, f.msg))),
    h('div', { class: 'note' }, 'نصيحة: افتح الرابط في المتصفح، احفظ الصورة أو الفيديو على جهازك (زر الفأرة الأيمن ← حفظ الصورة باسم)، ثم أضفه من «رفع من الجهاز». بعض المواقع تمنع التحميل من برامج أخرى أو من الخوادم.'),
    h('div', { class: 'row', style: { marginTop: '10px' } }, btn('إغلاق', { onClick: () => m.close() })));
  const m = modal('تعذّر جلب بعض الروابط', body);
}
/** رابط يوتيوب: نجلب صورة الغلاف العامة فقط (لا الفيديو) */
function ytId(u) {
  const m = /^https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})(?![\w-])/i.exec(u);
  return m ? m[1] : '';
}
async function addYoutubeThumb(u, id, place) {
  let it;
  try { it = await addFromUrl(`https://img.youtube.com/vi/${id}/maxresdefault.jpg`, place); }
  catch { it = await addFromUrl(`https://img.youtube.com/vi/${id}/hqdefault.jpg`, place); }
  it.name = 'youtube-' + id + '.jpg'; it.src = u; it.title = 'صورة غلاف فيديو يوتيوب';
  await DB.put('items', it);
  return it;
}
let busy = false;
// forcedPlace: undefined = اسأل المستخدم عن مكان الحفظ، null = غير مصنّف، {c,t} = موضوع محدد
async function addLinks(text, forcedPlace) {
  const urls = (text.match(/https?:\/\/[^\s"'<>]+/g) || []).map((u) => u.replace(/[.,;:!?)\]}،؛»”]+$/, ''));
  if (!urls.length) { toast('الصق رابطاً صالحاً يبدأ بـ http أو https', 'warn'); return; }
  if (busy) { toast('هناك عملية جلب جارية', 'warn'); return; }
  let place = forcedPlace;
  if (place === undefined) { const loc = await askLocation({ summary: `سيُجلب ${urls.length} رابط، ويُحدَّد نوع كل ملف تلقائياً.` }); if (!loc) return; place = loc.place; }
  await prepAutoSave();
  busy = true; let ok = 0; const fails = [];
  for (const [i, u] of urls.entries()) {
    toast(`جارٍ الجلب (${i + 1}/${urls.length})…`, 'info', 1800);
    try { const id = ytId(u); if (id) { await addYoutubeThumb(u, id, place); toast('تم جلب صورة غلاف الفيديو (الفيديو نفسه لا يُجلب من يوتيوب)', 'info', 4500); } else await addFromUrl(u, place); ok++; } catch (e) { fails.push({ url: u, msg: e.message || 'تعذّر الجلب' }); }
  }
  busy = false;
  if (fails.length) showFetchErrors(fails);
  if (ok) { toast(`تمت إضافة ${ok} ملف إلى: ${placeText({ place })}`, 'ok'); render(); }
}
/* ---------- نقل الملفات (لا نسخها): نحتفظ بمقبض الملف الأصلي لنحذفه بعد نجاح الإضافة ---------- */
const FILE_HANDLES = new WeakMap();
const CAN_MOVE = () => !NATIVE && typeof window.showOpenFilePicker === 'function';
const moveOn = () => S.settings.moveFiles !== false;
/** يفتح نافذة اختيار الملفات: بمقابض (يتيح النقل) إن كان المتصفح يدعمها، وإلا يعيد null ليُستخدم حقل الملف العادي */
async function pickDeviceFiles() {
  if (!CAN_MOVE() || !moveOn()) return null;
  let hs;
  try { hs = await window.showOpenFilePicker({ multiple: true, id: 'smart-library-import' }); }
  catch (e) { return e && e.name === 'AbortError' ? [] : null; }
  const files = [];
  for (const hd of hs) { try { const f = await hd.getFile(); FILE_HANDLES.set(f, hd); files.push(f); } catch { /* */ } }
  return files;
}
/** يحذف الأصل من الجهاز (نقل). يعيد {moved, failed} */
async function removeOriginals(list) {
  let moved = 0, failed = 0;
  for (const hd of list) {
    try {
      if (typeof hd.remove !== 'function') throw new Error('unsupported');
      if (hd.requestPermission && (await hd.queryPermission({ mode: 'readwrite' })) !== 'granted' && (await hd.requestPermission({ mode: 'readwrite' })) !== 'granted') throw new Error('denied');
      await hd.remove(); moved++;
    } catch { failed++; }
  }
  return { moved, failed };
}
let copyHintShown = false;
async function addFiles(files, forcedPlace) {
  const good = [], types = { image: 0, video: 0, doc: 0 }, canMoveAny = files.some((f) => FILE_HANDLES.has(f));
  for (const f of files) { const k = kindOf(f, f.name); if (k) { good.push(f); types[k]++; } else toast(`${f.name}: نوع غير مدعوم (المدعوم: صور وفيديو ومستندات PDF/TXT/DOCX…)`, 'bad', 5000); }
  if (!good.length) return [];
  if (busy) { toast('هناك عملية جارية', 'warn'); return []; }
  let place = forcedPlace;
  if (place === undefined) { const loc = await askLocation({ types, summary: `سيُحفظ ${good.length} ملف (${types.image} صورة، ${types.video} فيديو، ${types.doc} مستند):`, note: canMoveAny && moveOn() ? 'النقل مفعّل: يُحذف الأصل من جهازك بعد نجاح الإضافة.' : '' }); if (!loc) return []; place = loc.place; }
  await prepAutoSave();
  busy = true; let ok = 0; const toRemove = [], okFiles = [];
  for (const f of good) {
    try { await ingest(f, f.name, '', '', place); ok++; okFiles.push(f); if (moveOn() && FILE_HANDLES.has(f)) toRemove.push(FILE_HANDLES.get(f)); } catch (e) { toast(`${f.name}: ${e.message}`, 'bad', 5000); }
  }
  busy = false;
  let extra = '';
  if (toRemove.length) { const r = await removeOriginals(toRemove); extra = r.moved ? ` • نُقل ${r.moved} (حُذف الأصل)` : ''; if (r.failed) toast(`تعذّر حذف الأصل لـ ${r.failed} ملف (أُضيفت نسخة إلى المكتبة).`, 'warn', 6000); }
  else if (ok && moveOn() && !copyHintShown && !good.some((f) => FILE_HANDLES.has(f))) { copyHintShown = true; if (CAN_MOVE()) toast('لنقل الملفات (حذف الأصل) استخدم زر «رفع من الجهاز» أو اسحبها وأفلتها هنا.', 'info', 6000); else toast('هذا المتصفح لا يسمح بحذف الأصل بعد الإضافة، فنُسخت الملفات. للنقل استخدم Chrome أو Edge على الحاسوب.', 'info', 7000); }
  if (ok) { toast(`تمت إضافة ${ok} ملف إلى: ${placeText({ place })}${extra}`, 'ok'); render(); }
  return okFiles;
}

/* ---------- صندوق الوارد: ملفات أُرسلت من قائمة ويندوز (زر الفأرة الأيمن) ---------- */
const Inbox = {
  snoozed: new Set(), busy: false, off: false,
  async poll() {
    if (this.off || this.busy || busy || NATIVE) return;
    let j;
    try { const r = await api('/api/inbox', { cache: 'no-store' }); if (!r.ok) { if ([401, 403, 404, 501].includes(r.status)) this.off = true; return; } j = await r.json(); } catch { return; }
    const list = (j.files || []).filter((f) => !this.snoozed.has(f.id));
    if (!list.length || document.querySelector('.modal-back')) { if (list.length) this.flash(list.length); return; }
    this.busy = true;
    try {
      const files = [];
      for (const f of list) {
        try { const r = await api('/api/inbox/' + encodeURIComponent(f.id), { cache: 'no-store' }); if (!r.ok) continue; const b = await r.blob(); const fl = new File([b], f.name, { type: EXT_MIME[extOf(f.name)] || '' }); fl.inboxId = f.id; files.push(fl); } catch { /* */ }
      }
      if (!files.length) return;
      toast(`وصل ${files.length} ملف من ويندوز (نقل إلى المكتبة)`, 'info', 3500); this.flash(files.length);
      const done = await addFiles(files);
      const okIds = new Set(done.map((f) => f.inboxId));
      for (const f of files) { if (okIds.has(f.inboxId)) { try { await api('/api/inbox/' + encodeURIComponent(f.inboxId), { method: 'DELETE' }); } catch { /* */ } } else this.snoozed.add(f.inboxId); }
    } finally { this.busy = false; document.title = document.title.replace(/^\(\d+\) /, ''); }
  },
  flash(n) { // تنبيه التبويب إن كان في الخلفية
    if (!document.hidden) return; const t0 = document.title.replace(/^\(\d+\) /, ''); document.title = `(${n}) ` + t0; try { window.focus(); } catch { /* */ }
  },
  start() { if (NATIVE) return; setTimeout(() => this.poll(), 1500); setInterval(() => this.poll(), 4000); document.addEventListener('visibilitychange', () => { if (!document.hidden) this.poll(); }); },
};

/* ---------------- المجلدات والجدولة ---------------- */
function isActive(f, d = new Date()) {
  const s = f.schedule || { mode: 'always' };
  if (s.mode === 'always') return true;
  const m = d.getHours() * 60 + d.getMinutes();
  const inR = (a, b) => { const x = toMin(a), y = toMin(b); return x <= y ? (m >= x && m <= y) : (m >= x || m <= y); };
  if (s.mode === 'daily') return inR(s.from, s.to);
  const w = s.days[d.getDay()];
  return !!(w && w.on && inR(w.from, w.to));
}
function scheduleText(f) {
  const s = f.schedule || { mode: 'always' };
  if (s.mode === 'always') return 'طوال الوقت';
  if (s.mode === 'daily') return `يومياً ${s.from}–${s.to}`;
  const on = WEEK_ORDER.filter((d) => s.days[d].on);
  return on.length ? 'أسبوعياً: ' + on.map((d) => `${DAYS[d]} ${s.days[d].from}–${s.days[d].to}`).join('، ') : 'أسبوعياً (لا أيام محددة)';
}
/* العرض التلقائي: الصور/الفيديوهات التي عليها ⭐ تُستدعى من مكانها الأصلي (بلا مجلدات خاصة) */
function folderOf(id) {
  if (id === 'fav-fold') { const cfg = S.settings.hero.folders; return { id, builtin: true, type: 'mixed', name: 'المجلدات المختارة', speed: cfg.speed || 5, schedule: cfg.schedule, itemIds: starredFolderItems().map((i) => i.id) }; }
  const kind = id === 'fav-vid' ? 'video' : 'image', cfg = S.settings.hero[kind];
  return { id, builtin: true, type: kind, name: kind === 'video' ? 'الفيديوهات المختارة' : 'الصور المختارة', speed: cfg.speed || 5, schedule: cfg.schedule,
    itemIds: S.items.filter((i) => i.fav && i.type === kind).map((i) => i.id) };
}

/* ---------------- لوحة العرض التلقائي ---------------- */
const Hero = {
  el: null, tab: 'fav-img', manual: false, idx: 0, timer: null, urls: new Map(), playing: true, muted: true, list: [], sig: '', stage: null,
  init() { this.box = h('section', { class: 'hero' }); this.bar = h('div', { class: 'hero-tabs' }); this.el = h('div', { class: 'hero-wrap' }, this.box, this.bar); setInterval(() => { if (S.view === 'library' && !document.querySelector('.modal-back')) this.refresh(); }, 30000); },
  url(it) { if (!this.urls.has(it.id)) this.urls.set(it.id, URL.createObjectURL(it.blob)); return this.urls.get(it.id); },
  listFor(f) { return f.itemIds.map((id) => S.items.find((i) => i.id === id)).filter((i) => i && (f.type === 'mixed' ? i.type !== 'doc' : i.type === f.type)); },
  suspend() { clearTimeout(this.timer); this.sig = ''; if (this.stage) $$('video', this.stage).forEach((v) => v.pause()); },
  refresh(force) {
    const imgF = folderOf('fav-img'), vidF = folderOf('fav-vid'), fldF = folderOf('fav-fold');
    const usable = (f) => isActive(f) && this.listFor(f).length > 0;
    if (!this.manual && !usable(folderOf(this.tab))) {
      const other = ['fav-img', 'fav-vid', 'fav-fold'].find((id) => id !== this.tab && usable(folderOf(id)));
      if (other) this.tab = other;
    }
    const f = folderOf(this.tab);
    const list = this.listFor(f);
    const sig = [this.tab, isActive(f), f.speed, list.map((i) => i.id).join(','), isActive(imgF), isActive(vidF), isActive(fldF)].join('|');
    if (!force && sig === this.sig) return;
    this.sig = sig; this.list = list;
    clearTimeout(this.timer);
    for (const [id, u] of this.urls) { if (!S.items.some((i) => i.id === id)) { URL.revokeObjectURL(u); this.urls.delete(id); } }
    this.build(f, isActive(f));
  },
  build(f, active) {
    const el = this.box; el.replaceChildren();
    this.bar.replaceChildren(...['fav-img', 'fav-vid', 'fav-fold'].map((id) => {
      const ff = folderOf(id), act = isActive(ff);
      return h('button', { class: 'hero-tab' + (this.tab === id ? ' on' : '') + (act ? '' : ' off'), onClick: () => { this.tab = id; this.manual = true; this.refresh(true); } },
        icon(id === 'fav-img' ? 'image' : id === 'fav-vid' ? 'video' : 'folder', 15), ff.name, h('i', { class: 'dot' + (act ? ' live' : '') }));
    }), h('button', { class: 'hero-tab', onClick: openHeroSettings }, icon('gear', 15), 'إعدادات العرض'), typeof socialChip === 'function' ? socialChip() : null);
    this.stage = h('div', { class: 'stage' });
    el.append(this.stage);
    if (!this.list.length) {
      el.append(h('div', { class: 'hero-empty' }, h('div', {}, h('b', {}, `لا توجد عناصر في «${f.name}» بعد`), f.type === 'mixed' ? 'ضع ⭐ على تصنيف أو موضوع في «الأرشيف العام» ليُعرض كل ما فيه من صور وفيديو هنا.' : 'ضع علامة ⭐ على أي صورة أو فيديو في الأرشيف ليُعرض هنا من مكانه الأصلي.')));
      return;
    }
    if (!active) {
      el.append(h('div', { class: 'hero-empty' }, h('div', {}, h('b', {}, `«${f.name}» خارج وقت الجدولة الآن`), scheduleText(f))));
      return;
    }
    this.caption = h('div', { class: 'hero-cap' });
    this.count = h('div', { class: 'hero-sub' });
    const playBtn = ibtn(this.playing ? 'pause' : 'play', 'تشغيل/إيقاف مؤقت', () => this.toggle(playBtn));
    this.seek = h('input', { type: 'range', class: 'hero-seek', min: 0, max: 100, step: 0.1, value: 0, 'aria-label': 'موضع التشغيل', onInput: () => { if (this.vid && isFinite(this.vid.duration)) this.vid.currentTime = +this.seek.value; } });
    this.tcur = h('span', { class: 'tm' }, '0:00'); this.ttot = h('span', { class: 'tm' }, '0:00');
    this.vol = h('input', { type: 'range', class: 'hero-vol', min: 0, max: 1, step: 0.05, value: this.muted ? 0 : (this.volume == null ? 1 : this.volume), 'aria-label': 'مستوى الصوت', onInput: () => { this.volume = +this.vol.value; this.muted = this.volume === 0; $$('video', this.stage).forEach((v) => { v.volume = this.volume; v.muted = this.muted; }); setMute(); } });
    const muteBtn = ibtn(this.muted ? 'mute' : 'volume', 'كتم/تشغيل الصوت', () => { this.muted = !this.muted; if (!this.muted && !(this.volume > 0)) this.volume = 1; this.vol.value = this.muted ? 0 : this.volume; $$('video', this.stage).forEach((v) => { v.muted = this.muted; v.volume = this.volume == null ? 1 : this.volume; }); setMute(); });
    const setMute = () => muteBtn.replaceChildren(icon(this.muted ? 'mute' : 'volume', 17));
    this.vrow = h('div', { class: 'hero-seekrow' }, this.tcur, this.seek, this.ttot);
    this.arow = h('div', { class: 'hero-volrow' }, muteBtn, this.vol);
    const ctl = h('div', { class: 'hero-ctl' }, ibtn('skipL', 'السابق', () => this.show(this.idx - 1)), playBtn, ibtn('skipR', 'التالي', () => this.show(this.idx + 1)), this.arow);
    el.append(h('div', { class: 'hero-info' }, h('div', { class: 'hero-meta' }, this.caption, this.count), this.vrow, ctl));
    this.show(Math.min(this.idx, this.list.length - 1));
  },
  tick(v) {
    if (v !== this.vid || !this.seek) return;
    const d = isFinite(v.duration) ? v.duration : 0, t = v.currentTime || 0;
    this.seek.max = d || 1; if (document.activeElement !== this.seek) this.seek.value = t;
    rangeFill(this.seek); this.tcur.textContent = fmtClock(t); this.ttot.textContent = fmtClock(d);
  },
  toggle(b) {
    this.playing = !this.playing;
    b.replaceChildren(icon(this.playing ? 'pause' : 'play', 17));
    if (this.playing) this.show(this.idx); else { clearTimeout(this.timer); $$('video', this.stage).forEach((v) => v.pause()); }
  },
  show(i) {
    const L = this.list; if (!L.length) return;
    this.idx = (i + L.length) % L.length;
    const it = L[this.idx], f = folderOf(this.tab), url = this.url(it);
    clearTimeout(this.timer);
    let node;
    if (it.type === 'image') {
      node = h('img', { class: 'slide', src: url, alt: it.name });
      if (this.playing && L.length > 1) this.timer = setTimeout(() => this.show(this.idx + 1), Math.max(1, f.speed || 5) * 1000);
    } else {
      node = h('video', { class: 'slide', src: url, playsInline: true });
      node.muted = this.muted; node.volume = this.volume == null ? 1 : this.volume; node.loop = L.length === 1;
      node.addEventListener('timeupdate', () => this.tick(node)); node.addEventListener('loadedmetadata', () => this.tick(node)); node.addEventListener('durationchange', () => this.tick(node));
      node.onended = () => { if (this.playing && L.length > 1) this.show(this.idx + 1); };
      if (this.playing) node.play().catch(() => { /* قد يمنع المتصفح التشغيل التلقائي */ });
    }
    this.vid = it.type === 'video' ? node : null;
    if (this.vrow) this.vrow.classList.toggle('off', !this.vid);
    if (this.arow) this.arow.classList.toggle('off', !this.vid);
    if (this.vid) this.tick(node); 
    this.stage.append(node);
    requestAnimationFrame(() => requestAnimationFrame(() => node.classList.add('in')));
    $$('.slide', this.stage).filter((n) => n !== node).forEach((n) => { n.classList.remove('in'); setTimeout(() => { if (n.tagName === 'VIDEO') n.pause(); n.remove(); }, 750); });
    this.caption.textContent = it.name;
    this.count.textContent = `${this.idx + 1} / ${L.length}` + (it.type === 'image' && L.length > 1 ? ` • كل ${f.speed || 5} ث` : '');
  },
};

/* ---------------- واجهة: الأرشيف ---------------- */
const FILE_ACCEPT = 'image/*,video/*,.pdf,.txt,.md,.rtf,.doc,.docx,.odt,.csv,.xls,.xlsx,.ppt,.pptx';
const TYPE_LABEL = { image: 'صورة', video: 'فيديو', doc: 'مستند' };
function filtered() {
  const q = norm(S.q.trim());
  return S.items.filter((i) =>
    (S.fType === 'all' || i.type === S.fType) &&
    (S.fCat === 'all' || i.cats.includes(S.fCat)) &&
    matchPlace(i, S.fPlace) &&
    (!q || norm([i.name, i.tags.join(' '), i.cats.map(catName).join(' '), i.src || '', placeText(i)].join(' ')).includes(q)));
}
function viewLibrary(root) {
  Hero.refresh(true);
  root.append(Hero.el);

  const input = h('input', { type: 'text', placeholder: 'الصق رابط صورة أو فيديو أو PDF (أو عدة روابط) ثم اضغط Enter…', dir: 'ltr', autocomplete: 'off' });
  const go = async () => { const v = input.value; input.value = ''; if (v.trim()) await addLinks(v); };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  const fileIn = h('input', { type: 'file', accept: FILE_ACCEPT, multiple: true, style: { display: 'none' }, onChange: () => { addFiles(Array.from(fileIn.files)); fileIn.value = ''; } });
  root.append(h('div', { class: 'addbar' },
    h('div', { class: 'urlbox' }, icon('link', 17), input),
    btn('جلب من الرابط', { cls: 'primary', ic: 'download', onClick: go }),
    btn('رفع من الجهاز', { ic: 'upload', onClick: async () => { const f = await pickDeviceFiles(); if (f === null) fileIn.click(); else if (f.length) addFiles(f); } }), fileIn));

  const grid = h('div', { class: 'grid' + (cardMode() === 'reel' ? ' reels' : '') });
  const tagDD = h('div', { class: 'dd' });
  const renderChips = () => {
    const cur = S.fCat === 'all' ? null : S.cats.find((c) => c.id === S.fCat);
    const cnt = (id) => S.items.filter((i) => i.cats.includes(id)).length;
    const pick = (id) => { S.fCat = id; tagDD.classList.remove('open'); renderChips(); renderGrid(); };
    const row = (id, label, n) => h('button', { class: 'dd-item' + (S.fCat === id ? ' on' : ''), onClick: () => pick(id) }, h('span', {}, label), h('em', {}, String(n)));
    const panel = h('div', { class: 'dd-panel' },
      row('all', 'كل الوسوم', S.items.length), ...S.cats.map((c) => row(c.id, c.name, cnt(c.id))),
      h('button', { class: 'dd-item add', onClick: () => { tagDD.classList.remove('open'); openCatManager(); } }, h('span', {}, '＋ إدارة الوسوم الذكية')));
    const tbtn = h('button', { class: 'btn dd-btn' + (cur ? ' active' : ''), title: 'تصفية بالوسوم', 'aria-haspopup': 'true', onClick: (e) => { e.stopPropagation(); tagDD.classList.toggle('open'); } },
      icon('tag', 16), h('span', {}, cur ? 'الوسم: ' + cur.name : 'كل الوسوم'), h('i', { class: 'dd-caret' }, '▾'));
    tagDD.replaceChildren(tbtn, panel);
  };
  if (!window.__ddBound) { window.__ddBound = true; document.addEventListener('click', (e) => { $$('.dd.open').forEach((d) => { if (!d.contains(e.target)) d.classList.remove('open'); }); }); document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $$('.dd.open').forEach((d) => d.classList.remove('open')); }); }
  const typeSeg = h('div', { class: 'seg', style: { margin: 0 } }, [['all', 'الكل'], ['image', 'صور'], ['video', 'فيديو'], ['doc', 'مستندات']].map(([v, l]) =>
    h('button', { class: S.fType === v ? 'on' : '', onClick: (e) => { S.fType = v; $$('button', typeSeg).forEach((b) => b.classList.remove('on')); e.currentTarget.classList.add('on'); renderGrid(); } }, l)));
  const search = h('input', { class: 'search', type: 'text', placeholder: 'ابحث بالاسم أو التصنيف أو الموضوع…', value: S.q, onInput: () => { S.q = search.value; renderGrid(); } });
  const placeSel = sel(placeOptions(), S.fPlace, (v) => { S.fPlace = v; renderGrid(); });
  const modeSeg = h('div', { class: 'seg modeseg', style: { margin: 0 } }, [['reel', 'بطاقات عمودية', 'image'], ['detail', 'بطاقات تفصيلية', 'folder']].map(([m, l, ic]) =>
    h('button', { class: cardMode() === m ? 'on' : '', title: l, onClick: async () => { S.settings.cardMode = m; await save('settings'); render(); } }, m === 'reel' ? '▮▮▮' : '▤')));
  root.append(h('div', { class: 'filters' }, search, tagDD, typeSeg, placeSel, modeSeg));
  renderChips();
  root.append(grid);

  function renderGrid() {
    const list = filtered();
    grid.replaceChildren();
    if (!S.items.length) { grid.replaceWith(h('div', {}, empty('أرشيفك فارغ', 'ابدأ بلصق رابط في الأعلى أو ارفع ملفات من جهازك (يمكنك أيضاً سحبها وإفلاتها هنا). سيُطلب منك اختيار التصنيف والموضوع.'))); return; }
    if (!list.length) { grid.append(h('div', { style: { gridColumn: '1/-1' } }, empty('لا نتائج', 'جرّب تغيير الفلاتر أو البحث.'))); return; }
    list.forEach((it) => grid.append(card(it)));
  }
  renderGrid();
}
const cardMode = () => (S.settings && S.settings.cardMode) || 'reel';
const baseName = (n) => { const e = extOf(n); return e && n.length > e.length + 1 ? n.slice(0, -(e.length + 1)) : n; };
function reelCard(it) {
  const ext = extOf(it.name).toUpperCase();
  return h('div', { class: 'reel' + (it.fav ? ' fav' : ''), onClick: () => openViewer(it) },
    h('img', { src: it.thumb, alt: it.name, loading: 'lazy' }),
    it.type === 'video' ? h('span', { class: 'rl-play' }, icon('play', 16)) : null,
    it.fav ? h('span', { class: 'rl-star' }, icon('star', 14)) : null,
    h('button', { class: 'rl-more', title: 'خيارات', onClick: (e) => { e.stopPropagation(); openItemMenu(it); } }, '⋮'),
    h('div', { class: 'rl-info' },
      h('div', { class: 'rl-title', dir: 'auto' }, baseName(it.name)),
      h('div', { class: 'rl-meta' }, it.type === 'video' ? h('span', { dir: 'ltr' }, fmtDur(it.dur)) : h('span', { dir: 'ltr' }, it.type === 'doc' ? (ext || 'DOC') : (it.w ? `${it.w}×${it.h}` : ext)),
        it.cats[0] ? h('span', { class: 'rl-tag' }, catName(it.cats[0])) : null)));
}
/** قائمة إجراءات العنصر (للبطاقات العمودية) */
function openItemMenu(it) {
  const ext = extOf(it.name).toUpperCase(), done = (fn) => () => { mm.close(); fn(); };
  const row = (ic, label, fn, cls = '') => h('button', { class: 'sheet-btn ' + cls, onClick: done(fn) }, icon(ic, 18), h('span', {}, label));
  const mm = modal(baseName(it.name), h('div', { class: 'sheet' },
    h('div', { class: 'sheet-info' }, [ext, it.type !== 'doc' && it.w ? `${it.w}×${it.h}` : '', fmtBytes(it.size), it.type === 'video' ? fmtDur(it.dur) : ''].filter(Boolean).map((x) => h('span', { class: 'ci', dir: 'ltr' }, x))),
    h('div', { class: 'cplace' }, icon('folder', 14), h('span', { dir: 'auto' }, placeText(it))),
    it.cats.length ? h('div', { class: 'cats' }, it.cats.map((c) => h('span', { class: 'cat' }, catName(c)))) : null,
    it.type !== 'doc' ? row('star', it.fav ? 'إزالة النجمة من لوحة العرض' : 'نجمة: إظهار في لوحة العرض', async () => { it.fav = !it.fav; await DB.put('items', it); render(); }) : null,
    row('tag', 'تعديل الوسوم', () => openItemCats(it)),
    row('folder', 'نقل إلى تصنيف وموضوع آخر', () => openItemPlace(it)),
    it.type !== 'doc' ? row('edit', 'تحرير في الاستوديو', () => openStudio(it)) : null,
    it.type !== 'doc' ? row('share', 'مشاركة ونشر', () => { S.shareId = it.id; go('share'); }) : null,
    row('trash', 'حذف', () => deleteItem(it), 'danger')), {});
}
function card(it) {
  if (cardMode() === 'reel') return reelCard(it);
  const favBtn = it.type === 'doc' ? null : h('button', { class: 'icon-btn' + (it.fav ? ' on' : ''), title: it.fav ? 'إزالة النجمة (يُحذف من لوحة العرض)' : 'نجمة: يُعرض في لوحة العرض من مكانه الأصلي', 'aria-label': 'نجمة',
    onClick: async () => { it.fav = !it.fav; await DB.put('items', it); toast(it.fav ? 'أُضيف إلى لوحة العرض ⭐' : 'أُزيل من لوحة العرض', 'ok', 1800); render(); } }, icon('star', 16));
  const catsEl = h('div', { class: 'cats' }, (it.cats.length ? it.cats : []).slice(0, 3).map((c) =>
    h('span', { class: 'cat' + (it.auto ? ' auto' : ''), title: it.auto ? 'وسم تلقائي — اضغط للتعديل' : 'اضغط للتعديل', onClick: () => openItemCats(it) }, catName(c))));
  if (!it.cats.length) catsEl.append(h('span', { class: 'cat', onClick: () => openItemCats(it) }, '+ وسم'));
  const ext = extOf(it.name).toUpperCase();
  return h('div', { class: 'card' },
    h('div', { class: 'thumb', onClick: () => openViewer(it) },
      h('img', { src: it.thumb, alt: it.name, loading: 'lazy' }),
      h('span', { class: 'badge' }, icon(TYPE_ICON[it.type], 13), it.type === 'doc' ? (ext || 'مستند') : TYPE_LABEL[it.type]),
      it.type === 'video' ? [h('span', { class: 'badge dur' }, fmtDur(it.dur)), h('div', { class: 'playmark' }, h('span', {}, icon('play', 20)))] : null),
    h('div', { class: 'cbody' },
      h('div', { class: 'cname', title: it.name, dir: 'auto' }, baseName(it.name)),
      h('div', { class: 'cinfo' },
        ext ? h('span', { class: 'ci ext' }, ext) : null,
        it.type !== 'doc' && it.w ? h('span', { class: 'ci' }, `${it.w}×${it.h}`) : null,
        h('span', { class: 'ci' }, fmtBytes(it.size))),
      h('div', { class: 'cplace', title: 'مكان الحفظ: ' + placeText(it) }, icon('folder', 14), h('span', { dir: 'auto' }, placeText(it))),
      catsEl),
    h('div', { class: 'actions' }, favBtn,
      ibtn('folder', 'نقل إلى تصنيف وموضوع آخر', () => openItemPlace(it)),
      it.type !== 'doc' ? ibtn('edit', 'تحرير في الاستوديو', () => openStudio(it)) : null,
      it.type !== 'doc' ? ibtn('share', 'مشاركة', () => { S.shareId = it.id; go('share'); }) : null,
      h('span', { class: 'sp' }),
      ibtn('trash', 'حذف', () => deleteItem(it), 'danger')));
}
async function deleteItem(it, quiet, noConfirm) {
  if (!noConfirm && !confirm(`حذف «${it.name}» نهائياً من الأرشيف؟ (النسخة المحفوظة على جهازك، إن وُجدت، لا تُحذف)`)) return;
  await DB.del('items', it.id);
  S.items = S.items.filter((i) => i.id !== it.id);
  S.tasks = S.tasks.filter((t) => t.itemId !== it.id);
  await save('tasks');
  if (!noConfirm) toast('تم الحذف', 'ok', 1800); if (!quiet) render();
}
/** مكبّرة للصور: أزرار + / − / إعادة، عجلة الفأرة، السحب للتحريك، والقرص بإصبعين */
function zoomable(img) {
  let k = 1, x = 0, y = 0; const MIN = 1, MAX = 8;
  const wrap = h('div', { class: 'zoomwrap' }), pts = new Map(); let d0 = 0, k0 = 1;
  const lab = h('span', { class: 'zlab' }, '100%');
  const apply = () => {
    const r = wrap.getBoundingClientRect(), mx = Math.max(0, (r.width * k - r.width) / 2), my = Math.max(0, (r.height * k - r.height) / 2);
    x = Math.min(mx, Math.max(-mx, x)); y = Math.min(my, Math.max(-my, y));
    img.style.transform = `translate(${x}px,${y}px) scale(${k})`; lab.textContent = Math.round(k * 100) + '%';
    wrap.classList.toggle('zoomed', k > 1);
  };
  const set = (nk) => { k = Math.min(MAX, Math.max(MIN, nk)); if (k === 1) { x = 0; y = 0; } apply(); };
  wrap.addEventListener('wheel', (e) => { e.preventDefault(); set(k * (e.deltaY < 0 ? 1.15 : 1 / 1.15)); }, { passive: false });
  wrap.addEventListener('dblclick', () => set(k > 1 ? 1 : 2.5));
  wrap.addEventListener('contextmenu', (e) => e.preventDefault());
  wrap.addEventListener('dragstart', (e) => e.preventDefault());
  wrap.addEventListener('pointerdown', (e) => { if (e.target.closest('.ztools') || (e.pointerType === 'mouse' && e.button !== 0)) return; wrap.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 2) { const [a, b] = [...pts.values()]; d0 = Math.hypot(a.x - b.x, a.y - b.y); k0 = k; } });
  wrap.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId); if (!p) return;
    if (pts.size === 2) { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); const [a, b] = [...pts.values()]; set(k0 * Math.hypot(a.x - b.x, a.y - b.y) / (d0 || 1)); return; }
    if (k > 1) { x += e.clientX - p.x; y += e.clientY - p.y; apply(); }
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  const up = (e) => pts.delete(e.pointerId); wrap.addEventListener('pointerup', up); wrap.addEventListener('pointercancel', up);
  wrap.append(img, h('div', { class: 'ztools' }, ibtn('plus', 'تكبير', () => set(k * 1.4)), lab, h('button', { class: 'icon-btn', title: 'تصغير', 'aria-label': 'تصغير', onClick: () => set(k / 1.4) }, h('b', { style: { fontSize: '20px', lineHeight: 1 } }, '−')), btn('100%', { cls: 'sm', onClick: () => set(1) })));
  return wrap;
}
function openViewer(it) {
  const url = URL.createObjectURL(it.blob), ext = extOf(it.name);
  let media;
  if (it.type === 'video') media = h('video', { class: 'viewer-media', src: url, controls: true, playsInline: true, autoplay: true });
  else if (it.type === 'image') media = zoomable(h('img', { class: 'viewer-media', src: url, alt: it.name, draggable: false }));
  else {
    media = h('div', { class: 'doc-prev', dir: 'auto' });
    if (['txt', 'md', 'csv'].includes(ext)) it.blob.slice(0, 100000).text().then((t) => { media.textContent = t + (it.size > 100000 ? '\n\n… (معاينة أول 100KB)' : ''); });
    else media.append(h('div', { class: 'mut' }, `معاينة ملفات ${(ext || 'هذا النوع').toUpperCase()} غير متاحة هنا. استخدم «فتح» أو «تنزيل الأصل».`));
  }
  const link = /^https?:\/\//.test(it.src || '') ? h('a', { href: it.src, target: '_blank', rel: 'noopener noreferrer', style: { color: 'var(--a2)' } }, it.src) : '—';
  const dl = () => saveBlobFile(it.blob, it.name);
  const open = () => { if (NATIVE) dl(); else window.open(url, '_blank', 'noopener'); };
  const body = h('div', {}, media,
    h('div', { class: 'kv' }, h('b', {}, 'الاسم'), h('span', { dir: 'auto' }, it.name), h('b', {}, 'المكان'), h('span', {}, `${ROOT_NAME} ◂ ${placeText(it)} ◂ ${TYPE_DIR[it.type]}`),
      it.type === 'doc' ? null : [h('b', {}, 'الأبعاد'), h('span', {}, `${it.w}×${it.h}${it.dur ? ' • ' + fmtDur(it.dur) : ''}`)],
      h('b', {}, 'الحجم'), h('span', {}, fmtBytes(it.size)), h('b', {}, 'المصدر'), h('span', {}, link),
      h('b', {}, 'أُضيف'), h('span', {}, new Date(it.added).toLocaleString(LOCALE))),
    h('div', { class: 'tagrow' }, it.cats.map((c) => h('span', { class: 'cat' }, catName(c))), it.tags.map((t) => h('span', { class: 'tag' }, t))),
    h('div', { class: 'row', style: { marginTop: '14px' } },
      it.type === 'doc' && ext === 'pdf' ? btn('فتح', { ic: 'link', onClick: open }) : null,
      it.type !== 'doc' ? btn('تحرير', { ic: 'edit', onClick: () => { m.close(); openStudio(it); } }) : null,
      it.type !== 'doc' ? btn('مشاركة', { ic: 'share', onClick: () => { m.close(); S.shareId = it.id; go('share'); } }) : null,
      btn('نقل', { ic: 'folder', onClick: async () => { m.close(); await openItemPlace(it); } }),
      btn('وسوم', { ic: 'tag', onClick: () => openItemCats(it) }),
      btn('تنزيل الأصل', { ic: 'download', onClick: dl })));
  const m = modal(it.name, body, { wide: true, onClose: () => URL.revokeObjectURL(url) });
}
function openItemCats(it) {
  const sel2 = new Set(it.cats);
  const list = h('div', { class: 'chips' }, S.cats.map((c) => {
    const b = h('button', { class: 'chip' + (sel2.has(c.id) ? ' on' : ''), onClick: () => { sel2.has(c.id) ? sel2.delete(c.id) : sel2.add(c.id); b.classList.toggle('on'); } }, c.name);
    return b;
  }));
  const m = modal('وسوم: ' + it.name, h('div', {}, h('p', { class: 'mut' }, 'اختر وسماً أو أكثر. التعديل اليدوي يلغي علامة «تلقائي».'), list,
    h('div', { class: 'row', style: { marginTop: '16px' } }, btn('حفظ', { cls: 'primary', onClick: async () => { it.cats = [...sel2]; it.auto = false; await DB.put('items', it); m.close(); render(); } }),
      btn('إدارة الوسوم', { onClick: () => { m.close(); openCatManager(); } }))));
}
function openCatManager() {
  const body = h('div');
  const nameIn = h('input', { type: 'text', placeholder: 'اسم الوسم' });
  const kwIn = h('input', { type: 'text', placeholder: 'كلمات مفتاحية للتعرّف التلقائي (مفصولة بفواصل)' });
  const list = h('div', { class: 'tasks' });
  const draw = () => list.replaceChildren(...S.cats.map((c) => h('div', { class: 'listrow', style: { cursor: 'default' } },
    h('span', {}, c.name, h('span', { class: 'mut' }, c.kw && c.kw.length ? `  (${c.kw.slice(0, 4).join('، ')}${c.kw.length > 4 ? '…' : ''})` : '')),
    c.id === 'other' ? h('span', { class: 'mut' }, 'افتراضي') : ibtn('trash', 'حذف الوسم', async () => {
      if (!confirm(`حذف الوسم «${c.name}»؟`)) return;
      S.cats = S.cats.filter((x) => x.id !== c.id);
      S.items.forEach((i) => { i.cats = i.cats.filter((x) => x !== c.id); });
      await Promise.all([save('cats'), ...S.items.map((i) => DB.put('items', i))]); draw();
    }, 'danger'))));
  draw();
  body.append(h('div', { class: 'field' }, h('span', {}, 'وسم جديد'), nameIn, kwIn,
    btn('إضافة', { cls: 'primary', ic: 'plus', onClick: async () => {
      const n = nameIn.value.trim(); if (!n) return;
      S.cats.splice(Math.max(0, S.cats.length - 1), 0, { id: 'c_' + uid(), name: n, kw: kwIn.value.split(/[,،]/).map((s) => s.trim().toLowerCase()).filter(Boolean) });
      await save('cats'); nameIn.value = ''; kwIn.value = ''; draw();
    } })),
    list,
    h('div', { class: 'row', style: { marginTop: '14px' } }, btn('إعادة التصنيف التلقائي للعناصر غير المصنّفة يدوياً', { ic: 'sparkle', onClick: async () => {
      let n = 0;
      for (const it of S.items) if (it.auto) { const keep = it.tags.filter((t) => ['فيديو', 'صورة', 'مستند'].indexOf(t) < 0); classifyItem(it, null); it.tags = Array.from(new Set([...it.tags, ...keep])); await DB.put('items', it); n++; }
      toast(`أُعيد تصنيف ${n} عنصر`, 'ok'); render();
    } })));
  modal('إدارة الوسوم', body, { onClose: () => render() });
}

function timeField(label, val, cb) { return h('label', { class: 'tf' }, label, h('input', { type: 'time', value: val, onChange: (e) => cb(e.target.value) })); }
function scheduleEditor(s) {
  const box = h('div', { class: 'sched' });
  const draw = () => box.replaceChildren(
    h('div', { class: 'seg' }, [['always', 'طوال الوقت'], ['daily', 'يومياً'], ['weekly', 'أسبوعياً']].map(([m, l]) => h('button', { class: s.mode === m ? 'on' : '', onClick: () => { s.mode = m; draw(); } }, l))),
    s.mode === 'always' ? h('p', { class: 'mut' }, 'يُعرض في اللوحة في أي وقت.') : null,
    s.mode === 'daily' ? h('div', { class: 'row' }, timeField('من', s.from, (v) => { s.from = v; }), timeField('إلى', s.to, (v) => { s.to = v; })) : null,
    s.mode === 'weekly' ? h('div', { class: 'weekly' }, WEEK_ORDER.map((d) => {
      const w = s.days[d];
      return h('div', { class: 'wd' + (w.on ? ' on' : '') },
        h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: w.on, onChange: (e) => { w.on = e.target.checked; draw(); } }), DAYS[d]),
        h('div', { class: 'row', style: { margin: 0 } }, timeField('', w.from, (v) => { w.from = v; }), timeField('', w.to, (v) => { w.to = v; })));
    })) : null,
    s.mode !== 'always' ? h('p', { class: 'mut', style: { fontSize: '12.5px' } }, 'إذا كانت «إلى» أقل من «من» فالفترة تمتد عبر منتصف الليل.') : null);
  draw();
  return box;
}
/* ---------------- واجهة: جدول التعلّم (يومي وأسبوعي + مشغّل) ---------------- */
/** هل تظهر المهمة في هذا اليوم؟ مهمة بتاريخ محدد تظهر في ذلك اليوم فقط ما لم يُفعَّل التكرار */
function occursOn(t, d) {
  if (!t.date) return (t.days || []).includes(d.getDay()); // مهام قديمة: أسبوعية
  const k = dayKey(d);
  if (k < t.date || (t.until && k > t.until)) return false;
  const rep = t.repeat || 'none', st = parseKey(t.date);
  if (rep === 'none') return k === t.date;
  if (rep === 'daily') return true;
  if (rep === 'weekly') return (t.days && t.days.length ? t.days : [st.getDay()]).includes(d.getDay());
  if (rep === 'monthly') { const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); return d.getDate() === Math.min(st.getDate(), last); }
  return false;
}
const parseKey = (k) => { const [y, m, d] = String(k).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const REPEATS = [['none', 'بدون تكرار'], ['daily', 'يومياً'], ['weekly', 'أسبوعياً'], ['monthly', 'شهرياً']];
function repeatText(t) {
  if (!t.date) return 'أسبوعياً: ' + WEEK_ORDER.filter((d) => (t.days || []).includes(d)).map((d) => DAYS[d]).join('، ');
  const r = t.repeat || 'none';
  const end = t.until ? ` — حتى: ${t.until}` : '';
  if (r === 'none') return 'مرة واحدة: ' + t.date;
  if (r === 'daily') return 'يومياً، ابتداءً من: ' + t.date + end;
  if (r === 'weekly') return 'أسبوعياً: ' + WEEK_ORDER.filter((d) => (t.days && t.days.length ? t.days : [parseKey(t.date).getDay()]).includes(d)).map((d) => DAYS[d]).join('، ') + end;
  return 'شهرياً، يوم: ' + parseKey(t.date).getDate() + end;
}
const hm2min = (s) => { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ''); return m ? (+m[1]) * 60 + (+m[2]) : null; };
const min2hm = (n) => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
/** أوقات تكرار المهمة خلال اليوم: من البداية إلى النهاية بفاصل ثابت (حد أقصى 96 مرة) */
function slotTimes(t) {
  const s = t.slots; if (!s || !s.on) return [];
  const a = hm2min(s.from), b = hm2min(s.to), e = Math.max(1, Math.floor(+s.every || 0)); if (a === null || b === null || !e || b < a) return [];
  const out = []; for (let m = a; m <= b && out.length < 96; m += e) out.push(min2hm(m)); return out;
}
/** مهام اليوم: المهمة المتكررة خلال اليوم تُفرَّد إلى مرات مستقلة، لكل مرة تقدّمها وإنجازها */
function tasksFor(d) {
  const out = [];
  S.tasks.filter((t) => occursOn(t, d)).forEach((t) => {
    const sl = slotTimes(t);
    if (!sl.length) { out.push(t); return; }
    sl.forEach((tm, i) => out.push(Object.assign({}, t, { id: t.id + '@' + tm, time: tm, src: t, occ: i + 1, occN: sl.length })));
  });
  return out.sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
}
const getProg = (k, id) => (S.progress[k] && S.progress[k][id]) || { seconds: 0, done: false };
function setProg(k, id, patch) {
  S.progress[k] = S.progress[k] || {};
  S.progress[k][id] = Object.assign({ seconds: 0, done: false }, S.progress[k][id], patch);
  save('progress');
}
const dayPct = (d) => { const t = tasksFor(d); if (!t.length) return null; const k = dayKey(d); return Math.round(t.filter((x) => getProg(k, x.id).done).length / t.length * 100); };
function weekDates(ref) {
  const t = ref || new Date(); const start = new Date(t.getFullYear(), t.getMonth(), t.getDate() - ((t.getDay() + 1) % 7));
  return Array.from({ length: 7 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
}
function streak() {
  let n = 0; const d = new Date(); d.setHours(12);
  for (let i = 0; i < 365; i++) {
    const p = dayPct(d);
    if (p === null) { /* يوم بلا مهام: لا يكسر السلسلة */ }
    else if (p === 100) n++;
    else if (i > 0) break;
    d.setDate(d.getDate() - 1);
  }
  return n;
}
function ring(p) { const r = h('div', { class: 'ring' }, h('i', {}, p === null ? '—' : p + '%')); r.style.setProperty('--p', p || 0); return r; }
function viewSchedule(root) {
  const today = new Date(), tk = dayKey(today), ref = S.schedRef, week = weekDates(ref), curWeek = weekDates();
  const wAll = curWeek.flatMap((d) => tasksFor(d).map((t) => getProg(dayKey(d), t.id).done));
  const wp = wAll.length ? Math.round(wAll.filter(Boolean).length / wAll.length * 100) : null;
  const step = (n) => { const d = new Date(S.schedRef); d.setDate(d.getDate() + n * (S.schedMode === 'week' ? 7 : 1)); S.schedRef = d; render(); };
  const fmt = (d, o) => d.toLocaleDateString(LOCALE, o);
  const label = S.schedMode === 'day' ? fmt(ref, { weekday: 'long', day: 'numeric', month: 'long' }) : fmt(week[0], { day: 'numeric', month: 'short' }) + ' – ' + fmt(week[6], { day: 'numeric', month: 'short' });
  root.append(h('div', { class: 'page-h' }, h('div', {}, h('h2', {}, 'جدول التعلّم'), h('p', { class: 'mut', style: { margin: '4px 0 0' } }, 'كل مهمة تظهر في يومها المحدد فقط، ويمكنك تفعيل التكرار (يومي/أسبوعي/شهري) عند الحاجة.')),
    h('div', { class: 'row' }, h('div', { class: 'seg', style: { margin: 0 } }, [['day', 'يوم واحد'], ['week', 'أسبوع كامل']].map(([m, l]) => h('button', { class: S.schedMode === m ? 'on' : '', onClick: () => { S.schedMode = m; render(); } }, l))),
      btn('مهمة جديدة', { cls: 'primary', ic: 'plus', onClick: () => openTaskEditor() }))));
  root.append(h('div', { class: 'stats' },
    h('div', { class: 'stat' }, ring(dayPct(today)), h('div', {}, h('b', {}, 'اليوم'), h('span', { class: 'mut' }, 'نسبة الإنجاز'))),
    h('div', { class: 'stat' }, ring(wp), h('div', {}, h('b', {}, 'الأسبوع'), h('span', { class: 'mut' }, 'نسبة الإنجاز'))),
    h('div', { class: 'stat' }, h('div', { class: 'ring', style: { background: 'rgba(251,191,36,.2)' } }, h('i', {}, '🔥')), h('div', {}, h('b', {}, streak() + ' يوم'), h('span', { class: 'mut' }, 'أيام متتالية مكتملة')))));
  if (!S.items.length) { root.append(empty('لا توجد عناصر', 'أضف صوراً أو فيديوهات إلى الأرشيف أولاً ثم أنشئ مهام تعلّم منها.')); return; }
  root.append(h('div', { class: 'datenav' },
    h('button', { class: 'icon-btn', title: 'السابق', onClick: () => step(-1) }, document.dir === 'rtl' ? '›' : '‹'),
    h('b', {}, label),
    h('button', { class: 'icon-btn', title: 'التالي', onClick: () => step(1) }, document.dir === 'rtl' ? '‹' : '›'),
    dayKey(ref) !== tk || (S.schedMode === 'week' && dayKey(week[0]) !== dayKey(curWeek[0])) ? btn('اليوم', { cls: 'sm', onClick: () => { S.schedRef = new Date(); render(); } }) : null));
  if (!S.tasks.length) root.append(empty('لا توجد مهام بعد', 'اضغط «مهمة جديدة»، اختر عنصراً من مكتبتك وحدّد اليوم والمدة المستهدفة.'));
  if (S.schedMode === 'day') {
    const list = tasksFor(ref), rk = dayKey(ref);
    if (S.tasks.length && !list.length) root.append(empty('لا مهام في هذا اليوم', 'أضف مهمة جديدة أو اعرض «أسبوع كامل».'));
    const seen = new Set(), rows = [];
    list.forEach((t) => {
      if (!t.src) { rows.push(taskRow(t, rk)); return; }
      if (seen.has(t.src.id)) return; seen.add(t.src.id);
      rows.push(taskGroup(t.src, list.filter((x) => x.src === t.src), rk));
    });
    root.append(h('div', { class: 'tasks' }, rows));
  } else {
    root.append(h('div', { class: 'week' }, week.map((d) => {
      const k = dayKey(d), p = dayPct(d), isT = k === tk;
      return h('div', { class: 'wcol' + (isT ? ' today' : '') }, h('h4', {}, h('span', {}, h('span', {}, DAYS[d.getDay()]), ' ' + d.getDate()), h('span', { class: 'mut' }, p === null ? '' : p + '%')),
        tasksFor(d).filter((t) => !t.src || t.occ === 1).map((t) => {
          const it = S.items.find((i) => i.id === t.itemId); const done = t.src ? tasksFor(d).filter((x) => x.src === t.src).every((x) => getProg(k, x.id).done) : getProg(k, t.id).done;
          return h('div', { class: 'wt' + (done ? ' done' : ''), title: 'تشغيل', onClick: () => openPlayer(t, k) }, icon(it && it.type === 'video' ? 'video' : 'image', 14), h('span', {}, (t.time ? t.time + ' ' : '') + (it ? it.name : '؟')));
        }));
    })));
  }
}
function taskRow(t, k) {
  const it = S.items.find((i) => i.id === t.itemId); if (!it) return h('div');
  const p = getProg(k, t.id), pct = clamp(p.seconds / (Math.max(1, t.goal) * 60), 0, 1);
  const row = h('div', { class: 'task' + (p.done ? ' done' : '') },
    h('img', { src: it.thumb, alt: '' }),
    h('div', { class: 'tm' }, h('div', { class: 'tn' }, it.name), h('div', { class: 'mut', style: { fontSize: '12.5px' } }, `${t.time ? '🕒 ' + t.time + ' • ' : ''}الهدف ${t.goal} د • ${Math.floor(p.seconds / 60)} د مُنجزة${t.note ? ' • ' + t.note : ''}`),
      h('div', { class: 'mut rep', style: { fontSize: '12px' } }, '🔁 ', h('span', {}, repeatText(t.src || t)), t.src ? h('span', {}, ` • المرة ${t.occ} من ${t.occN} (كل ${t.src.slots.every} د)`) : null),
      h('div', { class: 'bar' }, h('i', { style: { width: Math.round(pct * 100) + '%' } }))),
    ibtn('play', 'تشغيل', () => openPlayer(t, k)),
    h('button', { class: 'icon-btn' + (p.done ? ' on' : ''), title: 'تم الإنجاز', onClick: () => { setProg(k, t.id, { done: !p.done }); render(); } }, icon('check', 17)),
    ibtn('edit', 'تعديل', () => openTaskEditor(t.src || t)),
    ibtn('trash', 'حذف المهمة', async () => { if (!confirm('حذف هذه المهمة؟')) return; S.tasks = S.tasks.filter((x) => x.id !== (t.src || t).id); await save('tasks'); render(); }, 'danger'));
  return row;
}
/** مهمة متكررة خلال اليوم: صف واحد يلخّص كل المرات، وقائمة منسدلة بالمرات عند الضغط */
function taskGroup(src, occs, k) {
  const it = S.items.find((i) => i.id === src.itemId); if (!it) return h('div');
  S.occOpen = S.occOpen || {};
  const open = !!S.occOpen[src.id + k], doneN = occs.filter((o) => getProg(k, o.id).done).length;
  const secs = occs.reduce((s, o) => s + getProg(k, o.id).seconds, 0), pct = clamp(doneN / occs.length, 0, 1);
  const next = occs.find((o) => !getProg(k, o.id).done);
  const head = h('div', { class: 'task grp' + (doneN === occs.length ? ' done' : ''), onClick: () => { S.occOpen[src.id + k] = !open; render(); } },
    h('img', { src: it.thumb, alt: '' }),
    h('div', { class: 'tm' }, h('div', { class: 'tn' }, it.name),
      h('div', { class: 'mut', style: { fontSize: '12.5px' } }, `🕒 ${occs[0].time} → ${occs[occs.length - 1].time} • كل ${src.slots.every} د • الهدف ${src.goal} د لكل مرة`),
      h('div', { class: 'mut rep', style: { fontSize: '12px' } }, '🔁 ', h('span', {}, `تتكرر ${occs.length} مرة • أُنجز ${doneN} • ${Math.floor(secs / 60)} د`), next ? h('span', {}, ` • التالية ${next.time}`) : null),
      h('div', { class: 'bar' }, h('i', { style: { width: Math.round(pct * 100) + '%' } }))),
    ibtn('edit', 'تعديل', (e) => { e.stopPropagation(); openTaskEditor(src); }),
    ibtn('trash', 'حذف المهمة', async (e) => { e.stopPropagation(); if (!confirm('حذف هذه المهمة وكل تكراراتها؟')) return; S.tasks = S.tasks.filter((x) => x.id !== src.id); await save('tasks'); render(); }, 'danger'),
    h('span', { class: 'grp-chev' + (open ? ' open' : ''), title: open ? 'إخفاء المرات' : 'عرض المرات' }, icon('chevron', 18)));
  const box = h('div', { class: 'grp-box' }, head);
  if (open) box.append(h('div', { class: 'occ-list' }, occs.map((o) => {
    const p = getProg(k, o.id);
    return h('div', { class: 'occ' + (p.done ? ' done' : '') },
      h('b', { dir: 'ltr' }, o.time), h('span', { class: 'mut' }, `المرة ${o.occ} • ${Math.floor(p.seconds / 60)} د`),
      h('span', { class: 'sp' }), ibtn('play', 'تشغيل', () => openPlayer(o, k)),
      h('button', { class: 'icon-btn' + (p.done ? ' on' : ''), title: 'تم الإنجاز', onClick: () => { setProg(k, o.id, { done: !p.done }); render(); } }, icon('check', 16)));
  })));
  return box;
}
function openTaskEditor(task) {
  if (!S.items.length) { toast('أضف عناصر إلى الأرشيف أولاً', 'warn'); return; }
  const base = task ? { ...task, days: [...(task.days || [])], slots: Object.assign({ on: false, from: '09:30', to: '15:30', every: 15 }, task.slots || {}) } : { id: 'tk_' + uid(), itemId: mediaItems()[0] && mediaItems()[0].id, days: [], time: '', goal: 5, note: '', slots: { on: false, from: '09:30', to: '15:30', every: 15 } };
  const t = base;
  if (!t.date) { // مهمة جديدة أو قديمة (أسبوعية) ◂ نحوّلها إلى النموذج الجديد
    t.repeat = task ? 'weekly' : 'none';
    t.date = dayKey(task ? new Date() : S.schedRef);
  }
  t.repeat = t.repeat || 'none';
  const itemSel = sel(mediaItems().map((i) => [i.id, (i.type === 'video' ? '🎬 ' : '🖼 ') + i.name]), t.itemId, (v) => { t.itemId = v; const it = S.items.find((i) => i.id === v); if (it && it.type === 'video' && it.dur && !task) { t.goal = Math.max(1, Math.round(it.dur / 60)); goal.value = t.goal; } });
  const goal = h('input', { type: 'number', min: 1, max: 600, value: t.goal, onInput: () => { t.goal = clamp(+goal.value || 1, 1, 600); } });
  const time = h('input', { type: 'time', value: t.time, onChange: () => { t.time = time.value; } });
  const note = h('input', { type: 'text', value: t.note, placeholder: 'ملاحظة (اختياري)', onInput: () => { t.note = note.value.slice(0, 80); } });
  const date = h('input', { type: 'date', value: t.date, onChange: () => { if (date.value) { t.date = date.value; if (t.repeat === 'weekly' && !t.days.length) drawRep(); } } });
  const until = h('input', { type: 'date', value: t.until || '', onChange: () => { t.until = until.value || ''; } });
  const slotBox = h('div', {});
  const drawSlots = () => {
    const s = t.slots, on = h('input', { type: 'checkbox', checked: !!s.on, onChange: () => { s.on = on.checked; drawSlots(); } });
    const from = h('input', { type: 'time', value: s.from, onChange: () => { s.from = from.value; drawSlots(); } }), to = h('input', { type: 'time', value: s.to, onChange: () => { s.to = to.value; drawSlots(); } });
    const ev = h('input', { type: 'number', min: 1, max: 720, value: s.every, onChange: () => { s.every = clamp(+ev.value || 1, 1, 720); drawSlots(); } });
    const n = slotTimes(t), parts = [h('label', { class: 'chk' }, on, 'تكرار المهمة خلال اليوم بفاصل زمني')];
    if (s.on) {
      parts.push(h('div', { class: 'row', style: { marginTop: '8px' } }, h('div', { class: 'field' }, h('span', {}, 'من الساعة'), from), h('div', { class: 'field' }, h('span', {}, 'إلى الساعة'), to)),
        h('div', { class: 'field' }, h('span', {}, 'الفاصل (دقائق)'), h('div', { class: 'chips' }, [5, 10, 15, 20, 30, 45, 60, 90].map((v) => h('button', { class: 'chip' + (+s.every === v ? ' on' : ''), onClick: () => { s.every = v; drawSlots(); } }, v + ' د')), ev)),
        h('p', { class: n.length ? 'mut' : 'mut warn', style: { fontSize: '12.5px', margin: '6px 0 0' } }, n.length ? `ستظهر ${n.length} مرة يومياً: ${n.slice(0, 4).join('، ')}${n.length > 4 ? ' … ' + n[n.length - 1] : ''} (لكل مرة تقدّمها وإنجازها).` : 'وقت النهاية يجب أن يكون بعد وقت البداية.'));
    }
    slotBox.replaceChildren(...parts);
  };
  drawSlots();
  const repBox = h('div', {});
  const drawRep = () => {
    const seg = h('div', { class: 'seg', style: { margin: '0 0 8px' } }, REPEATS.map(([v, l]) => h('button', { class: t.repeat === v ? 'on' : '', onClick: () => { t.repeat = v; drawRep(); } }, l)));
    const parts = [seg];
    if (t.repeat === 'weekly') {
      const cur = t.days.length ? t.days : [parseKey(t.date).getDay()];
      parts.push(h('div', { class: 'chips' }, WEEK_ORDER.map((d) => h('button', { class: 'chip' + (cur.includes(d) ? ' on' : ''), onClick: () => { const c = t.days.length ? t.days : [parseKey(t.date).getDay()]; t.days = c.includes(d) ? c.filter((x) => x !== d) : [...c, d]; drawRep(); } }, DAYS[d]))));
    }
    if (t.repeat !== 'none') parts.push(h('div', { class: 'field', style: { marginTop: '8px' } }, h('span', {}, 'ينتهي التكرار في (اختياري)'), until));
    parts.push(h('p', { class: 'mut', style: { fontSize: '12.5px', margin: '6px 0 0' } }, t.repeat === 'none' ? 'تظهر المهمة في التاريخ المحدد فقط.' : 'تظهر المهمة في التاريخ المحدد وما بعده حسب التكرار.'));
    repBox.replaceChildren(...parts);
  };
  drawRep();
  const m = modal(task ? 'تعديل المهمة' : 'مهمة تعلّم جديدة', h('div', {},
    h('div', { class: 'field' }, h('span', {}, 'العنصر'), itemSel),
    h('div', { class: 'field' }, h('span', {}, 'التاريخ'), date),
    h('div', { class: 'field' }, h('span', {}, 'التكرار'), repBox),
    h('div', { class: 'row' }, h('div', { class: 'field' }, h('span', {}, 'الوقت (اختياري)'), time), h('div', { class: 'field' }, h('span', {}, 'المدة المستهدفة (دقائق)'), goal)),
    h('div', { class: 'field' }, slotBox),
    h('div', { class: 'field' }, h('span', {}, 'ملاحظة'), note),
    btn('حفظ', { cls: 'primary', onClick: async () => {
      if (!t.date) { toast('اختر التاريخ', 'warn'); return; }
      if (t.slots.on && !slotTimes(t).length) { toast('أوقات التكرار خلال اليوم غير صحيحة', 'warn'); return; }
      if (t.until && t.until < t.date) { toast('تاريخ نهاية التكرار قبل تاريخ البدء', 'warn'); return; }
      if (t.repeat !== 'weekly') t.days = []; else if (!t.days.length) t.days = [parseKey(t.date).getDay()];
      if (t.repeat === 'none') t.until = '';
      const i = S.tasks.findIndex((x) => x.id === t.id);
      if (i >= 0) S.tasks[i] = t; else S.tasks.push(t);
      S.schedRef = parseKey(t.date);
      await save('tasks'); m.close(); render();
    } })));
}
function openPlayer(task, k) {
  const item = S.items.find((i) => i.id === task.itemId);
  if (!item) { toast('العنصر محذوف', 'bad'); return; }
  const url = URL.createObjectURL(item.blob), goal = Math.max(1, task.goal) * 60;
  const p0 = getProg(k, task.id);
  let secs = p0.seconds, done = p0.done, playing = item.type === 'image';
  const media = item.type === 'video' ? h('video', { class: 'player-media', src: url, controls: true, playsInline: true }) : h('img', { class: 'player-media', src: url, alt: item.name });
  if (item.type === 'video') { media.onplay = () => { playing = true; }; media.onpause = () => { playing = false; }; media.onended = () => { playing = false; complete(); }; }
  const fill = h('i'), bar = h('div', { class: 'bar' }, fill), lbl = h('span', { class: 'mut' });
  const upd = () => { fill.style.width = Math.round(clamp(secs / goal, 0, 1) * 100) + '%'; lbl.textContent = `${fmtDur(secs)} / ${fmtDur(goal)}${done ? ' — ✔ تم الإنجاز' : ''}`; };
  const persist = () => setProg(k, task.id, { seconds: secs, done });
  function complete() { if (done) return; done = true; persist(); toast('🎉 أحسنت! تم إنجاز المهمة', 'ok'); upd(); }
  const iv = setInterval(() => { if (document.hidden || !playing) return; secs++; upd(); if (secs >= goal) complete(); if (secs % 5 === 0) persist(); }, 1000);
  upd();
  const m = modal('مشغّل الإنجاز: ' + item.name, h('div', {}, media, h('div', { style: { margin: '12px 0 4px' } }, lbl, bar),
    h('div', { class: 'row', style: { marginTop: '10px' } }, btn('تم الإنجاز', { cls: 'ok', ic: 'check', onClick: complete }), h('span', { class: 'mut', style: { fontSize: '12.5px' } }, item.type === 'image' ? 'يُحتسب الوقت أثناء فتح الصورة وظهور التبويب.' : 'يُحتسب الوقت أثناء التشغيل.'))),
    { wide: true, onClose: () => { clearInterval(iv); persist(); URL.revokeObjectURL(url); render(); } });
}

/* ---------------- حفظ المجلدات على الجهاز (اختيار مكان الحفظ) ---------------- */
const FS_OK = typeof window.showDirectoryPicker === 'function';
const MIME_EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'image/avif': 'avif', 'image/bmp': 'bmp', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov', 'video/ogg': 'ogv', 'application/pdf': 'pdf', 'text/plain': 'txt', 'text/markdown': 'md', 'text/csv': 'csv' };
const WIN_RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/i;
/** اسم ملف/مجلد آمن على ويندوز وماك ولينكس: يزيل العلامات غير المرئية (اتجاه النص…) والمحارف الممنوعة ويتجنب الأسماء المحجوزة */
function safeName(n) {
  const s = String(n == null ? '' : n).normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Cs}]/gu, '')
    .replace(/[\\/:*?"<>|%]/g, '_').replace(/\s+/g, ' ').trim();
  const m = /^(.*?)(\.[a-z0-9]{1,6})?$/i.exec(s);
  let base = m[1].slice(0, 80).replace(/[. ]+$/, '');
  if (!base) base = 'ملف';
  if (WIN_RESERVED.test(base) || base[0] === '.') base = '_' + base;
  return base + (m[2] || '');
}
async function pickSaveDir() {
  if (!FS_OK) { toast('اختيار مكان الحفظ يحتاج Chrome أو Edge (لا يدعمه Firefox وSafari حالياً)', 'warn', 6000); return null; }
  try {
    const dir = await window.showDirectoryPicker({ id: 'smart-library', mode: 'readwrite' });
    S.dirHandle = dir; await DB.put('kv', dir, 'dirHandle');
    let _old = null; try { _old = await legScanWeb(dir); } catch { /* */ }
    if (_old && _old.files.length) { legacyAfterPick(dir); return dir; }
    try { await dirAt([ROOT_NAME]); toast(`تم اختيار مكان الحفظ: ${dir.name} — أُنشئ فيه مجلد «${ROOT_NAME}»`, 'ok', 4500); } catch { toast('تم اختيار مكان الحفظ: ' + dir.name, 'ok'); }
    return dir;
  } catch (e) {
    if (e && e.name !== 'AbortError') toast('تعذّر اختيار المجلد. اختر مجلداً فرعياً جديداً (المتصفح يمنع اختيار مجلدات النظام مثل Desktop أو Documents مباشرة).', 'bad', 7000);
    return null;
  }
}
async function ensureDir() {
  const dir = S.dirHandle;
  if (!dir) return pickSaveDir();
  try {
    let p = await dir.queryPermission({ mode: 'readwrite' });
    if (p !== 'granted') p = await dir.requestPermission({ mode: 'readwrite' });
    if (p === 'granted') return dir;
  } catch { /* المجلد لم يعد متاحاً */ }
  return pickSaveDir();
}
async function writeItem(sub, it) {
  let name = safeName(it.name);
  if (!/\.[a-z0-9]{2,5}$/i.test(name)) name += '.' + (MIME_EXT[it.mime] || 'bin');
  const same = async (nm) => { try { const f = await (await sub.getFileHandle(nm)).getFile(); return f.size === it.size ? 'same' : 'diff'; } catch { return 'none'; } };
  let st = await same(name);
  if (st === 'same') return false;
  if (st === 'diff') {
    const dot = name.lastIndexOf('.'); name = name.slice(0, dot) + '_' + it.id.slice(-4) + name.slice(dot);
    st = await same(name); if (st === 'same') return false;
  }
  let fh;
  try { fh = await sub.getFileHandle(name, { create: true }); }
  catch (e) { // المتصفح رفض الاسم: نستخدم اسماً آمناً بديلاً بدل إيقاف الحفظ
    if (!(e instanceof TypeError)) throw e;
    const ext = (/\.([a-z0-9]{2,5})$/i.exec(name) || [])[1] || MIME_EXT[it.mime] || 'bin';
    fh = await sub.getFileHandle('item-' + it.id.slice(-8) + '.' + ext, { create: true });
  }
  const w = await fh.createWritable();
  await w.write(it.blob); await w.close();
  return true;
}
/** يطلب إذن الكتابة (إن لزم) في بداية الإضافة بينما ما زال تفاعلك نشطاً */
async function prepAutoSave() {
  if (!FS_OK || !S.settings.autoSave || !S.dirHandle) return;
  try { if ((await S.dirHandle.queryPermission({ mode: 'readwrite' })) === 'prompt') await S.dirHandle.requestPermission({ mode: 'readwrite' }); } catch { /* تجاهل */ }
}

/* ---------------- الإعدادات ---------------- */
function langBox() {
  return h('div', { class: 'field' }, h('span', {}, 'اللغة'), h('div', { class: 'row' }, LANGS.map((l) =>
    h('button', { class: 'chip' + (l.code === LANG ? ' on' : ''), translate: 'no', lang: l.code, onClick: () => { if (l.code !== LANG) setLang(l.code); } }, l.name))));
}
function openLangPicker() {
  const m = modal('تغيير اللغة', h('div', {}, h('p', { class: 'mut' }, 'اختر لغة الواجهة. تبقى بياناتك كما هي.'), langBox()));
}
/** المسار الكامل لمجلد الحفظ على الحاسوب (لفتحه بالنقر المزدوج على «الأرشيف العام») */
function pathBox() {
  const inp = h('input', { type: 'text', dir: 'ltr', translate: 'no', placeholder: 'C:\\Users\\you\\Documents\\Smart library1', value: S.settings.savePath || '' });
  const saveP = async () => { S.settings.savePath = inp.value.trim(); await save('settings'); toast('تم الحفظ', 'ok', 1500); };
  const browse = btn('تحديد المسار من ويندوز', { ic: 'folder', onClick: async () => {
    try { const r = await api('/api/pick-folder', { method: 'POST' }); const j = await r.json(); if (!r.ok) throw new Error(j.error || 'تعذّر'); if (j.path) { inp.value = j.path; await saveP(); } }
    catch (e) { toast(e.message || 'تعذّر', 'bad', 5000); }
  } });
  return h('div', { class: 'field' }, h('span', {}, 'مسار مجلد الحفظ الكامل (لفتحه بالنقر مرتين على «الأرشيف العام»)'), inp,
    h('div', { class: 'row' }, btn('حفظ المسار', { onClick: saveP }), browse),
    h('div', { class: 'note' }, 'المتصفح لا يكشف المسار الكامل للمجلد المختار، لذا حدّده هنا مرة واحدة. الفتح يعمل عندما يكون التطبيق مشغّلاً على حاسوبك نفسه.'));
}
async function openSettings() {
  const body = h('div');
  const dirLbl = h('p', { class: 'mut' });
  const drawDir = () => { dirLbl.textContent = !FS_OK ? 'اختيار مكان الحفظ غير مدعوم في هذا المتصفح (استخدم Chrome أو Edge).' : S.dirHandle ? '📁 مكان الحفظ الحالي: ' + S.dirHandle.name : 'لم يُحدَّد مكان حفظ بعد.'; };
  drawDir();
  const dirBox = h('div', { class: 'field' }, h('span', {}, 'مكان حفظ المجلدات على جهازك'), dirLbl,
    h('div', { class: 'row' },
      btn('اختيار مكان الحفظ', { cls: 'primary', ic: 'folder', onClick: async () => { await pickSaveDir(); drawDir(); } }),
      btn('حفظ الأرشيف العام على الجهاز الآن', { ic: 'download', onClick: () => syncToDisk(S.items) }),
      S.dirHandle ? btn('إلغاء الربط', { cls: 'bad sm', onClick: async () => { S.dirHandle = null; await DB.del('kv', 'dirHandle'); drawDir(); } }) : null),
    h('div', { class: 'note' }, 'يُنشأ داخل المكان المختار مجلد «الأرشيف العام» وفيه التصنيفات والمواضيع (الصور · الفيديو · المستندات)، وتُنسخ إليه ملفاتك. لا يُحذف أي ملف موجود. اختر مجلداً فرعياً (يمكنك إنشاء مجلد جديد من نافذة الاختيار)، فالمتصفح يمنع اختيار مجلدات النظام مثل Desktop وDocuments وDownloads مباشرة. يبقى الأرشيف الأساسي في المتصفح كما هو.'));
  const moveBox = h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: S.settings.moveFiles !== false, onChange: async (e) => { S.settings.moveFiles = e.target.checked; await save('settings'); } }),
    h('span', {}, 'نقل الملفات من الجهاز بدل نسخها (يُحذف الأصل بعد نجاح الإضافة؛ يعمل في Chrome وEdge على الحاسوب)'));
  const directBox = h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: S.settings.directFallback !== false, onChange: async (e) => { S.settings.directFallback = e.target.checked; await save('settings'); } }),
    h('span', {}, 'إذا فشل الجلب عبر الخادم، جرّب الجلب مباشرة من متصفحي (يعمل مع المواقع التي تسمح بذلك)'));
  if (NATIVE) body.append(langBox(), directBox, phoneBox()); else body.append(langBox(), moveBox, directBox, dirBox, pathBox());
  if (FS_OK) {
    const au = h('input', { type: 'checkbox', checked: !!S.settings.autoSave, onChange: async () => {
      S.settings.autoSave = au.checked; await save('settings');
      if (au.checked && !S.dirHandle) { toast('اختر مكان الحفظ أولاً ليعمل الحفظ التلقائي', 'warn'); await pickSaveDir(); drawDir(); }
      else if (au.checked) { await ensureDir(); }
    } });
    dirBox.insertBefore(h('label', { class: 'chk', style: { margin: '10px 0' } }, au, 'حفظ تلقائي: كل ملف جديد يُكتب فوراً في مجلد موضوعه، وتُنشأ المجلدات الحقيقية عند إنشاء التصنيفات والمواضيع'), dirBox.querySelector('.note'));
  }
  body.append(h('div', { class: 'field' }, h('span', {}, 'نسخة احتياطية (ملف ZIP) — تعمل على الجوال والحاسوب'),
    h('div', { class: 'row' },
      btn('تصدير الأرشيف العام (ZIP)', { ic: 'download', onClick: () => exportZip(S.items, 'archive') })),
    h('div', { class: 'note' }, 'يُنشئ ملفاً مضغوطاً بنفس هيكل الأرشيف العام. على الجوال تظهر قائمة المشاركة لحفظه في «الملفات».')));
  if (NATIVE) {
    const srv = h('p', { class: 'mut' }, S.settings.serverUrl ? 'الخادم: ' + S.settings.serverUrl : 'لم يُحدَّد خادم بعد.');
    body.append(h('div', { class: 'field' }, h('span', {}, 'خادم الجلب'), srv,
      btn('تغيير الخادم / كلمة المرور', { ic: 'link', onClick: async () => { try { await askServer(); toast('تم الحفظ', 'ok', 1800); } catch { /* أُلغي */ } } })));
    dirBox.style.display = 'none';
  }
  const usage = h('p', { class: 'mut' }, 'جارٍ حساب المساحة…');
  if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then((e) => { usage.textContent = `المساحة المستخدمة: ${fmtBytes(e.usage || 0)} من ${fmtBytes(e.quota || 0)} (محلياً على هذا الجهاز).`; });
  const auto = h('input', { type: 'checkbox', checked: S.settings.autoClassify, onChange: async () => { S.settings.autoClassify = auto.checked; await save('settings'); } });
  body.append(usage,
    h('label', { class: 'chk', style: { margin: '10px 0' } }, auto, 'تفعيل التعرّف والتصنيف التلقائي عند إضافة أي عنصر'),
    h('div', { class: 'note' }, 'كل شيء (الأرشيف، التعديلات، الجدول) محفوظ في متصفحك فقط. الخادم يمرّر الملفات عند الجلب ولا يخزّن شيئاً. مسح بيانات الموقع من المتصفح يحذف الأرشيف، فاحتفظ بنسخة من ملفاتك المهمة.'),
    h('div', { class: 'row' }, btn('مسح كل بيانات التطبيق', { cls: 'bad', ic: 'trash', onClick: async () => {
      if (!confirm('سيتم حذف الأرشيف والمجلدات والجدول بالكامل. هل أنت متأكد؟')) return;
      await Promise.all([DB.clear('items'), DB.clear('kv')]); location.reload();
    } })));
  modal('الإعدادات', body);
}

/* ---------------- الهيكل العام والتنقّل ---------------- */
const VIEWS = [['library', 'المكتبة', 'image'], ['folders', 'الأرشيف العام', 'folder'], ['schedule', 'جدول التعلّم', 'calendar'], ['studio', 'الاستوديو', 'edit'], ['share', 'المشاركة', 'share']];
function go(v) { S.view = v; render(); window.scrollTo({ top: 0 }); }
function render() {
  if (S.cleanup) { S.cleanup(); S.cleanup = null; }
  const main = $('#main'); main.replaceChildren();
  $$('.nav-btn').forEach((b) => b.classList.toggle('on', b.dataset.v === S.view));
  if (S.view !== 'library') Hero.suspend();
  ({ library: viewLibrary, folders: viewArchive, schedule: viewSchedule, studio: viewStudioPicker, share: viewShare })[S.view](main);
}
function shell() {
  const drop = h('div', { class: 'drop' }, 'أفلت الملفات هنا لإضافتها إلى مكتبتك');
  $('#app').append(
    h('header', { class: 'topbar' },
      h('div', { class: 'brand' }, h('span', { class: 'logo' }, h('img', { src: 'icon-192.png', alt: '', width: 36, height: 36 })), 'مكتبتي الذكية'),
      h('nav', { class: 'nav' }, VIEWS.map(([v, l, ic]) => h('button', { class: 'nav-btn', 'data-v': v, onClick: () => go(v) }, icon(ic, 18), h('span', { class: 'nl' }, l)))),
      ibtn('globe', 'تغيير اللغة', openLangPicker), ibtn('tag', 'الوسوم الذكية', openCatManager), ibtn('gear', 'الإعدادات', openSettings)),
    h('main', { id: 'main' }), drop);
  let depth = 0;
  window.addEventListener('dragenter', (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { depth++; drop.classList.add('show'); } });
  window.addEventListener('dragleave', () => { depth = Math.max(0, depth - 1); if (!depth) drop.classList.remove('show'); });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => { e.preventDefault(); depth = 0; drop.classList.remove('show'); const dt = e.dataTransfer, f = dt && [...dt.files]; if (!f || !f.length) return;
    const hp = [...(dt.items || [])].filter((i) => i.kind === 'file').map((i) => (i.getAsFileSystemHandle ? i.getAsFileSystemHandle().catch(() => null) : null));
    Promise.all(hp).then((hs) => { hs.forEach((hd, i) => { if (hd && hd.kind === 'file' && f[i]) FILE_HANDLES.set(f[i], hd); }); addFiles(f); }); });
}
async function boot() {
  const wd = setTimeout(() => { $('#app').prepend(h('div', { class: 'warnbox', style: { margin: '16px' } }, 'التحميل يستغرق أكثر من المعتاد. إن استمر: أغلق أي تبويبات أخرى للتطبيق ثم اضغط Ctrl+F5. وللتأكد أن الخادم يعمل افتح /api/health')); }, 8000);
  try { await DB.open(); await loadAll(); }
  catch (e) { $('#app').append(empty('تعذّر فتح التخزين المحلي', 'تأكد أن المتصفح يسمح بتخزين بيانات الموقع (وأنك لا تستخدم وضع التصفح الخاص).')); return; }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  clearTimeout(wd);
  shell(); if (typeof Clock !== 'undefined') Clock.init(); Hero.init(); render(); Inbox.start();
  setTimeout(() => { if (typeof legacyCheck === 'function') legacyCheck(); }, 900);
  const APPP = CAPP('App');
  if (NATIVE && APPP) APPP.addListener('backButton', () => {
    const ms = $$('.modal-back');
    if (ms.length) { const c = ms[ms.length - 1].querySelector('.modal-h .icon-btn'); if (c) c.click(); }
    else if (S.view !== 'library') go('library');
    else APPP.exitApp();
  });
  if (!NATIVE && 'serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
}
window.addEventListener('load', boot);
