// Service worker: có mạng thì lấy bản mới (network-first), mất mạng hoặc máy chủ lỗi thì dùng bản đã lưu.
// Khi sửa bất kỳ file nào: tăng VERSION ở đây, APP_VER và astro.js?v= trong index.html cho cùng một số (test.js kiểm tra giúp).
const VERSION = 'azimuth-v48';
const FILES = ['./', './index.html', './astro.js?v=' + VERSION.split('-v')[1], './manifest.webmanifest', './icon.svg', './icon-180.png', './icon-192.png', './icon-512.png'/*__BUILD_ASSETS__*/];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Cache chỉ được ghi trọn bộ lúc install, nên bản offline không bao giờ lẫn file cũ với file mới.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // bỏ qua Google (đăng nhập)
  if (url.pathname.endsWith('/sw.js')) return; // app tự hỏi sw.js để biết có bản mới: luôn lấy thẳng từ mạng, không lưu
  // Trang (?u=…) bỏ qua phần sau dấu ?; file khác phải đúng ?v= để không lấy nhầm bản cũ
  const cached = () => caches.match(e.request, { cacheName: VERSION, ignoreSearch: e.request.mode === 'navigate' });
  const net = fetch(e.request).then(async res => res.ok ? res : (await cached()) || res); // máy chủ lỗi 5xx/404 → bản đã lưu
  // Mạng tàu (VSAT) chập chờn: chờ mạng tối đa 3 s, quá thì mở bản trong cache
  const slow = new Promise(r => setTimeout(r, 3000)).then(cached).then(c => c || net);
  e.respondWith(Promise.race([net, slow]).catch(() => cached()));
});
