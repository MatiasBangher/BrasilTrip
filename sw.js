const FILES = [
  './', 'index.html', 'calc.js', 'rates.js', 'styles.css', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  'fonts/figtree.woff2',
  'logos/reales.svg', 'logos/dolares.svg', 'logos/tarjeta.svg', 'logos/chaco.webp', 'logos/cocos.webp',
  'logos/mercadopago.webp', 'logos/belo.webp', 'logos/lemon.webp', 'logos/fiwind.webp',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open('brasiltrip').then((cache) => cache.addAll(FILES)));
});

async function fetchAndSave(request) {
  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open('brasiltrip');
    await cache.put(request, response.clone());
  }
  return response;
}

// A weak signal can leave a request hanging, so the saved copy wins after 3 seconds.
async function answer(request) {
  const network = fetchAndSave(request);
  const timeout = new Promise((resolve) => setTimeout(resolve, 3000));
  const response = await Promise.race([network, timeout]).catch(() => undefined);
  if (response?.ok) return response;
  return (await caches.match(request)) ?? network;
}

// An old rate must never pass as current, so rates skip the offline copy.
const RATES = /^https:\/\/(dolarapi\.com|olinda\.bcb\.gov\.br|criptoya\.com)\//;

self.addEventListener('fetch', (event) => {
  if (RATES.test(event.request.url)) return;
  event.respondWith(answer(event.request));
});
