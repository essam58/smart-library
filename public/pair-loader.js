'use strict';
// يحمّل ملف الربط المحلي (يكتبه الخادم) عند فتح index.html مباشرة من القرص فقط
if (location.protocol === 'file:') document.write('<script src="pair.js"><\/script>');
