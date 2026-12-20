'use strict';
// ينسخ الخادم والواجهة من جذر المشروع إلى مجلد app/ قبل التشغيل أو البناء
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..'), dest = path.join(__dirname, '..', 'app');
fs.rmSync(dest, { recursive: true, force: true });
fs.mkdirSync(dest, { recursive: true });
fs.copyFileSync(path.join(root, 'server.js'), path.join(dest, 'server.js'));
fs.cpSync(path.join(root, 'public'), path.join(dest, 'public'), { recursive: true, filter: (s) => !/pair\.js$/.test(s) });
fs.mkdirSync(path.join(__dirname, '..', 'build'), { recursive: true });
fs.copyFileSync(path.join(root, 'public', 'icon-512.png'), path.join(__dirname, '..', 'build', 'icon.png'));
console.log('تم تجهيز مجلد app/');
