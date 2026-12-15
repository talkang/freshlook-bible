/* 레마 바이블 — Service Worker
   셸은 즉시, 본문 66권은 설치 후 백그라운드로 캐시합니다. */
const VERSION = 'fl-v1.11.39';
const SHELL = VERSION + '-shell';
const DATA = VERSION + '-data';
/* 웹글꼴(Noto Serif KR · Pretendard)은 판이 바뀜다고 다시 받지 않도록 별도 이름으로 둡니다 */
const FONT_CACHE = 'fl-fonts-v1';
const FONT_HOSTS = /(^|\.)(fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net)$/;
/* 웹글꼴 CSS 는 설치 때 한 번 받아 둡니다 — 첫 방문 뒤 오프라인에서도 같은 글꼴로 열리도록 */
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400..800&family=Noto+Serif+KR:wght@300..800&display=swap';
async function warmFonts() {
  try {
    const cache = await caches.open(FONT_CACHE);
    if (await cache.match(FONT_CSS)) return;
    const res = await fetch(new Request(FONT_CSS, { cache: 'reload', mode: 'cors' }));
    if (res && (res.ok || res.type === 'opaque')) await cache.put(FONT_CSS, res.clone());
  } catch (e) {}
}

const BOOKS = 66;

const SHELL_FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'assets/css/app.css',
  'assets/css/print.css',
  'assets/css/appendix.css',
  'assets/js/app.js',
  'assets/js/tocmeta.js',
  'assets/js/toc3.js',
  'assets/js/torah.js',
  'assets/js/structure.js',
  'assets/js/genealogy.js',
  'assets/js/kings.js',
  'assets/js/render.js',
  'assets/js/colorize.js',
  'assets/js/parser.js',
  'assets/js/print.js',
  'assets/js/strong.js',
  'assets/js/appendix.js',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
  'assets/icons/favicon.svg',
  'assets/icons/favicon-32.png',
  'data/index.json',
  'data/chronology.json',
  'data/freshlook-structure.json',
  'data/torah/parashot.json',
  'data/appendix/prayer-guide.json',
  'data/appendix/creeds.json',
  'data/appendix/responsive-readings.json',
  'data/appendix/hymn-toc.json'     // 21세기 찬송가 제목 분류 (1~645장)
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    await Promise.all(SHELL_FILES.map(async (f) => {
      try { await cache.add(new Request(f, { cache: 'reload' })); } catch (e) {}
    }));
    // 본문 미리 받아두기 (실패해도 설치에는 영향 없음)
    const data = await caches.open(DATA);
    for (let i = 1; i <= BOOKS; i++) {
      const url = 'data/books/' + String(i).padStart(2, '0') + '.json';
      try {
        if (!(await data.match(url))) await data.add(new Request(url, { cache: 'reload' }));
      } catch (e) {}
    }
    await warmFonts().catch(() => {});
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => !k.startsWith(VERSION) && !k.startsWith('fl-fonts')).map(k => caches.delete(k)));
    warmFonts().catch(() => {});
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // 웹글꼴 — 한 번 받아 두면 인터넷 없이도 같은 글꼴로 읽습니다
  if (FONT_HOSTS.test(url.hostname)) {
    event.respondWith((async () => {
      const cache = await caches.open(FONT_CACHE);
      const hit = await cache.match(req);
      const net = fetch(req).then((res) => {
        if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
        return res;
      }).catch(() => null);
      return hit || (await net) || new Response('', { status: 504 });
    })());
    return;
  }

  if (url.origin !== self.location.origin) return;

  // 본문 JSON: 캐시 우선 (오프라인 읽기)
  if (url.pathname.includes('/data/')) {
    event.respondWith((async () => {
      const cached = await caches.match(req);
      if (cached) return cached;
      try {
        const res = await fetch(req);
        const cache = await caches.open(DATA);
        cache.put(req, res.clone());
        return res;
      } catch (e) {
        return new Response('{}', { headers: { 'Content-Type': 'application/json' } });
      }
    })());
    return;
  }

  // 셸: 캐시 우선 + 백그라운드 갱신
  event.respondWith((async () => {
    const cached = await caches.match(req, { ignoreSearch: true });
    const network = fetch(req).then((res) => {
      if (res && res.ok) caches.open(SHELL).then(c => c.put(req, res.clone()));
      return res;
    }).catch(() => null);
    return cached || (await network) || caches.match('index.html');
  })());
});
