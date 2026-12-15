// ファイル構成を変えたときは番号を上げる。index.html の中身の更新だけなら変更不要。
const CACHE = 'mg-v13';
const FILES = [
  './',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
// 電波が弱いとき、通信を待ち続けて起動できなくなるのを防ぐ
const TIMEOUT_MS = 4000;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      // 同じドメインの他のアプリのキャッシュは消さない
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('mg-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function save(key, res) {
  if (res.ok || res.type === 'opaque') {
    const c = await caches.open(CACHE);
    await c.put(key, res.clone());
  }
  return res;
}

// 更新がすぐ反映されるよう、まず通信し、だめならキャッシュを使う
async function networkFirst(e, key) {
  const net = fetch(e.request.url, { cache: 'no-cache' }).then((res) => save(key, res));
  e.waitUntil(net.catch(() => {}));
  const timeout = new Promise((resolve) => setTimeout(resolve, TIMEOUT_MS));
  const res = await Promise.race([net.catch(() => null), timeout]);
  if (res && res.ok) return res;
  return (await caches.match(key)) || net;
}

async function cacheFirst(request) {
  return (await caches.match(request)) || save(request, await fetch(request));
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const scope = new URL(self.registration.scope);

  if (FONT_HOSTS.includes(url.hostname)) {
    e.respondWith(cacheFirst(req));
    return;
  }
  if (url.origin !== scope.origin) return;

  const isGame = url.pathname === scope.pathname || url.pathname === scope.pathname + 'index.html';
  if (isGame) e.respondWith(networkFirst(e, './'));
  else if (FILES.some((f) => new URL(f, scope).pathname === url.pathname)) e.respondWith(networkFirst(e, req.url));
});
