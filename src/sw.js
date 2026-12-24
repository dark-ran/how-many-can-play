// 한 번 연 뒤에는 전파가 없어도 인원을 세고 게임을 거를 수 있게 저장한다.
const V = 'hmcp-__VERSION__', BASE = '__BASE__', SHELL = __SHELL__;
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  const ours = u.origin === location.origin && u.pathname.startsWith(BASE);
  if (e.request.method !== 'GET' || !(ours || u.hostname === 'cdn.jsdelivr.net')) return;
  const page = e.request.mode === 'navigate';
  // 서버 것을 먼저 쓰고, 3초 안에 안 오거나 전파가 없으면 저장한 것을 준다. 저장 안 된 인원 화면은 첫 화면이 대신 열려 주소의 인원으로 다시 그린다.
  e.respondWith(caches.open(V).then(async (cache) => {
    try {
      const res = await Promise.race([fetch(e.request), new Promise((_, no) => setTimeout(no, 3000))]);
      if (res.ok || res.type === 'opaque') cache.put(e.request, res.clone());
      return res;
    } catch {
      return (await cache.match(e.request, { ignoreSearch: page })) || (page && await cache.match(BASE)) || Response.error();
    }
  }));
});
