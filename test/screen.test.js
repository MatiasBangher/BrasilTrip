const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

// Runs the scripts of index.html against a minimal fake DOM, the way a browser would.
// Passing the same storage again is reopening the app on the same phone.
function openApp(storage = new Map()) {
  const html = read('index.html');
  const elements = new Map(
    [...html.matchAll(/id="([^"]+)"/g)].map(([, id]) => {
      const listeners = {};
      return [id, {
        value: '',
        textContent: '',
        addEventListener: (type, listener) => (listeners[type] = listener),
        input: () => listeners.input?.(),
      }];
    }),
  );
  const context = vm.createContext({
    document: { getElementById: (id) => elements.get(id) ?? null },
    navigator: {},
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, String(value)),
    },
  });
  for (const [, src, code] of html.matchAll(/<script(?: src="([^"]+)")?>([\s\S]*?)<\/script>/g)) {
    vm.runInContext(src ? read(src) : code, context);
  }

  const element = (id) => {
    assert.ok(elements.has(id), `the screen has no #${id}`);
    return elements.get(id);
  };
  const type = (id, text) => {
    element(id).value = text;
    element(id).input();
  };

  return { type, text: (id) => element(id).textContent, value: (id) => element(id).value };
}

test('shows $ 3.500 for 12,50 reais at 280 pesos per real', () => {
  const app = openApp();

  app.type('rate', '280');
  app.type('amount', '12,50');

  assert.equal(app.text('result'), 'Con reales en efectivo: $ 3.500');
});

test('shows the cost rounded to whole pesos', () => {
  const app = openApp();

  app.type('rate', '281,5');
  app.type('amount', '10,50');

  // The exact cost is 2955.75 pesos.
  assert.equal(app.text('result'), 'Con reales en efectivo: $ 2.956');
});

test('keeps the rate after reopening the app, with an empty amount', () => {
  const phone = new Map();
  const first = openApp(phone);
  first.type('rate', '280');
  first.type('amount', '12,50');

  const reopened = openApp(phone);

  assert.equal(reopened.value('rate'), '280');
  assert.equal(reopened.value('amount'), '');
  reopened.type('amount', '10');
  assert.equal(reopened.text('result'), 'Con reales en efectivo: $ 2.800');
});

test('lets the saved rate be changed', () => {
  const phone = new Map();
  openApp(phone).type('rate', '280');

  openApp(phone).type('rate', '300');
  const reopened = openApp(phone);

  assert.equal(reopened.value('rate'), '300');
  reopened.type('amount', '10');
  assert.equal(reopened.text('result'), 'Con reales en efectivo: $ 3.000');
});

test('shows no cost and asks for the rate when it is missing or invalid', () => {
  const message = 'Escribe los pesos por 1 real.';
  const app = openApp();

  app.type('amount', '12,50');
  assert.equal(app.text('result'), message);

  for (const rate of ['0', '-280', 'abc', '']) {
    app.type('rate', '280');
    app.type('rate', rate);
    assert.equal(app.text('result'), message, `rate "${rate}"`);
  }
});

test('shows no cost and asks for the amount when it is missing or invalid', () => {
  const message = 'Escribe un monto mayor que cero.';
  const app = openApp();

  app.type('rate', '280');
  assert.equal(app.text('result'), message);

  for (const amount of ['0', '-10', 'abc', '']) {
    app.type('amount', '10');
    app.type('amount', amount);
    assert.equal(app.text('result'), message, `amount "${amount}"`);
  }
});

test('asks for both when both are wrong', () => {
  const message = 'Escribe los pesos por 1 real. Escribe un monto mayor que cero.';
  const app = openApp();

  assert.equal(app.text('result'), message);

  app.type('rate', 'abc');
  app.type('amount', '0');
  assert.equal(app.text('result'), message);
});

test('rounds half a peso up', () => {
  const app = openApp();

  app.type('rate', '200,20');
  app.type('amount', '162,50');

  // The exact cost is 32532.50 pesos.
  assert.equal(app.text('result'), 'Con reales en efectivo: $ 32.533');
});

test('shows $ 3.750 with dollar bills for 12,50 reais at 5 reais and 1.500 pesos per dollar', () => {
  const app = openApp();

  app.type('brlPerUsd', '5');
  app.type('arsPerUsd', '1.500');
  app.type('amount', '12,50');

  assert.equal(app.text('dollarResult'), 'Con dólar billete: $ 3.750');
});

test('shows both costs when all rates are loaded', () => {
  const app = openApp();

  app.type('rate', '280');
  app.type('brlPerUsd', '5');
  app.type('arsPerUsd', '1.500');
  app.type('amount', '12,50');

  assert.equal(app.text('result'), 'Con reales en efectivo: $ 3.500');
  assert.equal(app.text('dollarResult'), 'Con dólar billete: $ 3.750');
});

test('rounds only the final dollar cost, half a peso up', () => {
  const app = openApp();

  app.type('brlPerUsd', '5,30');
  app.type('arsPerUsd', '1.431');
  app.type('amount', '1,15');

  // The exact cost is 310.50 pesos.
  assert.equal(app.text('dollarResult'), 'Con dólar billete: $ 311');
});

test('keeps the dollar rates after reopening the app', () => {
  const phone = new Map();
  const first = openApp(phone);
  first.type('brlPerUsd', '5');
  first.type('arsPerUsd', '1.500');

  const reopened = openApp(phone);

  assert.equal(reopened.value('brlPerUsd'), '5');
  assert.equal(reopened.value('arsPerUsd'), '1.500');
  reopened.type('amount', '12,50');
  assert.equal(reopened.text('dollarResult'), 'Con dólar billete: $ 3.750');
});

test('lets the saved dollar rates be changed', () => {
  const phone = new Map();
  const first = openApp(phone);
  first.type('brlPerUsd', '5');
  first.type('arsPerUsd', '1.500');

  const second = openApp(phone);
  second.type('brlPerUsd', '4');
  second.type('arsPerUsd', '1.600');
  const reopened = openApp(phone);

  assert.equal(reopened.value('brlPerUsd'), '4');
  assert.equal(reopened.value('arsPerUsd'), '1.600');
  reopened.type('amount', '10');
  assert.equal(reopened.text('dollarResult'), 'Con dólar billete: $ 4.000');
});

test('shows the cash cost and names each missing or invalid dollar rate', () => {
  const brlMessage = 'Escribe los reales por 1 dólar.';
  const arsMessage = 'Escribe los pesos por 1 dólar.';
  const app = openApp();

  app.type('rate', '280');
  app.type('amount', '12,50');
  assert.equal(app.text('result'), 'Con reales en efectivo: $ 3.500');
  assert.equal(app.text('dollarResult'), `${brlMessage} ${arsMessage}`);

  for (const invalid of ['0', '-5', 'abc', '']) {
    app.type('brlPerUsd', invalid);
    app.type('arsPerUsd', '1.500');
    assert.equal(app.text('dollarResult'), brlMessage, `reais per dollar "${invalid}"`);

    app.type('brlPerUsd', '5');
    app.type('arsPerUsd', invalid);
    assert.equal(app.text('dollarResult'), arsMessage, `pesos per dollar "${invalid}"`);
    assert.equal(app.text('result'), 'Con reales en efectivo: $ 3.500');
  }
});

test('shows the dollar cost and names the missing or invalid cash rate', () => {
  const app = openApp();

  app.type('brlPerUsd', '5');
  app.type('arsPerUsd', '1.500');
  app.type('amount', '12,50');

  for (const invalid of ['', '0', '-280', 'abc']) {
    app.type('rate', invalid);
    assert.equal(app.text('result'), 'Escribe los pesos por 1 real.', `rate "${invalid}"`);
    assert.equal(app.text('dollarResult'), 'Con dólar billete: $ 3.750');
  }
});

test('asks for a valid amount in both results', () => {
  const message = 'Escribe un monto mayor que cero.';
  const app = openApp();

  // Nothing typed yet: each result already lists what it needs.
  assert.equal(
    app.text('dollarResult'),
    `Escribe los reales por 1 dólar. Escribe los pesos por 1 dólar. ${message}`,
  );

  app.type('rate', '280');
  app.type('brlPerUsd', '5');
  app.type('arsPerUsd', '1.500');
  for (const amount of ['', '0', '-10', 'abc']) {
    app.type('amount', '10');
    app.type('amount', amount);
    assert.equal(app.text('result'), message, `amount "${amount}"`);
    assert.equal(app.text('dollarResult'), message, `amount "${amount}"`);
  }
});
