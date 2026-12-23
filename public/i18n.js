'use strict';
/* =====================================================================
   تعدد اللغات — النص العربي هو الأصل، ويُترجم عند العرض إلى اللغة المختارة.
   لإضافة لغة: أضف مفتاحاً جديداً في i18n-data.js وسطراً في LANGS أدناه.
   ===================================================================== */
const LANGS = [
  { code: 'ar', name: 'العربية', dir: 'rtl', locale: 'ar' },
  { code: 'en', name: 'English', dir: 'ltr', locale: 'en' },
  { code: 'fr', name: 'Français', dir: 'ltr', locale: 'fr' },
  { code: 'tr', name: 'Türkçe', dir: 'ltr', locale: 'tr' },
  { code: 'de', name: 'Deutsch', dir: 'ltr', locale: 'de' },
  { code: 'es', name: 'Español', dir: 'ltr', locale: 'es' },
  { code: 'ru', name: 'Русский', dir: 'ltr', locale: 'ru' },
];
const LANG = (() => { try { const c = localStorage.getItem('sl-lang'); if (LANGS.some((l) => l.code === c)) return c; } catch { /* */ } return 'ar'; })();
const LANG_INFO = LANGS.find((l) => l.code === LANG);
const LOCALE = LANG_INFO.locale;
function setLang(code) { try { localStorage.setItem('sl-lang', code); } catch { /* */ } location.reload(); }
document.documentElement.lang = LANG; document.documentElement.dir = LANG_INFO.dir;

(function () {
  if (LANG === 'ar') return;
  const dict = (window.I18N_DATA || {})[LANG] || {};
  const AR = /[؀-ۿ]/;
  const exact = new Map(), tpls = [];
  for (const [k, v] of Object.entries(dict)) {
    if (k.includes('{}')) {
      const re = new RegExp('^' + k.split('{}').map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.+?)') + '$', 's');
      tpls.push({ re, v, n: k.length });
    } else exact.set(k, v);
  }
  tpls.sort((a, b) => b.n - a.n);
  const prefixes = [...exact.keys()].filter((k) => /[:—]$/.test(k)).sort((a, b) => b.length - a.length);
  const cache = new Map();
  const fill = (v, caps) => { let i = 0; return v.replace(/\{\}/g, () => tr(caps[i++] || '')); };
  function tr(s) {
    if (!AR.test(s)) return s;
    if (cache.has(s)) return cache.get(s);
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s), core = m[2];
    let out = exact.get(core);
    if (out === undefined) for (const t of tpls) { const r = t.re.exec(core); if (r) { out = fill(t.v, r.slice(1)); break; } }
    if (out === undefined && core.includes(' • ')) out = core.split(' • ').map(tr).join(' • ');
    if (out === undefined && core.includes(' ◂ ')) out = core.split(' ◂ ').map(tr).join(' ▸ ');
    if (out === undefined) { const p = prefixes.find((k) => core.startsWith(k)); if (p) out = exact.get(p) + ' ' + tr(core.slice(p.length).trim()); }
    if (out === undefined && core.includes('، ')) out = core.split('، ').map(tr).join(', ');
    if (out === undefined) out = core.replace(/،/g, ',').replace(/؟/g, '?').replace(/؛/g, ';');
    out = m[1] + out + m[3];
    if (cache.size > 4000) cache.clear();
    cache.set(s, out); return out;
  }
  window.trText = tr;
  const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
  const skip = (n) => { const p = n.parentElement; return !p || p.closest('textarea,script,style,[translate=no],[contenteditable=true]'); };
  function walk(root) {
    if (root.nodeType === 3) { if (!skip(root) && AR.test(root.nodeValue)) { const t = tr(root.nodeValue); if (t !== root.nodeValue) root.nodeValue = t; } return; }
    if (root.nodeType !== 1 || /^(SCRIPT|STYLE|TEXTAREA)$/.test(root.tagName) || root.closest('[translate=no]')) return;
    for (const a of ATTRS) { const v = root.getAttribute(a); if (v && AR.test(v)) { const t = tr(v); if (t !== v) root.setAttribute(a, t); } }
    if (root.tagName === 'OPTION' || (root.tagName === 'INPUT' && /^(button|submit)$/.test(root.type))) { /* النصوص تُعالج كعقد نصية */ }
    for (const c of root.childNodes) walk(c);
  }
  const mo = new MutationObserver((list) => {
    for (const r of list) {
      if (r.type === 'childList') r.addedNodes.forEach(walk);
      else if (r.type === 'characterData') walk(r.target);
      else if (r.type === 'attributes') walk(r.target);
    }
  });
  const start = () => { document.title = tr(document.title); walk(document.body); mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS }); };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  for (const f of ['alert', 'confirm', 'prompt']) { const o = window[f].bind(window); window[f] = (m, ...r) => o(tr(String(m)), ...r); }
})();
if (LANG === 'ar') window.trText = (s) => s;
