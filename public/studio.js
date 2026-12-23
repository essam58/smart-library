'use strict';
/* =====================================================================
   الاستوديو (تحرير الصور والفيديو) ومركز المشاركة
   يعتمد على الأدوات المعرّفة في app.js
   ===================================================================== */

const DEF_F = { brightness: 100, contrast: 100, saturate: 100, grayscale: 0, sepia: 0, blur: 0, hue: 0 };
const SLIDERS = [['brightness', 'السطوع', 40, 200], ['contrast', 'التباين', 40, 200], ['saturate', 'التشبّع', 0, 300], ['grayscale', 'تدرّج رمادي', 0, 100], ['sepia', 'سيبيا', 0, 100], ['hue', 'تدوير اللون', 0, 360], ['blur', 'ضبابية', 0, 10]];
const FILTER_PRESETS = [
  { name: 'أصلي', f: {} }, { name: 'أبيض وأسود', f: { grayscale: 100, contrast: 110 } }, { name: 'قديم', f: { sepia: 80, contrast: 110, brightness: 95 } },
  { name: 'دافئ', f: { sepia: 30, saturate: 130, brightness: 105 } }, { name: 'بارد', f: { hue: 200, saturate: 110, brightness: 102 } }, { name: 'زاهي', f: { saturate: 160, contrast: 112 } },
  { name: 'درامي', f: { contrast: 145, brightness: 90, saturate: 110 } }, { name: 'ناعم', f: { blur: 1, brightness: 108, contrast: 92 } }, { name: 'ليلي', f: { brightness: 80, contrast: 120, hue: 210, saturate: 90 } },
];
const FONTS = [['Tahoma', 'تاهوما'], ['Segoe UI', 'Segoe UI'], ['Arial', 'Arial'], ['Georgia', 'Georgia'], ['Courier New', 'Courier'], ['Impact', 'Impact'], ['Noto Naskh Arabic', 'نسخ']];
const PLATFORM_PRESETS = [
  { id: 'orig', name: 'الأصلي', w: 0, h: 0 },
  { id: 'ig-sq', name: 'Instagram — مربع', w: 1080, h: 1080 },
  { id: 'ig-po', name: 'Instagram — عمودي', w: 1080, h: 1350 },
  { id: 'story', name: 'قصص / Reels / TikTok / Snapchat', w: 1080, h: 1920 },
  { id: 'x', name: 'X (تويتر)', w: 1600, h: 900 },
  { id: 'fb', name: 'Facebook', w: 1200, h: 630 },
  { id: 'yt', name: 'YouTube', w: 1280, h: 720 },
  { id: 'li', name: 'LinkedIn', w: 1200, h: 627 },
  { id: 'pin', name: 'Pinterest', w: 1000, h: 1500 },
];
const HAS_FILTER = typeof CanvasRenderingContext2D !== 'undefined' && 'filter' in CanvasRenderingContext2D.prototype;

function tmpCanvas(w, hh) {
  const c = tmpCanvas.c || (tmpCanvas.c = document.createElement('canvas'));
  if (c.width !== w || c.height !== hh) { c.width = w; c.height = hh; } else c.getContext('2d').clearRect(0, 0, w, hh);
  return c;
}
/** طمس أو تمويه بكسلي لمنطقة (إحداثيات مُطبَّعة) */
function applyRegion(ctx, W, H, r) {
  const x = Math.round(r.x * W), y = Math.round(r.y * H), w = Math.max(2, Math.round(r.w * W)), hh = Math.max(2, Math.round(r.h * H));
  const m = Math.min(W, H);
  if (r.mode === 'pixel' || !HAS_FILTER) {
    const bs = Math.max(4, Math.round((r.p / 100) * m * (r.mode === 'pixel' ? 0.06 : 0.04)));
    const sw = Math.max(1, Math.ceil(w / bs)), sh = Math.max(1, Math.ceil(hh / bs));
    const t = tmpCanvas(sw, sh);
    t.getContext('2d').drawImage(ctx.canvas, x, y, w, hh, 0, 0, sw, sh);
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, hh); ctx.clip();
    ctx.imageSmoothingEnabled = r.mode !== 'pixel';
    ctx.drawImage(t, 0, 0, sw, sh, x, y, sw * bs, sh * bs);
    ctx.restore();
    return;
  }
  const rad = Math.max(2, (r.p / 100) * m * 0.05), pad = Math.ceil(rad * 2);
  const px = Math.max(0, x - pad), py = Math.max(0, y - pad), pw = Math.min(W, x + w + pad) - px, ph = Math.min(H, y + hh + pad) - py;
  if (pw < 1 || ph < 1) return;
  const t = tmpCanvas(pw, ph);
  t.getContext('2d').drawImage(ctx.canvas, px, py, pw, ph, 0, 0, pw, ph);
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, hh); ctx.clip();
  ctx.filter = `blur(${rad}px)`; ctx.drawImage(t, px, py); ctx.restore();
}


/** مسارات الأشكال داخل مربع بطول S مركزه (0,0) */
const STICKER_PATHS = {
  rect: (c, S) => c.rect(-S / 2, -S / 2, S, S),
  circle: (c, S) => c.arc(0, 0, S / 2, 0, Math.PI * 2),
  triangle: (c, S) => { c.moveTo(0, -S / 2); c.lineTo(S / 2, S / 2); c.lineTo(-S / 2, S / 2); c.closePath(); },
  star: (c, S) => { for (let i = 0; i < 10; i++) { const r = i % 2 ? S * 0.22 : S / 2, a = -Math.PI / 2 + i * Math.PI / 5; c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); },
  heart: (c, S) => { c.moveTo(0, S * 0.4); c.bezierCurveTo(-S * 0.62, -S * 0.02, -S * 0.4, -S * 0.5, 0, -S * 0.2); c.bezierCurveTo(S * 0.4, -S * 0.5, S * 0.62, -S * 0.02, 0, S * 0.4); c.closePath(); },
  arrow: (c, S) => { [[-.5, -.12], [.1, -.12], [.1, -.3], [.5, 0], [.1, .3], [.1, .12], [-.5, .12]].forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x * S, y * S)); c.closePath(); },
  line: (c, S) => c.rect(-S / 2, -S * 0.03, S, S * 0.06),
};
/** جلسة تحرير: تحمل المصدر وحالة التعديل وتعرف كيف ترسم */
const WORK_CAP = 2800, HIST_MAX = 5;
function mkCanvas(w, hh, read) { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, hh); if (read) c.getContext('2d', { willReadFrequently: true }); return c; }
function cloneCanvas(src) { const c = mkCanvas(src.width, src.height, true); c.getContext('2d').drawImage(src, 0, 0); return c; }
let CHECKER = null;
function checkerPattern(ctx) {
  if (!CHECKER) { const c = mkCanvas(20, 20); const x = c.getContext('2d'); x.fillStyle = '#d9dbe3'; x.fillRect(0, 0, 20, 20); x.fillStyle = '#aeb2c0'; x.fillRect(0, 0, 10, 10); x.fillRect(10, 10, 10, 10); CHECKER = c; }
  return ctx.createPattern(CHECKER, 'repeat');
}
class Session {
  constructor(item) {
    this.item = item; this.kind = item.type; this.url = URL.createObjectURL(item.blob);
    this.rot = 0; this.fx = false; this.fy = false; this.angle = 0; this.f = { ...DEF_F };
    this.texts = []; this.regions = []; this.strokes = []; this.stickers = []; this.draft = null; this.sel = -1; this.ssel = -1; this.dirty = true;
    this.fxo = { warm: 0, vig: 0, sharp: 0 }; this.frame = { w: 0, color: '#ffffff' };
    this.bg = { mode: 'black', color: '#ffffff' }; this.bgImg = null; this.bgUrl = null;
    this.work = null; this.orig = null; this.alpha = false; this.hist = []; this.crop = null; this.cursor = null;
    this.trim = null; this.audio = null; this.prev = null;
  }
  async load() {
    if (this.kind === 'image') {
      const i = new Image(); i.src = this.url; await i.decode();
      this.src = i; this.iw = i.naturalWidth; this.ih = i.naturalHeight;
    } else {
      const v = document.createElement('video'); v.playsInline = true; v.preload = 'auto'; v.src = this.url;
      await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = () => rej(new Error('تعذّر فتح الفيديو')); });
      this.src = v; this.iw = v.videoWidth; this.ih = v.videoHeight;
    }
  }
  get ow() { return this.rot % 2 ? this.ih : this.iw; }
  get oh() { return this.rot % 2 ? this.iw : this.ih; }
  filterStr() {
    const f = this.f;
    return `brightness(${f.brightness}%) contrast(${f.contrast}%) saturate(${f.saturate}%) grayscale(${f.grayscale}%) sepia(${f.sepia}%) hue-rotate(${f.hue}deg) blur(${f.blur}px)`;
  }
  /* ---------- طبقة العمل (للصور): تُنشأ عند أول استخدام لأدوات الخلفية والقص ---------- */
  ensureWork() {
    if (this.work || this.kind !== 'image') return;
    const k = Math.min(1, WORK_CAP / Math.max(this.iw, this.ih)), w = Math.round(this.iw * k), hh = Math.round(this.ih * k);
    this.orig = mkCanvas(w, hh, true); this.orig.getContext('2d').drawImage(this.src, 0, 0, w, hh);
    this.work = cloneCanvas(this.orig); this.src = this.work; this.iw = w; this.ih = hh;
  }
  snap(kind) {
    if (!this.work) return;
    this.hist.push({ kind, work: cloneCanvas(this.work), orig: this.orig, alpha: this.alpha, bgMode: this.bg.mode,
      tf: { rot: this.rot, fx: this.fx, fy: this.fy, angle: this.angle },
      ann: kind === 'crop' ? JSON.stringify({ texts: this.texts, regions: this.regions, strokes: this.strokes, stickers: this.stickers }) : null });
    if (this.hist.length > HIST_MAX) this.hist.shift();
  }
  undo() {
    const s = this.hist.pop(); if (!s) return false;
    this.work = s.work; this.src = s.work; this.orig = s.orig; this.iw = s.work.width; this.ih = s.work.height; this.alpha = s.alpha; this.bg.mode = s.bgMode;
    if (s.kind === 'crop') { Object.assign(this, s.tf); Object.assign(this, JSON.parse(s.ann)); this.crop = null; }
    this.dirty = true; return true;
  }
  resetCutout() {
    if (!this.work) return; this.snap('px');
    const x = this.work.getContext('2d'); x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, this.work.width, this.work.height); x.drawImage(this.orig, 0, 0);
    this.alpha = false; if (this.bg.mode === 'transparent') this.bg.mode = 'black'; this.dirty = true;
  }
  /** إزالة تلقائية. تُرجع {ok,msg} */
  autoRemove(o) {
    this.ensureWork();
    const x = this.work.getContext('2d'), id = x.getImageData(0, 0, this.work.width, this.work.height);
    const r = FX.autoMask(id, o.tol); if (!r.ok) return r;
    this.snap('px'); FX.applyMask(id, r.mask, { shrink: o.shrink, feather: o.feather, clean: true });
    x.putImageData(id, 0, 0); this.afterCut(); return r;
  }
  /** إزالة الخلفية بتحديد الشيء بمربع (p0,p1 بكسلات الطبقة) */
  rectRemove(p0, p1, o) {
    this.ensureWork();
    const W = this.work.width, H = this.work.height;
    const x0 = clamp(Math.min(p0.x, p1.x), 0, W), x1 = clamp(Math.max(p0.x, p1.x), 0, W), y0 = clamp(Math.min(p0.y, p1.y), 0, H), y1 = clamp(Math.max(p0.y, p1.y), 0, H);
    const x = this.work.getContext('2d'), id = x.getImageData(0, 0, W, H);
    const r = FX.rectMask(id, { x: x0 / W, y: y0 / H, w: (x1 - x0) / W, h: (y1 - y0) / H }); if (!r.ok) return r;
    this.snap('px'); FX.applyMask(id, r.mask, { shrink: o.shrink, feather: o.feather });
    x.putImageData(id, 0, 0); this.afterCut(); return r;
  }
  wand(px, py, o) {
    this.ensureWork();
    const x = this.work.getContext('2d'), id = x.getImageData(0, 0, this.work.width, this.work.height);
    const r = FX.wandMask(id, px, py, o.tol, o.global); if (!r.ok) return r;
    this.snap('px'); FX.applyMask(id, r.mask, { shrink: 0, feather: o.feather });
    x.putImageData(id, 0, 0); this.afterCut(); return r;
  }
  afterCut() { this.alpha = true; if (this.bg.mode === 'black') this.bg.mode = 'transparent'; this.dirty = true; }
  /** ختم فرشاة (إحداثيات بكسل الطبقة) */
  brush(px, py, r, mode, soft) {
    const x = this.work.getContext('2d'), hard = clamp(1 - soft, 0.05, 1);
    const grad = (c, cx, cy) => { const g = c.createRadialGradient(cx, cy, r * hard, cx, cy, r); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); return g; };
    if (mode === 'erase') {
      x.save(); x.globalCompositeOperation = 'destination-out'; x.fillStyle = grad(x, px, py); x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); x.restore(); this.afterCut();
    } else {
      const s = Math.ceil(r * 2) + 2, t = mkCanvas(s, s), tx = t.getContext('2d'), ox = Math.round(px - s / 2), oy = Math.round(py - s / 2);
      tx.drawImage(this.orig, ox, oy, s, s, 0, 0, s, s);
      tx.globalCompositeOperation = 'destination-in'; tx.fillStyle = grad(tx, px - ox, py - oy); tx.fillRect(0, 0, s, s);
      x.drawImage(t, ox, oy); this.alpha = this.alpha || false;
    }
    this.afterCutSoft();
  }
  afterCutSoft() { this.dirty = true; }
  /* ---------- الهندسة: الإحداثيات بين اللوحة وبكسلات المصدر ---------- */
  angleK() {
    if (!this.angle) return 1;
    const a = Math.abs(this.angle) * Math.PI / 180, r = Math.max(this.ow / this.oh, this.oh / this.ow);
    return Math.cos(a) + Math.sin(a) * r;
  }
  scaleFor(W, H, fit) { const sw = this.ow, sh = this.oh; return (fit === 'cover' ? Math.max(W / sw, H / sh) : Math.min(W / sw, H / sh)) * this.angleK(); }
  /** من إحداثيات اللوحة المُطبَّعة إلى بكسلات المصدر/الطبقة */
  toSrc(nx, ny, W, H) {
    const sc = this.scaleFor(W, H, 'cover'), th = this.rot * Math.PI / 2 + this.angle * Math.PI / 180;
    let x = (nx * W - W / 2) / sc, y = (ny * H - H / 2) / sc;
    x *= this.fx ? -1 : 1; y *= this.fy ? -1 : 1;
    const c = Math.cos(th), s = Math.sin(th);
    return { x: x * c + y * s + this.iw / 2, y: -x * s + y * c + this.ih / 2 };
  }
  /** يثبّت التدوير والقلب والتقويم داخل الطبقة ثم يقصّ (r مُطبَّع على اللوحة) */
  applyCrop(r) {
    this.ensureWork(); this.snap('crop');
    const ow = this.ow, oh = this.oh, k = this.angleK(), iw = this.iw, ih = this.ih;
    const rx = Math.round(r.x * ow), ry = Math.round(r.y * oh), rw = Math.max(8, Math.round(r.w * ow)), rh = Math.max(8, Math.round(r.h * oh));
    const bake = (src) => {
      const c = mkCanvas(ow, oh), x = c.getContext('2d');
      x.translate(ow / 2, oh / 2); x.scale(k, k); x.scale(this.fx ? -1 : 1, this.fy ? -1 : 1); x.rotate(this.rot * Math.PI / 2 + this.angle * Math.PI / 180);
      x.drawImage(src, -iw / 2, -ih / 2);
      const o = mkCanvas(rw, rh, true); o.getContext('2d').drawImage(c, rx, ry, rw, rh, 0, 0, rw, rh); return o;
    };
    this.work = bake(this.work); this.orig = bake(this.orig); this.src = this.work; this.iw = rw; this.ih = rh;
    this.rot = 0; this.fx = this.fy = false; this.angle = 0;
    const mx = (v) => (v - r.x) / r.w, my = (v) => (v - r.y) / r.h;
    this.texts.forEach((t) => { t.x = mx(t.x); t.y = my(t.y); t.size /= r.h; });
    this.stickers.forEach((t) => { t.x = mx(t.x); t.y = my(t.y); t.size /= r.h; });
    this.strokes.forEach((s) => { s.size /= r.h; s.pts = s.pts.map(([x, y]) => [mx(x), my(y)]); });
    this.regions.forEach((g) => { g.x = mx(g.x); g.y = my(g.y); g.w /= r.w; g.h /= r.h; });
    this.crop = null; this.dirty = true;
  }
  async setBgImage(blob) {
    if (this.bgUrl) URL.revokeObjectURL(this.bgUrl);
    this.bgUrl = URL.createObjectURL(blob); const i = new Image(); i.src = this.bgUrl; await i.decode();
    this.bgImg = i; this.bg.mode = 'image'; this.dirty = true;
  }
  /* ---------- الرسم ---------- */
  draw(ctx, W, H, fit = 'cover', ui = false) {
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    const tp = this.bg.mode === 'transparent' && this.kind === 'image';
    ctx.clearRect(0, 0, W, H);
    if (tp) { if (ui) { ctx.fillStyle = checkerPattern(ctx); ctx.fillRect(0, 0, W, H); } }
    else if (this.bg.mode === 'color') { ctx.fillStyle = this.bg.color; ctx.fillRect(0, 0, W, H); }
    else {
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
      if (this.bg.mode === 'image' && this.bgImg) {
        const k = Math.max(W / this.bgImg.naturalWidth, H / this.bgImg.naturalHeight), bw = this.bgImg.naturalWidth * k, bh = this.bgImg.naturalHeight * k;
        ctx.drawImage(this.bgImg, (W - bw) / 2, (H - bh) / 2, bw, bh);
      }
    }
    const sw = this.ow, sh = this.oh, sc = this.scaleFor(W, H, fit);
    ctx.translate(W / 2, H / 2); ctx.scale(sc, sc);
    ctx.scale(this.fx ? -1 : 1, this.fy ? -1 : 1);
    ctx.rotate(this.rot * Math.PI / 2 + this.angle * Math.PI / 180);
    if (this.bg.mode === 'blur' && this.orig && this.alpha && HAS_FILTER) {
      ctx.save(); ctx.filter = `${this.filterStr()} blur(${Math.max(W, H) * 0.02 / sc}px)`;
      ctx.scale(1.12, 1.12); try { ctx.drawImage(this.orig, -this.iw / 2, -this.ih / 2, this.iw, this.ih); } catch { /* */ } ctx.restore();
    }
    if (HAS_FILTER) ctx.filter = this.filterStr();
    try { ctx.drawImage(this.src, -this.iw / 2, -this.ih / 2, this.iw, this.ih); } catch { /* الإطار غير جاهز بعد */ }
    ctx.restore();
    ctx.filter = HAS_FILTER ? 'none' : ctx.filter;
    const fo = this.fxo;
    if (fo.warm) { ctx.save(); ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = fo.warm > 0 ? `rgba(255,150,40,${fo.warm / 100 * 0.3})` : `rgba(50,140,255,${-fo.warm / 100 * 0.3})`; ctx.fillRect(0, 0, W, H); ctx.restore(); }
    if (fo.vig) {
      ctx.save(); ctx.globalCompositeOperation = 'source-atop';
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.hypot(W, H) * 0.55);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${fo.vig / 100 * 0.85})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
    }
    if (fo.sharp && this.kind === 'image') FX.sharpen(ctx, W, H, fo.sharp);
    for (const r of this.regions) applyRegion(ctx, W, H, r);
    this.drawStrokes(ctx, W, H);
    this.drawStickers(ctx, W, H, ui);
    this.drawTexts(ctx, W, H, ui);
    if (this.frame.w > 0) { const t = this.frame.w / 100 * Math.min(W, H); ctx.save(); ctx.fillStyle = this.frame.color; ctx.fillRect(0, 0, W, t); ctx.fillRect(0, H - t, W, t); ctx.fillRect(0, 0, t, H); ctx.fillRect(W - t, 0, t, H); ctx.restore(); }
    if (ui) {
      ctx.save(); ctx.setLineDash([6, 4]); ctx.lineWidth = 1.5; ctx.strokeStyle = '#22d3ee';
      for (const r of this.regions) ctx.strokeRect(r.x * W, r.y * H, r.w * W, r.h * H);
      if (this.draft) { ctx.strokeStyle = '#fbbf24'; ctx.strokeRect(this.draft.x * W, this.draft.y * H, this.draft.w * W, this.draft.h * H); }
      ctx.restore();
      if (this.crop) this.drawCropUI(ctx, W, H);
      if (this.cursor) { ctx.save(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.shadowColor = '#000'; ctx.shadowBlur = 3; ctx.beginPath(); ctx.arc(this.cursor.x, this.cursor.y, this.cursor.r, 0, 7); ctx.stroke(); ctx.restore(); }
    }
    ctx.restore();
  }
  drawCropUI(ctx, W, H) {
    const c = this.crop, x = c.x * W, y = c.y * H, w = c.w * W, hh = c.h * H;
    ctx.save(); ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.rect(x, y, w, hh); ctx.fill('evenodd');
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, hh);
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.beginPath();
    for (let i = 1; i < 3; i++) { ctx.moveTo(x + w * i / 3, y); ctx.lineTo(x + w * i / 3, y + hh); ctx.moveTo(x, y + hh * i / 3); ctx.lineTo(x + w, y + hh * i / 3); }
    ctx.stroke(); ctx.fillStyle = '#fff';
    for (const [cx, cy] of [[x, y], [x + w, y], [x, y + hh], [x + w, y + hh]]) ctx.fillRect(cx - 6, cy - 6, 12, 12);
    ctx.restore();
  }
  drawStrokes(ctx, W, H) {
    for (const s of this.strokes) {
      if (!s.pts.length) continue;
      ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = s.color; ctx.lineWidth = Math.max(1, s.size * H); ctx.globalAlpha = s.alpha;
      ctx.beginPath(); ctx.moveTo(s.pts[0][0] * W, s.pts[0][1] * H);
      if (s.pts.length === 1) ctx.lineTo(s.pts[0][0] * W + 0.01, s.pts[0][1] * H);
      for (let i = 1; i < s.pts.length; i++) ctx.lineTo(s.pts[i][0] * W, s.pts[i][1] * H);
      ctx.stroke(); ctx.restore();
    }
  }
  drawStickers(ctx, W, H, ui) {
    this.stickers.forEach((s, i) => {
      const S = s.size * H;
      ctx.save(); ctx.translate(s.x * W, s.y * H); ctx.rotate(s.rot * Math.PI / 180);
      if (s.kind === 'emoji') {
        ctx.font = `${S * 0.82}px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s.ch, 0, S * 0.04);
      } else {
        ctx.beginPath(); STICKER_PATHS[s.shape](ctx, S, s);
        if (s.shape === 'line') { ctx.fillStyle = s.color; ctx.fill(); }
        else if (s.fill) { ctx.fillStyle = s.color; ctx.fill(); } else { ctx.lineWidth = Math.max(2, S * 0.07); ctx.lineJoin = 'round'; ctx.strokeStyle = s.color; ctx.stroke(); }
      }
      ctx.restore();
      if (ui && i === this.ssel) {
        ctx.save(); ctx.translate(s.x * W, s.y * H); ctx.rotate(s.rot * Math.PI / 180);
        ctx.setLineDash([5, 4]); ctx.strokeStyle = '#7c6cff'; ctx.lineWidth = 2; ctx.strokeRect(-S / 2 - 3, -S / 2 - 3, S + 6, S + 6); ctx.restore();
      }
    });
  }
  hitSticker(W, H, nx, ny) {
    for (let i = this.stickers.length - 1; i >= 0; i--) {
      const s = this.stickers[i], S = s.size * H, th = -s.rot * Math.PI / 180, dx = nx * W - s.x * W, dy = ny * H - s.y * H;
      const lx = dx * Math.cos(th) - dy * Math.sin(th), ly = dx * Math.sin(th) + dy * Math.cos(th);
      if (Math.abs(lx) <= S / 2 + 6 && Math.abs(ly) <= S / 2 + 6) return i;
    }
    return -1;
  }
  setFont(ctx, t, H) { ctx.font = `${t.bold ? '700' : '500'} ${Math.max(6, t.size * H)}px "${t.font}", Tahoma, sans-serif`; }
  drawTexts(ctx, W, H, ui) {
    this.texts.forEach((t, i) => {
      ctx.save();
      this.setFont(ctx, t, H); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const fs = t.size * H, lines = String(t.text).split('\n');
      if (t.shadow) { ctx.shadowColor = 'rgba(0,0,0,.65)'; ctx.shadowBlur = fs * 0.15; ctx.shadowOffsetY = fs * 0.04; }
      lines.forEach((ln, j) => {
        const y = t.y * H + (j - (lines.length - 1) / 2) * fs * 1.2;
        if (t.stroke) { ctx.lineWidth = fs * 0.1; ctx.lineJoin = 'round'; ctx.strokeStyle = t.strokeColor; ctx.strokeText(ln, t.x * W, y); }
        ctx.fillStyle = t.color; ctx.fillText(ln, t.x * W, y);
      });
      ctx.restore();
      if (ui && i === this.sel) {
        const b = this.bbox(ctx, t, W, H);
        ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = '#7c6cff'; ctx.lineWidth = 2; ctx.strokeRect(b.x, b.y, b.w, b.h); ctx.restore();
      }
    });
  }
  bbox(ctx, t, W, H) {
    ctx.save(); this.setFont(ctx, t, H);
    const lines = String(t.text).split('\n'), fs = t.size * H;
    const w = Math.max(...lines.map((l) => ctx.measureText(l).width), 10) + fs * 0.4, hh = lines.length * fs * 1.2 + fs * 0.2;
    ctx.restore();
    return { x: t.x * W - w / 2, y: t.y * H - hh / 2, w, h: hh };
  }
  hitText(ctx, W, H, px, py) {
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const b = this.bbox(ctx, this.texts[i], W, H);
      if (px * W >= b.x && px * W <= b.x + b.w && py * H >= b.y && py * H <= b.y + b.h) return i;
    }
    return -1;
  }
  stopPrev() { if (this.prev) { try { this.prev.stop(); } catch { /* */ } this.prev = null; } }
  dispose() { this.stopPrev(); if (this.ac) { try { this.ac.close(); } catch { /* */ } } if (this.kind === 'video' && this.src) this.src.pause(); URL.revokeObjectURL(this.url); if (this.bgUrl) URL.revokeObjectURL(this.bgUrl); }
}

/* ---------------- التصدير (صورة / فيديو) ---------------- */
function targetDims(ses, preset, asVideo) {
  if (preset.w) return [preset.w, preset.h];
  const cap = ses.kind === 'video' || asVideo ? 1920 : 4096;
  const k = Math.min(1, cap / Math.max(ses.ow, ses.oh));
  return [Math.max(2, Math.round(ses.ow * k)), Math.max(2, Math.round(ses.oh * k))];
}
function pickVideoMime() {
  const c = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  return (window.MediaRecorder && c.find((m) => MediaRecorder.isTypeSupported(m))) || '';
}
/** يبني مزيج الصوت للتصدير: الصوت المضاف + (اختيارياً) صوت الفيديو الأصلي ◂ مسار واحد جاهز للتسجيل */
async function buildMix(ses, o) {
  const A = ses.audio, AC = window.AudioContext || window.webkitAudioContext;
  const ac = new AC(); try { await ac.resume(); } catch { /* */ }
  const dest = ac.createMediaStreamDestination(); let node = null;
  if (o.vtracks && o.vtracks.length && (!A || A.keepOrig !== false)) {
    const g = ac.createGain(); g.gain.value = A ? A.origVol : 1;
    ac.createMediaStreamSource(new MediaStream(o.vtracks)).connect(g); g.connect(dest);
  }
  return {
    track: dest.stream.getAudioTracks()[0],
    start() {
      if (!A || !A.buf) return;
      node = ac.createBufferSource(); node.buffer = A.buf; node.loop = !!A.loop;
      const g = ac.createGain(), t = ac.currentTime; g.gain.setValueAtTime(A.vol, t);
      if (A.fade && o.dur > 2) { g.gain.setValueAtTime(A.vol, t + o.dur - 1.5); g.gain.linearRampToValueAtTime(0, t + o.dur); }
      node.connect(g); g.connect(dest); node.start(t);
    },
    close() { try { if (node) node.stop(); } catch { /* */ } try { ac.close(); } catch { /* */ } },
  };
}
const onceEv = (el, ev) => new Promise((r) => el.addEventListener(ev, r, { once: true }));
/** يُنتج ملفاً نظيفاً: إعادة ترميز كاملة تُسقط بيانات EXIF والبيانات الوصفية الأصلية */
async function exportMedia(ses, o) {
  const asVid = ses.kind === 'image' && o.asVideo && ses.audio && ses.audio.buf;
  const [W0, H0] = targetDims(ses, o.preset, asVid);
  const W = W0 - (W0 % 2), H = H0 - (H0 % 2);
  const base = ses.item.name.replace(/\.[^.]+$/, '') || 'media';
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  if (asVid) {
    if (!c.captureStream || !window.MediaRecorder) throw new Error('هذا المتصفح لا يدعم تصدير الفيديو (جرّب Chrome أو Edge أو Firefox)');
    const dur = clamp(+o.dur || ses.audio.dur, 1, 900), mime = pickVideoMime(), stream = c.captureStream(30);
    const mix = await buildMix(ses, { dur }); stream.addTrack(mix.track);
    const rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: clamp(W * H * 3, 1.5e6, 10e6), audioBitsPerSecond: 128000 });
    const chunks = []; rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const finished = new Promise((res) => { rec.onstop = res; });
    let stop = false, cancel = false; const t0 = performance.now();
    if (o.ctl) o.ctl.cancel = () => { cancel = true; };
    ses.draw(ctx, W, H, o.fit, false); rec.start(500); mix.start();
    await new Promise((res) => {
      const tick = () => {
        if (stop) return; const e = (performance.now() - t0) / 1000;
        ses.draw(ctx, W, H, o.fit, false); if (o.onProgress) o.onProgress(clamp(e / dur, 0, 1));
        if (cancel || e >= dur) { stop = true; res(); return; } requestAnimationFrame(tick);
      }; tick();
    });
    if (rec.state !== 'inactive') rec.stop(); await finished; mix.close();
    if (cancel) throw new Error('أُلغي التصدير');
    const type = (mime || 'video/webm').split(';')[0];
    return { blob: new Blob(chunks, { type }), name: `${base}_${o.preset.id}.${type.includes('mp4') ? 'mp4' : 'webm'}`, W, H };
  }
  if (ses.kind === 'image') {
    ses.draw(ctx, W, H, o.fit, false);
    const fmt = ses.bg.mode === 'transparent' && o.fmt === 'image/jpeg' ? 'image/png' : o.fmt; // JPEG لا يدعم الشفافية
    const blob = await new Promise((r) => c.toBlob(r, fmt, o.q));
    if (!blob) throw new Error('تعذّر إنشاء الصورة');
    const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[fmt] || 'jpg';
    return { blob, name: `${base}_${o.preset.id}.${ext}`, W, H };
  }
  if (!c.captureStream || !window.MediaRecorder) throw new Error('هذا المتصفح لا يدعم تصدير الفيديو (جرّب Chrome أو Edge أو Firefox)');
  const mime = pickVideoMime();
  const v = ses.src; v.pause();
  const ta = ses.trim ? ses.trim.a : 0, tb = ses.trim ? ses.trim.b : (isFinite(v.duration) ? v.duration : 1e9), span = Math.max(0.1, Math.min(tb, v.duration || tb) - ta);
  if (Math.abs(v.currentTime - ta) > 0.01) { v.currentTime = ta; await onceEv(v, 'seeked'); }
  const stream = c.captureStream(30);
  let vtracks = [];
  try { const vs = v.captureStream ? v.captureStream() : v.mozCaptureStream(); vtracks = vs.getAudioTracks(); } catch { /* بدون صوت */ }
  let mix = null;
  if (ses.audio && ses.audio.buf) { mix = await buildMix(ses, { dur: span, vtracks }); stream.addTrack(mix.track); }
  else vtracks.forEach((t) => stream.addTrack(t));
  const rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: clamp(W * H * 4, 2e6, 12e6) });
  const chunks = []; rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  let stop = false;
  const finished = new Promise((res) => { rec.onstop = res; });
  rec.start(500);
  const wasMuted = v.muted; v.muted = !!(ses.audio && ses.audio.keepOrig === false); v.volume = 1;
  let reachedEnd = null; const endP = new Promise((res) => { reachedEnd = res; });
  const draw = () => {
    if (stop) return;
    ses.draw(ctx, W, H, o.fit, false);
    if (o.onProgress) o.onProgress(clamp((v.currentTime - ta) / span, 0, 1));
    if (v.currentTime >= ta + span - 0.03) { reachedEnd('end'); return; }
    requestAnimationFrame(draw);
  };
  draw();
  const ended = onceEv(v, 'ended');
  const cancelled = new Promise((res) => { if (o.ctl) o.ctl.cancel = () => res('cancel'); });
  v.play().catch(() => {}); if (mix) mix.start();
  const r = await Promise.race([ended.then(() => 'end'), endP, cancelled]);
  stop = true; v.pause(); v.muted = wasMuted;
  if (rec.state !== 'inactive') rec.stop();
  await finished; if (mix) mix.close();
  v.currentTime = ta;
  if (r === 'cancel') throw new Error('أُلغي التصدير');
  const type = (mime || 'video/webm').split(';')[0];
  const blob = new Blob(chunks, { type });
  return { blob, name: `${base}_${o.preset.id}.${type.includes('mp4') ? 'mp4' : 'webm'}`, W, H };
}
function downloadBlob(blob, name) { return saveBlobFile(blob, name); }
async function saveCopyToLibrary(blob, ses, suffix = ' (معدّل)') {
  const base = ses.item.name.replace(/\.[^.]+$/, '');
  const ext = blob.type.includes('mp4') ? 'mp4' : blob.type.includes('webm') ? 'webm' : blob.type.includes('png') ? 'png' : blob.type.includes('webp') ? 'webp' : 'jpg';
  const it = await ingest(blob, base + suffix + '.' + ext, ses.item.src || '', ses.item.title || '', ses.item.place || null);
  if (it.auto && ses.item.cats.length) { it.cats = [...ses.item.cats]; await DB.put('items', it); }
  return it;
}

/** لوحة الإخراج: قياسات المنصات + التنزيل النظيف + المشاركة (تُستخدم في الاستوديو ومركز المشاركة) */
function exportUI(ses, opts = {}) {
  const st = { preset: PLATFORM_PRESETS[0], fit: 'cover', fmt: 'image/jpeg', q: 0.92, result: null, asVideo: ses.kind === 'image' && !!(ses.audio && ses.audio.buf), dur: ses.audio ? Math.ceil(ses.audio.dur) : 10 };
  const root = h('div', { class: 'p-sec' });
  const presetBox = h('div', { class: 'presetlist' });
  const resBox = h('div');
  const status = h('div', { class: 'mut', style: { fontSize: '13px', margin: '8px 0' } });
  let pv = null, pctx = null;
  const drawPreview = () => {
    if (!pv) return;
    const [W, H] = targetDims(ses, st.preset, st.asVideo), k = Math.min(1, 520 / Math.max(W, H));
    pv.width = Math.max(2, Math.round(W * k)); pv.height = Math.max(2, Math.round(H * k));
    ses.draw(pctx, pv.width, pv.height, st.fit, false);
  };
  const drawPresets = () => presetBox.replaceChildren(...PLATFORM_PRESETS.map((p) =>
    h('button', { class: 'pbtn' + (st.preset.id === p.id ? ' on' : ''), onClick: () => { st.preset = p; st.result = null; drawPresets(); drawResult(); drawPreview(); } }, p.name, h('small', {}, p.w ? `${p.w}×${p.h}` : 'أبعاد المصدر'))));
  const drawResult = () => {
    resBox.replaceChildren();
    if (!st.result) return;
    const r = st.result;
    const file = new File([r.blob], r.name, { type: r.blob.type });
    const canShare = navigator.canShare && navigator.canShare({ files: [file] });
    resBox.append(h('div', { class: 'resultbox' },
      h('div', { style: { marginBottom: '8px' } }, `✔ جاهز: ${r.name} — ${r.W}×${r.H} — ${fmtBytes(r.blob.size)}`),
      h('div', { class: 'row' },
        btn('تنزيل نظيف', { cls: 'primary', ic: 'download', onClick: () => downloadBlob(r.blob, r.name) }),
        (canShare || NATIVE) ? btn('مشاركة…', { ic: 'share', onClick: () => (NATIVE ? saveBlobFile(r.blob, r.name) : navigator.share({ files: [file], text: caption.value || undefined }).catch(() => {})) }) : null,
        btn('حفظ نسخة في المكتبة', { ic: 'plus', onClick: async () => { try { await saveCopyToLibrary(r.blob, ses, ' (' + st.preset.id + ')'); toast('تم الحفظ في المكتبة', 'ok'); } catch (e) { toast(e.message, 'bad'); } } }))));
  };
  const caption = h('textarea', { placeholder: 'نص المنشور والوسوم (اختياري) — للنسخ عند النشر' });
  const hashBtn = btn('اقتراح وسوم', { ic: 'tag', cls: 'sm', onClick: () => {
    const tags = [...ses.item.cats.map(catName), ...ses.item.tags.filter((t) => !['صورة', 'فيديو'].includes(t))].map((t) => '#' + t.replace(/\s+/g, '_'));
    caption.value = (caption.value ? caption.value + '\n' : '') + Array.from(new Set(tags)).join(' ');
  } });
  const copyBtn = btn('نسخ النص', { cls: 'sm', onClick: () => { navigator.clipboard && navigator.clipboard.writeText(caption.value).then(() => toast('تم النسخ', 'ok', 1500)).catch(() => toast('تعذّر النسخ', 'bad')); } });
  const isVid = () => ses.kind === 'video' || st.asVideo;
  const runBtn = btn(isVid() ? 'تجهيز الفيديو' : 'تجهيز الصورة', { cls: 'primary', ic: 'sparkle' });
  const cancelBtn = btn('إلغاء', { cls: 'bad sm' });
  cancelBtn.style.display = 'none';
  let ctl = null;
  cancelBtn.addEventListener('click', () => { if (ctl && ctl.cancel) ctl.cancel(); });
  runBtn.addEventListener('click', async () => {
    runBtn.disabled = true; st.result = null; drawResult();
    status.textContent = isVid() ? 'جارٍ التصدير بزمن التشغيل الحقيقي… أبقِ هذا التبويب ظاهراً.' : 'جارٍ التجهيز…';
    if (isVid()) { cancelBtn.style.display = ''; ctl = {}; }
    try {
      st.result = await exportMedia(ses, { preset: st.preset, fit: st.fit, fmt: st.fmt, q: st.q, asVideo: st.asVideo, dur: st.dur, ctl, onProgress: (p) => { status.textContent = `جارٍ التصدير… ${Math.round(p * 100)}%`; } });
      status.textContent = '';
      if (opts.onResult) opts.onResult(st.result);
    } catch (e) { status.textContent = ''; toast(e.message, 'bad', 5000); }
    cancelBtn.style.display = 'none'; runBtn.disabled = false; drawResult();
  });
  root.append(h('h4', {}, 'القياس / المنصة'), presetBox,
    h('div', { class: 'field' }, h('span', {}, 'ملاءمة الأبعاد'), sel([['cover', 'ملء الإطار (قص الأطراف)'], ['contain', 'احتواء كامل (أشرطة سوداء)']], st.fit, (v) => { st.fit = v; st.result = null; drawResult(); drawPreview(); })));
  const optBox = h('div');
  const drawOpts = () => {
    optBox.replaceChildren();
    runBtn.replaceChildren(icon('sparkle', 17), isVid() ? 'تجهيز الفيديو' : 'تجهيز الصورة');
    if (ses.kind === 'image') {
      if (ses.audio && ses.audio.buf) optBox.append(h('div', { class: 'field' }, h('span', {}, 'نوع الإخراج'), sel([['video', 'فيديو بالصوت المضاف'], ['image', 'صورة فقط (بدون صوت)']], st.asVideo ? 'video' : 'image', (v) => { st.asVideo = v === 'video'; st.result = null; drawResult(); drawOpts(); drawPreview(); })));
      if (st.asVideo) {
        const dIn = h('input', { type: 'number', min: 1, max: 900, value: st.dur, onInput: () => { st.dur = clamp(+dIn.value || 1, 1, 900); } });
        optBox.append(h('div', { class: 'field' }, h('span', {}, 'مدة الفيديو (ثوانٍ)'), dIn), h('div', { class: 'warnbox' }, 'يُسجَّل الفيديو بزمنه الحقيقي، لذا أبقِ التبويب ظاهراً حتى ينتهي.'));
        return;
      }
      if (ses.bg.mode === 'transparent') optBox.append(h('div', { class: 'note' }, 'الخلفية شفافة: اختر PNG أو WebP للحفاظ عليها (يُحوَّل JPEG إلى PNG تلقائياً).'));
      const qv = h('b', {}, Math.round(st.q * 100) + '%');
      const qr = h('input', { type: 'range', min: 50, max: 100, value: Math.round(st.q * 100), onInput: () => { st.q = qr.value / 100; qv.textContent = qr.value + '%'; } });
      optBox.append(h('div', { class: 'field' }, h('span', {}, 'الصيغة'), sel([['image/jpeg', 'JPEG (أصغر حجماً)'], ['image/png', 'PNG (بلا فقد)'], ['image/webp', 'WebP']], st.fmt, (v) => { st.fmt = v; st.result = null; drawResult(); })),
        h('div', { class: 'field' }, h('span', {}, 'الجودة: ', qv), qr));
    } else optBox.append(h('div', { class: 'warnbox' }, h('span', {}, 'يُصدَّر الفيديو بإعادة ترميزه أثناء تشغيله (بزمن الفيديو نفسه)، لذا أبقِ التبويب ظاهراً حتى ينتهي.'),
      ses.trim ? h('span', {}, ` سيُقصّ المقطع من ${fmtDur(ses.trim.a)} إلى ${fmtDur(ses.trim.b)}.`) : null, ses.audio && ses.audio.buf ? h('span', {}, ' وسيُدمج الصوت المضاف.') : null));
  };
  root.append(optBox);
  drawOpts();
  root.append(h('div', { class: 'note' }, 'التنزيل «نظيف»: يُعاد ترميز الملف بالكامل فلا تبقى بيانات EXIF أو الموقع أو الوصف الأصلي.'));
  root.append(h('div', { class: 'row' }, runBtn, cancelBtn), status, resBox);
  root.append(h('h4', {}, 'نص المنشور'), caption, h('div', { class: 'row', style: { marginTop: '6px' } }, hashBtn, copyBtn));
  if (opts.preview) {
    pv = h('canvas'); pctx = pv.getContext('2d');
    root.pv = h('div', { class: 'pv' }, pv);
    requestAnimationFrame(() => setTimeout(drawPreview, 60));
    if (ses.kind === 'video') ses.src.addEventListener('seeked', drawPreview);
  }
  drawPresets();
  root.refresh = drawPreview;
  return root;
}

/* ---------------- نافذة الاستوديو ---------------- */
async function openStudio(item) {
  const ses = new Session(item);
  try { await ses.load(); } catch (e) { toast(e.message || 'تعذّر فتح العنصر', 'bad'); ses.dispose(); return; }
  let tab = 'filters', open = true;
  const hideOpts = { mode: 'blur', p: 55 };
  const cut = { tool: null, tol: 30, shrink: 1, feather: 1, global: false, size: 6, soft: 0.5 };
  const pen = { color: '#ff3b6b', size: 8, mode: 'pen' };
  const stk = { color: '#ffd60a', fill: true };
  const cropSt = { ratio: 0 };
  let bgPanelRefresh = () => {};
  const canvas = h('canvas', { class: 'st-canvas' }), ctx = canvas.getContext('2d');
  const panel = h('div', { class: 'st-panel' }), tabsEl = h('div', { class: 'st-tabs' });
  const vc = ses.kind === 'video' ? videoControls(ses) : null;
  const stage = h('div', { class: 'st-stage' }, h('div', { class: 'st-canvas-wrap' }, canvas), vc);
  const IMG0 = ses.kind === 'image';
  const saveMsg = h('span', { class: 'mut', style: { fontSize: '12.5px' } });
  const saveBar = h('div', { class: 'st-save' }, saveMsg, h('div', { class: 'row' },
    btn('حفظ التعديلات', { cls: 'primary', ic: 'check', onClick: () => saveEdits(true) }),
    btn('حفظ كنسخة', { ic: 'plus', onClick: () => saveEdits(false) }),
    IMG0 ? btn('كولاج', { ic: 'image', onClick: () => openCollage(item) }) : null));
  const body = h('div', { class: 'studio' }, stage, h('div', { class: 'st-side' }, tabsEl, panel, saveBar));
  const m = modal('استوديو التحرير — ' + item.name, body, { full: true, noBackClose: true, onClose: () => { open = false; window.removeEventListener('resize', size); ses.dispose(); } });

  /** يحفظ الصورة بكل التعديلات: فوق الأصل (replace) أو كنسخة جديدة في نفس المكان */
  async function saveEdits(replace) {
    if (ses.kind === 'video') { setTab('export'); toast('الفيديو يُجهَّز من هنا بزمن تشغيله ثم «حفظ نسخة في المكتبة»', 'info', 4500); return; }
    if (ses.audio && ses.audio.buf) { setTab('export'); toast('أضفتَ صوتاً: يُخرَج كفيديو من هنا ثم «حفظ نسخة في المكتبة». أزل الصوت من تبويب «صوت» لحفظ الصورة فقط.', 'info', 6000); return; }
    saveMsg.textContent = 'جارٍ الحفظ…';
    try {
      const keepFmt = /png|webp/.test(item.mime || '') ? item.mime : 'image/jpeg';
      const r = await exportMedia(ses, { preset: PLATFORM_PRESETS[0], fit: 'cover', fmt: keepFmt, q: 0.95 });
      const it = await saveCopyToLibrary(r.blob, ses, replace ? '' : ' (معدّل)');
      if (replace) { it.fav = item.fav; await DB.put('items', it); await deleteItem(item, true, true); }
      saveMsg.textContent = ''; toast(replace ? 'تم حفظ التعديلات في المكتبة' : 'تم حفظ نسخة معدّلة في المكتبة', 'ok');
      if (replace) { m.close(); if (typeof render === 'function') render(); }
    } catch (e) { saveMsg.textContent = ''; toast(e.message || 'تعذّر الحفظ', 'bad', 5000); }
  }
  function size() {
    const maxW = Math.max(180, stage.clientWidth - 24), maxH = Math.max(160, stage.clientHeight - (vc ? 80 : 24));
    const ar = ses.ow / ses.oh; let w = maxW, hh = w / ar;
    if (hh > maxH) { hh = maxH; w = hh * ar; }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.style.width = Math.round(w) + 'px'; canvas.style.height = Math.round(hh) + 'px';
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(hh * dpr); ses.dirty = true;
  }
  window.addEventListener('resize', size);
  const loop = () => {
    if (!open) return;
    if (ses.kind === 'video' || ses.dirty) { ses.draw(ctx, canvas.width, canvas.height, 'cover', true); ses.dirty = false; }
    requestAnimationFrame(loop);
  };

  /* تفاعل المؤشر على اللوحة */
  const pos = (e) => { const r = canvas.getBoundingClientRect(); return { x: clamp((e.clientX - r.left) / r.width, 0, 1), y: clamp((e.clientY - r.top) / r.height, 0, 1) }; };
  let drag = null;
  const brushR = () => { const W = canvas.width, H = canvas.height; return Math.max(1, (cut.size / 100 * H) / ses.scaleFor(W, H, 'cover')); };
  const stamp = (a, b) => {
    const r = brushR(), d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.ceil(d / Math.max(1, r * 0.3)));
    for (let i = 1; i <= n; i++) ses.brush(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n, r, cut.tool, cut.soft);
  };
  /** مستطيل القص من نقطة ثابتة ونقطة المؤشر مع قفل النسبة */
  const cropFrom = (a, p) => {
    const sx = p.x >= a.x ? 1 : -1, sy = p.y >= a.y ? 1 : -1;
    let w = Math.abs(p.x - a.x), hh = Math.abs(p.y - a.y);
    if (cropSt.ratio) {
      const k = ses.ow / (cropSt.ratio * ses.oh); // hN = wN * k
      w = Math.max(w, hh / k); hh = w * k;
      const mw = sx > 0 ? 1 - a.x : a.x, mh = sy > 0 ? 1 - a.y : a.y, sc = Math.min(1, mw / w || 1, mh / hh || 1);
      w *= sc; hh *= sc;
    }
    return { x: sx > 0 ? a.x : a.x - w, y: sy > 0 ? a.y : a.y - hh, w: Math.max(0.02, w), h: Math.max(0.02, hh) };
  };
  canvas.addEventListener('pointerdown', (e) => {
    const p = pos(e); canvas.setPointerCapture(e.pointerId);
    const W = canvas.width, H = canvas.height;
    if (tab === 'text') {
      const hit = ses.hitText(ctx, W, H, p.x, p.y);
      if (hit !== ses.sel) { ses.sel = hit; renderPanel(); }
      if (hit >= 0) drag = { type: 'text', dx: ses.texts[hit].x - p.x, dy: ses.texts[hit].y - p.y };
      ses.dirty = true;
    } else if (tab === 'hide') drag = { type: 'region', x0: p.x, y0: p.y };
    else if (tab === 'cutout' && cut.tool) {
      ses.ensureWork(); const s = ses.toSrc(p.x, p.y, W, H);
      if (cut.tool === 'rect') drag = { type: 'cutrect', x0: p.x, y0: p.y, p0: s };
      else if (cut.tool === 'wand') {
        const r = ses.wand(s.x, s.y, { tol: cut.tol, global: cut.global, feather: cut.feather ? 1 : 0 });
        if (!r.ok) toast(r.msg, 'warn', 3500); else bgPanelRefresh();
      } else { ses.snap('px'); stamp(s, s); drag = { type: 'brush', last: s }; }
    } else if (tab === 'crop' && ses.crop) {
      const c = ses.crop, near = (x, y) => Math.hypot((p.x - x) * W, (p.y - y) * H) < 18;
      const corners = [[c.x, c.y, c.x + c.w, c.y + c.h], [c.x + c.w, c.y, c.x, c.y + c.h], [c.x, c.y + c.h, c.x + c.w, c.y], [c.x + c.w, c.y + c.h, c.x, c.y]];
      const cn = corners.find((q) => near(q[0], q[1]));
      if (cn) drag = { type: 'crop', a: { x: cn[2], y: cn[3] } };
      else if (p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h) drag = { type: 'cmove', dx: p.x - c.x, dy: p.y - c.y };
      else drag = { type: 'crop', a: { x: p.x, y: p.y } };
    } else if (tab === 'draw') {
      const st = { color: pen.color, size: pen.size / 1000 * (pen.mode === 'hl' ? 2.6 : 1), alpha: pen.mode === 'hl' ? 0.4 : 1, pts: [[p.x, p.y]] };
      ses.strokes.push(st); drag = { type: 'draw', st }; ses.dirty = true;
    } else if (tab === 'stickers') {
      const hit = ses.hitSticker(W, H, p.x, p.y);
      if (hit !== ses.ssel) { ses.ssel = hit; renderPanel(); }
      if (hit >= 0) drag = { type: 'sticker', dx: ses.stickers[hit].x - p.x, dy: ses.stickers[hit].y - p.y };
      ses.dirty = true;
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = pos(e), W = canvas.width, H = canvas.height;
    if (tab === 'cutout' && (cut.tool === 'erase' || cut.tool === 'restore')) { ses.cursor = { x: p.x * W, y: p.y * H, r: cut.size / 100 * H }; ses.dirty = true; } else if (ses.cursor) { ses.cursor = null; ses.dirty = true; }
    if (!drag) return;
    if (drag.type === 'text') { const t = ses.texts[ses.sel]; t.x = clamp(p.x + drag.dx, 0, 1); t.y = clamp(p.y + drag.dy, 0, 1); }
    else if (drag.type === 'brush') { const s = ses.toSrc(p.x, p.y, W, H); stamp(drag.last, s); drag.last = s; }
    else if (drag.type === 'crop') ses.crop = cropFrom(drag.a, p);
    else if (drag.type === 'cmove') { const c = ses.crop; c.x = clamp(p.x - drag.dx, 0, 1 - c.w); c.y = clamp(p.y - drag.dy, 0, 1 - c.h); }
    else if (drag.type === 'draw') drag.st.pts.push([p.x, p.y]);
    else if (drag.type === 'sticker') { const t = ses.stickers[ses.ssel]; t.x = clamp(p.x + drag.dx, 0, 1); t.y = clamp(p.y + drag.dy, 0, 1); }
    else ses.draft = { x: Math.min(drag.x0, p.x), y: Math.min(drag.y0, p.y), w: Math.abs(p.x - drag.x0), h: Math.abs(p.y - drag.y0) };
    ses.dirty = true;
  });
  const endDrag = () => {
    if (drag && drag.type === 'region' && ses.draft && ses.draft.w > 0.01 && ses.draft.h > 0.01) { ses.regions.push({ ...ses.draft, mode: hideOpts.mode, p: hideOpts.p }); renderPanel(); }
    if (drag && drag.type === 'cutrect') {
      const d = ses.draft;
      if (d && d.w > 0.03 && d.h > 0.03) {
        const W = canvas.width, H = canvas.height, a = ses.toSrc(d.x, d.y, W, H), b = ses.toSrc(d.x + d.w, d.y + d.h, W, H);
        toast('جارٍ فصل الشيء…', 'info', 1200);
        setTimeout(() => { const r = ses.rectRemove(a, b, { shrink: cut.shrink, feather: cut.feather }); if (!r.ok) toast(r.msg, 'warn', 5000); else { toast(`تم فصل الشيء (أُزيل ${Math.round(r.pct * 100)}% من الصورة). نقّح الحواف إن لزم.`, 'ok', 3500); bgPanelRefresh(); } }, 30);
      }
    }
    if (drag && drag.type === 'brush') bgPanelRefresh();
    ses.draft = null; drag = null; ses.dirty = true;
  };
  canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('pointerleave', () => { if (ses.cursor) { ses.cursor = null; ses.dirty = true; } });

  /* لوحات الأدوات */
  const IMG = ses.kind === 'image';
  const TABS = [['filters', 'فلاتر'], ['enhance', 'تحسين'], ['transform', 'تحويل'], !IMG && ['trim', 'قص الفيديو'], IMG && ['crop', 'قص'], IMG && ['cutout', 'إزالة الخلفية'], ['text', 'نص'], IMG && ['stickers', 'ملصقات'], IMG && ['draw', 'رسم'], ['hide', 'إخفاء'], ['audio', 'صوت'], ['name', 'الاسم'], ['export', 'إخراج']].filter(Boolean);
  function setTab(k) {
    tab = k; ses.stopPrev(); if (k !== 'text') ses.sel = -1; if (k !== 'stickers') ses.ssel = -1; ses.cursor = null; ses.dirty = true;
    if (k !== 'crop') ses.crop = null;
    if (k === 'crop' || k === 'cutout') { ses.ensureWork(); }
    if (k === 'crop') { setCropRatio(cropSt.ratio); }
    canvas.style.cursor = k === 'crop' || k === 'draw' || k === 'hide' || (k === 'cutout' && cut.tool) ? 'crosshair' : k === 'text' || k === 'stickers' ? 'move' : 'default';
    drawTabs(); renderPanel(); size();
  }
  function drawTabs() { tabsEl.replaceChildren(...TABS.map(([k, l]) => h('button', { class: tab === k ? 'on' : '', onClick: () => setTab(k) }, l))); }
  function renderPanel() {
    panel.replaceChildren();
    const f = { filters: panelFilters, enhance: panelEnhance, transform: panelTransform, crop: panelCrop, cutout: panelCutout, text: panelText, stickers: panelStickers, draw: panelDraw, hide: panelHide, trim: panelTrim, audio: panelAudio, name: panelName }[tab];
    if (f) panel.append(f()); else panel.append(exportUI(ses, { onResult: null }));
  }
  const slider = (label, key, obj, min, max, fmt = (v) => v, after) => {
    const val = h('span', { class: 'val' }, fmt(obj[key]));
    const inp = h('input', { type: 'range', min, max, step: max - min <= 1 ? 0.01 : 1, value: obj[key], onInput: () => { obj[key] = +inp.value; val.textContent = fmt(+inp.value); ses.dirty = true; if (after) after(); } });
    return h('label', { class: 'slider' }, h('span', {}, label), val, inp);
  };
  const chips = (items, cur, onPick) => h('div', { class: 'chips' }, items.map(([k, l]) => h('button', { class: 'chip' + (cur === k ? ' on' : ''), onClick: () => onPick(k) }, l)));
  const undoRow = () => h('div', { class: 'row', style: { marginTop: '10px' } },
    btn('تراجع', { cls: 'sm', onClick: () => { if (ses.undo()) { size(); renderPanel(); } else toast('لا يوجد ما يُتراجع عنه', 'info', 1500); } }),
    btn('استعادة الصورة الأصلية', { cls: 'sm', onClick: () => { ses.resetCutout(); renderPanel(); } }));

  /* ---- تحسين: تحسين تلقائي + لمسات ---- */
  function panelEnhance() {
    const w = h('div', { class: 'p-sec' });
    w.append(btn('تحسين تلقائي', { cls: 'primary', ic: 'sparkle', onClick: () => {
      try { Object.assign(ses.f, FX.autoEnhance(ses.src, ses.iw, ses.ih)); ses.dirty = true; renderPanel(); toast('تم ضبط السطوع والتباين والتشبّع', 'ok', 1800); } catch { toast('تعذّر التحسين التلقائي', 'bad'); }
    } }), h('div', { class: 'note' }, 'يحلّل توزيع الإضاءة ويضبط السطوع والتباين والتشبّع. عدّلها بعد ذلك من تبويب «فلاتر».'));
    w.append(h('h4', {}, 'لمسات'), slider('الدفء (أزرق ← برتقالي)', 'warm', ses.fxo, -100, 100));
    w.append(slider('تعتيم الأطراف (فينيت)', 'vig', ses.fxo, 0, 100));
    if (IMG) w.append(slider('توضيح الحواف', 'sharp', ses.fxo, 0, 100));
    w.append(h('h4', {}, 'إطار'), slider('سماكة الإطار', 'w', ses.frame, 0, 15, (v) => v + '%'));
    const col = h('input', { type: 'color', value: ses.frame.color, onInput: () => { ses.frame.color = col.value; ses.dirty = true; } });
    w.append(h('div', { class: 'row' }, h('label', { class: 'tf' }, 'لون الإطار', col), btn('تصفير اللمسات', { cls: 'sm', onClick: () => { Object.assign(ses.fxo, { warm: 0, vig: 0, sharp: 0 }); ses.frame.w = 0; ses.dirty = true; renderPanel(); } })));
    return w;
  }

  /* ---- قص ---- */
  function setCropRatio(r) {
    cropSt.ratio = r; let hh = 0.9, ww = r ? hh * ses.oh * r / ses.ow : 0.9;
    if (ww > 0.9) { ww = 0.9; hh = ww * ses.ow / (r * ses.oh); }
    ses.crop = { x: (1 - ww) / 2, y: (1 - hh) / 2, w: ww, h: hh }; ses.dirty = true;
  }
  function panelCrop() {
    const w = h('div', { class: 'p-sec' });
    w.append(h('div', { class: 'note' }, 'اسحب على الصورة لرسم منطقة القص، أو اسحب الزوايا لتغيير حجمها، أو اسحب من الداخل لتحريكها.'),
      h('h4', {}, 'النسبة'), chips([[0, 'حر'], [1, '1:1'], [4 / 3, '4:3'], [3 / 4, '3:4'], [16 / 9, '16:9'], [9 / 16, '9:16'], [3 / 2, '3:2']], cropSt.ratio, (r) => { setCropRatio(r); renderPanel(); }),
      h('div', { class: 'row', style: { marginTop: '12px' } }, btn('تطبيق القص', { cls: 'primary', ic: 'check', onClick: () => {
        if (!ses.crop) return; ses.applyCrop(ses.crop); size(); setCropRatio(0); renderPanel(); toast('تم القص', 'ok', 1500);
      } })), undoRow(),
      h('div', { class: 'note' }, `التدوير والقلب والتقويم يُثبَّتون داخل الصورة عند القص. الصور الكبيرة جداً تُصغَّر عند استخدام أدوات القص والخلفية إلى ${WORK_CAP} بكسل كحدّ أقصى للضلع الأطول.`));
    return w;
  }

  /* ---- قص الفيديو ---- */
  function panelTrim() {
    const v = ses.src, dur = v.duration, w = h('div', { class: 'p-sec' });
    if (!isFinite(dur) || !dur) { w.append(h('div', { class: 'note' }, 'لم تُقرأ مدة الفيديو بعد. أعد فتح التبويب.')); return w; }
    if (!ses.trim) ses.trim = { a: 0, b: dur };
    const t = ses.trim, GAP = 0.2;
    const la = h('b', {}), lb = h('b', {}), ld = h('b', {});
    const ra = h('input', { type: 'range', min: 0, max: 1000, value: Math.round(t.a / dur * 1000) });
    const rb = h('input', { type: 'range', min: 0, max: 1000, value: Math.round(t.b / dur * 1000) });
    const F = (x) => fmtDur(Math.floor(x)) + '.' + Math.floor((x % 1) * 10);
    const upd = () => { la.textContent = F(t.a); lb.textContent = F(t.b); ld.textContent = F(t.b - t.a); ra.value = Math.round(t.a / dur * 1000); rb.value = Math.round(t.b / dur * 1000); };
    const seekTo = (x) => { v.pause(); v.currentTime = clamp(x, 0, dur); };
    ra.addEventListener('input', () => { t.a = Math.min(ra.value / 1000 * dur, t.b - GAP); upd(); seekTo(t.a); });
    rb.addEventListener('input', () => { t.b = Math.max(rb.value / 1000 * dur, t.a + GAP); upd(); seekTo(t.b - 0.05); });
    upd();
    w.append(h('div', { class: 'note' }, 'حرّك شريطَي البداية والنهاية (تظهر اللقطة أعلاه أثناء التحريك)، أو قف على لقطة بشريط التشغيل واضغط «اجعلها بداية/نهاية». التصدير يشمل الجزء المحدد فقط.'),
      h('label', { class: 'slider' }, h('span', {}, 'البداية'), la, ra), h('label', { class: 'slider' }, h('span', {}, 'النهاية'), lb, rb),
      h('div', { class: 'row', style: { margin: '6px 0' } }, h('span', {}, 'مدة المقطع الناتج: '), ld, h('span', { class: 'mut' }, ' من ' + fmtDur(dur))),
      h('div', { class: 'row' },
        btn('اجعلها بداية', { cls: 'sm', onClick: () => { t.a = Math.min(v.currentTime, t.b - GAP); upd(); } }),
        btn('اجعلها نهاية', { cls: 'sm', onClick: () => { t.b = Math.max(v.currentTime, t.a + GAP); upd(); } }),
        btn('تشغيل المقطع المحدد', { cls: 'sm primary', ic: 'play', onClick: () => { v.currentTime = t.a; v.play().catch(() => {}); } }),
        btn('إعادة للكامل', { cls: 'sm', onClick: () => { t.a = 0; t.b = dur; upd(); seekTo(0); } })),
      h('div', { class: 'note' }, 'ثم اذهب إلى «إخراج» لتجهيز الفيديو المقصوص وحفظه.'));
    return w;
  }
  /* ---- إضافة صوت (للصورة والفيديو) ---- */
  function panelAudio() {
    const w = h('div', { class: 'p-sec' }), A = ses.audio, v = ses.kind === 'video' ? ses.src : null;
    const fi = h('input', { type: 'file', accept: 'audio/*,.mp3,.m4a,.wav,.ogg,.aac,.flac,.opus', style: { display: 'none' }, onChange: async () => {
      const f = fi.files[0]; fi.value = ''; if (!f) return;
      try {
        toast('جارٍ قراءة الصوت…', 'info', 1500);
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) throw new Error('المتصفح لا يدعم معالجة الصوت');
        ses.ac = ses.ac || new AC(); const buf = await ses.ac.decodeAudioData(await f.arrayBuffer());
        ses.audio = { name: f.name, buf, dur: buf.duration, vol: 1, loop: false, fade: true, keepOrig: true, origVol: 1 };
        renderPanel(); toast('تمت إضافة الصوت', 'ok', 1800);
      } catch (e) { toast(e && e.message && /^[\u0600-\u06ff]/.test(e.message) ? e.message : 'تعذّر قراءة هذا الملف الصوتي (جرّب MP3 أو M4A أو WAV)', 'bad', 5000); }
    } });
    w.append(h('div', { class: 'note' }, ses.kind === 'image' ? 'أضف ملفاً صوتياً (موسيقى أو تسجيل) ثم أخرج الصورة كفيديو بالصوت من تبويب «إخراج».' : 'أضف ملفاً صوتياً ليُدمج مع الفيديو (مع إبقاء صوته الأصلي أو استبداله).'),
      h('div', { class: 'row' }, btn(A ? 'استبدال الملف الصوتي' : 'اختيار ملف صوتي', { cls: 'primary', ic: 'plus', onClick: () => fi.click() }), fi));
    if (!A) return w;
    w.append(h('div', { class: 'resultbox' }, '🎵 ' + A.name + ' — ' + fmtDur(A.dur)),
      slider('مستوى الصوت المضاف', 'vol', A, 0, 2, (x) => Math.round(x * 100) + '%'));
    const lp = h('input', { type: 'checkbox', checked: A.loop, onChange: () => { A.loop = lp.checked; } });
    const fd = h('input', { type: 'checkbox', checked: A.fade, onChange: () => { A.fade = fd.checked; } });
    w.append(h('label', { class: 'chk' }, lp, 'كرّر الصوت إن كان أقصر من المقطع'), h('label', { class: 'chk' }, fd, 'تلاشٍ تدريجي في النهاية'));
    if (v) {
      const ko = h('input', { type: 'checkbox', checked: A.keepOrig, onChange: () => { A.keepOrig = ko.checked; renderPanel(); } });
      w.append(h('label', { class: 'chk' }, ko, 'إبقاء الصوت الأصلي للفيديو'));
      if (A.keepOrig) w.append(slider('مستوى الصوت الأصلي', 'origVol', A, 0, 2, (x) => Math.round(x * 100) + '%'));
    }
    const pb = btn('تجربة الصوت', { ic: 'play', cls: 'sm', onClick: () => {
      if (ses.prev) { ses.stopPrev(); pb.lastChild.textContent = 'تجربة الصوت'; return; }
      ses.ac = ses.ac || new (window.AudioContext || window.webkitAudioContext)(); ses.ac.resume();
      const n = ses.ac.createBufferSource(), g = ses.ac.createGain(); n.buffer = A.buf; n.loop = A.loop; g.gain.value = A.vol; n.connect(g); g.connect(ses.ac.destination); n.start();
      let vm = null;
      if (v) { vm = v.muted; v.muted = !A.keepOrig; v.currentTime = ses.trim ? ses.trim.a : 0; v.play().catch(() => {}); }
      n.onended = () => { if (ses.prev) { ses.stopPrev(); pb.lastChild.textContent = 'تجربة الصوت'; } };
      ses.prev = { stop() { n.onended = null; try { n.stop(); } catch { /* */ } if (v) { v.pause(); v.muted = true; } } };
      pb.lastChild.textContent = 'إيقاف التجربة';
    } });
    w.append(h('div', { class: 'row', style: { marginTop: '8px' } }, pb, btn('إزالة الصوت', { cls: 'sm bad', ic: 'trash', onClick: () => { ses.stopPrev(); ses.audio = null; renderPanel(); } })));
    if (ses.kind === 'image') w.append(h('div', { class: 'note' }, `مدة الفيديو الافتراضية = طول الصوت (${fmtDur(A.dur)}). يمكن تغييرها في «إخراج».`));
    return w;
  }

  /* ---- إزالة الخلفية ---- */
  function panelCutout() {
    const w = h('div', { class: 'p-sec' });
    const msg = h('div', { class: 'mut', style: { fontSize: '13px', margin: '6px 0', minHeight: '18px' } });
    w.append(h('div', { class: 'note' }, 'تعمل الأدوات على جهازك فقط دون رفع الصورة. الإزالة التلقائية ممتازة للخلفيات المتجانسة (جدار، سماء، خلفية استوديو)؛ للخلفيات المعقّدة استخدم «تحديد بمربع» أو العصا السحرية، ثم الممحاة والاستعادة لتنقيح الحواف.'));
    w.append(btn('إزالة الخلفية تلقائياً', { cls: 'primary', ic: 'sparkle', onClick: () => {
      const r = ses.autoRemove({ tol: cut.tol, shrink: cut.shrink, feather: cut.feather });
      if (!r.ok) { msg.textContent = r.msg; toast(r.msg, 'warn', 4500); return; }
      msg.textContent = `تمت الإزالة (${Math.round(r.pct * 100)}% من الصورة). نقّح الحواف بالعصا والممحاة والاستعادة.`; renderBg();
    } }), msg);
    w.append(slider('التحمّل (مدى تشابه اللون)', 'tol', cut, 5, 90, (v) => v), slider('تقليص الحواف (يزيل الهالة)', 'shrink', cut, 0, 4, (v) => v + 'px'), slider('تنعيم الحواف', 'feather', cut, 0, 6, (v) => v + 'px'));
    w.append(h('h4', {}, 'أدوات التنقيح'), chips([[null, 'بدون'], ['rect', 'تحديد بمربع'], ['wand', 'عصا سحرية'], ['erase', 'ممحاة'], ['restore', 'استعادة']], cut.tool, (k) => { cut.tool = k; canvas.style.cursor = k ? 'crosshair' : 'default'; ses.cursor = null; renderPanel(); }));
    if (cut.tool === 'rect') w.append(h('div', { class: 'note' }, 'ارسم مربعاً يحيط بالشيء المراد إبقاؤه (اترك هامشاً صغيراً من الخلفية حوله). يعمل مع الخلفيات المزدحمة وغير المتجانسة، ويمكنك تكرار الرسم لتحسين النتيجة ثم التنقيح بالممحاة والاستعادة.'));
    if (cut.tool === 'wand') {
      const g = h('input', { type: 'checkbox', checked: cut.global, onChange: () => { cut.global = g.checked; } });
      w.append(h('div', { class: 'note' }, 'اضغط على المنطقة المراد حذفها (يستخدم «التحمّل» أعلاه).'), h('label', { class: 'chk' }, g, 'حذف كل المناطق المشابهة في الصورة (غير متصلة)'));
    }
    if (cut.tool === 'erase' || cut.tool === 'restore') {
      w.append(h('div', { class: 'note' }, cut.tool === 'erase' ? 'ارسم فوق الأجزاء المراد حذفها.' : 'ارسم فوق الأجزاء المحذوفة لإعادتها من الصورة الأصلية.'),
        slider('حجم الفرشاة', 'size', cut, 1, 25, (v) => v + '%'), slider('نعومة الحافة', 'soft', cut, 0, 1, (v) => Math.round(v * 100) + '%'));
    }
    w.append(undoRow());
    const bgBox = h('div'); w.append(bgBox);
    function renderBg() {
      bgBox.replaceChildren(h('h4', {}, 'الخلفية الجديدة'),
        chips([['transparent', 'شفافة'], ['color', 'لون'], ['blur', 'الأصل مموّه'], ['image', 'صورة من المكتبة'], ['black', 'أسود']], ses.bg.mode, (k) => {
          if (k === 'image') { pickBgImage(() => { renderBg(); }); return; }
          ses.bg.mode = k; ses.dirty = true; renderBg();
        }));
      if (ses.bg.mode === 'color') {
        const c = h('input', { type: 'color', value: ses.bg.color, onInput: () => { ses.bg.color = c.value; ses.dirty = true; } });
        const sw = ['#ffffff', '#000000', '#f5f5f4', '#fde68a', '#bfdbfe', '#bbf7d0', '#fecaca', '#ddd6fe'].map((col) => h('button', { class: 'cp-sw', style: { background: col, width: '26px', height: '26px' }, title: col, onClick: () => { ses.bg.color = col; c.value = col; ses.dirty = true; } }));
        bgBox.append(h('div', { class: 'row' }, ...sw, h('label', { class: 'tf' }, 'مخصص', c)));
      }
      if (ses.bg.mode === 'transparent') bgBox.append(h('div', { class: 'note' }, 'الشبكة الرمادية تعني الشفافية. عند التصدير يُحفظ PNG للحفاظ عليها.'));
    }
    bgPanelRefresh = renderBg; renderBg();
    return w;
  }
  function pickBgImage(done) {
    const items = mediaItems().filter((i) => i.type === 'image' && i.id !== item.id);
    if (!items.length) { toast('لا توجد صور أخرى في المكتبة لاستخدامها كخلفية', 'info'); return; }
    const mm = modal('اختر صورة الخلفية', h('div', { class: 'grid' }, items.map((it) => h('div', { class: 'card' },
      h('div', { class: 'thumb', onClick: async () => { try { await ses.setBgImage(it.blob); mm.close(); done(); } catch { toast('تعذّر تحميل الصورة', 'bad'); } } }, h('img', { src: it.thumb, alt: it.name, loading: 'lazy' })),
      h('div', { class: 'cbody' }, h('div', { class: 'cname', title: it.name }, it.name))))), {});
  }

  /* ---- ملصقات وأشكال ---- */
  const EMOJIS = ['😀', '😍', '😂', '😎', '🔥', '⭐', '❤️', '👍', '🎉', '✨', '💯', '📌', '⚠️', '✅', '❌', '🌟', '🌈', '☀️', '🌙', '🎵'];
  const SHAPES = [['rect', 'مربع'], ['circle', 'دائرة'], ['triangle', 'مثلث'], ['star', 'نجمة'], ['heart', 'قلب'], ['arrow', 'سهم'], ['line', 'خط']];
  function panelStickers() {
    const w = h('div', { class: 'p-sec' });
    const add = (o) => { ses.stickers.push({ x: 0.5, y: 0.5, size: 0.16, rot: 0, ...o }); ses.ssel = ses.stickers.length - 1; ses.dirty = true; renderPanel(); };
    w.append(h('h4', {}, 'رموز'), h('div', { class: 'emojis' }, EMOJIS.map((ch) => h('button', { class: 'emo', onClick: () => add({ kind: 'emoji', ch }) }, ch))),
      h('h4', {}, 'أشكال'), h('div', { class: 'row' }, h('label', { class: 'tf' }, 'اللون', (() => { const c = h('input', { type: 'color', value: stk.color, onInput: () => { stk.color = c.value; const s = ses.stickers[ses.ssel]; if (s && s.kind === 'shape') { s.color = c.value; ses.dirty = true; } } }); return c; })())),
      chips(SHAPES, null, (k) => add({ kind: 'shape', shape: k, color: stk.color, fill: stk.fill })),
      h('div', { class: 'note' }, 'اضغط على ملصق في الصورة لتحديده ثم اسحبه لتحريكه.'));
    const s = ses.stickers[ses.ssel];
    if (s) {
      w.append(h('h4', {}, 'الملصق المحدد'), slider('الحجم', 'size', s, 0.03, 0.8, (v) => Math.round(v * 100) + '%'), slider('التدوير', 'rot', s, -180, 180, (v) => v + '°'));
      if (s.kind === 'shape' && s.shape !== 'line') { const f = h('input', { type: 'checkbox', checked: s.fill, onChange: () => { s.fill = f.checked; ses.dirty = true; } }); w.append(h('label', { class: 'chk' }, f, 'تعبئة (وإلا حدّ فقط)')); }
      w.append(h('div', { class: 'row', style: { marginTop: '8px' } },
        btn('نسخ', { cls: 'sm', onClick: () => { ses.stickers.push({ ...s, x: clamp(s.x + 0.04, 0, 1), y: clamp(s.y + 0.04, 0, 1) }); ses.ssel = ses.stickers.length - 1; ses.dirty = true; renderPanel(); } }),
        btn('للأمام', { cls: 'sm', onClick: () => { ses.stickers.push(ses.stickers.splice(ses.ssel, 1)[0]); ses.ssel = ses.stickers.length - 1; ses.dirty = true; renderPanel(); } }),
        btn('حذف', { cls: 'sm bad', ic: 'trash', onClick: () => { ses.stickers.splice(ses.ssel, 1); ses.ssel = -1; ses.dirty = true; renderPanel(); } })));
    }
    return w;
  }

  /* ---- رسم حر ---- */
  function panelDraw() {
    const w = h('div', { class: 'p-sec' });
    const c = h('input', { type: 'color', value: pen.color, onInput: () => { pen.color = c.value; } });
    w.append(h('div', { class: 'note' }, 'ارسم بإصبعك أو بالفأرة مباشرة على الصورة.'),
      chips([['pen', 'قلم'], ['hl', 'تظليل']], pen.mode, (k) => { pen.mode = k; renderPanel(); }),
      h('div', { class: 'row', style: { margin: '10px 0' } }, h('label', { class: 'tf' }, 'اللون', c),
        ...['#ff3b6b', '#ffd60a', '#22d3ee', '#34d399', '#ffffff', '#000000'].map((col) => h('button', { class: 'cp-sw', style: { background: col, width: '24px', height: '24px' }, onClick: () => { pen.color = col; c.value = col; } }))),
      slider('سماكة الخط', 'size', pen, 2, 60),
      h('div', { class: 'row' }, btn('تراجع عن آخر خط', { cls: 'sm', onClick: () => { ses.strokes.pop(); ses.dirty = true; } }), btn('مسح الرسم', { cls: 'sm bad', onClick: () => { ses.strokes = []; ses.dirty = true; } })));
    return w;
  }
  /** إعادة تسمية العنصر (يبقى الامتداد كما هو) — تتبعها أسماء ملفات الإخراج تلقائياً */
  function panelName() {
    const w = h('div', { class: 'p-sec' });
    const ext = (/\.[^.]+$/.exec(item.name) || [''])[0];
    const base = item.name.slice(0, item.name.length - ext.length);
    const inp = h('input', { type: 'text', value: base, dir: 'auto', maxlength: 100, style: { flex: '1', minWidth: '0' } });
    const info = h('div', { class: 'mut', style: { fontSize: '13px', marginTop: '8px' } }, 'الاسم الحالي: ' + item.name);
    const doRename = async () => {
      const nb = cleanName(inp.value).replace(/\.+$/, '').trim();
      if (!nb) { toast('اكتب اسماً صالحاً', 'warn'); return; }
      const nn = nb + ext;
      if (nn === item.name) { toast('الاسم لم يتغيّر', 'info', 1500); return; }
      item.name = nn;
      try { await DB.put('items', item); } catch (e) { toast('تعذّر الحفظ: ' + e.message, 'bad'); return; }
      const t = m.el.querySelector('.modal-h h3'); if (t) t.textContent = 'استوديو التحرير — ' + nn;
      info.textContent = 'الاسم الحالي: ' + nn;
      toast('تمت إعادة التسمية', 'ok', 1800);
    };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') doRename(); });
    w.append(h('h4', {}, 'إعادة تسمية ' + (ses.kind === 'video' ? 'الفيديو' : 'الصورة')),
      h('div', { class: 'row' }, inp, h('span', { class: 'mut', dir: 'ltr' }, ext)),
      h('div', { class: 'row', style: { marginTop: '8px' } }, btn('حفظ الاسم', { cls: 'primary', ic: 'edit', onClick: doRename })),
      info, h('div', { class: 'note' }, 'يظهر الاسم الجديد في المكتبة، وتستخدمه ملفات الإخراج والتنزيل. النسخة المكتوبة سابقاً على القرص تبقى باسمها القديم.'));
    return w;
  }
  function panelFilters() {
    const w = h('div', { class: 'p-sec' });
    if (!HAS_FILTER) w.append(h('div', { class: 'warnbox' }, 'متصفحك لا يدعم الفلاتر على اللوحة (مثل Safari)، استخدم Chrome أو Edge أو Firefox للحصول على الفلاتر.'));
    w.append(h('h4', {}, 'فلاتر جاهزة'), h('div', { class: 'presets' }, FILTER_PRESETS.map((p) => h('button', { class: 'preset', onClick: () => { Object.assign(ses.f, DEF_F, p.f); ses.dirty = true; renderPanel(); } }, p.name))), h('h4', {}, 'ضبط يدوي'));
    SLIDERS.forEach(([key, label, min, max]) => {
      const val = h('span', { class: 'val' }, ses.f[key]);
      const inp = h('input', { type: 'range', min, max, value: ses.f[key], onInput: () => { ses.f[key] = +inp.value; val.textContent = inp.value; ses.dirty = true; } });
      w.append(h('label', { class: 'slider' }, h('span', {}, label), val, inp));
    });
    return w;
  }
  function panelTransform() {
    const ch = () => { ses.dirty = true; size(); };
    return h('div', { class: 'p-sec' }, h('h4', {}, 'تدوير وقلب'),
      h('div', { class: 'row' },
        btn('يسار', { ic: 'rotL', onClick: () => { ses.rot = (ses.rot + 3) % 4; ch(); } }), btn('يمين', { ic: 'rotR', onClick: () => { ses.rot = (ses.rot + 1) % 4; ch(); } }),
        btn('قلب أفقي', { ic: 'flipH', onClick: () => { ses.fx = !ses.fx; ch(); } }),
        btn('قلب رأسي', { ic: 'flipH', onClick: () => { ses.fy = !ses.fy; ch(); } })),
      h('h4', {}, 'تقويم الأفق'), slider('الزاوية', 'angle', ses, -45, 45, (v) => v + '°', ch),
      h('div', { style: { marginTop: '14px' } }, btn('إعادة الضبط', { cls: 'sm', onClick: () => { ses.rot = 0; ses.fx = ses.fy = false; ses.angle = 0; ch(); renderPanel(); } })));
  }
  function panelText() {
    const w = h('div', { class: 'p-sec' });
    w.append(btn('إضافة نص', { cls: 'primary', ic: 'plus', onClick: () => {
      ses.texts.push({ text: 'نص جديد', x: 0.5, y: 0.5, size: 0.07, color: '#ffffff', font: 'Tahoma', bold: true, stroke: true, strokeColor: '#000000', shadow: true });
      ses.sel = ses.texts.length - 1; ses.dirty = true; renderPanel();
    } }), h('div', { class: 'note' }, 'اسحب النص على المعاينة لتحريكه.'));
    w.append(...ses.texts.map((t, i) => h('div', { class: 'listrow' + (i === ses.sel ? ' on' : ''), onClick: () => { ses.sel = i; ses.dirty = true; renderPanel(); } }, h('span', {}, String(t.text).split('\n')[0].slice(0, 24) || '(فارغ)'), ibtn('trash', 'حذف', (e) => { e.stopPropagation(); ses.texts.splice(i, 1); ses.sel = -1; ses.dirty = true; renderPanel(); }, 'danger'))));
    const t = ses.texts[ses.sel];
    if (t) {
      const upd = () => { ses.dirty = true; };
      const ta = h('textarea', { onInput: () => { t.text = ta.value; upd(); } }); ta.value = t.text;
      const size2 = h('input', { type: 'range', min: 2, max: 25, value: Math.round(t.size * 100), onInput: () => { t.size = size2.value / 100; upd(); } });
      const col = h('input', { type: 'color', value: t.color, onInput: () => { t.color = col.value; upd(); } });
      const scol = h('input', { type: 'color', value: t.strokeColor, onInput: () => { t.strokeColor = scol.value; upd(); } });
      const chk = (label, key) => { const c = h('input', { type: 'checkbox', checked: !!t[key], onChange: () => { t[key] = c.checked; upd(); } }); return h('label', { class: 'chk' }, c, label); };
      w.append(h('h4', {}, 'تنسيق النص المحدد'), ta,
        h('label', { class: 'slider' }, h('span', {}, 'الحجم'), h('span', {}), size2),
        h('div', { class: 'row' }, h('label', { class: 'tf' }, 'اللون', col), h('label', { class: 'tf' }, 'لون الحدّ', scol)),
        h('div', { class: 'field', style: { marginTop: '10px' } }, h('span', {}, 'الخط'), sel(FONTS, t.font, (v) => { t.font = v; upd(); })),
        h('div', { class: 'row' }, chk('عريض', 'bold'), chk('حدّ', 'stroke'), chk('ظل', 'shadow')));
    }
    return w;
  }
  function panelHide() {
    const w = h('div', { class: 'p-sec' });
    w.append(h('div', { class: 'note' }, 'ارسم مستطيلاً فوق أي منطقة على المعاينة لتمويهها أو تبكيلها: وجه، رقم، اسم مستخدم، أو أي شعار/علامة على محتوى تملكه. الأداة تُغطي المنطقة فقط ولا تعيد بناء الخلفية المخفية.'),
      h('div', { class: 'field' }, h('span', {}, 'نوع الإخفاء'), sel([['blur', 'تمويه (ضبابية)'], ['pixel', 'تبكيل (بكسلة)']], hideOpts.mode, (v) => { hideOpts.mode = v; })));
    const pv = h('b', {}, hideOpts.p + '%');
    const pr = h('input', { type: 'range', min: 10, max: 100, value: hideOpts.p, onInput: () => { hideOpts.p = +pr.value; pv.textContent = pr.value + '%'; } });
    w.append(h('label', { class: 'slider' }, h('span', {}, 'قوة الإخفاء للمناطق الجديدة'), pv, pr), h('h4', {}, `المناطق (${ses.regions.length})`));
    ses.regions.forEach((r, i) => w.append(h('div', { class: 'listrow', style: { cursor: 'default' } },
      h('span', {}, `${i + 1}. ${r.mode === 'blur' ? 'تمويه' : 'تبكيل'} ${r.p}%`),
      ibtn('trash', 'حذف المنطقة', () => { ses.regions.splice(i, 1); ses.dirty = true; renderPanel(); }, 'danger'))));
    if (ses.regions.length) w.append(btn('مسح الكل', { cls: 'sm bad', onClick: () => { ses.regions = []; ses.dirty = true; renderPanel(); } }));
    return w;
  }

  drawTabs(); renderPanel();
  requestAnimationFrame(() => { size(); loop(); });
}
function videoControls(ses) {
  const v = ses.src;
  const pb = ibtn('play', 'تشغيل/إيقاف', () => { v.paused ? v.play() : v.pause(); });
  const seek = h('input', { type: 'range', min: 0, max: 1000, value: 0, onInput: () => { if (isFinite(v.duration)) v.currentTime = (seek.value / 1000) * v.duration; } });
  const time = h('time', {}, '0:00 / 0:00');
  const mb = ibtn('mute', 'الصوت', () => { v.muted = !v.muted; mb.replaceChildren(icon(v.muted ? 'mute' : 'volume', 17)); });
  v.muted = true;
  v.addEventListener('play', () => pb.replaceChildren(icon('pause', 17)));
  v.addEventListener('pause', () => pb.replaceChildren(icon('play', 17)));
  v.addEventListener('timeupdate', () => { if (ses.trim && !v.paused && v.currentTime >= ses.trim.b) { v.pause(); v.currentTime = ses.trim.a; } if (isFinite(v.duration) && v.duration) seek.value = Math.round((v.currentTime / v.duration) * 1000); time.textContent = `${fmtDur(v.currentTime)} / ${fmtDur(v.duration)}`; });
  return h('div', { class: 'vctl' }, pb, seek, time, mb);
}

/* ---------------- صفحة الاستوديو (اختيار عنصر) ---------------- */
function viewStudioPicker(root) {
  root.append(h('div', { class: 'page-h' }, h('div', {}, h('h2', {}, 'استوديو التحرير'), h('p', { class: 'mut', style: { margin: '4px 0 0' } }, 'اختر صورة أو فيديو لتطبيق الفلاتر والتدوير والقلب وإضافة النصوص وتمويه المناطق.')), btn('كولاج الصور', { cls: 'primary', ic: 'image', onClick: openCollage })));
  if (!mediaItems().length) { root.append(empty('لا توجد عناصر', 'أضف صوراً أو فيديوهات إلى المكتبة أولاً.')); return; }
  root.append(h('div', { class: 'grid' }, mediaItems().map((it) => h('div', { class: 'card' },
    h('div', { class: 'thumb', onClick: () => openStudio(it) }, h('img', { src: it.thumb, alt: it.name, loading: 'lazy' }), h('span', { class: 'badge' }, icon(it.type === 'video' ? 'video' : 'image', 13), it.type === 'video' ? 'فيديو' : 'صورة')),
    h('div', { class: 'cbody' }, h('div', { class: 'cname', title: it.name }, it.name)),
    h('div', { class: 'actions' }, btn('تحرير', { ic: 'edit', cls: 'sm', onClick: () => openStudio(it) }))))));
}

/* ---------------- مركز المشاركة وإعادة النشر ---------------- */
function viewShare(root) {
  root.append(h('div', { class: 'page-h' }, h('div', {}, h('h2', {}, 'مركز المشاركة وإعادة النشر'), h('p', { class: 'mut', style: { margin: '4px 0 0' } }, 'جهّز أي عنصر بقياس المنصة المناسبة وبصيغة نظيفة بلا بيانات وصفية، ثم نزّله أو شاركه.'))));
  if (!mediaItems().length) { root.append(empty('لا توجد عناصر', 'أضف صوراً أو فيديوهات إلى المكتبة أولاً.')); return; }
  const list = h('div', { class: 'share-list' }), right = h('div'), wrap = h('div', { class: 'share' }, list, right);
  root.append(wrap);
  let ses = null, token = 0;
  S.cleanup = () => { token++; if (ses) ses.dispose(); ses = null; };
  list.append(...mediaItems().map((it) => h('button', { class: 'share-item', 'data-id': it.id, onClick: () => pick(it.id) }, h('img', { src: it.thumb, alt: '' }), h('span', {}, it.name))));
  async function pick(id) {
    const my = ++token; S.shareId = id;
    $$('.share-item', list).forEach((n) => n.classList.toggle('on', n.dataset.id === id));
    if (ses) { ses.dispose(); ses = null; }
    right.replaceChildren(h('p', { class: 'mut' }, 'جارٍ التحميل…'));
    const it = mediaItems().find((i) => i.id === id), s = new Session(it);
    try { await s.load(); } catch (e) { if (my === token) right.replaceChildren(h('p', { class: 'mut' }, e.message)); s.dispose(); return; }
    if (my !== token) { s.dispose(); return; }
    ses = s;
    const ui = exportUI(s, { preview: true });
    right.replaceChildren(h('div', { class: 'share-main' }, ui.pv, ui));
  }
  pick(mediaItems().some((i) => i.id === S.shareId) ? S.shareId : mediaItems()[0].id);
}
