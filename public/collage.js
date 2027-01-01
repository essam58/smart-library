'use strict';
/* =====================================================================
   أداة الكولاج: تجمع عدّة صور من المكتبة في تصميم واحد (شبكات وتخطيطات جاهزة)
   تُنفَّذ كلها محلياً داخل المتصفح.
   ===================================================================== */
const mkGrid = (c, r) => { const o = []; for (let j = 0; j < r; j++) for (let i = 0; i < c; i++) o.push([i / c, j / r, 1 / c, 1 / r]); return o; };
const COLLAGE_LAYOUTS = {
  h2: mkGrid(2, 1), v2: mkGrid(1, 2), g4: mkGrid(2, 2), h3: mkGrid(3, 1), v3: mkGrid(1, 3), g6: mkGrid(3, 2), g9: mkGrid(3, 3),
  l12: [[0, 0, .6, 1], [.6, 0, .4, .5], [.6, .5, .4, .5]],
  t12: [[0, 0, 1, .6], [0, .6, .5, .4], [.5, .6, .5, .4]],
  t13: [[0, 0, 1, .55], [0, .55, 1 / 3, .45], [1 / 3, .55, 1 / 3, .45], [2 / 3, .55, 1 / 3, .45]],
  c5: [[0, 0, .5, .5], [.5, 0, .5, .5], [0, .5, 1 / 3, .5], [1 / 3, .5, 1 / 3, .5], [2 / 3, .5, 1 / 3, .5]],
};
const COLLAGE_RATIOS = [['1:1', 1], ['4:5', 0.8], ['3:4', 0.75], ['9:16', 9 / 16], ['16:9', 16 / 9]];

function rrect(ctx, x, y, w, hh, r) {
  r = Math.min(r, w / 2, hh / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + hh, r); ctx.arcTo(x + w, y + hh, x, y + hh, r); ctx.arcTo(x, y + hh, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function openCollage(first) {
  const imgs = S.items.filter((i) => i.type === 'image');
  if (imgs.length < 2) { toast('أضف صورتين على الأقل إلى المكتبة لإنشاء كولاج', 'info', 3500); return; }
  const st = { layout: 'g4', ratio: 1, gap: 8, radius: 10, bg: '#ffffff', cells: [], sel: 0 };
  const cache = new Map(); // id -> {img,url}
  const load = async (it) => {
    if (cache.has(it.id)) return cache.get(it.id).img;
    const url = URL.createObjectURL(it.blob), img = new Image(); img.src = url; await img.decode(); cache.set(it.id, { img, url }); return img;
  };
  const rects = () => COLLAGE_LAYOUTS[st.layout];
  const fit = () => { const n = rects().length; while (st.cells.length < n) st.cells.push(null); st.cells.length = n; if (st.sel >= n) st.sel = 0; };
  const mkCell = (it) => ({ id: it.id, zoom: 1, ox: 0, oy: 0 });
  const autoFill = () => { const n = rects().length, used = new Set(st.cells.filter(Boolean).map((c) => c.id)); for (let i = 0; i < n; i++) { if (st.cells[i]) continue; const nx = imgs.find((x) => !used.has(x.id)) || imgs[i % imgs.length]; used.add(nx.id); st.cells[i] = mkCell(nx); } };
  const geom = (W, H) => { const g = st.gap * Math.min(W, H) / 400; return rects().map(([x, y, w, hh]) => { const ax = g / 2, aw = W - g, ay = g / 2, ah = H - g; return { x: ax + x * aw + g / 2, y: ay + y * ah + g / 2, w: w * aw - g, h: hh * ah - g }; }); };
  const imgOf = (c) => (c && cache.get(c.id) ? cache.get(c.id).img : null);

  function draw(ctx, W, H, ui) {
    ctx.save(); ctx.clearRect(0, 0, W, H); ctx.fillStyle = st.bg; ctx.fillRect(0, 0, W, H);
    const gs = geom(W, H), rad = st.radius * Math.min(W, H) / 400;
    gs.forEach((r, i) => {
      const c = st.cells[i], img = imgOf(c);
      ctx.save(); rrect(ctx, r.x, r.y, r.w, r.h, rad); ctx.clip();
      if (img) {
        const k = Math.max(r.w / img.naturalWidth, r.h / img.naturalHeight) * c.zoom, dw = img.naturalWidth * k, dh = img.naturalHeight * k;
        const mx = Math.max(0, (dw - r.w) / 2), my = Math.max(0, (dh - r.h) / 2);
        ctx.drawImage(img, r.x + r.w / 2 - dw / 2 + clamp(c.ox, -1, 1) * mx, r.y + r.h / 2 - dh / 2 + clamp(c.oy, -1, 1) * my, dw, dh);
      } else if (ui) { ctx.fillStyle = 'rgba(128,128,150,.25)'; ctx.fillRect(r.x, r.y, r.w, r.h); ctx.fillStyle = '#888'; ctx.font = `${Math.min(r.w, r.h) * 0.3}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('+', r.x + r.w / 2, r.y + r.h / 2); }
      ctx.restore();
      if (ui && i === st.sel) { ctx.save(); ctx.lineWidth = 3; ctx.strokeStyle = '#7c6cff'; rrect(ctx, r.x + 1.5, r.y + 1.5, r.w - 3, r.h - 3, rad); ctx.stroke(); ctx.restore(); }
    });
    ctx.restore();
  }

  const canvas = h('canvas', { class: 'st-canvas', style: { background: '#fff' } }), ctx = canvas.getContext('2d');
  const stage = h('div', { class: 'st-stage' }, h('div', { class: 'st-canvas-wrap' }, canvas));
  const panel = h('div', { class: 'st-panel' });
  let dirty = true, open = true;
  function size() {
    const sw = stage.clientWidth - 24, sh = stage.clientHeight - 24; if (sw < 50 || sh < 50) return;
    let w = Math.min(sw, sh * st.ratio), hh = w / st.ratio; const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.style.width = w + 'px'; canvas.style.height = hh + 'px'; canvas.width = Math.round(w * dpr); canvas.height = Math.round(hh * dpr); dirty = true;
  }
  const loop = () => { if (!open) return; if (dirty) { dirty = false; draw(ctx, canvas.width, canvas.height, true); } requestAnimationFrame(loop); };

  /* سحب لتحريك الصورة داخل الخلية وضغط لاختيار الخلية */
  let drag = null;
  const cellAt = (nx, ny) => { const W = canvas.width, H = canvas.height; return geom(W, H).findIndex((r) => nx * W >= r.x && nx * W <= r.x + r.w && ny * H >= r.y && ny * H <= r.y + r.h); };
  const npos = (e) => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; };
  canvas.addEventListener('pointerdown', (e) => {
    const p = npos(e), i = cellAt(p.x, p.y); if (i < 0) return; canvas.setPointerCapture(e.pointerId);
    if (i !== st.sel) { st.sel = i; renderPanel(); }
    const c = st.cells[i]; drag = c ? { i, x: p.x, y: p.y, ox: c.ox, oy: c.oy, moved: false } : { i, empty: true }; dirty = true;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || drag.empty) return; const p = npos(e), c = st.cells[drag.i], r = geom(canvas.width, canvas.height)[drag.i], img = imgOf(c); if (!img) return;
    const k = Math.max(r.w / img.naturalWidth, r.h / img.naturalHeight) * c.zoom, mx = Math.max(1, (img.naturalWidth * k - r.w) / 2), my = Math.max(1, (img.naturalHeight * k - r.h) / 2);
    c.ox = clamp(drag.ox - (p.x - drag.x) * canvas.width / mx, -1, 1); c.oy = clamp(drag.oy - (p.y - drag.y) * canvas.height / my, -1, 1); drag.moved = true; dirty = true;
  });
  const up = () => { if (drag && drag.empty) pickInto(drag.i); drag = null; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', () => { drag = null; });

  async function setCell(i, it) { await load(it); st.cells[i] = mkCell(it); dirty = true; renderPanel(); }
  function pickInto(i) {
    const cur = st.cells[i], others = st.cells.filter((x, j) => x && j !== i).map((x) => x.id);
    mediaPicker({ title: 'اختر صورة للخلية ' + (i + 1), items: imgs, selected: cur ? [cur.id] : [], used: others,
      onDone: async ([it]) => { try { await setCell(i, it); } catch { toast('تعذّر تحميل الصورة', 'bad'); } } });
  }
  function pickMany() {
    const n = st.cells.length;
    mediaPicker({ title: 'اختر الصور للكولاج', items: imgs, multi: true, max: n, selected: st.cells.filter(Boolean).map((x) => x.id),
      hint: `اختر حتى ${n} صور — تُوضع بالترتيب في الخلايا (الرقم = رقم الخلية).`,
      onDone: async (list) => { try { for (const it of list) await load(it); st.cells = st.cells.map((_, j) => (list[j] ? mkCell(list[j]) : null)); dirty = true; renderPanel(); } catch { toast('تعذّر تحميل الصور', 'bad'); } } });
  }
  const slider = (label, obj, key, min, max, fmt, after) => {
    const val = h('span', { class: 'val' }, fmt(obj[key]));
    const inp = h('input', { type: 'range', min, max, step: max - min <= 5 ? 0.01 : 1, value: obj[key], onInput: () => { obj[key] = +inp.value; val.textContent = fmt(obj[key]); dirty = true; if (after) after(); } });
    return h('label', { class: 'slider' }, h('span', {}, label), val, inp);
  };
  async function relayout(k) { st.layout = k; fit(); autoFill(); await Promise.all(st.cells.map((c) => c && load(imgs.find((x) => x.id === c.id)))); dirty = true; renderPanel(); }
  function renderPanel() {
    const w = h('div', { class: 'p-sec' });
    w.append(h('h4', {}, 'التخطيط'), h('div', { class: 'lay-grid' }, Object.keys(COLLAGE_LAYOUTS).map((k) => h('button', { class: 'lay' + (st.layout === k ? ' on' : ''), title: k, onClick: () => relayout(k) },
      h('div', { class: 'lay-in' }, COLLAGE_LAYOUTS[k].map(([x, y, ww, hh]) => h('i', { style: { left: x * 100 + '%', top: y * 100 + '%', width: ww * 100 + '%', height: hh * 100 + '%' } })))))));
    w.append(h('h4', {}, 'المقاس'), h('div', { class: 'chips' }, COLLAGE_RATIOS.map(([l, v]) => h('button', { class: 'chip' + (st.ratio === v ? ' on' : ''), onClick: () => { st.ratio = v; size(); renderPanel(); } }, l))));
    w.append(slider('المسافة بين الصور', st, 'gap', 0, 40, (v) => v), slider('استدارة الزوايا', st, 'radius', 0, 60, (v) => v));
    const bg = h('input', { type: 'color', value: st.bg, onInput: () => { st.bg = bg.value; dirty = true; } });
    w.append(h('div', { class: 'row', style: { margin: '8px 0' } }, h('label', { class: 'tf' }, 'لون الخلفية', bg), ...['#ffffff', '#000000', '#f5f0e6', '#1e1b4b', '#fde68a'].map((c) => h('button', { class: 'cp-sw', style: { background: c, width: '24px', height: '24px' }, onClick: () => { st.bg = c; bg.value = c; dirty = true; } }))));
    const c = st.cells[st.sel];
    w.append(btn('اختيار الصور للكولاج (متعدد)', { cls: 'primary sm', ic: 'image', onClick: pickMany }));
    w.append(h('h4', {}, `الخلية المحددة (${st.sel + 1})`), h('div', { class: 'note' }, 'اضغط على خلية لتحديدها، واسحب الصورة داخلها لتحريكها.'));
    if (c) w.append(slider('تكبير', c, 'zoom', 1, 4, (v) => Math.round(v * 100) + '%'));
    w.append(h('div', { class: 'row' }, btn(c ? 'تغيير الصورة' : 'اختيار صورة', { cls: 'sm', onClick: () => pickInto(st.sel) }), c ? btn('إفراغ', { cls: 'sm', onClick: () => { st.cells[st.sel] = null; dirty = true; renderPanel(); } }) : null,
      btn('ترتيب عشوائي', { cls: 'sm', onClick: async () => { const pool = [...imgs].sort(() => Math.random() - 0.5); for (let i = 0; i < st.cells.length; i++) { const it = pool[i % pool.length]; await load(it); st.cells[i] = mkCell(it); } dirty = true; renderPanel(); } })));
    panel.replaceChildren(w);
  }
  async function render1(W) { const H = Math.round(W / st.ratio), c = document.createElement('canvas'); c.width = W; c.height = H; draw(c.getContext('2d'), W, H, false); return c; }
  const out = h('div', { class: 'st-save' }, h('span', { class: 'mut', style: { fontSize: '12.5px' } }, ''), h('div', { class: 'row' },
    btn('حفظ في المكتبة', { cls: 'primary', ic: 'check', onClick: async () => {
      try { const c = await render1(1800), blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92)); await ingest(blob, 'كولاج ' + new Date().toLocaleDateString('en-GB').replace(/\//g, '-') + '.jpg', '', '', null); toast('تم حفظ الكولاج في المكتبة', 'ok'); if (typeof render === 'function') render(); } catch (e) { toast(e.message || 'تعذّر الحفظ', 'bad', 5000); }
    } }),
    btn('تنزيل', { ic: 'download', onClick: async () => { try { const c = await render1(1800), blob = await new Promise((r) => c.toBlob(r, 'image/png')); downloadBlob(blob, 'collage.png'); } catch (e) { toast(e.message || 'تعذّر التنزيل', 'bad'); } } })));
  const body = h('div', { class: 'studio' }, stage, h('div', { class: 'st-side' }, panel, out));
  const m = modal('كولاج الصور', body, { full: true, noBackClose: true, onClose: () => { open = false; window.removeEventListener('resize', size); cache.forEach((v) => URL.revokeObjectURL(v.url)); } });
  window.addEventListener('resize', size);
  fit(); if (first && first.type === 'image') st.cells[0] = mkCell(first); autoFill();
  Promise.all(st.cells.map((c) => c && load(imgs.find((x) => x.id === c.id)))).then(() => { renderPanel(); requestAnimationFrame(() => { size(); loop(); }); });
}
