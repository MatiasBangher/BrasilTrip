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
        id,
        value: '',
        textContent: '',
        addEventListener: (type, listener) => (listeners[type] = listener),
        input: () => listeners.input?.(),
        click: () => listeners.click?.(),
        focus: () => listeners.focus?.(),
        select() {
          this.selected = this.value;
        },
      }];
    }),
  );
  const items = html.match(/<ol id="options">([\s\S]*?)<\/ol>/)?.[1] ?? '';
  let order = [...items.matchAll(/<li id="([^"]+)"/g)].map(([, id]) => id);
  // Like the DOM, appending an item that is already in the list moves it to the end.
  elements.get('options').append = (...nodes) => {
    const moved = nodes.map((node) => node.id);
    order = [...order.filter((id) => !moved.includes(id)), ...moved];
  };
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

  const text = (id) => element(id).textContent;
  // What the traveller reads in the list, from top to bottom.
  const list = () => order.map(text);

  const highlighted = () => order.filter((id) => element(id).className === 'cheapest').map(text);

  // Taps a field and returns the text left selected, which typing would replace.
  const tap = (id) => {
    element(id).click();
    return element(id).selected;
  };

  // Reaches a field without tapping it, as the keyboard's next button or Tab does.
  const focus = (id) => {
    element(id).focus();
    return element(id).selected;
  };

  return { type, tap, focus, text, list, highlighted, value: (id) => element(id).value };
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
  const message = 'Con reales en efectivo: Escribe los pesos por 1 real.';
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
  const check = (label) => {
    assert.equal(app.text('result'), 'Con reales en efectivo', label);
    assert.equal(app.text('amountNotice'), message, label);
  };

  app.type('rate', '280');
  check('nothing typed');

  for (const amount of ['0', '-10', 'abc', '']) {
    app.type('amount', '10');
    app.type('amount', amount);
    check(`amount "${amount}"`);
  }
});

test('asks for both when both are wrong', () => {
  const rateMessage = 'Con reales en efectivo: Escribe los pesos por 1 real.';
  const amountMessage = 'Escribe un monto mayor que cero.';
  const app = openApp();
  const check = () => {
    assert.equal(app.text('result'), rateMessage);
    assert.equal(app.text('amountNotice'), amountMessage);
  };

  check();

  app.type('rate', 'abc');
  app.type('amount', '0');
  check();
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
  const brlMessage = 'Con dólar billete: Escribe los reales por 1 dólar.';
  const arsMessage = 'Con dólar billete: Escribe los pesos por 1 dólar.';
  const app = openApp();

  app.type('rate', '280');
  app.type('amount', '12,50');
  assert.equal(app.text('result'), 'Con reales en efectivo: $ 3.500');
  assert.equal(app.text('dollarResult'), `${brlMessage} Escribe los pesos por 1 dólar.`);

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
    assert.equal(app.text('result'), 'Con reales en efectivo: Escribe los pesos por 1 real.', `rate "${invalid}"`);
    assert.equal(app.text('dollarResult'), 'Con dólar billete: $ 3.750');
  }
});

test('asks for a valid amount once, keeping each rate notice', () => {
  const message = 'Escribe un monto mayor que cero.';
  const app = openApp();

  // Nothing typed yet: each method lists the rates it needs.
  assert.equal(
    app.text('dollarResult'),
    'Con dólar billete: Escribe los reales por 1 dólar. Escribe los pesos por 1 dólar.',
  );
  assert.equal(app.text('amountNotice'), message);

  app.type('rate', '280');
  app.type('brlPerUsd', '5');
  app.type('arsPerUsd', '1.500');
  for (const amount of ['', '0', '-10', 'abc']) {
    app.type('amount', '10');
    app.type('amount', amount);
    assert.equal(app.text('result'), 'Con reales en efectivo', `amount "${amount}"`);
    assert.equal(app.text('dollarResult'), 'Con dólar billete', `amount "${amount}"`);
    assert.equal(app.text('amountNotice'), message, `amount "${amount}"`);
  }
});

test('lists cash reais before dollar bills when reais are cheaper', () => {
  const app = openApp();

  app.type('rate', '280');
  app.type('brlPerUsd', '5');
  app.type('arsPerUsd', '1.500');
  app.type('amount', '12,50');

  assert.deepEqual(app.list(), ['Con reales en efectivo: $ 3.500', 'Con dólar billete: $ 3.750']);
});

test('moves dollar bills first when pesos per dollar drops to 1.300', () => {
  const app = openApp();
  app.type('rate', '280');
  app.type('brlPerUsd', '5');
  app.type('arsPerUsd', '1.500');
  app.type('amount', '12,50');

  app.type('arsPerUsd', '1.300');

  assert.deepEqual(app.list(), ['Con dólar billete: $ 3.250', 'Con reales en efectivo: $ 3.500']);
});

test('orders by exact cost when both round to the same peso', () => {
  const app = openApp();

  // Exact costs: 3000.20 with reais and 3000.10 with dollar bills.
  app.type('rate', '300,02');
  app.type('brlPerUsd', '5');
  app.type('arsPerUsd', '1.500,05');
  app.type('amount', '10');

  assert.deepEqual(app.list(), ['Con dólar billete: $ 3.000', 'Con reales en efectivo: $ 3.000']);
});

test('keeps cash reais first on a tie', () => {
  const app = openApp();
  app.type('rate', '300');
  app.type('brlPerUsd', '5');
  app.type('arsPerUsd', '1.400');
  app.type('amount', '10');

  // Dollar bills were first; now both cost 3000 pesos.
  app.type('arsPerUsd', '1.500');

  assert.deepEqual(app.list(), ['Con reales en efectivo: $ 3.000', 'Con dólar billete: $ 3.000']);
});

test('lists methods without a cost last, naming what to fix', () => {
  const noRate = 'Con reales en efectivo: Escribe los pesos por 1 real.';
  const noBrl = 'Con dólar billete: Escribe los reales por 1 dólar.';
  const noArs = 'Con dólar billete: Escribe los pesos por 1 dólar.';
  const app = openApp();
  app.type('brlPerUsd', '5');
  app.type('arsPerUsd', '1.500');
  app.type('amount', '12,50');

  for (const invalid of ['', '0', '-280', 'abc']) {
    app.type('rate', invalid);
    assert.deepEqual(app.list(), ['Con dólar billete: $ 3.750', noRate], `rate "${invalid}"`);
  }

  app.type('rate', '280');
  for (const invalid of ['', '0', '-5', 'abc']) {
    app.type('brlPerUsd', invalid);
    assert.deepEqual(app.list(), ['Con reales en efectivo: $ 3.500', noBrl], `reais "${invalid}"`);
    app.type('brlPerUsd', '5');
    app.type('arsPerUsd', invalid);
    assert.deepEqual(app.list(), ['Con reales en efectivo: $ 3.500', noArs], `pesos "${invalid}"`);
    app.type('arsPerUsd', '1.500');
  }

  // Neither has a cost: the original order is kept.
  app.type('rate', '');
  app.type('arsPerUsd', '');
  assert.deepEqual(app.list(), [noRate, noArs]);
});

test('shows the amount warning once and no costs', () => {
  const names = ['Con reales en efectivo', 'Con dólar billete'];
  const app = openApp();
  app.type('rate', '280');
  app.type('brlPerUsd', '5');
  app.type('arsPerUsd', '1.500');

  for (const amount of ['', '0', '-10', 'abc']) {
    app.type('amount', '10');
    assert.equal(app.text('amountNotice'), '');
    app.type('amount', amount);
    assert.equal(app.text('amountNotice'), 'Escribe un monto mayor que cero.', `amount "${amount}"`);
    assert.deepEqual(app.list(), names, `amount "${amount}"`);
  }
});

test('shows the amount first, then the methods, then the rates', () => {
  const html = read('index.html');

  const ids = [...html.matchAll(/id="(amount|options|rate|brlPerUsd|arsPerUsd)"/g)].map(([, id]) => id);

  assert.deepEqual(ids, ['amount', 'options', 'rate', 'brlPerUsd', 'arsPerUsd']);
});

test('highlights only the cheapest method', () => {
  const app = openApp();

  app.type('rate', '280');
  app.type('brlPerUsd', '5');
  app.type('arsPerUsd', '1.500');
  app.type('amount', '12,50');

  assert.deepEqual(app.highlighted(), ['Con reales en efectivo: $ 3.500']);
});

test('moves the highlight when another method becomes cheapest', () => {
  const app = openApp();
  app.type('rate', '280');
  app.type('brlPerUsd', '5');
  app.type('arsPerUsd', '1.500');
  app.type('amount', '12,50');

  app.type('arsPerUsd', '1.300');

  assert.deepEqual(app.highlighted(), ['Con dólar billete: $ 3.250']);
});

test('highlights no method when none has a cost', () => {
  const app = openApp();
  assert.deepEqual(app.highlighted(), []);

  app.type('rate', '280');
  app.type('amount', '10');
  app.type('amount', '');

  assert.deepEqual(app.highlighted(), []);
});

test('every field opens the numeric keyboard', () => {
  const fields = read('index.html').match(/<input[^>]*>/g);

  assert.equal(fields.length, 4);
  for (const field of fields) assert.match(field, /inputmode="decimal"/);
});

test('selects the written amount when its field is tapped, so typing replaces it', () => {
  const app = openApp();
  app.type('amount', '12,50');

  assert.equal(app.tap('amount'), '12,50');
});

test('selects the written amount when its field is reached without a tap', () => {
  const app = openApp();
  app.type('amount', '12,50');

  assert.equal(app.focus('amount'), '12,50');
});
