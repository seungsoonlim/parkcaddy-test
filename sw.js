// 캐시하지 않는다. 설치(홈 화면 추가) 요건만 채우는 통과용 서비스 워커.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
