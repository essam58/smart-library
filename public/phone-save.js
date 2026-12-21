'use strict';
/* =====================================================================
   حفظ الأرشيف داخل ملفات الجوال (تطبيق أندرويد): Documents/Smart library/الأرشيف العام/...
   بنفس هيكل التصنيف ◂ الموضوع ◂ صور/فيديو/مستندات
   ===================================================================== */
const PH_BASE = 'Smart library';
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
  let n = phoneName(it), path = `${PH_BASE}/${dir}/${n}`;
  try {
    const st = await FS.stat({ path, directory: 'DOCUMENTS' });
    if (st && Number(st.size) === it.blob.size) return false;
    const dot = n.lastIndexOf('.'); n = n.slice(0, dot) + '_' + it.id.slice(-4) + n.slice(dot); path = `${PH_BASE}/${dir}/${n}`;
    try { const s2 = await FS.stat({ path, directory: 'DOCUMENTS' }); if (s2 && Number(s2.size) === it.blob.size) return false; } catch { /* غير موجود */ }
  } catch { /* غير موجود */ }
  for (let o = 0; o < it.blob.size || o === 0; o += PH_CH) {
    const data = await blobB64(it.blob.slice(o, o + PH_CH));
    if (!o) await FS.writeFile({ path, data, directory: 'DOCUMENTS', recursive: true });
    else await FS.appendFile({ path, data, directory: 'DOCUMENTS' });
    if (it.blob.size === 0) break;
  }
  return true;
}
async function phoneAutoWrite(it) {
  try {
    const FS = await phoneEnsurePerm(), wrote = await phoneWrite(FS, it);
    toast(wrote ? `حُفظ في ملفات الجوال: Documents ◂ ${PH_BASE} ◂ ${placeParts(it).map(safeName).join(' ◂ ')}` : 'الملف موجود مسبقاً في ملفات الجوال', 'ok', 3500);
  } catch (e) { toast('تعذّر الحفظ في ملفات الجوال: ' + ((e && e.message) || e), 'bad', 6000); }
}
async function phoneSyncAll(list) {
  let FS; try { FS = await phoneEnsurePerm(); } catch (e) { toast(e.message, 'bad', 5000); return; }
  toast('جارٍ الحفظ في ملفات الجوال…', 'info', 2500);
  const rows = new Map(), fails = [];
  const mk = async (parts) => { try { await FS.mkdir({ path: `${PH_BASE}/${parts.map(safeName).join('/')}`, directory: 'DOCUMENTS', recursive: true }); } catch { /* موجود */ } };
  for (const c of S.tree.cats) for (const t of c.topics) for (const d of Object.values(TYPE_DIR)) await mk([ROOT_NAME, c.name, t.name, d]);
  for (const it of list) {
    const key = placeParts(it).slice(1).join(' ◂ '), row = rows.get(key) || { name: key, total: 0, saved: 0, skipped: 0, failed: 0 };
    rows.set(key, row); row.total++;
    try { if (await phoneWrite(FS, it)) row.saved++; else row.skipped++; } catch (e) { row.failed++; fails.push(`${it.name} — ${(e && e.message) || e}`); }
  }
  toast(fails.length ? `اكتمل الحفظ مع ${fails.length} خطأ — راجع التقرير` : 'تم الحفظ في ملفات الجوال', fails.length ? 'warn' : 'ok', 4000);
  modal('تقرير الحفظ في ملفات الجوال', h('div', {},
    h('p', { class: 'mut' }, `📁 Documents ◂ ${PH_BASE} ◂ ${ROOT_NAME}`),
    h('div', { class: 'tasks' }, [...rows.values()].map((r) => h('div', { class: 'listrow', style: { cursor: 'default' } },
      h('span', { dir: 'auto' }, '📁 ' + r.name), h('span', { class: 'mut' }, `${r.total} ملف • جديد ${r.saved} • موجود ${r.skipped}${r.failed ? ' • فشل ' + r.failed : ''}`)))),
    fails.length ? h('div', { class: 'warnbox' }, h('b', {}, 'أخطاء:'), fails.slice(0, 8).map((x) => h('div', { dir: 'auto' }, '• ' + x))) : null));
}
function phoneBox() {
  const au = h('input', { type: 'checkbox', checked: !!S.settings.phoneSave, onChange: async () => { S.settings.phoneSave = au.checked; await save('settings'); if (au.checked) { try { await phoneEnsurePerm(); } catch (e) { toast(e.message, 'bad'); } } } });
  return h('div', { class: 'field' }, h('span', {}, 'حفظ الملفات على الجوال'),
    h('label', { class: 'chk', style: { margin: '8px 0' } }, au, 'حفظ نسخة تلقائياً في ملفات الجوال عند إضافة أي عنصر أو نقله'),
    btn('حفظ الأرشيف العام في ملفات الجوال الآن', { cls: 'primary', ic: 'download', onClick: () => phoneSyncAll(S.items) }),
    h('div', { class: 'note' }, `تُحفظ الملفات في: الملفات ◂ Documents ◂ ${PH_BASE} ◂ الأرشيف العام ◂ التصنيف ◂ الموضوع ◂ الصور/الفيديو/المستندات. ويبقى أرشيفك أيضاً داخل التطبيق. للنسخ الاحتياطي الكامل استخدم «تصدير ZIP».`));
}
