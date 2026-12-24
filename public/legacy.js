'use strict';
/* =====================================================================
   اكتشاف المكتبة/الأرشيف القديم عند تشغيل التطبيق
   إن وُجد مجلد «الأرشيف العام» فيه ملفات (على الجهاز أو في ملفات الجوال)
   تُعرض ثلاثة خيارات: دمج • إنشاء مكتبة جديدة • حذف القديم وإنشاء جديد
   ===================================================================== */
const LEG_MEDIA = (name) => { const e = extOf(name); const t = EXT_MIME[e] || ''; return t.startsWith('image/') && t !== 'image/svg+xml' ? 'image' : t.startsWith('video/') ? 'video' : DOC_EXT.has(e) ? 'doc' : null; };
const LEG_TYPES = new Set(Object.values(TYPE_DIR));
let legBusy = false;

/** يحوّل مسار الملف داخل «الأرشيف العام» إلى [تصنيف، موضوع] (أو غير مصنّف) */
function legPlaceOf(rel) {
  const dirs = rel.slice(0, -1);
  if (dirs.length && LEG_TYPES.has(dirs[dirs.length - 1])) dirs.pop();
  if (!dirs.length || dirs[0] === 'غير مصنّف') return null;
  return { cat: dirs[0], topic: dirs[1] || 'عام' };
}
const legKey = (rel) => rel.map(safeName).join('/').toLowerCase();
function legExisting() {
  const keys = new Set(), loose = new Set();
  for (const it of S.items) {
    keys.add(legKey([...placeParts(it).slice(1), it.name]));
    loose.add(safeName(it.name).toLowerCase() + '|' + it.size);
  }
  return { keys, loose };
}
/** يصنّف ملفات المجلد: جديدة (غير موجودة في التطبيق) وموجودة */
function legClassify(files) {
  const ex = legExisting(), fresh = [];
  for (const f of files) {
    if (ex.keys.has(legKey(f.rel)) || ex.loose.has(safeName(f.name).toLowerCase() + '|' + f.size)) continue;
    fresh.push(f);
  }
  return fresh;
}

/* ---------- المحوّل 1: مجلد حقيقي (File System Access API) ---------- */
async function legScanWeb(dir) {
  let root = null;
  if (dir.name === ROOT_NAME) root = dir;
  else { try { root = await dir.getDirectoryHandle(ROOT_NAME); } catch { return null; } }
  const files = [];
  async function walk(d, rel, depth) {
    if (depth > 5 || files.length > 20000) return;
    for await (const [name, hd] of d.entries()) {
      if (hd.kind === 'directory') await walk(hd, [...rel, name], depth + 1);
      else if (LEG_MEDIA(name)) { const f = await hd.getFile(); files.push({ rel: [...rel, name], name, size: f.size, read: async () => hd.getFile() }); }
    }
  }
  await walk(root, [], 0);
  return { label: (dir.name === ROOT_NAME ? '' : dir.name + ' ◂ ') + ROOT_NAME, files, wipe: async () => { if (dir.name === ROOT_NAME) throw new Error('اختر المجلد الأب لحذف «' + ROOT_NAME + '»'); await dir.removeEntry(ROOT_NAME, { recursive: true }); } };
}
/* ---------- المحوّل 2: ملفات الجوال (Capacitor) ---------- */
async function legScanPhone(place, sub) {
  const FS = CAPP('Filesystem'); if (!FS) return null;
  const pl = PH_PLACES.find((p) => p[0] === place); if (!pl) return null;
  const base = (pl[3] ? pl[3] + '/' : '') + sub, directory = pl[2], files = [];
  async function walk(path, rel, depth) {
    if (depth > 5 || files.length > 5000) return;
    let r; try { r = await FS.readdir({ path, directory }); } catch { return; }
    for (const f of (r && r.files) || []) {
      const name = typeof f === 'string' ? f : f.name, isDir = typeof f !== 'string' && f.type === 'directory';
      if (isDir) await walk(path + '/' + name, [...rel, name], depth + 1);
      else if (LEG_MEDIA(name)) files.push({ rel: [...rel, name], name, size: Number(f.size) || 0, read: async () => {
        if ((Number(f.size) || 0) > 90e6) throw new Error('ملف كبير (>90MB) تخطّيناه: ' + name);
        const d = await FS.readFile({ path: path + '/' + name, directory });
        const bin = atob(d.data), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
        return new File([u], name, { type: EXT_MIME[extOf(name)] || '' });
      } });
    }
  }
  await walk(base + '/' + ROOT_NAME, [], 0);
  if (!files.length) return null;
  return { label: pl[1] + ' › ' + sub, files, wipe: async () => { await FS.rmdir({ path: base + '/' + ROOT_NAME, directory, recursive: true }); } };
}

/* ---------- العمليات ---------- */
async function legEnsurePlace(pl) {
  if (!pl) return null;
  let cat = S.tree.cats.find((c) => sameName(c.name, pl.cat));
  if (!cat) { cat = { id: 'c_' + uid(), name: pl.cat, topics: [], color: takeColor() || FOLDER_COLORS[0] }; S.tree.cats.push(cat); }
  let topic = cat.topics.find((t) => sameName(t.name, pl.topic));
  if (!topic) { topic = { id: 't_' + uid(), name: pl.topic }; cat.topics.push(topic); }
  await save('tree');
  return { c: cat.id, t: topic.id };
}
async function legMerge(scan, list) {
  let ok = 0, fail = 0, cancel = false;
  const bar = h('i'), lab = h('div', { class: 'mut' }, '…');
  const pm = modal('جارٍ دمج المكتبة القديمة', h('div', { class: 'p-sec' }, lab, h('div', { class: 'progress' }, bar), btn('إيقاف', { cls: 'sm bad', onClick: () => { cancel = true; } })), { noBackClose: true });
  const prevAuto = S.settings.autoSave, prevPhone = S.settings.phoneSave; // الملفات موجودة أصلاً في المجلد؛ لا نعيد كتابتها
  S.settings.autoSave = false; S.settings.phoneSave = false;
  for (let i = 0; i < list.length && !cancel; i++) {
    const f = list[i]; lab.textContent = `${i + 1} / ${list.length} — ${f.name}`; bar.style.width = Math.round(i / list.length * 100) + '%';
    try { const blob = await f.read(); await ingest(blob, f.name, '', '', await legEnsurePlace(legPlaceOf(f.rel))); ok++; } catch { fail++; }
  }
  S.settings.autoSave = prevAuto; S.settings.phoneSave = prevPhone; pm.close();
  toast(`تم الدمج: أُضيف ${ok} ملف${fail ? ' • تعذّر ' + fail : ''}${cancel ? ' • أُوقف يدوياً' : ''}`, fail ? 'warn' : 'ok', 5000); render();
}
async function legClearArchive() {
  for (const it of [...S.items]) await DB.del('items', it.id);
  S.items = []; S.tasks = []; S.progress = {}; S.tree = { cats: [] };
  await save('tasks'); await save('progress'); await save('tree');
}

/** النافذة الرئيسية. info: نتيجة الفحص، pickNew: دالة لاختيار مكان جديد */
function legDialog(scan, o = {}) {
  if (legBusy) return; legBusy = true;
  const fresh = legClassify(scan.files), total = scan.files.length, mb = scan.files.reduce((a, f) => a + f.size, 0) / 1048576;
  const done = (sig) => { S.settings.legacyAsked = sig; save('settings'); };
  const sig = scan.label + '|' + total;
  const card = (ic, title, sub, onClick, cls = '') => h('button', { class: 'leg-card ' + cls, onClick }, h('i', {}, ic), h('div', {}, h('b', {}, title), h('small', {}, sub)));
  const close = () => { legBusy = false; m.close(); };
  const m = modal('وُجدت مكتبة قديمة', h('div', { class: 'p-sec' },
    h('div', { class: 'card-sec' }, h('div', {}, '📁 ', h('b', { dir: 'auto' }, scan.label)),
      h('div', { class: 'mut', style: { marginTop: '6px', fontSize: '13.5px' } }, `${total} ملف (${mb.toFixed(1)} MB) في المجلد • في التطبيق الآن ${S.items.length} عنصر • الجديد على التطبيق: ${fresh.length}`)),
    h('div', { class: 'leg-grid' },
      card('🔀', 'دمج المكتبة القديمة', fresh.length ? `أضف ${fresh.length} ملفاً غير موجود في التطبيق مع الإبقاء على كل ما عندك (تصنيفاتها تُنشأ تلقائياً)` : 'كل ملفات المجلد موجودة في التطبيق أصلاً', async () => { done(sig); close(); if (fresh.length) await legMerge(scan, fresh); else toast('لا يوجد ما يُدمج', 'info'); }, 'rec'),
      card('🆕', 'إنشاء مكتبة جديدة', 'تبدأ مكتبة فارغة' + (o.pickNew ? ' في مكان تختاره' : '') + '، والمكتبة القديمة تبقى في مكانها دون أي تغيير', async () => {
        if (S.items.length && !confirm(`سيُفرَّغ أرشيف التطبيق الحالي (${S.items.length} عنصر) لتبدأ مكتبة جديدة. المجلد القديم لا يُمَسّ. المتابعة؟`)) return;
        done(sig); close(); await legClearArchive(); if (o.pickNew) await o.pickNew(); toast('بدأت مكتبة جديدة فارغة', 'ok'); render();
      }),
      card('🗑', 'حذف القديم وإنشاء جديد', 'يحذف مجلد «' + ROOT_NAME + '» القديم وكل أرشيف التطبيق نهائياً ثم تبدأ من الصفر', () => {
        const ok = h('input', { type: 'checkbox' });
        const dm = modal('تأكيد الحذف النهائي', h('div', { class: 'p-sec' }, h('div', { class: 'warnbox' }, `سيُحذف نهائياً: ${total} ملفاً من «${scan.label}» و${S.items.length} عنصراً من التطبيق. لا يمكن التراجع.`),
          h('label', { class: 'chk' }, ok, 'أفهم أن الحذف نهائي'), btn('احذف وابدأ من جديد', { cls: 'bad', ic: 'trash', onClick: async () => {
            if (!ok.checked) { toast('فعّل خانة التأكيد أولاً', 'warn'); return; }
            try { await scan.wipe(); } catch (e) { toast('تعذّر حذف المجلد: ' + ((e && e.message) || e), 'bad', 6000); return; }
            await legClearArchive(); done(''); dm.close(); close(); toast('حُذفت المكتبة القديمة وبدأت مكتبة جديدة', 'ok'); render();
          } })), {});
      }, 'danger')),
    h('div', { class: 'row', style: { marginTop: '10px' } }, btn('لاحقاً', { cls: 'sm', onClick: close }), btn('لا تسألني عن هذه المكتبة', { cls: 'sm', onClick: () => { done(sig); close(); } }))), { noBackClose: true, onClose: () => { legBusy = false; } });
}

/** فحص عند التشغيل */
async function legacyCheck() {
  try {
    if (NATIVE) {
      if (S.items.length || S.settings.legacyAsked === 'native-done') return;
      for (const place of ['documents', 'download', 'pictures', 'root']) {
        const sub = safeName(S.settings.phoneSub || 'Smart library');
        let scan = null; try { scan = await legScanPhone(place, sub); } catch { /* */ }
        if (scan) { if (S.settings.legacyAsked === scan.label + '|' + scan.files.length) return; legDialog(scan, { pickNew: async () => { S.settings.phoneSub = sub + ' ' + new Date().toISOString().slice(0, 10); await save('settings'); } }); return; }
      }
      S.settings.legacyAsked = 'native-done'; await save('settings'); return;
    }
    if (!FS_OK) return;
    if (S.dirHandle) {
      let p = 'prompt'; try { p = await S.dirHandle.queryPermission({ mode: 'read' }); } catch { /* */ }
      if (p !== 'granted') return;
      const scan = await legScanWeb(S.dirHandle); if (!scan || !scan.files.length) return;
      if (S.settings.legacyAsked === scan.label + '|' + scan.files.length) return;
      if (!legClassify(scan.files).length) return; // لا فرق بين المجلد والتطبيق
      legDialog(scan, { pickNew: pickSaveDir });
      return;
    }
    if (!S.items.length && !S.settings.welcomeDone) legWelcome();
  } catch { /* الفحص اختياري ولا يجب أن يعطّل التطبيق */ }
}
function legWelcome() {
  const m = modal('مرحباً بك في مكتبتي الذكية', h('div', { class: 'p-sec' },
    h('p', {}, 'هل لديك مكتبة قديمة محفوظة على هذا الجهاز؟ اختر مجلدها لاستعادتها أو دمجها، أو ابدأ مكتبة جديدة.'),
    h('div', { class: 'leg-grid' },
      h('button', { class: 'leg-card rec', onClick: async () => {
        let dir; try { dir = await window.showDirectoryPicker({ id: 'smart-library', mode: 'readwrite' }); } catch { return; }
        const scan = await legScanWeb(dir);
        if (!scan || !scan.files.length) { toast(`لا توجد مكتبة قديمة داخل «${dir.name}». اختر المجلد الذي يحتوي «${ROOT_NAME}» أو المجلد نفسه.`, 'warn', 6000); return; }
        S.dirHandle = dir; await DB.put('kv', dir, 'dirHandle'); S.settings.welcomeDone = true; await save('settings'); m.close(); legBusy = false; legDialog(scan, { pickNew: pickSaveDir });
      } }, h('i', {}, '📂'), h('div', {}, h('b', {}, 'اختيار مجلد المكتبة القديمة'), h('small', {}, `المجلد الذي يحتوي «${ROOT_NAME}»`))),
      h('button', { class: 'leg-card', onClick: async () => { S.settings.welcomeDone = true; await save('settings'); m.close(); } }, h('i', {}, '🆕'), h('div', {}, h('b', {}, 'ابدأ مكتبة جديدة'), h('small', {}, 'يمكنك اختيار مكان الحفظ لاحقاً من الإعدادات'))))), { noBackClose: true });
}
/** بعد أن يختار المستخدم مجلد الحفظ من الإعدادات */
async function legacyAfterPick(dir) {
  try {
    const scan = await legScanWeb(dir); if (!scan || !scan.files.length) return;
    if (!legClassify(scan.files).length && !S.items.length) return;
    legDialog(scan, { pickNew: pickSaveDir });
  } catch { /* */ }
}
