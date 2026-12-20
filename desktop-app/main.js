'use strict';
/* غلاف سطح المكتب (Electron): يشغّل الخادم المحلي داخل البرنامج ويعرض الواجهة في نافذة.
   المنفذ ثابت كي يبقى «مصدر» الصفحة ثابتاً فتبقى مكتبتك ومجلد الحفظ بين مرات التشغيل. */
const { app, BrowserWindow, shell, session, dialog } = require('electron');
const path = require('path'), http = require('http');
const PORT = Number(process.env.SL_PORT) || 38417;
process.env.PORT = String(PORT);
process.env.HOST = '127.0.0.1';
process.env.INBOX_DIR = path.join(app.getPath('userData'), 'inbox');

if (!app.requestSingleInstanceLock()) { app.quit(); } else {
  let win = null;
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  const ping = () => new Promise((res) => { const r = http.get({ host: '127.0.0.1', port: PORT, path: '/api/health', timeout: 800 }, (x) => { x.resume(); res(x.statusCode === 200); }); r.on('error', () => res(false)); r.on('timeout', () => { r.destroy(); res(false); }); });
  async function waitServer() { for (let i = 0; i < 60; i++) { if (await ping()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; }
  async function create() {
    try { require('./app/server.js'); } catch (e) { dialog.showErrorBox('مكتبتي الذكية', 'تعذّر تشغيل الخادم المحلي:\n' + e.message); app.quit(); return; }
    if (!(await waitServer())) { dialog.showErrorBox('مكتبتي الذكية', 'الخادم المحلي لم يستجب. أغلق أي نسخة أخرى وأعد المحاولة.'); app.quit(); return; }
    const ses = session.defaultSession;
    const allow = new Set(['fileSystem', 'clipboard-sanitized-write', 'clipboard-read']);
    ses.setPermissionRequestHandler((wc, perm, cb) => cb(allow.has(perm)));
    ses.setPermissionCheckHandler((wc, perm) => allow.has(perm));
    win = new BrowserWindow({ width: 1280, height: 860, minWidth: 380, minHeight: 560, backgroundColor: '#0b0d17', autoHideMenuBar: true, title: 'مكتبتي الذكية',
      icon: path.join(__dirname, 'build', 'icon.png'), webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } });
    win.setMenuBarVisibility(false);
    const origin = 'http://127.0.0.1:' + PORT;
    win.webContents.setWindowOpenHandler(({ url }) => { if (!url.startsWith(origin) && /^https?:/.test(url)) shell.openExternal(url); return { action: url.startsWith(origin) ? 'allow' : 'deny' }; });
    win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(origin)) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
    win.on('closed', () => { win = null; });
    win.loadURL(origin + '/');
  }
  app.whenReady().then(create);
  app.on('window-all-closed', () => app.quit());
}
