'use strict';
/**
 * مكتبتي الذكية — الخادم
 * - يقدّم الواجهة الثابتة من مجلد public
 * - /api/fetch?url=...  وكيل آمن لجلب الصور والفيديو
 *   • يقبل http/https فقط، بدون بيانات دخول، ومنافذ محددة
 *   • يحلّ الـ DNS ويمنع أي عنوان داخلي/محلي/خاص (IPv4 + IPv6)
 *   • يثبّت الاتصال على العنوان الذي تم التحقق منه (ضد DNS rebinding)
 *   • يعيد التحقق عند كل تحويل (redirect)
 *   • حدود للحجم والمهلة وعدد الطلبات المتزامنة
 *   • لا يعتمد على أي حزمة خارجية ولا يحفظ أي أسرار
 */
const http = require('http');
const https = require('https');
const dns = require('dns').promises;
const net = require('net');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const zlib = require('zlib');

const PORT = Number(process.env.PORT) || 3000;
// وضع الشبكة المحلية: node server.js --lan  (للوصول من الجوال على نفس الواي فاي)
const LAN = process.argv.includes('--lan');
const lanIPs = LAN ? Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address) : [];
const HOST = process.env.HOST || (LAN ? '0.0.0.0' : '127.0.0.1');
// كلمة مرور اختيارية لحماية التطبيق عند فتحه خارج جهازك: APP_PASSWORD=xxxx
const APP_PASSWORD = process.env.APP_PASSWORD || '';
function authOk(req) {
  if (!APP_PASSWORD) return true;
  const m = /^Basic (.+)$/i.exec(req.headers.authorization || '');
  if (!m) return false;
  let pass;
  try { const dec = Buffer.from(m[1], 'base64').toString('utf8'); pass = dec.slice(dec.indexOf(':') + 1); } catch { return false; }
  const a = crypto.createHash('sha256').update(pass).digest();
  const b = crypto.createHash('sha256').update(APP_PASSWORD).digest();
  return crypto.timingSafeEqual(a, b);
}
const PUBLIC_DIR = path.join(__dirname, 'public');

const LIMITS = { image: 30 * 1024 * 1024, video: 300 * 1024 * 1024, doc: 30 * 1024 * 1024, html: 1024 * 1024 };
const IDLE_TIMEOUT = 15000;      // مهلة الخمول للاتصال
const TOTAL_TIMEOUT = 180000;    // المهلة الكلية للطلب
const MAX_REDIRECTS = 3;
const MAX_ACTIVE = 6;            // أقصى عدد جلبات متزامنة
const RATE_PER_MIN = 30;         // لكل عنوان عميل
const ALLOWED_PORTS = new Set(['', '80', '443', '8080', '8443']);

/* ---------------- أخطاء ---------------- */
class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

/* ---------------- فحص عناوين IP ---------------- */
function v4ToInt(ip) { return ip.split('.').reduce((a, b) => (a * 256) + Number(b), 0) >>> 0; }
const V4_BLOCKED = [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
];
function blockedV4(ip) {
  const n = v4ToInt(ip);
  return V4_BLOCKED.some(([base, len]) => {
    const mask = len === 0 ? 0 : (0xffffffff << (32 - len)) >>> 0;
    return ((n & mask) >>> 0) === ((v4ToInt(base) & mask) >>> 0);
  });
}
function expandV6(input) {
  let ip = input.split('%')[0].toLowerCase();
  const m = ip.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (m) {
    const n = v4ToInt(m[1]);
    ip = ip.slice(0, -m[1].length) + ((n >>> 16) & 0xffff).toString(16) + ':' + (n & 0xffff).toString(16);
  }
  const parts = ip.split('::');
  if (parts.length > 2) return null;
  const left = parts[0] ? parts[0].split(':') : [];
  const right = parts.length === 2 && parts[1] ? parts[1].split(':') : [];
  const fill = parts.length === 2 ? 8 - left.length - right.length : 0;
  if (fill < 0) return null;
  const groups = [...left, ...Array(fill).fill('0'), ...right].map((x) => parseInt(x || '0', 16));
  return groups.length === 8 && groups.every((g) => Number.isInteger(g)) ? groups : null;
}
function blockedV6(ip) {
  const g = expandV6(ip);
  if (!g) return true;
  if (g.every((x) => x === 0)) return true;                                  // ::
  if (g.slice(0, 7).every((x) => x === 0) && g[7] === 1) return true;         // ::1
  if (g.slice(0, 5).every((x) => x === 0) && (g[5] === 0xffff || g[5] === 0)) { // mapped / compat
    return blockedV4([g[6] >> 8, g[6] & 255, g[7] >> 8, g[7] & 255].join('.'));
  }
  if ((g[0] & 0xfe00) === 0xfc00) return true;   // fc00::/7
  if ((g[0] & 0xffc0) === 0xfe80) return true;   // link-local
  if ((g[0] & 0xffc0) === 0xfec0) return true;   // site-local
  if ((g[0] & 0xff00) === 0xff00) return true;   // multicast
  if (g[0] === 0x2001 && (g[1] === 0x0db8 || g[1] === 0)) return true; // doc + teredo
  if (g[0] === 0x0064 && g[1] === 0xff9b) return true; // NAT64
  if (g[0] === 0x2002) return true;              // 6to4
  return false;
}
function isBlockedIP(ip) {
  if (net.isIPv4(ip)) return blockedV4(ip);
  if (net.isIPv6(ip)) return blockedV6(ip);
  return true;
}

/* ---------------- التحقق من الوجهة ---------------- */
async function resolveSafe(hostname) {
  const host = hostname.replace(/^\[|\]$/g, '');
  const deny = () => new HttpError(403, 'هذا الرابط يشير إلى عنوان داخلي أو محلي وهو محظور لأسباب أمنية');
  if (net.isIP(host)) {
    if (isBlockedIP(host)) throw deny();
    return { list: [{ address: host, family: net.isIP(host) }], host };
  }
  const low = host.toLowerCase();
  if (low === 'localhost' || !low.includes('.') || /\.(local|localhost|internal|lan|home|corp|intranet)$/.test(low)) throw deny();
  let list;
  try { list = await dns.lookup(host, { all: true, verbatim: true }); }
  catch { throw new HttpError(502, 'تعذّر العثور على هذا النطاق'); }
  // نستبعد العناوين الداخلية ونرفض فقط إن لم يبقَ عنوان عام؛ ونفضّل IPv4 لأن IPv6 كثيراً ما يكون معطلاً على الشبكات المنزلية
  const ok = list.filter((r) => !isBlockedIP(r.address)).sort((a, b) => a.family - b.family);
  if (!ok.length) throw deny();
  return { list: ok.slice(0, 4), host };
}

/** يفكّ ضغط الاستجابة إن أرسلها المصدر مضغوطة (كثير من المواقع تتجاهل identity) */
function unzipRes(r) {
  const enc = String(r.headers['content-encoding'] || '').toLowerCase().trim();
  const mk = enc === 'gzip' || enc === 'x-gzip' ? zlib.createGunzip() : enc === 'deflate' ? zlib.createInflate() : enc === 'br' ? zlib.createBrotliDecompress() : null;
  if (!mk) return r;
  const headers = { ...r.headers }; delete headers['content-encoding']; delete headers['content-length'];
  const out = r.pipe(mk);
  out.headers = headers; out.statusCode = r.statusCode;
  mk.on('error', () => {});
  const d = out.destroy.bind(out);
  out.destroy = (e) => { r.destroy(); return d(e); };
  return out;
}
/** إن لم يحدد المصدر نوعاً مفهوماً نقرأ أول بايتات الملف لمعرفة نوعه (صورة/فيديو/PDF) */
function sniffType(buf) {
  if (buf.length < 4) return '';
  const s4 = buf.slice(0, 4).toString('latin1'), s12 = buf.slice(0, 12).toString('latin1');
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg';
  if (s4 === '\x89PNG') return 'image/png';
  if (s4 === 'GIF8') return 'image/gif';
  if (s12.startsWith('RIFF') && s12.endsWith('WEBP')) return 'image/webp';
  if (s4 === '%PDF') return 'application/pdf';
  if (s4 === '\x1aE\xdf\xa3') return 'video/webm';
  if (s12.slice(4, 8) === 'ftyp') return /avif|avis/.test(s12.slice(8)) ? 'image/avif' : /qt/.test(s12.slice(8)) ? 'video/quicktime' : 'video/mp4';
  if (s4.slice(0, 2) === 'BM') return 'image/bmp';
  return '';
}
function peek(stream) {
  return new Promise((resolve) => {
    const done = () => { const c = stream.read(); if (c) stream.unshift(c); resolve(c || Buffer.alloc(0)); };
    if (stream.readableLength) return done();
    stream.once('readable', done); stream.once('end', () => resolve(Buffer.alloc(0)));
    setTimeout(() => resolve(Buffer.alloc(0)), 8000);
  });
}
async function openUpstream(urlStr, depth = 0) {
  if (typeof urlStr !== 'string' || urlStr.length > 2048) throw new HttpError(400, 'رابط غير صالح');
  let u;
  try { u = new URL(urlStr); } catch { throw new HttpError(400, 'رابط غير صالح'); }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new HttpError(400, 'يُسمح فقط بروابط http و https');
  if (u.username || u.password) throw new HttpError(400, 'الروابط التي تحتوي على بيانات دخول غير مسموحة');
  if (!ALLOWED_PORTS.has(u.port)) throw new HttpError(400, 'هذا المنفذ غير مسموح');

  const target = await resolveSafe(u.hostname);
  const UA_DESK = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
  const UA_MOB = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';
  // محاولات متدرجة للمصادر التي تفحص الترويسات (منع الربط المباشر وغيره)
  const VARIANTS = [
    { ua: UA_DESK, accept: 'image/avif,image/webp,image/apng,image/*,video/*,application/pdf,text/html;q=0.8,*/*;q=0.5', referer: u.origin + '/', fetchSite: 'same-origin' },
    { ua: UA_DESK, accept: '*/*', referer: '', fetchSite: 'none' },
    { ua: UA_MOB, accept: 'image/*,*/*;q=0.8', referer: u.origin + '/', fetchSite: 'cross-site' },
  ];
  const once = (t, v) => new Promise((resolve, reject) => {
    const lib = u.protocol === 'https:' ? https : http;
    const headers = {
      Host: u.host, 'User-Agent': v.ua, Accept: v.accept, 'Accept-Language': 'en-US,en;q=0.9,ar;q=0.8', 'Accept-Encoding': 'gzip, deflate, br',
      'Sec-Fetch-Dest': 'image', 'Sec-Fetch-Mode': 'no-cors', 'Sec-Fetch-Site': v.fetchSite,
    };
    if (v.referer) headers.Referer = v.referer;
    const req = lib.request({
      protocol: u.protocol, hostname: t.address, port: u.port || undefined, path: u.pathname + u.search, method: 'GET', headers,
      // تثبيت الاتصال على العنوان الذي تم فحصه (يمنع DNS rebinding)
      lookup: (_h, opts, cb) => (opts && opts.all ? cb(null, [{ address: t.address, family: t.family }]) : cb(null, t.address, t.family)),
      servername: net.isIP(target.host) ? undefined : target.host,
      timeout: IDLE_TIMEOUT,
    }, (r) => { r.on('error', () => {}); resolve(unzipRes(r)); });
    req.on('timeout', () => { const e = new HttpError(504, 'انتهت مهلة الاتصال بالمصدر'); e.conn = true; req.destroy(e); });
    req.on('error', (e) => { const he = e instanceof HttpError ? e : new HttpError(502, 'تعذّر الاتصال بالمصدر'); he.conn = true; reject(he); });
    req.end();
  });
  let res, good = null, lastErr;
  for (const t of target.list) {
    try { res = await once(t, VARIANTS[0]); good = t; break; } catch (e) { lastErr = e; }
  }
  if (!res) throw lastErr;
  for (let k = 1; k < VARIANTS.length && [400, 401, 403, 406].includes(res.statusCode); k++) {
    res.resume();
    try { res = await once(good, VARIANTS[k]); } catch (e) { throw e; }
  }

  if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
    res.resume();
    if (depth >= MAX_REDIRECTS) throw new HttpError(502, 'عدد التحويلات كبير جداً');
    let next;
    try { next = new URL(res.headers.location, u).href; } catch { throw new HttpError(502, 'تحويل غير صالح'); }
    return openUpstream(next, depth + 1);
  }
  if (res.statusCode < 200 || res.statusCode >= 300) {
    res.resume();
    throw new HttpError(502, `رفض المصدر الطلب (الحالة ${res.statusCode})`);
  }
  return { res, url: u };
}

function readText(res, max) {
  return new Promise((resolve, reject) => {
    const chunks = []; let n = 0;
    res.on('data', (c) => { n += c.length; if (n > max) { res.destroy(); resolve(Buffer.concat(chunks).toString('utf8')); } else chunks.push(c); });
    res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    res.on('error', () => reject(new HttpError(502, 'انقطع الاتصال أثناء القراءة')));
  });
}

/* ---------------- استخراج الوسائط من صفحة ويب ---------------- */
function decodeEntities(s) {
  return s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}
function extractMeta(html, base) {
  const metas = {};
  for (const m of html.matchAll(/<meta\s[^>]*>/gi)) {
    const tag = m[0];
    const key = (tag.match(/(?:property|name)\s*=\s*["']([^"']+)["']/i) || [])[1];
    const val = (tag.match(/content\s*=\s*["']([^"']*)["']/i) || [])[1];
    if (key && val && !(key.toLowerCase() in metas)) metas[key.toLowerCase()] = decodeEntities(val);
  }
  const order = ['og:video:secure_url', 'og:video:url', 'og:video', 'twitter:player:stream', 'og:image:secure_url', 'og:image', 'twitter:image'];
  const candidates = [];
  for (const k of order) {
    if (!metas[k]) continue;
    try { const href = new URL(metas[k], base).href; if (!candidates.includes(href)) candidates.push(href); } catch { /* تجاهل */ }
  }
  const add = (v) => { try { const href = new URL(decodeEntities(v), base).href; if (!candidates.includes(href)) candidates.push(href); } catch { /* تجاهل */ } };
  for (const m of html.matchAll(/<(?:video|source)\s[^>]*?\bsrc\s*=\s*["']([^"']+)["']/gi)) add(m[1]);
  for (const m of html.matchAll(/"contentUrl"\s*:\s*"([^"]+)"/gi)) add(m[1].replace(/\\\//g, '/'));
  const t = metas['og:title'] || ((html.match(/<title[^>]*>([^<]*)<\/title>/i) || [])[1] || '');
  const isVid = (h) => /\.(mp4|m4v|webm|mov|ogv)(\?|$)/i.test(h) || /video/i.test(h);
  candidates.sort((x, y) => Number(isVid(y)) - Number(isVid(x))); // الفيديو أولاً ثم الصور
  return { candidates, title: decodeEntities(t).trim().slice(0, 200) };
}

const EXT_TYPE = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', ogv: 'video/ogg', pdf: 'application/pdf', txt: 'text/plain' };
/** كثير من الخوادم تُرسل الفيديو كـ application/octet-stream؛ نستنتج النوع من امتداد الرابط */
function normType(ct, url) {
  ct = String(ct || '').split(';')[0].trim().toLowerCase();
  if (!ct || ct === 'application/octet-stream' || ct === 'binary/octet-stream' || ct === 'application/x-binary') {
    const m = /\.([a-z0-9]{2,5})$/i.exec(url.pathname);
    if (m && EXT_TYPE[m[1].toLowerCase()]) return EXT_TYPE[m[1].toLowerCase()];
  }
  return ct === 'video/x-m4v' ? 'video/mp4' : ct;
}
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'image/avif': 'avif', 'image/bmp': 'bmp', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov', 'video/ogg': 'ogv', 'application/pdf': 'pdf', 'text/plain': 'txt' };
function filenameFrom(url, ctype) {
  let base = decodeURIComponent((url.pathname.split('/').pop() || '').slice(0, 120)) || 'media';
  base = base.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_');
  if (!/\.[a-z0-9]{2,5}$/i.test(base)) base += '.' + (EXT[ctype] || 'bin');
  return base;
}

/* ---------------- معالج /api/fetch ---------------- */
let active = 0;
const hits = new Map();
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
function clientIP(req) {
  if (TRUST_PROXY) { const xf = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim(); if (xf) return xf; }
  return req.socket.remoteAddress || 'x';
}
function rateLimited(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < 60000);
  arr.push(now); hits.set(ip, arr);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] > 60000) hits.delete(k);
  return arr.length > RATE_PER_MIN;
}
function sendJSON(res, status, obj) {
  if (res.headersSent) { res.destroy(); return; }
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(obj));
}

async function handleFetch(req, res, reqUrl) {
  if (rateLimited(clientIP(req))) throw new HttpError(429, 'طلبات كثيرة، حاول بعد قليل');
  if (active >= MAX_ACTIVE) throw new HttpError(429, 'الخادم مشغول، حاول بعد لحظات');
  const target = reqUrl.searchParams.get('url');
  if (!target) throw new HttpError(400, 'الرابط مفقود');

  active++;
  let up = null;
  const timer = setTimeout(() => { if (up) up.destroy(); res.destroy(); }, TOTAL_TIMEOUT);
  const release = () => { clearTimeout(timer); active--; if (up) up.destroy(); };
  res.once('close', release);

  let opened = await openUpstream(target);
  up = opened.res;
  let ctype = normType(up.headers['content-type'], opened.url);
  if (/mpegurl/.test(ctype) || /\.m3u8$/i.test(opened.url.pathname)) throw new HttpError(415, 'هذا الرابط بثّ مجزّأ (m3u8/HLS) ولا يمكن جلبه كملف واحد. نزّل الفيديو كملف MP4 ثم ارفعه من جهازك');
  let title = '';

  if (ctype === 'text/html' || ctype === 'application/xhtml+xml') {
    const html = await readText(up, LIMITS.html);
    const meta = extractMeta(html, opened.url);
    title = meta.title;
    let found = null;
    for (const cand of meta.candidates.slice(0, 6)) {
      try {
        const o = await openUpstream(cand, 1);
        let ct = normType(o.res.headers['content-type'], o.url);
        if (!ct || /octet-stream|x-binary|download/.test(ct)) ct = sniffType(await peek(o.res)) || ct;
        if ((ct.startsWith('image/') || ct.startsWith('video/')) && ct !== 'image/svg+xml') { found = { o, ct }; break; }
        o.res.destroy();
      } catch (e) { if (!(e instanceof HttpError)) throw e; }
    }
    if (!found) throw new HttpError(422, 'لم يتم العثور على ملف صورة أو فيديو مباشر في هذه الصفحة. مواقع مثل يوتيوب وتيك توك وإنستغرام وفيسبوك وX لا تضع ملف الفيديو في صفحتها، فنزّله بالطريقة التي تتيحها المنصة ثم ارفعه من جهازك، أو استخدم رابط الملف المباشر (ينتهي غالباً بـ .mp4)');
    opened = found.o; up = opened.res; ctype = found.ct;
  }

  if (!ctype || /^(application\/octet-stream|binary\/octet-stream|application\/x-binary|application\/download|application\/force-download)$/.test(ctype)) { const sn = sniffType(await peek(up)); if (sn) ctype = sn; }
  const kind = ctype.startsWith('image/') ? 'image' : ctype.startsWith('video/') ? 'video' : (ctype === 'application/pdf' || ctype === 'text/plain') ? 'doc' : null;
  if (!kind || ctype === 'image/svg+xml') throw new HttpError(415, 'هذا الرابط لا يشير إلى صورة أو فيديو أو ملف PDF/TXT مدعوم');
  const max = LIMITS[kind];
  const len = Number(up.headers['content-length']);
  if (len > max) throw new HttpError(413, `الملف أكبر من الحد المسموح (${Math.round(max / 1048576)}MB)`);

  const headers = {
    'Content-Type': ctype,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'X-Filename': encodeURIComponent(filenameFrom(opened.url, ctype)),
    'X-Title': encodeURIComponent(title),
    'Access-Control-Expose-Headers': 'X-Filename, X-Title',
  };
  if (len) headers['Content-Length'] = len;
  res.writeHead(200, headers);

  let n = 0;
  up.on('data', (c) => { n += c.length; if (n > max) { up.destroy(); res.destroy(); } });
  up.on('error', () => res.destroy());
  up.pipe(res);
}

/* ---------------- الملفات الثابتة ---------------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
function serveStatic(req, res, pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { return sendJSON(res, 400, { error: 'مسار غير صالح' }); }
  if (rel.includes('\0')) return sendJSON(res, 400, { error: 'مسار غير صالح' });
  if (rel === '/' || rel === '') rel = '/index.html';
  if (/^\/pair\.js$/i.test(rel)) { res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end('/* الربط يعمل في وضع الملف فقط */'); } // الرمز السري لا يُقدَّم عبر HTTP أبداً
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (file !== PUBLIC_DIR && !file.startsWith(PUBLIC_DIR + path.sep)) return sendJSON(res, 403, { error: 'ممنوع' });
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return sendJSON(res, 404, { error: 'غير موجود' });
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-cache' });
    if (req.method === 'HEAD') return res.end();
    const rs = fs.createReadStream(file); rs.on('error', () => res.destroy()); rs.pipe(res);
  });
}

/* ---------------- الخادم ---------------- */
const isLoopback = ['127.0.0.1', 'localhost', '::1'].includes(HOST);
const allowedHosts = new Set(['localhost', '127.0.0.1', '[::1]', ...lanIPs,
  ...(process.env.ALLOWED_HOSTS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)]);
const enforceHost = isLoopback || LAN || !!process.env.ALLOWED_HOSTS;

// تطبيق أندرويد (Capacitor) يعمل من أصل https://localhost ويتصل بهذا الخادم؛ يُفعَّل CORS فقط مع وجود كلمة مرور
const CORS_ORIGINS = new Set(['https://localhost', 'capacitor://localhost', 'http://localhost',
  ...(process.env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean)]);

/* ---------------- ميزات الجهاز المحلي (تعمل فقط عند التشغيل على حاسوبك نفسه) ----------------
   - صندوق الوارد: يستقبل ملفات من قائمة ويندوز (زر الفأرة الأيمن) ليستوردها التطبيق.
   - فتح مجلد الحفظ في مستكشف الملفات، واختيار مساره الكامل.
   مغلقة تماماً على الخوادم المنشورة أو وضع --lan، وترفض أي طلب من موقع آخر (CSRF). */
const INBOX_DIR = process.env.INBOX_DIR || path.join(__dirname, 'inbox');
const INBOX_MAX = 300 * 1024 * 1024, INBOX_FILES = 300;

/* رمز الربط: يسمح لصفحة التطبيق المفتوحة مباشرة من index.html (file://) بالتحدث مع هذا الخادم المحلي.
   يُخزَّن في ملف .pair-token بجوار server.js ويُمرَّر للصفحة عبر start.bat (لا يُنشر ولا يُرسل خارج جهازك). */
const TOKEN_FILE = path.join(__dirname, '.pair-token');
let PAIR_TOKEN = ''; try { PAIR_TOKEN = fs.readFileSync(TOKEN_FILE, 'utf8').trim(); } catch { /* */ }
if (!/^[0-9a-f]{32}$/.test(PAIR_TOKEN)) { PAIR_TOKEN = require('crypto').randomBytes(16).toString('hex'); try { fs.writeFileSync(TOKEN_FILE, PAIR_TOKEN, { mode: 0o600 }); } catch { /* */ } }
const tokenOk = (t) => { t = String(t || ''); return t.length === PAIR_TOKEN.length && require('crypto').timingSafeEqual(Buffer.from(t), Buffer.from(PAIR_TOKEN)); };
function localOnly(req) {
  if (!isLoopback || LAN) throw new HttpError(404, 'غير موجود');
  const ra = String(req.socket.remoteAddress || '');
  if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(ra)) throw new HttpError(403, 'ممنوع');
  if (req.paired) return; // صفحة file:// مرتبطة بالرمز
  const site = req.headers['sec-fetch-site'];
  if (site && site !== 'same-origin' && site !== 'none') throw new HttpError(403, 'ممنوع');
  const o = req.headers.origin;
  if (o) { let h2 = ''; try { h2 = new URL(o).host; } catch { /* */ } if (h2 !== (req.headers.host || '')) throw new HttpError(403, 'ممنوع'); }
}
const inboxName = (n) => String(n || 'file').replace(/[\u0000-\u001f\\/:*?"<>|]/g, '_').replace(/^\.+/, '_').slice(0, 120) || 'file';
async function inboxList() {
  await fs.promises.mkdir(INBOX_DIR, { recursive: true });
  const out = [];
  for (const f of await fs.promises.readdir(INBOX_DIR)) {
    if (!/^[0-9a-f]{16}__/.test(f) || f.endsWith('.part')) continue;
    const st = await fs.promises.stat(path.join(INBOX_DIR, f)).catch(() => null);
    if (st && st.isFile()) out.push({ id: f, name: f.slice(18), size: st.size, time: st.mtimeMs });
  }
  return out.sort((a, b) => a.time - b.time).slice(0, INBOX_FILES);
}
let LAST_APP_POLL = 0; // آخر مرة سأل فيها التطبيق المفتوح في المتصفح عن الوارد
async function handleInbox(req, res, reqUrl) {
  localOnly(req);
  const m = /^\/api\/inbox(?:\/([0-9a-f]{16}__[^/]+))?$/.exec(reqUrl.pathname);
  const id = m && m[1] ? decodeURIComponent(m[1]) : '';
  if (id && (id.includes('/') || id.includes('\\') || id.includes('..'))) throw new HttpError(400, 'مسار غير صالح');
  if (req.method === 'GET' && !id) { LAST_APP_POLL = Date.now(); return sendJSON(res, 200, { files: await inboxList() }); }
  if (req.method === 'GET' && id) {
    const fp = path.join(INBOX_DIR, id), st = await fs.promises.stat(fp).catch(() => null);
    if (!st) throw new HttpError(404, 'غير موجود');
    res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-store' });
    return fs.createReadStream(fp).pipe(res);
  }
  if (req.method === 'DELETE' && id) { await fs.promises.unlink(path.join(INBOX_DIR, id)).catch(() => {}); return sendJSON(res, 200, { ok: true }); }
  if (req.method === 'POST' && !id) {
    await fs.promises.mkdir(INBOX_DIR, { recursive: true });
    if ((await inboxList()).length >= INBOX_FILES) throw new HttpError(429, 'صندوق الوارد ممتلئ');
    const name = inboxName(reqUrl.searchParams.get('name')), fid = crypto.randomBytes(8).toString('hex') + '__' + name;
    const tmp = path.join(INBOX_DIR, fid + '.part'), fin = path.join(INBOX_DIR, fid);
    let n = 0, bad = false;
    const ws = fs.createWriteStream(tmp);
    await new Promise((resolve, reject) => {
      req.on('data', (c) => { n += c.length; if (n > INBOX_MAX && !bad) { bad = true; req.destroy(); ws.destroy(); } });
      req.on('error', reject); ws.on('error', reject); ws.on('finish', resolve); req.on('close', () => { if (bad) reject(new HttpError(413, 'الملف أكبر من الحد المسموح')); });
      req.pipe(ws);
    }).catch(async (e) => { await fs.promises.unlink(tmp).catch(() => {}); throw e instanceof HttpError ? e : new HttpError(500, 'خطأ داخلي في الخادم'); });
    await fs.promises.rename(tmp, fin);
    return sendJSON(res, 200, { ok: true, id: fid, size: n });
  }
  throw new HttpError(405, 'الطريقة غير مسموحة');
}
function readBody(req, max = 8192) {
  return new Promise((resolve, reject) => { const c = []; let n = 0; req.on('data', (d) => { n += d.length; if (n > max) { req.destroy(); reject(new HttpError(413, 'كبير')); } else c.push(d); }); req.on('end', () => resolve(Buffer.concat(c).toString('utf8'))); req.on('error', reject); });
}
async function handleOpenFolder(req, res) {
  localOnly(req);
  let body; try { body = JSON.parse(await readBody(req)); } catch { throw new HttpError(400, 'طلب غير صالح'); }
  const base = String(body.path || ''), sub = String(body.sub || '');
  if (!path.isAbsolute(base) || base.includes('\0')) throw new HttpError(400, 'المسار يجب أن يكون كاملاً (مثل C:\\Users\\...)');
  if (sub.includes('/') || sub.includes('\\') || sub.includes('..')) throw new HttpError(400, 'مسار غير صالح');
  let target = base;
  const withSub = sub ? path.join(base, sub) : base;
  if ((await fs.promises.stat(withSub).catch(() => null)) && (await fs.promises.stat(withSub)).isDirectory()) target = withSub;
  const st = await fs.promises.stat(target).catch(() => null);
  if (!st || !st.isDirectory()) throw new HttpError(404, 'المجلد غير موجود على هذا الجهاز: ' + target);
  const cmd = process.platform === 'win32' ? 'explorer.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open';
  const child = require('child_process').spawn(cmd, [target], { detached: true, stdio: 'ignore', shell: false });
  child.on('error', () => {}); child.unref();
  sendJSON(res, 200, { ok: true, opened: target });
}
async function handlePickFolder(req, res) {
  localOnly(req);
  if (process.platform !== 'win32') throw new HttpError(501, 'هذه الميزة متاحة على ويندوز فقط؛ اكتب المسار يدوياً');
  const ps = "Add-Type -AssemblyName System.Windows.Forms; $f = New-Object System.Windows.Forms.FolderBrowserDialog; $f.Description = 'اختر مجلد الحفظ'; $f.ShowNewFolderButton = $true; if ($f.ShowDialog() -eq 'OK') { [Console]::OutputEncoding = [Text.Encoding]::UTF8; Write-Output $f.SelectedPath }";
  const out = await new Promise((resolve, reject) => {
    require('child_process').execFile('powershell.exe', ['-NoProfile', '-STA', '-Command', ps], { encoding: 'utf8', timeout: 120000, windowsHide: false }, (e, so) => (e ? reject(new HttpError(500, 'تعذّر فتح نافذة الاختيار')) : resolve(String(so).trim())));
  });
  sendJSON(res, 200, { path: out });
}

const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; " +
    "connect-src 'self' https: http:; font-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
  const origin = req.headers.origin;
  if (APP_PASSWORD && origin && CORS_ORIGINS.has(origin) && String(req.url).startsWith('/api/')) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Expose-Headers', 'X-Filename, X-Title');
    res.setHeader('Access-Control-Max-Age', '600');
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  }
  if (origin === 'null' && String(req.url).startsWith('/api/')) { // صفحة مفتوحة من ملف محلي (file://)
    res.setHeader('Access-Control-Allow-Origin', 'null'); res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'X-Pair-Token, Content-Type'); res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader('Access-Control-Expose-Headers', 'X-Filename, X-Title'); res.setHeader('Access-Control-Max-Age', '600');
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
    const pn = String(req.url).split('?')[0];
    if (tokenOk(req.headers['x-pair-token'])) req.paired = true;
    else if (pn !== '/api/health') { res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' }); return res.end(JSON.stringify({ error: 'الربط غير مفعّل: افتح التطبيق مرة واحدة عبر start.bat' })); }
  }
  try {
    // حماية من DNS rebinding على الخادم المحلي
    if (enforceHost) {
      const hostName = (req.headers.host || '').toLowerCase().replace(/:\d+$/, '');
      if (!allowedHosts.has(hostName)) throw new HttpError(403, 'Host غير مسموح');
    }
    if (!authOk(req)) {
      res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="smart-library", charset="UTF-8"', 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('مطلوب إدخال كلمة المرور');
    }
    const reqUrl = new URL(req.url, 'http://localhost');
    const isLocalApi = /^\/api\/(inbox|open-folder|pick-folder)(\/|$)/.test(reqUrl.pathname);
    if (!isLocalApi && req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'الطريقة غير مسموحة');
    if (reqUrl.pathname === '/api/health') sendJSON(res, 200, { ok: true, time: new Date().toISOString(), appAge: LAST_APP_POLL ? Math.round((Date.now() - LAST_APP_POLL) / 1000) : null });
    else if (reqUrl.pathname === '/api/fetch') await handleFetch(req, res, reqUrl);
    else if (/^\/api\/inbox(\/|$)/.test(reqUrl.pathname)) await handleInbox(req, res, reqUrl);
    else if (reqUrl.pathname === '/api/open-folder' && req.method === 'POST') await handleOpenFolder(req, res);
    else if (reqUrl.pathname === '/api/pick-folder' && req.method === 'POST') await handlePickFolder(req, res);
    else if (reqUrl.pathname.startsWith('/api/')) throw new HttpError(404, 'غير موجود');
    else serveStatic(req, res, reqUrl.pathname);
  } catch (e) {
    if (e instanceof HttpError) sendJSON(res, e.status, { error: e.message });
    else { console.error(e); sendJSON(res, 500, { error: 'خطأ داخلي في الخادم' }); }
  }
});

if (require.main === module) {
  if (!isLoopback && !LAN && !APP_PASSWORD) {
    console.error('رفض التشغيل: الخادم سيكون متاحاً من خارج جهازك، ويجب تحديد APP_PASSWORD (كلمة مرور) أولاً.');
    process.exit(1);
  }
  process.on('uncaughtException', (e) => console.error('خطأ غير متوقع (الخادم ما زال يعمل):', e && e.message));
  process.on('unhandledRejection', (e) => console.error('رفض غير معالج (الخادم ما زال يعمل):', e && e.message));
  server.on('error', (e) => {
    if (e.code === 'EADDRINUSE') { console.error(`المنفذ ${PORT} مشغول، ربما التطبيق يعمل في نافذة أخرى. أغلقها أو جرّب منفذاً آخر (PORT=3001).`); process.exit(98); }
    console.error(e); process.exit(1);
  });
  server.listen(PORT, HOST, () => {
    if (isLoopback && !LAN) { try { fs.writeFileSync(path.join(PUBLIC_DIR, 'pair.js'), `window.SL_PAIR=${JSON.stringify({ token: PAIR_TOKEN, port: PORT })};\n`); } catch { /* */ } }
    console.log(`مكتبتي الذكية تعمل على http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
    if (LAN) {
      console.log('\nافتح هذا الرابط من الجوال (على نفس شبكة الواي فاي):');
      lanIPs.forEach((ip) => console.log(`   http://${ip}:${PORT}`));
      if (!APP_PASSWORD) console.log('\nتنبيه: أي جهاز على الشبكة يستطيع فتح التطبيق. لحمايته: APP_PASSWORD=كلمة_المرور');
    }
  });
}
module.exports = { isBlockedIP, server, normType, extractMeta };
