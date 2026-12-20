'use strict';
/* =====================================================================
   محرّك معالجة الصور المحلي للاستوديو (بدون أي رفع أو مكتبات خارجية)
   إزالة الخلفية، العصا السحرية، تنعيم الحواف، تحسين تلقائي، توضيح
   كل العمليات تجري على جهازك داخل المتصفح.
   ===================================================================== */
const FX = {
  /** مسافة لونية تقريبية قريبة من إدراك العين (redmean) — المدى 0..~765 */
  dist(r1, g1, b1, r2, g2, b2) {
    const rm = (r1 + r2) / 2, dr = r1 - r2, dg = g1 - g2, db = b1 - b2;
    return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db);
  },
  /** تحويل شريط التحمّل (1..100) إلى عتبة مسافة */
  thr(tol) { return tol * 3.2; },

  /** ألوان الخلفية المرجّحة من حواف الصورة: أكثر ≤3 ألوان تكراراً */
  borderPalette(d, w, h) {
    const buckets = new Map(); let total = 0;
    const take = (x, y) => {
      const o = (y * w + x) * 4; if (d[o + 3] < 8) return;
      const k = ((d[o] >> 4) << 8) | ((d[o + 1] >> 4) << 4) | (d[o + 2] >> 4);
      let b = buckets.get(k); if (!b) { b = { n: 0, r: 0, g: 0, b: 0 }; buckets.set(k, b); }
      b.n++; b.r += d[o]; b.g += d[o + 1]; b.b += d[o + 2]; total++;
    };
    const band = Math.min(2, Math.floor(Math.min(w, h) / 4));
    for (let t = 0; t <= band; t++) {
      for (let x = 0; x < w; x += 2) { take(x, t); take(x, h - 1 - t); }
      for (let y = 0; y < h; y += 2) { take(t, y); take(w - 1 - t, y); }
    }
    const top = [...buckets.values()].sort((a, b) => b.n - a.n).slice(0, 3).filter((b) => b.n >= total * 0.08);
    return { pal: top.map((b) => [b.r / b.n, b.g / b.n, b.b / b.n]), total };
  },

  /** تعبئة فيضية 4-اتجاهات. تُرجع قناعاً (1 = خلفية). seeds: فهارس بكسلات البداية */
  fill(d, w, h, pal, thr, seeds) {
    const n = w * h, mask = new Uint8Array(n), q = new Int32Array(n); let qh = 0, qt = 0;
    const np = pal.length;
    const ok = (i) => {
      const o = i * 4; if (d[o + 3] < 8) return true;
      for (let k = 0; k < np; k++) { const c = pal[k]; if (FX.dist(d[o], d[o + 1], d[o + 2], c[0], c[1], c[2]) <= thr) return true; }
      return false;
    };
    const push = (i) => { if (!mask[i] && ok(i)) { mask[i] = 1; q[qt++] = i; } };
    for (const s of seeds) push(s);
    while (qh < qt) {
      const i = q[qh++], x = i % w;
      if (x > 0) push(i - 1); if (x < w - 1) push(i + 1); if (i >= w) push(i - w); if (i < n - w) push(i + w);
    }
    return mask;
  },
  /** كل البكسلات المشابهة للّون (دون اشتراط الاتصال) */
  fillGlobal(d, w, h, pal, thr) {
    const n = w * h, mask = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const o = i * 4; if (d[o + 3] < 8) { mask[i] = 1; continue; }
      for (const c of pal) if (FX.dist(d[o], d[o + 1], d[o + 2], c[0], c[1], c[2]) <= thr) { mask[i] = 1; break; }
    }
    return mask;
  },

  /** إزالة تلقائية: تعبئة من كل حواف الصورة بألوان الخلفية المقدَّرة */
  autoMask(id, tol) {
    const { width: w, height: h, data: d } = id;
    const { pal } = FX.borderPalette(d, w, h);
    if (!pal.length) return { ok: false, msg: 'لم أجد لوناً ثابتاً على حواف الصورة. جرّب العصا السحرية على الخلفية.' };
    const seeds = [];
    for (let x = 0; x < w; x++) { seeds.push(x, (h - 1) * w + x); }
    for (let y = 0; y < h; y++) { seeds.push(y * w, y * w + w - 1); }
    const mask = FX.fill(d, w, h, pal, FX.thr(tol), seeds);
    let c = 0; for (let i = 0; i < mask.length; i++) c += mask[i];
    const pct = c / mask.length;
    if (pct < 0.02) return { ok: false, msg: 'الخلفية غير متجانسة بما يكفي لإزالتها تلقائياً. ارفع «التحمّل» أو استخدم العصا السحرية والممحاة.' };
    if (pct > 0.985) return { ok: false, msg: 'التحمّل عالٍ جداً: اختفت الصورة كلها تقريباً. خفّضه قليلاً.' };
    return { ok: true, mask, pct };
  },
  /** العصا السحرية: لون النقطة المضغوطة (متوسط 3×3) */
  wandMask(id, x, y, tol, global) {
    const { width: w, height: h, data: d } = id;
    x = Math.round(clamp(x, 0, w - 1)); y = Math.round(clamp(y, 0, h - 1));
    let r = 0, g = 0, b = 0, n = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const xx = x + i, yy = y + j; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      const o = (yy * w + xx) * 4; if (d[o + 3] < 8) continue; r += d[o]; g += d[o + 1]; b += d[o + 2]; n++;
    }
    if (!n) return { ok: false, msg: 'هذه المنطقة محذوفة أصلاً.' };
    const pal = [[r / n, g / n, b / n]], thr = FX.thr(tol);
    const mask = global ? FX.fillGlobal(d, w, h, pal, thr) : FX.fill(d, w, h, pal, thr, [y * w + x]);
    return { ok: true, mask };
  },

  /** حذف جزر المقدّمة الصغيرة (بقع متناثرة) بعد الإزالة التلقائية */
  dropSpecks(mask, w, h, minArea) {
    const n = w * h, seen = new Uint8Array(n), q = new Int32Array(n);
    for (let s = 0; s < n; s++) {
      if (mask[s] || seen[s]) continue;
      let qh = 0, qt = 0; q[qt++] = s; seen[s] = 1;
      while (qh < qt) {
        const i = q[qh++], x = i % w;
        const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i >= w ? i - w : -1, i < n - w ? i + w : -1];
        for (const j of nb) if (j >= 0 && !mask[j] && !seen[j]) { seen[j] = 1; q[qt++] = j; }
      }
      if (qt < minArea) for (let k = 0; k < qt; k++) mask[q[k]] = 1;
    }
  },
  /** تقليص حدود المقدّمة k بكسل (يزيل الهالة الملوّنة حول الحواف) */
  shrink(fg, w, h, k) {
    let cur = fg;
    for (let it = 0; it < k; it++) {
      const nx = new Uint8Array(cur.length);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x;
        nx[i] = cur[i] && (x === 0 || cur[i - 1]) && (x === w - 1 || cur[i + 1]) && (y === 0 || cur[i - w]) && (y === h - 1 || cur[i + w]) ? 1 : 0;
      }
      cur = nx;
    }
    return cur;
  },
  /** تنعيم ألفا بمتوسّط صندوقي مزدوج (يعطي حافة ناعمة بلا تسنّن) */
  feather(fg, w, h, r) {
    const a = new Float32Array(fg.length); for (let i = 0; i < a.length; i++) a[i] = fg[i] * 255;
    if (r < 1) return a;
    const tmp = new Float32Array(a.length);
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < h; y++) { // أفقي
        let sum = 0, cnt = 0; const row = y * w;
        for (let x = -r; x <= r; x++) { const xx = clamp(x, 0, w - 1); sum += a[row + xx]; cnt++; }
        for (let x = 0; x < w; x++) {
          tmp[row + x] = sum / cnt;
          sum += a[row + clamp(x + r + 1, 0, w - 1)] - a[row + clamp(x - r, 0, w - 1)];
        }
      }
      for (let x = 0; x < w; x++) { // رأسي
        let sum = 0, cnt = 0;
        for (let y = -r; y <= r; y++) { sum += tmp[clamp(y, 0, h - 1) * w + x]; cnt++; }
        for (let y = 0; y < h; y++) {
          a[y * w + x] = sum / cnt;
          sum += tmp[clamp(y + r + 1, 0, h - 1) * w + x] - tmp[clamp(y - r, 0, h - 1) * w + x];
        }
      }
    }
    return a;
  },
  /** يطبّق قناع الخلفية على ألفا الصورة (يبقي الشفافية السابقة) */
  applyMask(id, mask, o = {}) {
    const { width: w, height: h, data: d } = id;
    if (o.clean) FX.dropSpecks(mask, w, h, Math.max(30, Math.round(w * h * 0.0008)));
    let fg = new Uint8Array(mask.length); for (let i = 0; i < fg.length; i++) fg[i] = mask[i] ? 0 : 1;
    if (o.shrink) fg = FX.shrink(fg, w, h, o.shrink);
    const a = FX.feather(fg, w, h, o.feather || 0);
    for (let i = 0; i < a.length; i++) { const k = i * 4 + 3; d[k] = Math.min(d[k], Math.round(a[i])); }
  },

  /** تحسين تلقائي: يقدّر السطوع والتباين والتشبّع من المدرّج اللوني */
  autoEnhance(img, iw, ih) {
    const k = 96 / Math.max(iw, ih), w = Math.max(8, Math.round(iw * k)), h = Math.max(8, Math.round(ih * k));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data, hist = new Uint32Array(256);
    let sum = 0, sat = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 8) continue;
      const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
      const l = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
      hist[l]++; sum += l; n++; sat += mx ? (mx - mn) / mx : 0;
    }
    if (!n) return { brightness: 100, contrast: 100, saturate: 100 };
    let acc = 0, lo = 0, hi = 255;
    for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= n * 0.01) { lo = i; break; } }
    acc = 0; for (let i = 255; i >= 0; i--) { acc += hist[i]; if (acc >= n * 0.01) { hi = i; break; } }
    const mean = sum / n / 255, range = Math.max(40, hi - lo) / 255;
    return {
      brightness: Math.round(clamp(100 * 0.47 / Math.max(0.12, mean), 75, 145)),
      contrast: Math.round(clamp(100 * 0.9 / range, 92, 150)),
      saturate: Math.round(clamp(100 + (0.35 - sat / n) * 60, 100, 135)),
    };
  },

  /** توضيح (Unsharp) على سياق لوحة */
  sharpen(ctx, W, H, amount) {
    const a = (amount / 100) * 0.9; if (a <= 0) return;
    const id = ctx.getImageData(0, 0, W, H), s = id.data, o = new Uint8ClampedArray(s);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = (y * W + x) * 4;
      for (let c = 0; c < 3; c++) {
        const v = s[i + c];
        o[i + c] = v + a * (4 * v - s[i + c - 4] - s[i + c + 4] - s[i + c - W * 4] - s[i + c + W * 4]);
      }
    }
    id.data.set(o); ctx.putImageData(id, 0, 0);
  },
};
