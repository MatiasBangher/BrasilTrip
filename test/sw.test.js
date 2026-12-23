const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

// Runs sw.js against an in-memory cache, the way a browser would drive it.
function loadServiceWorker() {
  const listeners = {};
  const saved = new Map();
  const network = { online: true, ok: true, version: 'v1', delay: null };
  const fetch = async (request) => {
    await network.delay;
    if (!network.online) throw new TypeError('Failed to fetch');
    const response = { ok: network.ok, body: `${network.version} of ${request.url}` };
    response.clone = () => ({ ...response });
    return response;
  };
  const cache = {
    addAll: async (urls) => {
      for (const url of urls) saved.set(url, await fetch({ url }));
    },
    put: async (request, response) => saved.set(request.url, response),
  };
  vm.runInNewContext(read('sw.js'), {
    self: { addEventListener: (type, listener) => (listeners[type] = listener) },
    caches: { open: async () => cache, match: async (request) => saved.get(request.url) },
    fetch,
    setTimeout: (...args) => setTimeout(...args),
  });

  async function install() {
    let work;
    listeners.install({ waitUntil: (promise) => (work = promise) });
    await work;
  }

  // Without a fetch listener the browser goes straight to the network.
  async function open(url) {
    const request = { url };
    let response;
    listeners.fetch?.({ request, respondWith: (promise) => (response = promise) });
    return (await (response ?? fetch(request))).body;
  }

  return { install, open, saved, network };
}

test('first visit saves every file of the initial screen', async () => {
  const worker = loadServiceWorker();

  await worker.install();

  assert.match(read('index.html'), /navigator\.serviceWorker\.register\('sw\.js'\)/);
  assert.match(read('index.html'), /<link rel="stylesheet" href="styles\.css">/);
  assert.deepEqual(
    [...worker.saved.keys()].sort(),
    [
      './', 'calc.js', 'fonts/figtree.woff2', 'icon-192.png', 'icon-512.png', 'index.html',
      'logos/belo.webp', 'logos/chaco.webp', 'logos/cocos.webp', 'logos/dolares.svg', 'logos/fiwind.webp',
      'logos/lemon.webp', 'logos/mercadopago.webp', 'logos/reales.svg', 'logos/tarjeta.svg',
      'manifest.webmanifest', 'rates.js', 'styles.css',
    ],
  );
});

test('initial screen opens with no connection', async () => {
  const worker = loadServiceWorker();
  await worker.install();

  worker.network.online = false;

  assert.equal(await worker.open('./'), 'v1 of ./');
});

test('latest version is shown when there is connection', async () => {
  const worker = loadServiceWorker();
  await worker.install();

  worker.network.version = 'v2';

  assert.equal(await worker.open('./'), 'v2 of ./');
});

test('latest seen version opens with no connection', async () => {
  const worker = loadServiceWorker();
  await worker.install();
  worker.network.version = 'v2';
  await worker.open('./');

  worker.network.online = false;

  assert.equal(await worker.open('./'), 'v2 of ./');
});

test('a server error does not replace the saved screen', async () => {
  const worker = loadServiceWorker();
  await worker.install();
  worker.network.ok = false;
  worker.network.version = 'error page';
  await worker.open('./');

  worker.network.online = false;

  assert.equal(await worker.open('./'), 'v1 of ./');
});

const orStillWaiting = (promise) =>
  Promise.race([promise, new Promise((resolve) => setImmediate(resolve, 'still waiting'))]);

test('a saved screen opens when the network does not answer', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const worker = loadServiceWorker();
  await worker.install();
  let answer;
  worker.network.delay = new Promise((resolve) => (answer = resolve));

  const saved = worker.open('./');
  const unsaved = worker.open('other');
  t.mock.timers.tick(3000);

  assert.equal(await orStillWaiting(saved), 'v1 of ./');
  // With nothing saved there is no fallback, so it keeps waiting for the network.
  assert.equal(await orStillWaiting(unsaved), 'still waiting');
  answer();
  assert.equal(await unsaved, 'v1 of other');
});

test('a saved screen opens when the server answers with an error', async () => {
  const worker = loadServiceWorker();
  await worker.install();
  worker.network.ok = false;
  worker.network.version = 'error page';

  assert.equal(await worker.open('./'), 'v1 of ./');
  assert.equal(await worker.open('other'), 'error page of other');
});

test('never saves or serves rates from the offline copy', async () => {
  const worker = loadServiceWorker();
  await worker.install();
  const urls = ['https://dolarapi.com/v1/dolares/oficial', 'https://olinda.bcb.gov.br/olinda/servico/PTAX'];
  for (const url of urls) assert.equal(await worker.open(url), `v1 of ${url}`);
  for (const url of urls) assert.equal(worker.saved.has(url), false, url);

  worker.network.online = false;

  for (const url of urls) await assert.rejects(worker.open(url), /Failed to fetch/);
});

test('never saves or serves Pix quotes from the offline copy', async () => {
  const worker = loadServiceWorker();
  await worker.install();
  const url = 'https://criptoya.com/api/pix';
  assert.equal(await worker.open(url), `v1 of ${url}`);
  assert.equal(worker.saved.has(url), false);

  worker.network.online = false;

  await assert.rejects(worker.open(url), /Failed to fetch/);
});
