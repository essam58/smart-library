'use strict';
/* =====================================================================
   الأرشيف العام:  التصنيف ◂ الموضوع ◂ (الصور | الفيديو | المستندات)
   - يطلب اسم أي تصنيف/موضوع قبل إنشائه
   - ينشئ تلقائياً ثلاثة مجلدات لكل موضوع، ويوجّه كل ملف إلى مجلد نوعه
   - يعكس الهيكل نفسه على جهازك (Chrome/Edge) عند تفعيل الحفظ التلقائي
   ===================================================================== */
const ROOT_NAME = 'الأرشيف العام';
const TYPE_DIR = { image: 'الصور', video: 'الفيديو', doc: 'المستندات' };
const TYPE_ICON = { image: 'image', video: 'video', doc: 'book' };
const mediaItems = () => S.items.filter((i) => i.type !== 'doc');
const catById = (id) => S.tree.cats.find((c) => c.id === id) || null;
function placeInfo(p) { const c = p && catById(p.c); const t = c && c.topics.find((x) => x.id === p.t); return c && t ? { c, t } : null; }
/** مسار الملف داخل الأرشيف: [الأرشيف العام، التصنيف، الموضوع، مجلد النوع] */
function placeParts(it) {
  const pi = placeInfo(it.place);
  return pi ? [ROOT_NAME, pi.c.name, pi.t.name, TYPE_DIR[it.type]] : [ROOT_NAME, 'غير مصنّف', TYPE_DIR[it.type]];
}
const placeText = (it) => { const pi = placeInfo(it.place); return pi ? `${pi.c.name} ◂ ${pi.t.name}` : 'غير مصنّف'; };
const countsOf = (list) => ({ image: list.filter((i) => i.type === 'image').length, video: list.filter((i) => i.type === 'video').length, doc: list.filter((i) => i.type === 'doc').length });
const countText = (c) => `🖼 ${c.image} • 🎬 ${c.video} • 📄 ${c.doc}`;
const itemsOf = (cid, tid) => S.items.filter((i) => i.place && i.place.c === cid && (!tid || i.place.t === tid));

function placeOptions() {
  const o = [['all', 'كل الأرشيف']];
  for (const c of S.tree.cats) { o.push(['c:' + c.id, c.name]); for (const t of c.topics) o.push(['t:' + c.id + ':' + t.id, '  ' + c.name + ' ◂ ' + t.name]); }
  o.push(['none', 'غير مصنّف']);
  return o;
}
function matchPlace(it, f) {
  if (f === 'all') return true;
  if (f === 'none') return !placeInfo(it.place);
  const p = f.split(':'), pl = it.place;
  if (!pl) return false;
  return p[0] === 'c' ? pl.c === p[1] : pl.c === p[1] && pl.t === p[2];
}

/* ---------------- المجلدات الحقيقية على الجهاز ---------------- */
async function diskReady() {
  if (!FS_OK || !S.settings.autoSave || !S.dirHandle) return null;
  try { return (await S.dirHandle.queryPermission({ mode: 'readwrite' })) === 'granted' ? S.dirHandle : null; } catch { return null; }
}
async function dirAt(parts) {
  let d = S.dirHandle;
  for (const p of parts) d = await d.getDirectoryHandle(safeName(p), { create: true });
  return d;
}
const errMsg = (e) => (e && (e.message || e.name)) || String(e);
async function diskMkCat(cat) {
  if (!(await diskReady())) return;
  try { await dirAt([ROOT_NAME, cat.name]); toast(`أُنشئ على جهازك: ${ROOT_NAME} ◂ ${safeName(cat.name)}`, 'ok', 3000); }
  catch (e) { toast('تعذّر إنشاء المجلد على الجهاز: ' + errMsg(e), 'bad', 6000); }
}
async function diskMkTopic(cat, topic) {
  if (!(await diskReady())) return;
  try {
    for (const d of Object.values(TYPE_DIR)) await dirAt([ROOT_NAME, cat.name, topic.name, d]);
    toast(`أُنشئ على جهازك: ${safeName(cat.name)} ◂ ${safeName(topic.name)} (الصور، الفيديو، المستندات)`, 'ok', 3500);
  } catch (e) { toast('تعذّر إنشاء المجلدات على الجهاز: ' + errMsg(e), 'bad', 6000); }
}
/** الحفظ التلقائي لعنصر جديد أو منقول داخل مسار نوعه */
async function autoWrite(it) {
  if (NATIVE) { if (S.settings.phoneSave) await phoneAutoWrite(it); return; }
  if (!FS_OK || !S.settings.autoSave || !S.dirHandle) return;
  try {
    if (!(await diskReady())) {
      if (!autoWrite.warned) { autoWrite.warned = true; toast('الحفظ التلقائي متوقف: المتصفح يحتاج إذنك من جديد. اضغط «حفظ الأرشيف العام على الجهاز الآن» في الإعدادات.', 'warn', 7000); }
      return;
    }
    const parts = placeParts(it);
    const wrote = await writeItem(await dirAt(parts), it);
    toast(wrote ? `حُفظ على جهازك: ${parts.slice(1).map(safeName).join(' ◂ ')}` : 'الملف موجود مسبقاً في مكانه على الجهاز', 'ok', 3500);
  } catch (e) { toast(`تعذّر الحفظ التلقائي لـ «${it.name}»: ${errMsg(e)}`, 'bad', 7000); }
}

/** مزامنة كاملة: ينشئ الهيكل كله (حتى الفارغ) ثم يكتب الملفات، ويعرض تقريراً */
async function syncToDisk(list) {
  const dir = await ensureDir(); if (!dir) return;
  toast('جارٍ الحفظ على جهازك…', 'info', 2500);
  const rows = new Map(), fails = [];
  try {
    await dirAt([ROOT_NAME]);
    for (const c of S.tree.cats) { await dirAt([ROOT_NAME, c.name]); for (const t of c.topics) for (const d of Object.values(TYPE_DIR)) await dirAt([ROOT_NAME, c.name, t.name, d]); }
  } catch (e) { fails.push('إنشاء هيكل المجلدات — ' + errMsg(e)); }
  for (const it of list) {
    const parts = placeParts(it), key = parts.slice(1).join(' ◂ ');
    const row = rows.get(key) || { name: key, total: 0, saved: 0, skipped: 0, failed: 0 };
    rows.set(key, row); row.total++;
    try { if (await writeItem(await dirAt(parts), it)) row.saved++; else row.skipped++; }
    catch (e) { row.failed++; fails.push(`${it.name} — ${errMsg(e)}`); }
  }
  const bad = fails.length;
  toast(bad ? `اكتمل الحفظ مع ${bad} خطأ — راجع التقرير` : 'تم الحفظ على جهازك', bad ? 'warn' : 'ok', 4000);
  modal('تقرير الحفظ على الجهاز', h('div', {},
    h('p', { class: 'mut' }, `📁 ${dir.name} ◂ ${ROOT_NAME}`),
    h('div', { class: 'tasks' }, [...rows.values()].map((r) => h('div', { class: 'listrow', style: { cursor: 'default' } },
      h('span', { dir: 'auto' }, '📁 ' + r.name), h('span', { class: 'mut' }, `${r.total} ملف • جديد ${r.saved} • موجود ${r.skipped}${r.failed ? ' • فشل ' + r.failed : ''}`)))),
    !list.length ? h('div', { class: 'note' }, 'لا توجد ملفات بعد. أُنشئ هيكل المجلدات (التصنيفات والمواضيع) على جهازك فقط.') : null,
    bad ? h('div', { class: 'warnbox' }, h('b', {}, 'أخطاء:'), fails.slice(0, 8).map((x) => h('div', { dir: 'auto' }, '• ' + x)), fails.length > 8 ? `… و${fails.length - 8} أخرى` : null) : null));
}

/** تصدير ZIP بنفس هيكل الأرشيف العام (يعمل على الجوال أيضاً) */
let zipBusy = false;
async function exportZip(list, label) {
  if (zipBusy) { toast('هناك عملية تصدير جارية', 'warn'); return; }
  const used = new Set(), entries = [];
  for (const it of list) {
    const dir = placeParts(it).map(safeName).join('/');
    let n = safeName(it.name);
    if (!/\.[a-z0-9]{2,5}$/i.test(n)) n += '.' + (MIME_EXT[it.mime] || 'bin');
    while (used.has((dir + '/' + n).toLowerCase())) { const dot = n.lastIndexOf('.'); n = n.slice(0, dot) + '_' + it.id.slice(-4) + n.slice(dot); }
    used.add((dir + '/' + n).toLowerCase());
    entries.push({ path: dir + '/' + n, blob: it.blob });
  }
  if (!entries.length) { toast('لا توجد ملفات للتصدير', 'warn'); return; }
  const total = entries.reduce((a, e) => a + e.blob.size, 0);
  if (total > 3.8 * 1024 ** 3) { toast('الحجم أكبر من 3.8GB. صدّر تصنيفاً أو موضوعاً أصغر.', 'bad', 6000); return; }
  if (NATIVE && total > 500 * 1024 * 1024 && !confirm(`الحجم ${fmtBytes(total)}، وقد يكون التصدير بطيئاً على الجوال. المتابعة؟`)) return;
  zipBusy = true;
  toast(`جارٍ تجهيز ZIP (${entries.length} ملف، ${fmtBytes(total)})…`, 'info', 3500);
  try { await saveBlobFile(await makeZip(entries), `smart-library-${label}-${dayKey()}.zip`); toast('تم تجهيز ملف ZIP', 'ok'); }
  catch (e) { toast(errMsg(e) || 'تعذّر إنشاء ZIP', 'bad', 6000); }
  zipBusy = false;
}

/* ---------------- الإنشاء: يطلب الاسم أولاً ---------------- */
/* ---------------- ألوان المجلدات وأحجام الأيقونات ---------------- */
const FOLDER_COLORS = ['#7c6cff', '#22d3ee', '#34d399', '#fbbf24', '#fb923c', '#f87171', '#f472b6', '#a78bfa', '#60a5fa', '#94a3b8'];
const TOPIC_ICON = 20, CAT_ICON = Math.round(TOPIC_ICON * 1.1 * 10) / 10;   // أيقونة التصنيف أكبر من أيقونة الموضوع بنسبة 10% دائماً
const folderColor = (n) => (n && n.color) || FOLDER_COLORS[0];
function folderIcon(node, size) {
  const c = folderColor(node), e = document.createElement('span'); e.className = 'ic folder-ic';
  e.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4.2c.5 0 1 .2 1.4.6L12 7h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" fill="${c}" fill-opacity=".92"/></svg>`;
  return e;
}
/** منتقي ألوان: ألوان جاهزة + لون مخصص. onPick(color) */
const THEME_BASE = ['#ffffff', '#000000', '#e7e6e6', '#44546a', '#4472c4', '#ed7d31', '#a5a5a5', '#ffc000', '#5b9bd5', '#70ad47'];
const STANDARD = ['#c00000', '#ff0000', '#ffc000', '#ffff00', '#92d050', '#00b050', '#00b0f0', '#0070c0', '#002060', '#7030a0'];
const mixHex = (hex, to, t) => { const a = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16)), b = [1, 3, 5].map((k) => parseInt(to.slice(k, k + 2), 16)); return '#' + a.map((v, k) => Math.round(v + (b[k] - v) * t).toString(16).padStart(2, '0')).join(''); };
/** لوحة ألوان بنمط الأوفيس: ألوان السمة (مع درجات فاتحة وداكنة) + ألوان قياسية + لون مخصص */
function colorPicker(current, onPick) {
  let cur = (current || FOLDER_COLORS[0]).toLowerCase();
  const box = h('div', { class: 'cpal' });
  const sw = (c, cls = '') => h('button', { type: 'button', class: 'cp-sw ' + cls + (c.toLowerCase() === cur ? ' on' : ''), style: { background: c }, title: c, 'aria-label': c, onClick: () => pick(c) });
  const custom = h('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(cur) ? cur : FOLDER_COLORS[0], title: 'لون مخصص', 'aria-label': 'لون مخصص', onInput: () => pick(custom.value) });
  const draw = () => {
    const shades = [0.8, 0.6, 0.4].map((t) => THEME_BASE.map((c) => mixHex(c, '#ffffff', t)))
      .concat([0.25, 0.5].map((t) => THEME_BASE.map((c) => mixHex(c, '#000000', t))));
    box.replaceChildren(
      h('div', { class: 'cp-title' }, 'ألوان السمة'),
      h('div', { class: 'cp-grid' }, THEME_BASE.map((c) => sw(c))),
      h('div', { class: 'cp-grid cp-shades' }, shades.flat().map((c) => sw(c))),
      h('div', { class: 'cp-title' }, 'ألوان قياسية'),
      h('div', { class: 'cp-grid' }, STANDARD.map((c) => sw(c))),
      h('div', { class: 'cp-custom' }, h('span', {}, 'لون مخصص'), custom));
  };
  const pick = (c) => { cur = c.toLowerCase(); draw(); onPick(c); };
  draw();
  return box;
}
let pendingColor = null;
const takeColor = () => { const c = pendingColor; pendingColor = null; return c; };
function openColorModal(node, rerender) {
  const m = modal('لون المجلد', h('div', {}, colorPicker(node.color, async (c) => { node.color = c; await save('tree'); m.close(); if (rerender) rerender(); })));
}

/* ---------------- بحث ---------------- */
const norm = (t) => String(t || '').toLowerCase().normalize('NFKD').replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/[\u0300-\u036f]/g, '');

function askName(title, label, ph) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (!done) { done = true; resolve(v); } };
    const inp = h('input', { type: 'text', placeholder: ph || '', maxlength: 60 });
    let color = FOLDER_COLORS[0]; pendingColor = null;
    const ok = () => { const v = inp.value.trim(); if (!v) { toast('اكتب اسماً أولاً', 'warn', 1800); return; } pendingColor = color; finish(v); m.close(); };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); });
    const m = modal(title, h('div', {}, h('div', { class: 'field' }, h('span', {}, label), inp),
      h('div', { class: 'field' }, h('span', {}, 'لون المجلد'), colorPicker(color, (c) => { color = c; })),
      h('div', { class: 'row' }, btn('إنشاء', { cls: 'primary', ic: 'plus', onClick: ok }), btn('إلغاء', { onClick: () => m.close() }))), { onClose: () => finish(null) });
    setTimeout(() => inp.focus(), 60);
  });
}
const sameName = (a, b) => safeName(a).toLowerCase() === safeName(b).toLowerCase();
async function createCategory(name) {
  name = String(name || '').trim().slice(0, 60);
  if (!name) return null;
  if (S.tree.cats.some((c) => sameName(c.name, name))) { toast('يوجد تصنيف بهذا الاسم', 'warn'); return null; }
  const cat = { id: 'c_' + uid(), name, topics: [], color: takeColor() || FOLDER_COLORS[0] };
  S.tree.cats.push(cat); await save('tree'); diskMkCat(cat);
  return cat;
}
async function createTopic(cat, name) {
  name = String(name || '').trim().slice(0, 60);
  if (!name) return null;
  if (cat.topics.some((t) => sameName(t.name, name))) { toast('يوجد موضوع بهذا الاسم داخل هذا التصنيف', 'warn'); return null; }
  const topic = { id: 't_' + uid(), name, color: takeColor() || (cat.color || FOLDER_COLORS[0]) };
  cat.topics.push(topic); await save('tree'); diskMkTopic(cat, topic);
  return topic;
}
async function unfile(list) { for (const it of list) { it.place = null; await DB.put('items', it); } }

/* ---------------- حوار اختيار مكان الحفظ: التصنيف ثم الموضوع ---------------- */
// يعيد { place } عند التأكيد (place = {c,t} أو null لغير المصنّف)، أو null عند الإلغاء
function askLocation(opts = {}) {
  return new Promise((resolve) => {
    let fin = false;
    const finish = (v) => { if (!fin) { fin = true; resolve(v); } };
    const last = S.settings.lastPlace || {};
    let cid = catById(last.c) ? last.c : '', tid = '';
    if (cid) { const c = catById(cid); if (c.topics.some((t) => t.id === last.t)) tid = last.t; }
    const catSel = h('select'), topSel = h('select'), pathEl = h('div', { class: 'note' });
    const fillCats = () => {
      catSel.replaceChildren(...S.tree.cats.map((c) => h('option', { value: c.id }, c.name)), h('option', { value: '__new' }, '➕ تصنيف جديد…'), h('option', { value: '__none' }, '— بدون تصنيف (غير مصنّف) —'));
      catSel.value = cid || '__none';
    };
    const fillTops = () => {
      const c = catById(cid);
      topSel.disabled = !c;
      if (!c) { topSel.replaceChildren(h('option', { value: '' }, '—')); return; }
      topSel.replaceChildren(...(c.topics.length ? [h('option', { value: '' }, 'اختر الموضوع…')] : [h('option', { value: '' }, 'لا مواضيع بعد — أنشئ موضوعاً')]), ...c.topics.map((t) => h('option', { value: t.id }, t.name)), h('option', { value: '__new' }, '➕ موضوع جديد…'));
      topSel.value = tid || '';
    };
    const drawPath = () => {
      const c = catById(cid), t = c && c.topics.find((x) => x.id === tid);
      const base = c ? (t ? [ROOT_NAME, c.name, t.name] : [ROOT_NAME, c.name, '(اختر الموضوع)']) : [ROOT_NAME, 'غير مصنّف'];
      const ty = opts.types ? Object.keys(opts.types).filter((k) => opts.types[k]) : [];
      const tail = ty.length ? ty.map((k) => TYPE_DIR[k]).join(' / ') : 'الصور أو الفيديو أو المستندات (حسب نوع الملف تلقائياً)';
      pathEl.textContent = '📁 ' + base.join(' ◂ ') + ' ◂ ' + tail;
    };
    const redraw = () => { fillCats(); fillTops(); drawPath(); };
    catSel.addEventListener('change', async () => {
      const v = catSel.value;
      if (v === '__new') {
        const n = await askName('تصنيف جديد', 'اسم التصنيف (مثل: فن، علوم)', 'اسم التصنيف');
        const cat = n && await createCategory(n);
        if (cat) { cid = cat.id; tid = ''; }
      } else { cid = v === '__none' ? '' : v; tid = ''; }
      redraw();
    });
    topSel.addEventListener('change', async () => {
      const v = topSel.value;
      if (v === '__new') {
        const c = catById(cid);
        const n = c && await askName('موضوع جديد داخل «' + c.name + '»', 'اسم الموضوع (مثل: فن تشكيلي، الديكور)', 'اسم الموضوع');
        const t = n && await createTopic(c, n);
        if (t) { tid = t.id; toast('أُنشئ الموضوع مع مجلدات: الصور، الفيديو، المستندات', 'ok', 3000); }
      } else tid = v;
      redraw();
    });
    redraw();
    const confirmBtn = btn('حفظ هنا', { cls: 'primary', ic: 'check', onClick: async () => {
      if (cid && !tid) { toast('اختر موضوعاً داخل التصنيف، أو اختر «بدون تصنيف»', 'warn'); return; }
      S.settings.lastPlace = cid ? { c: cid, t: tid } : {}; await save('settings');
      finish({ place: cid ? { c: cid, t: tid } : null }); m.close();
    } });
    const m = modal('اختيار مكان الحفظ', h('div', {},
      opts.summary ? h('p', { class: 'mut' }, opts.summary) : null,
      opts.note ? h('div', { class: 'note' }, opts.note) : null,
      h('div', { class: 'field' }, h('span', {}, '1) التصنيف'), catSel),
      h('div', { class: 'field' }, h('span', {}, '2) الموضوع'), topSel),
      pathEl,
      !S.tree.cats.length ? h('div', { class: 'note' }, 'لا توجد تصنيفات بعد. اختر «➕ تصنيف جديد…» لإنشاء أول تصنيف.') : null,
      h('div', { class: 'row', style: { marginTop: '10px' } }, confirmBtn, btn('إلغاء', { onClick: () => m.close() }))), { onClose: () => finish(null) });
  });
}
async function openItemPlace(it) {
  const loc = await askLocation({ types: { [it.type]: 1 }, summary: 'نقل «' + it.name + '» إلى:' });
  if (!loc) return;
  it.place = loc.place; await DB.put('items', it); autoWrite(it);
  toast('تم النقل إلى: ' + placeText(it), 'ok', 2500); render();
}

/* ---------------- صفحة الأرشيف العام ---------------- */
function miniCard(it, refresh) {
  return h('div', { class: 'mini' },
    h('div', { class: 'mthumb', onClick: () => openViewer(it) }, h('img', { src: it.thumb, alt: it.name, loading: 'lazy' }),
      it.type === 'video' ? h('div', { class: 'playmark' }, h('span', {}, icon('play', 18))) : null),
    h('div', { class: 'mname', title: it.name, dir: 'auto' }, it.name),
    h('div', { class: 'mact' },
      it.type !== 'doc' ? h('button', { class: 'icon-btn' + (it.fav ? ' on' : ''), title: 'نجمة العرض', onClick: async () => { it.fav = !it.fav; await DB.put('items', it); refresh(); } }, icon('star', 15)) : null,
      ibtn('folder', 'نقل إلى مكان آخر', async () => { await openItemPlace(it); refresh(); }),
      ibtn('trash', 'حذف', async () => { await deleteItem(it, true); refresh(); }, 'danger')));
}
/** نجمة على تصنيف أو موضوع: يُعرض محتواه كاملاً (صور وفيديو) في لوحة العرض من أماكنه الأصلية */
async function toggleStarFolder(node, rerender) {
  node.fav = !node.fav; await save('tree'); Hero.sig = ''; Hero.refresh(true);
  toast(node.fav ? 'سيُعرض هذا المجلد كاملاً في لوحة العرض ⭐' : 'أُزيل من المجلدات المختارة', 'ok', 2200);
  if (rerender) rerender();
}
function starBtn(node, rerender) {
  return h('button', { class: 'icon-btn' + (node.fav ? ' on' : ''), title: node.fav ? 'إزالة النجمة من المجلد' : 'نجمة: عرض هذا المجلد كاملاً في لوحة العرض', 'aria-label': 'نجمة',
    onClick: (e) => { e.stopPropagation(); toggleStarFolder(node, rerender); } }, icon('star', 16));
}
function openTopic(cat, topic) {
  let tab = 'image';
  const area = h('div'), tabs = h('div', { class: 'fm-tabs' });
  const draw = () => {
    const L = itemsOf(cat.id, topic.id), cn = countsOf(L);
    tabs.replaceChildren(...['image', 'video', 'doc'].map((t) => h('button', { class: tab === t ? 'on' : '', onClick: () => { tab = t; draw(); } }, `${TYPE_DIR[t]} (${cn[t]})`)));
    const items = L.filter((i) => i.type === tab);
    area.replaceChildren(items.length ? h('div', { class: 'pick-grid big' }, items.map((it) => miniCard(it, draw))) : empty(`مجلد «${TYPE_DIR[tab]}» فارغ`, 'استخدم «إضافة ملفات هنا»، وسيوجَّه كل ملف إلى مجلد نوعه تلقائياً.'));
  };
  const fileIn = h('input', { type: 'file', accept: FILE_ACCEPT, multiple: true, style: { display: 'none' }, onChange: async () => { const f = Array.from(fileIn.files); fileIn.value = ''; await addFiles(f, { c: cat.id, t: topic.id }); draw(); } });
  draw();
  const m = modal(`${cat.name} ◂ ${topic.name}`, h('div', {}, h('p', { class: 'mut' }, `${ROOT_NAME} ◂ ${cat.name} ◂ ${topic.name}`), tabs, area,
    h('div', { class: 'row', style: { marginTop: '14px' } },
      btn('إضافة ملفات هنا', { cls: 'primary', ic: 'upload', onClick: async () => { const f = await pickDeviceFiles(); if (f === null) fileIn.click(); else if (f.length) { await addFiles(f, { c: cat.id, t: topic.id }); draw(); } } }), fileIn,
      starBtn(topic, () => { m.close(); openTopic(cat, topic); }),
      btn('تصدير ZIP', { ic: 'download', onClick: () => exportZip(itemsOf(cat.id, topic.id), safeName(topic.name).replace(/[^\w-]/g, '') || 'topic') }),
      FS_OK ? btn('حفظ على الجهاز', { ic: 'download', onClick: () => syncToDisk(itemsOf(cat.id, topic.id)) }) : null,
      btn('حذف الموضوع', { cls: 'bad', ic: 'trash', onClick: async () => {
        const n = itemsOf(cat.id, topic.id).length;
        if (!confirm(`حذف الموضوع «${topic.name}»؟ ${n ? `ستبقى ملفاته (${n}) في الأرشيف كـ«غير مصنّف».` : ''}`)) return;
        await unfile(itemsOf(cat.id, topic.id)); cat.topics = cat.topics.filter((t) => t.id !== topic.id); await save('tree'); m.close();
      } }))), { wide: true, onClose: () => render() });
}
let archQ = '';
const openDD = new Set();
document.addEventListener('click', (e) => { if (!e.target.closest('.topics-dd')) document.querySelectorAll('.topics-dd.open').forEach((d) => { d.classList.remove('open'); openDD.clear(); }); });
function viewArchive(root) {
  root.append(h('div', { class: 'page-h' }, h('div', {}, h('h2', {}, ROOT_NAME), h('p', { class: 'mut', style: { margin: '4px 0 0' } }, 'التصنيف ◂ الموضوع ◂ (الصور · الفيديو · المستندات). لكل موضوع ثلاثة مجلدات تُنشأ تلقائياً، ويُحفظ كل ملف في مجلد نوعه.')),
    btn('تصنيف جديد', { cls: 'primary', ic: 'plus', onClick: async () => {
      const n = await askName('تصنيف جديد', 'اسم التصنيف (مثل: فن، علوم)', 'اسم التصنيف');
      if (n && await createCategory(n)) render();
    } })));
  const rootCard = h('div', { class: 'root-card', title: S.settings.savePath ? 'انقر لفتح المجلد في مستكشف ويندوز' : 'انقر لفتح مجلد الحفظ (حدّد مساره من الإعدادات)', role: 'button', tabindex: 0, onClick: openRootFolder, onKeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openRootFolder(); } } },
    icon('folder', 22), h('b', {}, ROOT_NAME), h('span', { class: 'mut' }, `${S.tree.cats.length} تصنيف • ${S.items.length} ملف`),
    S.settings.savePath ? h('span', { class: 'mut path', dir: 'ltr', translate: 'no' }, S.settings.savePath) : null);
  root.append(rootCard);

  const q = norm(archQ);
  const search = h('input', { class: 'search', type: 'search', placeholder: 'ابحث بالاسم أو التصنيف أو الموضوع…', value: archQ, 'aria-label': 'بحث',
    onInput: () => { archQ = search.value; clearTimeout(viewArchive.t); viewArchive.t = setTimeout(() => { const pos = search.selectionStart; render(); const n = document.querySelector('.search'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch { /* */ } } }, 220); } });
  root.append(h('div', { class: 'filters' }, search));

  const catMatch = (c) => !q || norm(c.name).includes(q);
  const topicMatch = (t) => !q || norm(t.name).includes(q);
  const shown = S.tree.cats.map((c) => ({ c, tops: c.topics.filter((t) => topicMatch(t)), all: catMatch(c) }))
    .filter((x) => x.all || x.tops.length).map((x) => ({ ...x, tops: x.all && !x.tops.length ? x.c.topics : x.tops }));
  if (!S.tree.cats.length) root.append(empty('لا توجد تصنيفات بعد', 'اضغط «تصنيف جديد» لإنشاء أول تصنيف داخل الأرشيف العام، ثم أضف إليه المواضيع.'));
  const wrap = h('div', { class: 'folders cats4' });
  for (const { c: cat, tops } of shown) {
    const dd = h('div', { class: 'topics-dd' + ((openDD.has(cat.id) || (q && tops.length)) ? ' open' : '') });
    const panel = h('div', { class: 'dd-panel' }, tops.length ? tops.map((t) => h('div', { class: 'listrow', onClick: () => openTopic(cat, t) },
      h('span', { class: 'row', style: { flexWrap: 'nowrap', gap: '8px', minWidth: 0 } }, h('span', { title: 'تغيير اللون', onClick: (e) => { e.stopPropagation(); openColorModal(t, render); } }, folderIcon(t, TOPIC_ICON)), h('span', { class: 'tname' }, (t.fav ? '⭐ ' : '') + t.name)),
      h('span', { class: 'row', style: { flexWrap: 'nowrap', gap: '4px' } }, h('span', { class: 'mut', style: { fontSize: '12px' } }, itemsOf(cat.id, t.id).length), starBtn(t, render)))) : [h('p', { class: 'mut', style: { margin: '6px' } }, 'لا مواضيع بعد.')],
      h('div', { style: { padding: '6px' } }, btn('موضوع جديد', { ic: 'plus', cls: 'sm', onClick: async () => {
        const n = await askName(`موضوع جديد داخل «${cat.name}»`, 'اسم الموضوع (مثل: فن تشكيلي، الديكور)', 'اسم الموضوع');
        const t = n && await createTopic(cat, n);
        if (t) { openDD.add(cat.id); toast('أُنشئ الموضوع مع ثلاثة مجلدات: الصور، الفيديو، المستندات', 'ok', 3500); render(); }
      } })));
    const toggle = h('button', { class: 'dd-toggle', type: 'button', 'aria-expanded': dd.classList.contains('open'), onClick: (e) => {
      e.stopPropagation(); const was = dd.classList.contains('open');
      document.querySelectorAll('.topics-dd.open').forEach((d) => d.classList.remove('open')); openDD.clear();
      if (!was) { dd.classList.add('open'); openDD.add(cat.id); }
    } }, h('span', {}, `${cat.topics.length} موضوع`), icon('chevron', 14));
    dd.append(toggle, panel);
    wrap.append(h('div', { class: 'fcard cat-card', style: { cursor: 'default' } },
      h('div', { class: 'row', style: { justifyContent: 'space-between', flexWrap: 'nowrap', gap: '6px' } },
        h('div', { class: 'row', style: { flexWrap: 'nowrap', minWidth: 0, gap: '8px' } }, h('span', { title: 'تغيير اللون', style: { cursor: 'pointer', display: 'grid' }, onClick: () => openColorModal(cat, render) }, folderIcon(cat, CAT_ICON)), h('h3', { class: 'tname', title: cat.name }, cat.name)),
        h('div', { class: 'row', style: { flexWrap: 'nowrap', gap: '2px' } }, starBtn(cat, render), ibtn('trash', 'حذف التصنيف', async () => {
          const n = itemsOf(cat.id).length;
          if (!confirm(`حذف التصنيف «${cat.name}» وكل مواضيعه؟ ${n ? `ستبقى ملفاته (${n}) في الأرشيف كـ«غير مصنّف».` : ''}`)) return;
          await unfile(itemsOf(cat.id)); S.tree.cats = S.tree.cats.filter((c) => c.id !== cat.id); await save('tree'); render();
        }, 'danger'))),
      h('div', { class: 'fm' }, `${cat.topics.length} موضوع • ${itemsOf(cat.id).length} ملف`), dd));
  }
  const loose = S.items.filter((i) => !placeInfo(i.place));
  if (loose.length && !q) wrap.append(h('div', { class: 'fcard cat-card', onClick: () => { S.fPlace = 'none'; go('library'); } },
    h('div', { class: 'row', style: { flexWrap: 'nowrap', gap: '8px' } }, folderIcon({ color: '#94a3b8' }, CAT_ICON), h('h3', {}, 'غير مصنّف')), h('div', { class: 'fm' }, `${loose.length} ملف • ${countText(countsOf(loose))}`), h('div', { class: 'fm' }, 'اضغط لعرضها ونقلها إلى موضوع')));
  root.append(wrap);
  if (q) {
    if (!shown.length) root.append(h('p', { class: 'mut' }, 'لا نتائج'));
    const files = S.items.filter((i) => norm(i.name).includes(q));
    if (files.length) root.append(h('h3', { style: { margin: '18px 0 10px' } }, 'ملفات مطابقة'), h('div', { class: 'grid' + (cardMode() === 'reel' ? ' reels' : '') }, files.slice(0, 60).map((it) => card(it))));
  }
}
async function openRootFolder() {
  const path = S.settings.savePath;
  if (!path) { toast('حدّد مسار مجلد الحفظ الكامل من الإعدادات أولاً (يعمل عند تشغيل التطبيق على حاسوبك)', 'warn', 5000); return; }
  try {
    const r = await api('/api/open-folder', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path, sub: ROOT_NAME }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'تعذّر فتح المجلد');
  } catch (e) { toast(e.message || 'تعذّر فتح المجلد', 'bad', 5000); }
}

/* ---------------- إعدادات العرض التلقائي (النجمة ⭐) ---------------- */
function openHeroSettings() {
  const cfg = JSON.parse(JSON.stringify(S.settings.hero));
  let tab = 'image';
  const tabs = h('div', { class: 'fm-tabs' }), area = h('div');
  const draw = () => {
    tabs.replaceChildren(...[['image', 'الصور المختارة'], ['video', 'الفيديوهات المختارة'], ['folders', 'المجلدات المختارة']].map(([k, l]) => h('button', { class: tab === k ? 'on' : '', onClick: () => { tab = k; draw(); } }, `${l} (${k === 'folders' ? starredFolders().length : S.items.filter((i) => i.fav && i.type === k).length})`)));
    area.replaceChildren();
    if (tab === 'folders') area.append(h('p', { class: 'mut' }, 'ضع ⭐ على تصنيف أو موضوع في «الأرشيف العام» ليُعرض كل ما فيه من صور وفيديو في اللوحة. تتبدّل الصور بالسرعة أدناه وتُعرض الفيديوهات حتى نهايتها.'), (() => { const val = h('b', {}, cfg.folders.speed + ' ث'); const r = h('input', { type: 'range', min: 1, max: 30, step: 1, value: cfg.folders.speed, onInput: () => { cfg.folders.speed = +r.value; val.textContent = r.value + ' ث'; } }); return h('div', { class: 'field' }, h('span', {}, 'سرعة تبديل الصور: ', val), r); })());
    else if (tab === 'image') {
      const val = h('b', {}, cfg.image.speed + ' ث');
      const r = h('input', { type: 'range', min: 1, max: 30, step: 1, value: cfg.image.speed, onInput: () => { cfg.image.speed = +r.value; val.textContent = r.value + ' ث'; } });
      area.append(h('div', { class: 'field' }, h('span', {}, 'سرعة تبديل الصور: ', val), r));
    } else area.append(h('p', { class: 'mut' }, 'تُعرض الفيديوهات بالتتابع، وينتقل العرض للتالي عند انتهاء كل فيديو.'));
    area.append(h('div', { class: 'field' }, h('span', {}, 'جدولة العرض في اللوحة الرئيسية'), scheduleEditor(cfg[tab].schedule)));
  };
  draw();
  const m = modal('إعدادات العرض التلقائي', h('div', {}, h('div', { class: 'note' }, 'ضع علامة ⭐ على أي صورة أو فيديو ليظهر في لوحة العرض. يُستدعى من مكانه الأصلي في الأرشيف دون نسخه إلى أي مجلد.'), tabs, area,
    btn('حفظ', { cls: 'primary', onClick: async () => { S.settings.hero = cfg; await save('settings'); m.close(); Hero.refresh(true); toast('تم الحفظ', 'ok', 1800); } })));
}

/** التصنيفات والمواضيع المعلَّمة بنجمة */
function starredFolders() {
  const o = [];
  for (const c of S.tree.cats) { if (c.fav) o.push({ c: c.id }); for (const t of c.topics) if (t.fav && !c.fav) o.push({ c: c.id, t: t.id }); }
  return o;
}
function starredFolderItems() {
  const F = starredFolders();
  return S.items.filter((i) => i.type !== 'doc' && i.place && F.some((f) => f.c === i.place.c && (!f.t || f.t === i.place.t)))
    .sort((a, b) => (a.place.c + a.place.t).localeCompare(b.place.c + b.place.t) || a.added - b.added);
}
