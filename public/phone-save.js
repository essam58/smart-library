'use strict';
/* =====================================================================
   حفظ الأرشيف داخل ملفات الجوال (تطبيق أندرويد): Documents/Smart library/الأرشيف العام/...
   بنفس هيكل التصنيف ◂ الموضوع ◂ صور/فيديو/مستندات
   ===================================================================== */
const PH_PLACES = [
  ['documents', 'الذاكرة الداخلية › Documents', 'DOCUMENTS', ''],
  ['download', 'الذاكرة الداخلية › Download', 'EXTERNAL_STORAGE', 'Download'],
  ['pictures', 'الذاكرة الداخلية › Pictures', 'EXTERNAL_STORAGE', 'Pictures'],
  ['root', 'الذاكرة الداخلية › الجذر', 'EXTERNAL_STORAGE', ''],
  ['appext', 'مساحة التطبيق (Android/data) — الأضمن', 'EXTERNAL', ''],
];
/** مكان الحفظ الحالي: {dir: مجلد الإضافة، base: المسار النسبي، label: وصف} */
function phoneLoc() {
  const pl = PH_PLACES.find((p) => p[0] === (S.settings.phonePlace || 'documents')) || PH_PLACES[0];
  const sub = safeName(S.settings.phoneSub || 'Smart library') || 'Smart library';
  return { dir: pl[2], base: pl[3] ? pl[3] + '/' + sub : sub, label: pl[1], sub };
}
const phoneFull = async (FS, base) => { try { const u = (await FS.getUri({ path: base, directory: phoneLoc().dir })).uri || ''; return decodeURIComponent(u.replace(/^file:\/\//, '')); } catch { return base; } };
const PH_CH = 3 * 1024 * 1024;
async function phoneEnsurePerm() {
  const FS = CAPP('Filesystem'); if (!FS) throw new Error('إضافة الملفات غير متاحة في هذا التطبيق');
  try { const p = await FS.checkPermissions(); if (p && p.publicStorage !== 'granted') await FS.requestPermissions(); } catch { /* أندرويد 11+ لا يحتاج إذناً */ }
  return FS;
}
const phoneName = (it) => { let n = safeName(it.name); if (!/\.[a-z0-9]{2,5}$/i.test(n)) n += '.' + (MIME_EXT[it.mime] || 'bin'); return n; };
/** يكتب عنصراً؛ يعيد true إن كُتب، false إن كان موجوداً بنفس الحجم */
async function phoneWrite(FS, it) {
  const dir = placeParts(it).map(safeName).join('/');
  let n = phoneName(it), path = `${phoneLoc().base}/${dir}/${n}`;
  try {
    const st = await FS.stat({ path, directory: phoneLoc().dir });
    if (st && Number(st.size) === it.blob.size) return false;
    const dot = n.lastIndexOf('.'); n = n.slice(0, dot) + '_' + it.id.slice(-4) + n.slice(dot); path = `${phoneLoc().base}/${dir}/${n}`;
    try { const s2 = await FS.stat({ path, directory: phoneLoc().dir }); if (s2 && Number(s2.size) === it.blob.size) return false; } catch { /* غير موجود */ }
  } catch { /* غير موجود */ }
  for (let o = 0; o < it.blob.size || o === 0; o += PH_CH) {
    const data = await blobB64(it.blob.slice(o, o + PH_CH));
    if (!o) await FS.writeFile({ path, data, directory: phoneLoc().dir, recursive: true });
    else await FS.appendFile({ path, data, directory: phoneLoc().dir });
    if (it.blob.size === 0) break;
  }
  return true;
}
async function phoneAutoWrite(it) {
  try {
    const FS = await phoneEnsurePerm(), wrote = await phoneWrite(FS, it);
    toast(wrote ? `حُفظ في ملفات الجوال: ${phoneLoc().base} ◂ ${placeParts(it).map(safeName).join(' ◂ ')}` : 'الملف موجود مسبقاً في ملفات الجوال', 'ok', 3500);
  } catch (e) { toast('تعذّر الحفظ في ملفات الجوال: ' + ((e && e.message) || e), 'bad', 6000); }
}
/** اختبار فعلي: يكتب ملفاً صغيراً ثم يقرأه ويعرض المسار الكامل */
async function phoneTest() {
  let FS; try { FS = await phoneEnsurePerm(); } catch (e) { toast(e.message, 'bad', 5000); return; }
  const L = phoneLoc(), path = `${L.base}/اختبار.txt`;
  try {
    await FS.writeFile({ path, data: btoa('Smart library test'), directory: L.dir, recursive: true });
    const st = await FS.stat({ path, directory: L.dir });
    const full = await phoneFull(FS, L.base);
    toast('نجح الاختبار: ' + full, 'ok', 7000);
    modal('نتيجة اختبار الحفظ', h('div', {}, h('p', {}, '✅ كُتب ملف الاختبار بنجاح (' + st.size + ' بايت).'), h('p', { class: 'mut', dir: 'ltr', translate: 'no', style: { wordBreak: 'break-all' } }, full + '/اختبار.txt'),
      h('div', { class: 'note' }, 'افتح تطبيق «الملفات» ثم الذاكرة الداخلية واذهب إلى هذا المسار لتراه.')));
  } catch (e) { toast('فشل الاختبار: ' + ((e && e.message) || e), 'bad', 8000); }
}
async function phoneSyncAll(list) {
  let FS; try { FS = await phoneEnsurePerm(); } catch (e) { toast(e.message, 'bad', 5000); return; }
  const L = phoneLoc(), hasCats = S.tree.cats.length > 0;
  const mk = async (parts) => { try { await FS.mkdir({ path: `${L.base}/${parts.map(safeName).join('/')}`, directory: L.dir, recursive: true }); } catch { /* موجود */ } };
  await mk([ROOT_NAME]);
  if (!list.length && !hasCats) { toast('الأرشيف فارغ: لا توجد تصنيفات ولا ملفات لحفظها بعد. أنشئ تصنيفاً وأضف ملفات أولاً.', 'warn', 6000); return; }
  toast('جارٍ الحفظ في ملفات الجوال…', 'info', 2500);
  const rows = new Map(), fails = [];
  for (const c of S.tree.cats) for (const t of c.topics) for (const d of Object.values(TYPE_DIR)) await mk([ROOT_NAME, c.name, t.name, d]);
  for (const it of list) {
    const key = placeParts(it).slice(1).join(' ◂ '), row = rows.get(key) || { name: key, total: 0, saved: 0, skipped: 0, failed: 0 };
    rows.set(key, row); row.total++;
    try { if (await phoneWrite(FS, it)) row.saved++; else row.skipped++; } catch (e) { row.failed++; fails.push(`${it.name} — ${(e && e.message) || e}`); }
  }
  let seen = '';
  try { const r = await FS.readdir({ path: `${L.base}/${safeName(ROOT_NAME)}`, directory: L.dir }); seen = (r.files || []).length + ''; } catch (e) { fails.push('تعذّر التحقق من المجلد بعد الكتابة — ' + ((e && e.message) || e)); }
  const full = await phoneFull(FS, L.base), total = [...rows.values()].reduce((a, r) => a + r.saved, 0);
  toast(fails.length ? `اكتمل الحفظ مع ${fails.length} خطأ — راجع التقرير` : (total ? 'تم الحفظ في ملفات الجوال' : 'لا ملفات جديدة للحفظ'), fails.length ? 'warn' : 'ok', 4000);
  modal('تقرير الحفظ في ملفات الجوال', h('div', {},
    h('p', { class: 'mut', dir: 'ltr', translate: 'no', style: { wordBreak: 'break-all' } }, '📁 ' + full + '/' + ROOT_NAME),
    seen ? h('div', { class: 'note' }, `تم التأكد: يوجد ${seen} عنصر داخل المجلد الرئيسي في الجوال.`) : null,
    !list.length ? h('div', { class: 'note' }, 'لا توجد ملفات في الأرشيف بعد؛ أُنشئ الهيكل (التصنيفات والمواضيع) فقط.') : null,
    h('div', { class: 'tasks' }, [...rows.values()].map((r) => h('div', { class: 'listrow', style: { cursor: 'default' } },
      h('span', { dir: 'auto' }, '📁 ' + r.name), h('span', { class: 'mut' }, `${r.total} ملف • جديد ${r.saved} • موجود ${r.skipped}${r.failed ? ' • فشل ' + r.failed : ''}`)))),
    fails.length ? h('div', { class: 'warnbox' }, h('b', {}, 'أخطاء:'), fails.slice(0, 8).map((x) => h('div', { dir: 'auto' }, '• ' + x))) : null));
}
function phoneBox() {
  const au = h('input', { type: 'checkbox', checked: !!S.settings.phoneSave, onChange: async () => { S.settings.phoneSave = au.checked; await save('settings'); if (au.checked) { try { await phoneEnsurePerm(); } catch (e) { toast(e.message, 'bad'); } } } });
  const sel = h('select', { onChange: async () => { S.settings.phonePlace = sel.value; await save('settings'); drawPath(); } },
    PH_PLACES.map((p) => h('option', { value: p[0], selected: p[0] === (S.settings.phonePlace || 'documents') }, p[1])));
  const sub = h('input', { type: 'text', dir: 'ltr', translate: 'no', value: S.settings.phoneSub || 'Smart library', onChange: async () => { S.settings.phoneSub = safeName(sub.value.trim()) || 'Smart library'; sub.value = S.settings.phoneSub; await save('settings'); drawPath(); } });
  const pathLbl = h('p', { class: 'mut', dir: 'ltr', translate: 'no', style: { wordBreak: 'break-all', margin: '6px 0' } });
  const drawPath = async () => { const L = phoneLoc(); pathLbl.textContent = '📁 /storage/emulated/0/' + (L.dir === 'DOCUMENTS' ? 'Documents/' : L.dir === 'EXTERNAL' ? 'Android/data/app.smartlibrary.mobile/files/' : '') + L.base + '/' + ROOT_NAME; };
  drawPath();
  return h('div', { class: 'field' }, h('span', {}, 'مكان الحفظ على الجوال'), sel,
    h('span', { style: { marginTop: '8px' } }, 'اسم المجلد'), sub, pathLbl,
    h('div', { class: 'row' }, btn('اختبار الحفظ الآن', { ic: 'check', onClick: phoneTest }),
      btn('حفظ الأرشيف العام الآن', { cls: 'primary', ic: 'download', onClick: () => phoneSyncAll(S.items) })),
    h('label', { class: 'chk', style: { margin: '10px 0' } }, au, 'حفظ نسخة تلقائياً في هذا المكان عند إضافة أي عنصر أو نقله'),
    h('div', { class: 'note' }, 'ابدأ بـ «اختبار الحفظ الآن»: يكتب ملفاً صغيراً ويعرض مساره الكامل لتتأكد أنه ظهر في تطبيق «الملفات». لا يمكن لأندرويد الكتابة مباشرة على بطاقة SD من التطبيقات؛ لحفظ نسخة عليها استخدم «تصدير ZIP» ثم اختر البطاقة من قائمة الحفظ.'));
}
