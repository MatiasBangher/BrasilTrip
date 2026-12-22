const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('initial screen shows BrasilTrip', () => {
  const html = read('index.html');

  assert.match(html, /<h1>BrasilTrip<\/h1>/);
  assert.match(html, /<p>Compara cuánto cuesta en pesos cada forma de pago\.<\/p>/);
});

test('initial screen adapts to the phone width', () => {
  const html = read('index.html');

  assert.match(html, /<meta name="viewport" content="width=device-width, initial-scale=1">/);
});

test('app can be installed on the home screen', () => {
  const html = read('index.html');
  const manifest = JSON.parse(read('manifest.webmanifest'));
  const pngSize = (file) => {
    const png = fs.readFileSync(path.join(__dirname, '..', file));
    return `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`;
  };

  assert.match(html, /<link rel="manifest" href="manifest\.webmanifest">/);
  assert.match(html, /<link rel="apple-touch-icon" href="icon-192\.png">/);
  assert.equal(manifest.name, 'BrasilTrip');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, './');
  assert.deepEqual(manifest.icons.map((icon) => icon.sizes), ['192x192', '512x512']);
  for (const icon of manifest.icons) {
    assert.equal(pngSize(icon.src), icon.sizes);
  }
});

test('app works when published under a subpath', () => {
  const html = read('index.html');
  const manifest = JSON.parse(read('manifest.webmanifest'));
  const urls = [
    ...[...html.matchAll(/(?:href|src)="([^"]*)"/g)].map((match) => match[1]),
    manifest.start_url,
    ...manifest.icons.map((icon) => icon.src),
  ];

  for (const url of urls) {
    assert.doesNotMatch(url, /^(\/|[a-z]+:)/);
  }
});
