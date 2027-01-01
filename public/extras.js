/* إضافات: الساعة والتاريخ • مواقع التواصل • تنعيم المنزلقات (يسار ← يمين) */
'use strict';
ICONS.clock = '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>';
ICONS.share2 = '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.2 11l7.6-4M8.2 13l7.6 4"/>';

/* ---------- المنزلقات: تعبئة التقدّم من اليسار ---------- */
function rangeFill(el) {
  const mn = +el.min || 0, mx = el.max === '' ? 100 : +el.max, v = +el.value;
  const p = mx > mn ? Math.max(0, Math.min(100, ((v - mn) / (mx - mn)) * 100)) : 0;
  const s = p.toFixed(1) + '%';
  if (el.style.getPropertyValue('--p') !== s) el.style.setProperty('--p', s);
}
document.addEventListener('input', (e) => { if (e.target && e.target.type === 'range') rangeFill(e.target); }, true);
setInterval(() => { document.querySelectorAll('input[type=range]').forEach(rangeFill); }, 250);

/* ---------- الساعة والتاريخ ---------- */
const CLOCK_DEF = { show: true, face: 'both', sec: true, h24: false, date: true, cal: 'greg', zone: '' };
const Clock = {
  el: null, timer: null,
  cfg() { S.settings.clock = Object.assign({}, CLOCK_DEF, S.settings.clock || {}); return S.settings.clock; },
  lang() { return (document.documentElement.lang || 'ar').split('-')[0]; },
  init() {
    this.el = h('div', { class: 'clock', role: 'button', tabindex: 0, title: 'خيارات الساعة والتاريخ', onClick: () => this.options() });
    this.el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.options(); } });
    const bar = document.querySelector('.topbar'), anchor = bar.querySelector('.icon-btn');
    bar.insertBefore(this.el, anchor);
    this.build(); clearInterval(this.timer); this.timer = setInterval(() => this.tick(), 500);
  },
  parts(d) {
    const c = this.cfg(), lg = this.lang(), tz = c.zone || undefined;
    const base = lg === 'ar' ? 'ar-u-nu-latn' : lg;
    const t = new Intl.DateTimeFormat(base, { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: !c.h24, timeZone: tz }).formatToParts(d);
    const get = (ty) => (t.find((x) => x.type === ty) || {}).value || '';
    const g = new Intl.DateTimeFormat(base, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: tz }).format(d);
    const hj = new Intl.DateTimeFormat((lg === 'ar' ? 'ar' : lg) + '-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: tz }).format(d);
    const num = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23', timeZone: tz }).formatToParts(d);
    const n = (ty) => +(num.find((x) => x.type === ty) || {}).value || 0;
    return { h: get('hour'), m: get('minute'), s: get('second'), ap: get('dayPeriod'), greg: g, hij: hj, H: n('hour'), M: n('minute'), S: n('second') };
  },
  analog(p) {
    const ang = { h: ((p.H % 12) + p.M / 60) * 30, m: (p.M + p.S / 60) * 6, s: p.S * 6 };
    const hand = (a, len, w, col) => `<line x1="50" y1="50" x2="50" y2="${50 - len}" stroke="${col}" stroke-width="${w}" stroke-linecap="round" transform="rotate(${a} 50 50)"/>`;
    let ticks = ''; for (let i = 0; i < 12; i++) ticks += `<line x1="50" y1="7" x2="50" y2="${i % 3 ? 11 : 14}" stroke="#cfd3ff" stroke-width="${i % 3 ? 1.5 : 2.5}" transform="rotate(${i * 30} 50 50)"/>`;
    return `<svg viewBox="0 0 100 100" width="100%" height="100%"><circle cx="50" cy="50" r="47" fill="#0b0d17" stroke="rgba(255,255,255,.35)" stroke-width="2"/>${ticks}${hand(ang.h, 24, 4, '#fff')}${hand(ang.m, 34, 3, '#cfd3ff')}${this.cfg().sec ? hand(ang.s, 38, 1.4, '#22d3ee') : ''}<circle cx="50" cy="50" r="3" fill="#22d3ee"/></svg>`;
  },
  build() {
    const c = this.cfg(); this.el.replaceChildren();
    this.el.classList.toggle('off', !c.show);
    if (!c.show) { this.el.append(icon('clock', 17)); this.dig = this.dt = this.an = null; return; }
    if (c.face !== 'analog') {
      this.dig = h('div', { class: 'clk-t' }); this.dt = c.date ? h('div', { class: 'clk-d' }) : null;
      this.el.append(h('div', { class: 'clk-txt' }, this.dig, this.dt));
    } else { this.dig = null; this.dt = c.date ? h('div', { class: 'clk-d' }) : null; }
    this.an = c.face !== 'digital' ? h('div', { class: 'clk-a' }) : null;
    if (this.an) this.el.append(this.an);
    if (!this.dig && this.dt) this.el.prepend(h('div', { class: 'clk-txt' }, this.dt));
    this.tick();
  },
  tick() {
    const c = this.cfg(); if (!c.show) return;
    const p = this.parts(new Date());
    if (this.dig) {
      this.dig.replaceChildren(`${p.h}:${p.m}`, c.sec ? h('span', { class: 'clk-s' }, ':' + p.s) : '', p.ap && !c.h24 ? h('span', { class: 'clk-ap' }, ' ' + p.ap) : '');
    }
    if (this.dt) this.dt.textContent = c.cal === 'hijri' ? p.hij : c.cal === 'both' ? p.greg + ' • ' + p.hij : p.greg;
    if (this.an) this.an.innerHTML = this.analog(p);
  },
  options() {
    const c = this.cfg(), box = h('div', { class: 'p-sec' });
    const apply = async () => { await save('settings'); this.build(); draw(); };
    const row = (label, ctl) => h('label', { class: 'field' }, h('span', {}, label), ctl);
    const chk = (k) => { const i = h('input', { type: 'checkbox', checked: !!c[k], onChange: () => { c[k] = i.checked; apply(); } }); return i; };
    const zones = [['', 'توقيت جهازك']].concat([['Asia/Riyadh', 'الرياض'], ['Asia/Dubai', 'دبي'], ['Africa/Cairo', 'القاهرة'], ['Europe/Istanbul', 'إسطنبول'], ['Europe/London', 'لندن'], ['Europe/Paris', 'باريس'], ['America/New_York', 'نيويورك'], ['Asia/Tokyo', 'طوكيو']]);
    function draw() {
      box.replaceChildren(
        row('عرض الساعة والتاريخ', chk('show')),
        h('div', { style: { opacity: c.show ? 1 : .45, pointerEvents: c.show ? '' : 'none' } },
          row('شكل الساعة', sel([['both', 'رقمية + عقارب'], ['digital', 'رقمية فقط'], ['analog', 'عقارب فقط']], c.face, (v) => { c.face = v; apply(); })),
          row('إظهار الثواني', chk('sec')),
          row('نظام 24 ساعة', chk('h24')),
          row('إظهار التاريخ', chk('date')),
          row('نوع التقويم', sel([['greg', 'ميلادي'], ['hijri', 'هجري'], ['both', 'الاثنان']], c.cal, (v) => { c.cal = v; apply(); })),
          row('المنطقة الزمنية', sel(zones, c.zone, (v) => { c.zone = v; apply(); }))),
        h('div', { class: 'note' }, 'اضغط على الساعة في أي وقت لفتح هذه الخيارات.'));
    }
    draw(); modal('الساعة والتاريخ', box);
  },
};

/* ---------- مواقع التواصل ---------- */
const SOCIAL = [
  ['Facebook', 'https://www.facebook.com/', '#1877f2', 'f'], ['Instagram', 'https://www.instagram.com/', '#e1306c', 'IG'],
  ['Messenger', 'https://www.messenger.com/', '#a033ff', 'm'], ['TikTok', 'https://www.tiktok.com/', '#111', '♪'],
  ['YouTube', 'https://www.youtube.com/', '#e62117', '▶'], ['X', 'https://x.com/', '#000', 'X'],
  ['WhatsApp', 'https://web.whatsapp.com/', '#25d366', 'W'], ['Telegram', 'https://web.telegram.org/', '#229ed9', 'T'],
  ['Snapchat', 'https://www.snapchat.com/', '#fffc00', 'S'], ['LinkedIn', 'https://www.linkedin.com/', '#0a66c2', 'in'], ['Pinterest', 'https://www.pinterest.com/', '#e60023', 'P'],
];
const socCfg = () => (S.settings.social = Object.assign({ open: 'window', urls: {}, hidden: [], custom: [] }, S.settings.social || {}));
const safeHttp = (u) => { try { const x = new URL(/^https?:\/\//i.test(u) ? u : 'https://' + u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };
function socialBadge(c, l, size = 22) {
  return h('i', { class: 'sbadge', style: { background: c, width: size + 'px', height: size + 'px', fontSize: Math.round(size * .5) + 'px', color: c === '#fffc00' ? '#111' : '#fff' } }, l);
}
function openSocial(name, url) {
  const u = safeHttp(url); if (!u) { toast('الرابط غير صالح', 'bad'); return; }
  if (socCfg().open === 'tab') window.open(u, '_blank', 'noopener');
  else window.open(u, 'sl_' + name, 'popup=yes,width=460,height=860,noopener');
}
function socialChip() {
  const c = socCfg(), shown = SOCIAL.filter((s) => !c.hidden.includes(s[0])).slice(0, 4);
  return h('button', { class: 'hero-tab social', title: 'مواقع التواصل', onClick: openSocialPanel }, ...shown.map((s) => socialBadge(s[2], s[3], 20)), shown.length ? null : icon('share2', 15));
}
function openSocialPanel() {
  const c = socCfg(), box = h('div', { class: 'p-sec' });
  let editing = false;
  const draw = () => {
    const all = SOCIAL.map((s) => ({ n: s[0], u: c.urls[s[0]] || s[1], c: s[2], l: s[3], b: true })).concat(c.custom.map((x, i) => ({ n: x.name, u: x.url, c: '#475569', l: (x.name || '?')[0].toUpperCase(), i, b: false })));
    const vis = all.filter((a) => !c.hidden.includes(a.n));
    box.replaceChildren(
      h('div', { class: 'row' }, h('span', { class: 'mut' }, 'يُفتح الموقع في'), sel([['window', 'نافذة منبثقة'], ['tab', 'تبويب جديد']], c.open, async (v) => { c.open = v; await save('settings'); })),
      h('div', { class: 'soc-grid' }, vis.map((a) => h('button', { class: 'soc-tile', onClick: () => openSocial(a.n, a.u) }, socialBadge(a.c, a.l, 38), h('span', {}, a.n)))),
      h('div', { class: 'note' }, 'تُفتح المواقع في نافذتها الخاصة وبحسابك المسجَّل في المتصفح؛ لا يحفظ التطبيق أي كلمات مرور. بعض المواقع تمنع تضمينها داخل صفحة أخرى، لذلك لا تُعرض داخل المكتبة نفسها.'),
      btn(editing ? 'تم' : 'تخصيص الحسابات والروابط', { ic: 'gear', onClick: () => { editing = !editing; draw(); } }),
      editing ? h('div', { class: 'soc-edit' },
        ...all.map((a) => {
          const on = h('input', { type: 'checkbox', checked: !c.hidden.includes(a.n), onChange: async () => { c.hidden = on.checked ? c.hidden.filter((x) => x !== a.n) : c.hidden.concat(a.n); await save('settings'); Hero.refresh(true); } });
          const url = h('input', { type: 'text', dir: 'ltr', value: a.u, placeholder: 'https://…/اسم_حسابك', onChange: async () => {
            const v = safeHttp(url.value); if (!v) { toast('الرابط غير صالح', 'bad'); url.value = a.u; return; }
            if (a.b) { const d = SOCIAL.find((s) => s[0] === a.n)[1]; if (v === d) delete c.urls[a.n]; else c.urls[a.n] = v; } else c.custom[a.i].url = v;
            await save('settings'); } });
          return h('div', { class: 'soc-row' }, on, socialBadge(a.c, a.l, 24), h('b', {}, a.n), url,
            a.b ? null : h('button', { class: 'icon-btn danger', title: 'حذف', onClick: async () => { c.custom.splice(a.i, 1); await save('settings'); draw(); } }, icon('x', 14)));
        }),
        (() => {
          const nm = h('input', { type: 'text', placeholder: 'اسم الموقع' }), ur = h('input', { type: 'text', dir: 'ltr', placeholder: 'https://…' });
          return h('div', { class: 'soc-row add' }, nm, ur, btn('إضافة', { cls: 'primary sm', onClick: async () => {
            const v = safeHttp(ur.value); if (!nm.value.trim() || !v) { toast('أدخل اسماً ورابطاً صحيحاً', 'bad'); return; }
            c.custom.push({ name: nm.value.trim().slice(0, 24), url: v }); await save('settings'); draw(); } }));
        })()) : null);
  };
  draw(); const m = modal('مواقع التواصل', box, { onClose: () => Hero.refresh(true) }); return m;
}

/* ---------- تشخيص أخطاء الفيديو: يُظهر سبب العطل بدل الصمت ---------- */
(function () {
  const NAMES = { 1: 'أُلغي التحميل', 2: 'خطأ في الشبكة/القراءة', 3: 'تعذّر فك الترميز (الترميز غير مدعوم على هذا الجهاز)', 4: 'صيغة الفيديو غير مدعومة' };
  let last = 0;
  document.addEventListener('error', (e) => {
    const v = e.target; if (!v || v.tagName !== 'VIDEO' || !v.error) return;
    window.__videoErrors = (window.__videoErrors || []).concat([{ code: v.error.code, msg: v.error.message, src: String(v.currentSrc || v.src).slice(0, 40), t: Date.now() }]).slice(-10);
    if (Date.now() - last < 6000) return; last = Date.now();
    if (typeof toast === 'function') toast('تعذّر تشغيل الفيديو: ' + (NAMES[v.error.code] || ('رمز ' + v.error.code)) + (v.error.message ? ' — ' + v.error.message : ''), 'bad', 9000);
  }, true);
  window.addEventListener('unhandledrejection', (e) => { const m = String((e.reason && e.reason.message) || e.reason || ''); if (/video|media|record|codec|play/i.test(m) && typeof toast === 'function') toast('خطأ في الوسائط: ' + m.slice(0, 140), 'bad', 9000); });
})();

/* ---------- منتقي الوسائط: ثلاثة أعمدة بنمط البطاقات العمودية مع علامة اختيار ---------- */
function mediaPicker(o) {
  const items = o.items || [], multi = !!o.multi, sel = new Map();
  (o.selected || []).forEach((id) => { const it = items.find((x) => x.id === id); if (it) sel.set(id, it); });
  const used = new Set(o.used || []);
  const count = h('span', {});
  const tiles = new Map();
  const ok = btn('', { cls: 'primary', ic: 'check' });
  const refreshAll = () => {
    tiles.forEach((t, id) => { const on = sel.has(id); t.classList.toggle('picked', on); const ck = t.querySelector('.pk-check'); ck.textContent = on ? (multi ? String([...sel.keys()].indexOf(id) + 1) : '✓') : ''; });
    ok.replaceChildren(icon('check', 16), multi ? ` تم (${sel.size})` : ' تم');
    ok.disabled = multi && !sel.size;
  };
  const tile = (it) => {
    const ext = extOf(it.name).toUpperCase();
    const el = h('div', { class: 'reel pk', onClick: () => {
      if (!multi) { sel.clear(); sel.set(it.id, it); mm.close(); o.onDone([it]); return; }
      if (sel.has(it.id)) sel.delete(it.id); else if (!o.max || sel.size < o.max) sel.set(it.id, it); else toast('الحد الأقصى ' + o.max + ' صور', 'info');
      refreshAll();
    } },
      h('img', { src: it.thumb, alt: it.name, loading: 'lazy' }),
      it.type === 'video' ? h('span', { class: 'rl-play' }, icon('play', 16)) : null,
      h('span', { class: 'pk-check' }),
      used.has(it.id) ? h('span', { class: 'pk-used' }, 'مستخدمة') : null,
      h('div', { class: 'rl-info' }, h('div', { class: 'rl-title', dir: 'auto' }, baseName(it.name)),
        h('div', { class: 'rl-meta' }, it.type === 'video' ? h('span', { dir: 'ltr' }, fmtDur(it.dur)) : h('span', { dir: 'ltr' }, it.w ? `${it.w}×${it.h}` : ext))));
    tiles.set(it.id, el); return el;
  };
  const head = h('div', { class: 'pk-head' }, h('span', { class: 'mut' }, o.hint || (multi ? 'اضغط على الصور لاختيارها — الرقم يدل على ترتيب الوضع.' : 'اضغط على العنصر لاختياره.')),
    multi ? h('span', { class: 'row' }, btn('تحديد الكل', { cls: 'sm', onClick: () => { items.slice(0, o.max || items.length).forEach((it) => sel.set(it.id, it)); refreshAll(); } }),
      btn('مسح', { cls: 'sm', onClick: () => { sel.clear(); refreshAll(); } })) : null);
  ok.addEventListener('click', () => { const r = [...sel.values()]; mm.close(); o.onDone(r); });
  const body = h('div', { class: 'pk-wrap' }, head, h('div', { class: 'grid reels pk-grid' }, items.map(tile)), multi ? h('div', { class: 'pk-foot' }, ok) : null);
  const mm = modal(o.title || 'اختر', body, { wide: true });
  refreshAll(); return mm;
}
