const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

// The card row while its rates have not arrived.
const pendingCard = 'Con tarjeta en pesos: Consultando cotizaciones…';
const pendingDebits = [
  'Con débito Banco del Chaco: Consultando cotizaciones…',
  'Con débito Cocos: Consultando cotizaciones…',
];

const settle = () => new Promise((resolve) => setImmediate(resolve));

// Only the blue dollar answers, so the other methods stay pending.
const blueOnly = (blue = { venta: 1500 }) => async (url) => {
  if (!url.endsWith('/blue')) return new Promise(() => {});
  return { ok: true, json: async () => ({ fechaActualizacion: '2026-12-22T18:05:00.000Z', ...blue }) };
};

// Runs the scripts of index.html against a minimal fake DOM, the way a browser would.
// Passing the same storage again is reopening the app on the same phone.
function openApp(storage = new Map(), fetch = () => new Promise(() => {})) {
  const html = read('index.html');
  const elements = new Map();
  const fakeElement = (id) => {
    const listeners = {};
    let ownText = '';
    return {
      id,
      value: '',
      children: [],
      // Like the DOM, an element reads as the text of everything inside it.
      get textContent() {
        return this.children.length ? this.children.map((child) => child.textContent).join('') : ownText;
      },
      set textContent(text) {
        ownText = text;
      },
      // Elements created by the app can be found once they are appended.
      append(...nodes) {
        for (const node of nodes) elements.set(node.id, node);
        const moved = new Set(nodes);
        // Like the DOM, appending an element that is already there moves it to the end.
        this.children = [...this.children.filter((child) => !moved.has(child)), ...nodes];
      },
      addEventListener: (type, listener) => (listeners[type] = listener),
      input: () => listeners.input?.(),
      click: () => listeners.click?.(),
      focus: () => listeners.focus?.(),
      select() {
        this.selected = this.value;
      },
    };
  };
  for (const [, id] of html.matchAll(/id="([^"]+)"/g)) elements.set(id, fakeElement(id));
  const documentListeners = {};
  const windowListeners = {};
  const context = vm.createContext({
    fetch,
    Date,
    // Unref'd so a rate that never answers does not keep the test run waiting.
    setTimeout: (...args) => setTimeout(...args).unref?.(),
    document: {
      getElementById: (id) => elements.get(id) ?? null,
      createElement: () => fakeElement(''),
      addEventListener: (type, listener) => (documentListeners[type] = listener),
      visibilityState: 'visible',
    },
    navigator: {},
    addEventListener: (type, listener) => (windowListeners[type] = listener),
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
  const reading = (item) => item.children.find((child) => child.className === 'label').textContent;
  const rows = () => element('options').children;
  // Pix rows are left out unless a test asks for them.
  const list = ({ pix = false } = {}) => rows().map(reading).filter((row) => pix || !row.startsWith('Con Pix de '));

  const highlighted = () => rows().filter((item) => item.className === 'cheapest').map(reading);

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

  // Returns to the app after it was in the background.
  const comeBack = () => documentListeners.visibilitychange?.();

  // The phone recovers the connection.
  const reconnect = () => windowListeners.online?.();

  // The parts of a row that go around its label, found by the id of its label.
  const part = (labelId, className) => rows()
    .find((item) => item.children.some((child) => child.id === labelId))
    .children.find((child) => child.className === className);
  const press = (id) => element(id).click();

  return {
    type, tap, focus, comeBack, reconnect, text, list, highlighted, part, press,
    value: (id) => element(id).value,
    className: (id) => element(id).className,
  };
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

test('shows $ 3.750 with dollar bills for 12,50 reais at 5 reais and 1.500 pesos per dollar', async () => {
  const blue = { venta: 1500 };
  const app = openApp(new Map(), blueOnly(blue));

  app.type('brlPerUsd', '5');
  app.type('amount', '12,50');
  await settle();

  assert.equal(app.text('dollarResult'), 'Con dólar billete: $ 3.750');
});

test('shows both costs when all rates are loaded', async () => {
  const blue = { venta: 1500 };
  const app = openApp(new Map(), blueOnly(blue));

  app.type('rate', '280');
  app.type('brlPerUsd', '5');
  app.type('amount', '12,50');
  await settle();

  assert.equal(app.text('result'), 'Con reales en efectivo: $ 3.500');
  assert.equal(app.text('dollarResult'), 'Con dólar billete: $ 3.750');
});

test('rounds only the final dollar cost, half a peso up', async () => {
  const blue = { venta: 1431 };
  const app = openApp(new Map(), blueOnly(blue));

  app.type('brlPerUsd', '5,30');
  app.type('amount', '1,15');
  await settle();

  // The exact cost is 310.50 pesos.
  assert.equal(app.text('dollarResult'), 'Con dólar billete: $ 311');
});

test('keeps the reais per dollar after reopening the app', async () => {
  const phone = new Map();
  openApp(phone).type('brlPerUsd', '5');

  const reopened = openApp(phone, blueOnly());
  reopened.type('amount', '12,50');
  await settle();

  assert.equal(reopened.value('brlPerUsd'), '5');
  assert.equal(reopened.text('dollarResult'), 'Con dólar billete: $ 3.750');
});

test('lets the saved reais per dollar be changed', async () => {
  const phone = new Map();
  openApp(phone).type('brlPerUsd', '5');

  openApp(phone).type('brlPerUsd', '4');
  const reopened = openApp(phone, blueOnly({ venta: 1600 }));
  reopened.type('amount', '10');
  await settle();

  assert.equal(reopened.value('brlPerUsd'), '4');
  assert.equal(reopened.text('dollarResult'), 'Con dólar billete: $ 4.000');
});

test('shows the cash cost and names the missing or invalid reais per dollar', async () => {
  const message = 'Con dólar billete: Escribe los reales por 1 dólar.';
  const app = openApp(new Map(), blueOnly());

  app.type('rate', '280');
  app.type('amount', '12,50');
  await settle();
  assert.equal(app.text('result'), 'Con reales en efectivo: $ 3.500');
  assert.equal(app.text('dollarResult'), message);

  for (const invalid of ['0', '-5', 'abc', '']) {
    app.type('brlPerUsd', invalid);
    assert.equal(app.text('dollarResult'), message, `reais per dollar "${invalid}"`);
  }
});

test('shows the dollar cost and names the missing or invalid cash rate', async () => {
  const blue = { venta: 1500 };
  const app = openApp(new Map(), blueOnly(blue));

  app.type('brlPerUsd', '5');
  app.type('amount', '12,50');
  await settle();

  for (const invalid of ['', '0', '-280', 'abc']) {
    app.type('rate', invalid);
    assert.equal(app.text('result'), 'Con reales en efectivo: Escribe los pesos por 1 real.', `rate "${invalid}"`);
    assert.equal(app.text('dollarResult'), 'Con dólar billete: $ 3.750');
  }
});

test('asks for a valid amount once, keeping each rate notice', async () => {
  const message = 'Escribe un monto mayor que cero.';
  const app = openApp(new Map(), blueOnly());

  // Nothing typed yet: each method lists the rates it needs.
  assert.equal(
    app.text('dollarResult'),
    'Con dólar billete: Escribe los reales por 1 dólar. Consultando cotizaciones…',
  );
  assert.equal(app.text('amountNotice'), message);

  app.type('rate', '280');
  app.type('brlPerUsd', '5');
  await settle();
  for (const amount of ['', '0', '-10', 'abc']) {
    app.type('amount', '10');
    app.type('amount', amount);
    assert.equal(app.text('result'), 'Con reales en efectivo', `amount "${amount}"`);
    assert.equal(app.text('dollarResult'), 'Con dólar billete', `amount "${amount}"`);
    assert.equal(app.text('amountNotice'), message, `amount "${amount}"`);
  }
});

test('lists cash reais before dollar bills when reais are cheaper', async () => {
  const blue = { venta: 1500 };
  const app = openApp(new Map(), blueOnly(blue));

  app.type('rate', '280');
  app.type('brlPerUsd', '5');
  app.type('amount', '12,50');
  await settle();

  assert.deepEqual(app.list(), ['Con reales en efectivo: $ 3.500', 'Con dólar billete: $ 3.750', pendingCard, ...pendingDebits]);
});

test('moves dollar bills first when pesos per dollar drops to 1.300', async () => {
  const blue = { venta: 1500 };
  const app = openApp(new Map(), blueOnly(blue));
  app.type('rate', '280');
  app.type('brlPerUsd', '5');
  app.type('amount', '12,50');

  await settle();
  assert.equal(app.text('dollarResult'), 'Con dólar billete: $ 3.750');
  blue.venta = 1300;
  app.comeBack();
  await settle();

  assert.deepEqual(app.list(), ['Con dólar billete: $ 3.250', 'Con reales en efectivo: $ 3.500', pendingCard, ...pendingDebits]);
});

test('orders by exact cost when both round to the same peso', async () => {
  const blue = { venta: 1500.05 };
  const app = openApp(new Map(), blueOnly(blue));

  // Exact costs: 3000.20 with reais and 3000.10 with dollar bills.
  app.type('rate', '300,02');
  app.type('brlPerUsd', '5');
  app.type('amount', '10');
  await settle();

  assert.deepEqual(app.list(), ['Con dólar billete: $ 3.000', 'Con reales en efectivo: $ 3.000', pendingCard, ...pendingDebits]);
});

test('keeps cash reais first on a tie', async () => {
  const blue = { venta: 1400 };
  const app = openApp(new Map(), blueOnly(blue));
  app.type('rate', '300');
  app.type('brlPerUsd', '5');
  app.type('amount', '10');

  await settle();
  assert.equal(app.text('dollarResult'), 'Con dólar billete: $ 2.800');
  // Dollar bills were first; now both cost 3000 pesos.
  blue.venta = 1500;
  app.comeBack();
  await settle();

  assert.deepEqual(app.list(), ['Con reales en efectivo: $ 3.000', 'Con dólar billete: $ 3.000', pendingCard, ...pendingDebits]);
});

test('lists methods without a cost last, naming what to fix', async () => {
  const noRate = 'Con reales en efectivo: Escribe los pesos por 1 real.';
  const noBrl = 'Con dólar billete: Escribe los reales por 1 dólar.';
  const blue = { venta: 1500 };
  const app = openApp(new Map(), blueOnly(blue));
  app.type('brlPerUsd', '5');
  app.type('amount', '12,50');
  await settle();

  for (const invalid of ['', '0', '-280', 'abc']) {
    app.type('rate', invalid);
    assert.deepEqual(app.list(), ['Con dólar billete: $ 3.750', noRate, pendingCard, ...pendingDebits], `rate "${invalid}"`);
  }

  app.type('rate', '280');
  for (const invalid of ['', '0', '-5', 'abc']) {
    app.type('brlPerUsd', invalid);
    assert.deepEqual(app.list(), ['Con reales en efectivo: $ 3.500', noBrl, pendingCard, ...pendingDebits], `reais "${invalid}"`);
    app.type('brlPerUsd', '5');
  }

  // Neither has a cost: the original order is kept.
  app.type('rate', '');
  app.type('brlPerUsd', '');
  assert.deepEqual(app.list(), [noRate, noBrl, pendingCard, ...pendingDebits]);
});

test('shows the amount warning once and no costs', async () => {
  const names = ['Con reales en efectivo', 'Con dólar billete', pendingCard, ...pendingDebits];
  const app = openApp(new Map(), blueOnly());
  app.type('rate', '280');
  app.type('brlPerUsd', '5');
  await settle();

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

  const ids = [...html.matchAll(/id="(amount|options|rate|brlPerUsd)"/g)].map(([, id]) => id);

  assert.deepEqual(ids, ['amount', 'options', 'rate', 'brlPerUsd']);
});

test('highlights only the cheapest method', async () => {
  const blue = { venta: 1500 };
  const app = openApp(new Map(), blueOnly(blue));

  app.type('rate', '280');
  app.type('brlPerUsd', '5');
  app.type('amount', '12,50');
  await settle();

  assert.deepEqual(app.highlighted(), ['Con reales en efectivo: $ 3.500']);
});

test('moves the highlight when another method becomes cheapest', async () => {
  const blue = { venta: 1500 };
  const app = openApp(new Map(), blueOnly(blue));
  app.type('rate', '280');
  app.type('brlPerUsd', '5');
  app.type('amount', '12,50');

  await settle();
  assert.equal(app.text('dollarResult'), 'Con dólar billete: $ 3.750');
  blue.venta = 1300;
  app.comeBack();
  await settle();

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

// Answers like the real sources; each one can be replaced to simulate a failure.
function rates({ official = {}, mep = {}, blue = {}, ptax = {}, pix = {} } = {}) {
  const json = (body) => ({ ok: true, json: async () => body });
  const requests = [];
  const fetch = async (url, options) => {
    requests.push({ url, options });
    if (url === 'https://criptoya.com/api/pix') return pix.answer ? pix.answer() : json(pix.body ?? pixQuotes());
    if (url.startsWith('https://dolarapi.com/')) {
      const dollar = { oficial: official, bolsa: mep, blue }[url.split('/').at(-1)];
      return dollar.answer
        ? dollar.answer()
        : json({ venta: 1500, fechaActualizacion: '2026-12-22T18:05:00.000Z', ...dollar });
    }
    return ptax.answer
      ? ptax.answer()
      : json({ value: ptax.value ?? [{ cotacaoVenda: 5, dataHoraCotacao: '2026-12-21 13:05:25.166' }] });
  };
  return { fetch, requests };
}


test('shows the card at $ 4.875, sorted with the other methods, without typing its rates', async () => {
  const app = openApp(new Map(), rates().fetch);
  app.type('rate', '280');
  app.type('brlPerUsd', '5');
  app.type('amount', '12,50');
  await settle();

  assert.deepEqual(app.list(), [
    'Con reales en efectivo: $ 3.500',
    'Con dólar billete: $ 3.750',
    'Con débito Banco del Chaco: $ 3.750',
    'Con débito Cocos: $ 3.863',
    'Con tarjeta en pesos: $ 4.875',
  ]);
});

test('uses the latest published PTAX from the last 10 days', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-22T15:00:00Z') });
  const quote = (cotacaoVenda, day) => ({ cotacaoVenda, dataHoraCotacao: `${day} 13:05:25.166` });
  const source = rates({ ptax: { value: [quote(4, '2026-12-18'), quote(5, '2026-12-21')] } });
  const app = openApp(new Map(), source.fetch);
  app.type('amount', '12,50');
  await settle();

  assert.equal(app.text('cardCost'), 'Con tarjeta en pesos: $ 4.875');
  const ptax = source.requests.find(({ url }) => url.includes('bcb.gov.br')).url;
  assert.match(ptax, /@dataInicial='12-12-2026'&@dataFinalCotacao='12-22-2026'/);
  // The browser's own cache must not answer with an old rate either.
  assert.deepEqual(source.requests.map(({ options }) => options?.cache), ['no-store', 'no-store', 'no-store', 'no-store', 'no-store']);
});

test('shows a loading notice and reorders the list when the rates arrive', async () => {
  let arrive;
  const waiting = new Promise((resolve) => (arrive = resolve));
  const official = { ok: true, json: async () => ({ venta: 1000, fechaActualizacion: '2026-12-22T18:05:00.000Z' }) };
  const app = openApp(new Map(), rates({ official: { answer: () => waiting.then(() => official) } }).fetch);
  app.type('rate', '280');
  app.type('amount', '12,50');
  await settle();
  assert.equal(app.text('cardCost'), pendingCard);

  arrive();
  await settle();

  assert.equal(app.list()[0], 'Con tarjeta en pesos: $ 3.250');
});

test('card detail says it is estimated, includes the 30% and dates each rate', async () => {
  // 02:00 UTC on the 23rd is still the 22nd in Argentina.
  const source = rates({ official: { fechaActualizacion: '2026-12-23T02:00:00.000Z' } });
  const app = openApp(new Map(), source.fetch);
  assert.equal(app.text('cardDetail'), '');

  await settle();

  assert.equal(
    app.text('cardDetail'),
    'Estimado, incluye 30% de percepción. Dólar oficial del 22/12/2026. Banco Central de Brasil del 21/12/2026.',
  );
});

test('shows the card last with a notice when either rate fails or is incomplete', async () => {
  const offline = async () => {
    throw new TypeError('Failed to fetch');
  };
  const serverError = async () => ({ ok: false, json: async () => ({ venta: 1500, value: [] }) });
  const quoted = (changes) => ({ cotacaoVenda: 5, dataHoraCotacao: '2026-12-21 13:05:25.166', ...changes });
  const failures = {
    'official offline': { official: { answer: offline } },
    'official server error': { official: { answer: serverError } },
    'official without price': { official: { venta: undefined } },
    'official without date': { official: { fechaActualizacion: undefined } },
    'PTAX offline': { ptax: { answer: offline } },
    'PTAX server error': { ptax: { answer: serverError } },
    'PTAX without quotes': { ptax: { value: [] } },
    'PTAX without price': { ptax: { value: [{ dataHoraCotacao: '2026-12-21 13:05:25.166' }] } },
    'PTAX without date': { ptax: { value: [{ cotacaoVenda: 5 }] } },
    'official price zero': { official: { venta: 0 } },
    'official price negative': { official: { venta: -1500 } },
    'official price true': { official: { venta: true } },
    'official price in an array': { official: { venta: [1500] } },
    'official date invalid': { official: { fechaActualizacion: 'not-a-date' } },
    'PTAX price zero': { ptax: { value: [quoted({ cotacaoVenda: 0 })] } },
    'PTAX price negative': { ptax: { value: [quoted({ cotacaoVenda: -5 })] } },
    'PTAX price as text': { ptax: { value: [quoted({ cotacaoVenda: '5' })] } },
    'PTAX date invalid': { ptax: { value: [quoted({ dataHoraCotacao: 'bad-date' })] } },
    'PTAX date impossible': { ptax: { value: [quoted({ dataHoraCotacao: '2026-99-99 13:05:25' })] } },
    'PTAX date as number': { ptax: { value: [quoted({ dataHoraCotacao: 1700000000 })] } },
  };

  for (const [label, failure] of Object.entries(failures)) {
    const app = openApp(new Map(), rates(failure).fetch);
    app.type('rate', '280');
    app.type('amount', '12,50');
    await settle();

    const notice = 'Con tarjeta en pesos: No se pudieron obtener las cotizaciones.';
    assert.equal(app.list()[0], 'Con reales en efectivo: $ 3.500', label);
    assert.equal(app.text('cardCost'), notice, label);
    // Nothing with a cost is listed after it.
    assert.ok(app.list().slice(app.list().indexOf(notice)).every((row) => !row.includes('$')), label);
    assert.equal(app.text('cardDetail'), '', label);
  }
});

test('gives up on a rate that does not answer', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const app = openApp(new Map(), rates({ ptax: { answer: () => new Promise(() => {}) } }).fetch);

  t.mock.timers.tick(9999);
  await settle();
  assert.equal(app.list()[2], pendingCard);

  t.mock.timers.tick(1);
  await settle();
  assert.equal(app.list()[2], 'Con tarjeta en pesos: No se pudieron obtener las cotizaciones.');
});

test('pads PTAX dates, which the Banco Central requires', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-01-09T15:00:00Z') });
  const source = rates();
  openApp(new Map(), source.fetch);

  const ptax = source.requests.find(({ url }) => url.includes('bcb.gov.br')).url;
  assert.match(ptax, /@dataInicial='12-30-2026'&@dataFinalCotacao='01-09-2027'/);
});

test('shows Banco del Chaco debit at $ 3.750 using the MEP dollar', async () => {
  const app = openApp(new Map(), rates({ official: { venta: 1000 } }).fetch);
  app.type('amount', '12,50');
  await settle();

  assert.equal(app.text('chacoCost'), 'Con débito Banco del Chaco: $ 3.750');
});

test('starts the Cocos fee at 3 and marks it as unconfirmed', async () => {
  const app = openApp(new Map(), rates().fetch);
  await settle();

  assert.equal(app.value('cocosFee'), '3');
  assert.match(app.text('cocosDetail'), /comisión 3% \(sin confirmar\)/);
});

test('shows Cocos debit at $ 3.825 with a 2% fee, sorted with the others', async () => {
  const app = openApp(new Map(), rates({ official: { venta: 1000 } }).fetch);
  app.type('cocosFee', '2');
  app.type('amount', '12,50');
  await settle();

  assert.equal(app.text('cocosCost'), 'Con débito Cocos: $ 3.825');
  assert.deepEqual(app.list().slice(0, 3), [
    'Con tarjeta en pesos: $ 3.250',
    'Con débito Banco del Chaco: $ 3.750',
    'Con débito Cocos: $ 3.825',
  ]);
  // A change in the fee updates the cost right away.
  app.type('cocosFee', '4');
  assert.equal(app.text('cocosCost'), 'Con débito Cocos: $ 3.900');
});

test('keeps a typed Cocos fee after reopening, lets it change, and drops the unconfirmed mark', async () => {
  const phone = new Map();
  openApp(phone).type('cocosFee', '2');

  const second = openApp(phone, rates().fetch);
  await settle();
  assert.equal(second.value('cocosFee'), '2');
  assert.match(second.text('cocosDetail'), /comisión 2%/);
  assert.doesNotMatch(second.text('cocosDetail'), /sin confirmar/);

  second.type('cocosFee', '1,5');
  assert.match(second.text('cocosDetail'), /comisión 1,5%/);
  assert.equal(openApp(phone).value('cocosFee'), '1,5');
});

test('accepts a 0% Cocos fee', async () => {
  const app = openApp(new Map(), rates().fetch);
  app.type('cocosFee', '0');
  app.type('amount', '12,50');
  await settle();

  assert.equal(app.text('cocosCost'), 'Con débito Cocos: $ 3.750');
});

test('debit details say estimated, the fee, and the date of each rate', async () => {
  const source = rates({ mep: { fechaActualizacion: '2026-12-20T18:05:00.000Z' } });
  const app = openApp(new Map(), source.fetch);
  await settle();

  const dates = 'Dólar MEP del 20/12/2026. Banco Central de Brasil del 21/12/2026.';
  assert.equal(app.text('chacoDetail'), `Estimado, comisión 0%. ${dates}`);
  assert.equal(app.text('cocosDetail'), `Estimado, comisión 3% (sin confirmar). ${dates}`);
});

test('shows no Cocos cost when the fee is erased or invalid, even after reopening', async () => {
  const notice = 'Con débito Cocos: Escribe la comisión de Cocos.';
  for (const fee of ['', '-1', 'abc']) {
    const phone = new Map();
    openApp(phone).type('cocosFee', fee);

    const app = openApp(phone, rates().fetch);
    app.type('rate', '280');
    app.type('amount', '12,50');
    await settle();

    assert.equal(app.value('cocosFee'), fee);
    assert.equal(app.text('cocosCost'), notice, `fee "${fee}"`);
    assert.equal(app.list().at(-1), notice, `fee "${fee}"`);
    assert.equal(app.text('cocosDetail'), '', `fee "${fee}"`);
    assert.equal(app.text('chacoCost'), 'Con débito Banco del Chaco: $ 3.750');
  }
});

const offline = async () => {
  throw new TypeError('Failed to fetch');
};
const failed = 'No se pudieron obtener las cotizaciones.';

async function openWithEveryMethod(sources) {
  const app = openApp(new Map(), rates(sources).fetch);
  app.type('rate', '280');
  app.type('brlPerUsd', '5');
  app.type('amount', '12,50');
  await settle();
  return app;
}

test('a failed or unusable MEP leaves only both debits without cost, listed last', async () => {
  const failures = {
    offline: { answer: offline },
    'server error': { answer: async () => ({ ok: false, json: async () => ({ venta: 1500 }) }) },
    'without price': { venta: undefined },
    'price zero': { venta: 0 },
    'price as text': { venta: '1500' },
    'without date': { fechaActualizacion: undefined },
    'date invalid': { fechaActualizacion: 'not-a-date' },
  };

  for (const [label, mep] of Object.entries(failures)) {
    const app = await openWithEveryMethod({ mep });

    assert.deepEqual(app.list(), [
      'Con reales en efectivo: $ 3.500',
      'Con dólar billete: $ 3.750',
      'Con tarjeta en pesos: $ 4.875',
      `Con débito Banco del Chaco: ${failed}`,
      `Con débito Cocos: ${failed}`,
    ], label);
    assert.equal(app.text('chacoDetail'), '', label);
    assert.equal(app.text('cocosDetail'), '', label);
  }
});

test('a failed official dollar leaves only the card in pesos without cost', async () => {
  const app = await openWithEveryMethod({ official: { answer: offline } });

  assert.deepEqual(app.list(), [
    'Con reales en efectivo: $ 3.500',
    'Con dólar billete: $ 3.750',
    'Con débito Banco del Chaco: $ 3.750',
    'Con débito Cocos: $ 3.863',
    `Con tarjeta en pesos: ${failed}`,
  ]);
});

test('a failed PTAX leaves all three cards without cost', async () => {
  const app = await openWithEveryMethod({ ptax: { answer: offline } });

  assert.deepEqual(app.list(), [
    'Con reales en efectivo: $ 3.500',
    'Con dólar billete: $ 3.750',
    `Con tarjeta en pesos: ${failed}`,
    `Con débito Banco del Chaco: ${failed}`,
    `Con débito Cocos: ${failed}`,
  ]);
});

test('shows no cost when a dollar date is not a date text', async () => {
  for (const fechaActualizacion of [1700000000, 0, false, '1500', [1500]]) {
    const label = JSON.stringify(fechaActualizacion);
    const app = await openWithEveryMethod({ mep: { fechaActualizacion }, official: { fechaActualizacion } });

    for (const id of ['cardCost', 'chacoCost', 'cocosCost']) assert.match(app.text(id), /No se pudieron/, `${id} ${label}`);
  }
});

// A CriptoYa answer: the price in pesos of 1 real in each app, quoted right now unless a time is given.
function pixQuotes(changes = {}, time = Math.floor(Date.now() / 1000)) {
  const prices = { mercadopago: 320, cocos: 312, belopix: 328, lemoncashpix: 324, fiwind: 316 };
  const quotes = Object.entries(prices).map(([app, ask]) => [app, { 'BRL-ARS': { ask, bid: ask, time } }]);
  const all = Object.fromEntries(quotes);
  all.cocos['USD-BRL'] = { ask: 4, bid: 4, time };
  return { ...all, ...changes };
}

test('shows Pix with each app, sorted from Cocos at $ 3.900 to Belo at $ 4.100', async () => {
  const app = openApp(new Map(), rates({ pix: { body: pixQuotes() } }).fetch);
  app.type('amount', '12,50');
  await settle();

  assert.deepEqual(app.list({ pix: true }), [
    'Con débito Banco del Chaco: $ 3.750',
    'Con débito Cocos: $ 3.863',
    'Con Pix de Cocos: $ 3.900',
    'Con Pix de Fiwind: $ 3.950',
    'Con Pix de Mercado Pago: $ 4.000',
    'Con Pix de Lemon: $ 4.050',
    'Con Pix de Belo: $ 4.100',
    'Con Pix de Cocos con dólares: $ 4.688',
    'Con tarjeta en pesos: $ 4.875',
    'Con reales en efectivo: Escribe los pesos por 1 real.',
    'Con dólar billete: Escribe los reales por 1 dólar.',
  ]);
});

test('lists Cocos Pix in pesos at $ 3.900, Chaco debit at $ 4.000 and Cocos Pix from dollars at $ 5.000', async () => {
  const time = Math.floor(Date.now() / 1000);
  const cocos = { 'BRL-ARS': { ask: 312, time }, 'USD-BRL': { bid: 4, time } };
  const app = openApp(new Map(), rates({ mep: { venta: 1600 }, pix: { body: pixQuotes({ cocos }) } }).fetch);
  app.type('amount', '12,50');
  await settle();

  const compared = ['Con Pix de Cocos:', 'Con débito Banco del Chaco:', 'Con Pix de Cocos con dólares:'];
  assert.deepEqual(app.list({ pix: true }).filter((row) => compared.some((name) => row.startsWith(name))), [
    'Con Pix de Cocos: $ 3.900',
    'Con débito Banco del Chaco: $ 4.000',
    'Con Pix de Cocos con dólares: $ 5.000',
  ]);
});

test('Pix detail says estimated and gives the date and time of its quote', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-22T19:00:00Z') });
  const at = (iso) => ({ 'BRL-ARS': { ask: 312, time: Date.parse(iso) / 1000 } });
  // 02:00 UTC on the 22nd is still the 21st in Argentina.
  const body = pixQuotes({ cocos: at('2026-12-22T18:05:00Z'), belopix: at('2026-12-22T02:00:00Z') });
  const app = openApp(new Map(), rates({ pix: { body } }).fetch);

  await settle();

  assert.equal(app.text('cocosPixDetail'), 'Estimado. Cotización del 22/12/2026, 15:05.');
  assert.equal(app.text('belopixPixDetail'), 'Estimado. Cotización del 21/12/2026, 23:00.');
});

const pixNames = ['Mercado Pago', 'Cocos', 'Belo', 'Lemon', 'Fiwind'];
const fromDollars = 'Con Pix de Cocos con dólares';
// The Pix apps paid in pesos.
const pixRows = (app) =>
  app.list({ pix: true }).filter((row) => row.startsWith('Con Pix de ') && !row.startsWith(fromDollars));

test('shows a loading notice for each app until the quotes arrive', () => {
  const app = openApp();
  app.type('amount', '12,50');

  assert.deepEqual(pixRows(app), pixNames.map((name) => `Con Pix de ${name}: Consultando cotizaciones…`));
});

// The five apps with their costs for 12,50 reais, one of them replaced by a notice and listed last.
const pixRowsWithout = (name, notice) => [
  'Con Pix de Cocos: $ 3.900',
  'Con Pix de Fiwind: $ 3.950',
  'Con Pix de Mercado Pago: $ 4.000',
  'Con Pix de Lemon: $ 4.050',
  'Con Pix de Belo: $ 4.100',
].filter((row) => !row.startsWith(`Con Pix de ${name}:`)).concat(`Con Pix de ${name}: ${notice}`);

async function openWithPix(body) {
  const app = openApp(new Map(), rates({ pix: { body } }).fetch);
  app.type('amount', '12,50');
  await settle();
  return app;
}

test('an app missing from the answer has no cost, says why and is listed last', async () => {
  for (const cocos of [undefined, null, {}, { 'USD-BRL': { bid: 5 } }]) {
    const app = await openWithPix(pixQuotes({ cocos }));
    const label = JSON.stringify(cocos);

    assert.deepEqual(pixRows(app), pixRowsWithout('Cocos', 'Sin cotización.'), label);
    // Nothing with a cost is listed after it.
    assert.equal(app.list({ pix: true }).filter((row) => row.includes('$')).length, 7, label);
    assert.ok(app.list({ pix: true }).indexOf('Con Pix de Cocos: Sin cotización.') >= 7, label);
    assert.equal(app.text('cocosPixDetail'), '', label);
  }
});

test('an app with an invalid price or date has no cost and says why', async () => {
  const time = Math.floor(Date.now() / 1000);
  const invalid = [
    { time },
    { ask: 0, time },
    { ask: -312, time },
    { ask: '312', time },
    { ask: true, time },
    { ask: [312], time },
    { ask: 312 },
    { ask: 312, time: 0 },
    { ask: 312, time: String(time) },
    { ask: 312, time: 1e20 },
  ];

  for (const quote of invalid) {
    const app = await openWithPix(pixQuotes({ cocos: { 'BRL-ARS': quote } }));
    const label = JSON.stringify(quote);

    assert.deepEqual(pixRows(app), pixRowsWithout('Cocos', 'Cotización inválida.'), label);
    assert.equal(app.text('cocosPixDetail'), '', label);
  }
});

test('a quote older than 24 hours has no cost and says why', async (t) => {
  const now = Date.parse('2026-12-22T19:00:00Z');
  t.mock.timers.enable({ apis: ['Date'], now });
  const aged = (seconds) => pixQuotes({ cocos: { 'BRL-ARS': { ask: 312, time: now / 1000 - seconds } } });

  const exactly = await openWithPix(aged(24 * 60 * 60));
  assert.equal(pixRows(exactly)[0], 'Con Pix de Cocos: $ 3.900');

  const older = await openWithPix(aged(24 * 60 * 60 + 1));
  assert.deepEqual(pixRows(older), pixRowsWithout('Cocos', 'Cotización de más de 24 horas.'));
  assert.equal(older.text('cocosPixDetail'), '');
});

test('a failed Pix query leaves only the Pix apps without cost', async () => {
  const failures = {
    offline: offline,
    'server error': async () => ({ ok: false, json: async () => pixQuotes() }),
    'empty body': async () => ({ ok: true, json: async () => null }),
  };

  for (const [label, answer] of Object.entries(failures)) {
    const app = await openWithEveryMethod({ pix: { answer } });

    assert.deepEqual(app.list({ pix: true }), [
      'Con reales en efectivo: $ 3.500',
      'Con dólar billete: $ 3.750',
      'Con débito Banco del Chaco: $ 3.750',
      'Con débito Cocos: $ 3.863',
      'Con tarjeta en pesos: $ 4.875',
      ...pixNames.map((name) => `Con Pix de ${name}: ${failed}`),
      `${fromDollars}: ${failed}`,
    ], label);
    assert.equal(app.text('cocosPixDetail'), '', label);
  }
});

test('a quote dated in the future has no cost and says why', async (t) => {
  const now = Date.parse('2026-12-22T19:00:00Z');
  t.mock.timers.enable({ apis: ['Date'], now });

  // The second one is today's time sent in milliseconds instead of seconds.
  for (const time of [now / 1000 + 24 * 60 * 60, now]) {
    const app = await openWithPix(pixQuotes({ cocos: { 'BRL-ARS': { ask: 312, time } } }));

    assert.deepEqual(pixRows(app), pixRowsWithout('Cocos', 'Cotización inválida.'), `time ${time}`);
  }
});

test('a quote that turns 24 hours old with the app open loses its cost', async (t) => {
  const now = Date.parse('2026-12-22T19:00:00Z');
  t.mock.timers.enable({ apis: ['Date'], now });
  const time = now / 1000 - (23 * 60 + 59) * 60;
  const app = openApp(new Map(), rates({ pix: { body: pixQuotes({ cocos: { 'BRL-ARS': { ask: 312, time } } }) } }).fetch);
  await settle();

  t.mock.timers.setTime(now + 2 * 60 * 1000);
  app.type('amount', '12,50');

  assert.deepEqual(pixRows(app), pixRowsWithout('Cocos', 'Cotización de más de 24 horas.'));
  assert.equal(app.text('cocosPixDetail'), '');
});

test('a quote up to 5 minutes ahead of the phone clock is still valid', async (t) => {
  const now = Date.parse('2026-12-22T19:00:00Z');
  t.mock.timers.enable({ apis: ['Date'], now });
  const ahead = (seconds) => pixQuotes({ cocos: { 'BRL-ARS': { ask: 312, time: now / 1000 + seconds } } });

  assert.equal(pixRows(await openWithPix(ahead(5 * 60)))[0], 'Con Pix de Cocos: $ 3.900');
  assert.deepEqual(pixRows(await openWithPix(ahead(5 * 60 + 1))), pixRowsWithout('Cocos', 'Cotización inválida.'));
});

test('coming back to the app marks a cost that expired meanwhile', async (t) => {
  const now = Date.parse('2026-12-22T19:00:00Z');
  t.mock.timers.enable({ apis: ['Date'], now });
  const app = await openWithPix(pixQuotes({}, now / 1000));

  t.mock.timers.setTime(now + 25 * 60 * 60 * 1000);
  app.comeBack();

  assert.equal(pixRows(app)[0], 'Con Pix de Cocos: $ 3.900');
  assert.match(app.text('cocosPixDetail'), /Sin actualizar\./);
});

test('reopens with no connection and lists Cocos Pix at $ 3.900 and the card at $ 4.875', async () => {
  const phone = new Map();
  openApp(phone, rates().fetch);
  await settle();

  const reopened = openApp(phone, offline);
  reopened.type('amount', '12,50');
  await settle();

  assert.deepEqual(reopened.list({ pix: true }), [
    'Con débito Banco del Chaco: $ 3.750',
    'Con débito Cocos: $ 3.863',
    'Con Pix de Cocos: $ 3.900',
    'Con Pix de Fiwind: $ 3.950',
    'Con Pix de Mercado Pago: $ 4.000',
    'Con Pix de Lemon: $ 4.050',
    'Con Pix de Belo: $ 4.100',
    'Con Pix de Cocos con dólares: $ 4.688',
    'Con tarjeta en pesos: $ 4.875',
    'Con reales en efectivo: Escribe los pesos por 1 real.',
    'Con dólar billete: Escribe los reales por 1 dólar.',
  ]);
});

const atNow = (t) => {
  const now = Date.parse('2026-12-22T19:00:00Z');
  t.mock.timers.enable({ apis: ['Date'], now });
  return now;
};

// Opens the app once with connection, so the phone keeps the quotes.
async function phoneWithQuotes(sources) {
  const phone = new Map();
  openApp(phone, rates(sources).fetch);
  await settle();
  return phone;
}

test('details of saved quotes say they are not updated and give their date', async (t) => {
  atNow(t);
  const app = openApp(await phoneWithQuotes(), offline);
  await settle();

  assert.equal(app.text('cardDetail'), 'Estimado, incluye 30% de percepción. Sin actualizar. Dólar oficial del 22/12/2026. Banco Central de Brasil del 21/12/2026.');
  assert.equal(app.text('chacoDetail'), 'Estimado, comisión 0%. Sin actualizar. Dólar MEP del 22/12/2026. Banco Central de Brasil del 21/12/2026.');
  assert.equal(app.text('cocosDetail'), 'Estimado, comisión 3% (sin confirmar). Sin actualizar. Dólar MEP del 22/12/2026. Banco Central de Brasil del 21/12/2026.');
  assert.equal(app.text('cocosPixDetail'), 'Estimado. Sin actualizar. Cotización del 22/12/2026, 16:00.');
});

test('a saved quote older than 24 hours keeps its cost, marked', async (t) => {
  const now = atNow(t);
  const phone = await phoneWithQuotes();
  t.mock.timers.setTime(now + 25 * 60 * 60 * 1000);

  const app = openApp(phone, offline);
  app.type('amount', '12,50');
  await settle();

  assert.equal(pixRows(app)[0], 'Con Pix de Cocos: $ 3.900');
  assert.equal(app.text('cocosPixDetail'), 'Estimado. Sin actualizar. Cotización del 22/12/2026, 16:00.');
});

test('shows saved costs before the network answers', async () => {
  const phone = await phoneWithQuotes();

  const app = openApp(phone);

  // Read before typing anything, which would redraw the screen.
  assert.match(app.text('cardDetail'), /Sin actualizar\./);
  app.type('rate', '280');
  app.type('amount', '12,50');

  assert.ok(app.list().includes('Con tarjeta en pesos: $ 4.875'));
  assert.equal(pixRows(app)[0], 'Con Pix de Cocos: $ 3.900');
});

test('new quotes reorder the list and clear the mark only on updated methods', async (t) => {
  atNow(t);
  const phone = await phoneWithQuotes();

  const app = openApp(phone, rates({ official: { venta: 1000 }, mep: { answer: offline }, pix: { answer: offline } }).fetch);
  app.type('amount', '12,50');
  await settle();

  assert.equal(app.list()[0], 'Con tarjeta en pesos: $ 3.250');
  assert.equal(app.text('cardDetail'), 'Estimado, incluye 30% de percepción. Dólar oficial del 22/12/2026. Banco Central de Brasil del 21/12/2026.');
  assert.match(app.text('chacoDetail'), /Sin actualizar\./);
  assert.match(app.text('cocosPixDetail'), /Sin actualizar\./);
});

test('a Pix app without a usable new quote keeps the saved one, marked', async (t) => {
  const now = atNow(t);
  for (const cocos of [undefined, { 'BRL-ARS': { ask: 0, time: now / 1000 } }]) {
    const phone = await phoneWithQuotes();
    const app = openApp(phone, rates({ pix: { body: pixQuotes({ cocos }) } }).fetch);
    app.type('amount', '12,50');
    await settle();
    const label = JSON.stringify(cocos);

    assert.equal(pixRows(app)[0], 'Con Pix de Cocos: $ 3.900', label);
    assert.match(app.text('cocosPixDetail'), /Sin actualizar\./, label);
    assert.doesNotMatch(app.text('belopixPixDetail'), /Sin actualizar\./, label);
  }
});

test('a quote the source delivers older than 24 hours still has no cost', async (t) => {
  const now = atNow(t);
  const phone = await phoneWithQuotes();
  const old = { 'BRL-ARS': { ask: 300, time: now / 1000 - 25 * 60 * 60 } };

  const app = openApp(phone, rates({ pix: { body: pixQuotes({ cocos: old }) } }).fetch);
  app.type('amount', '12,50');
  await settle();
  assert.equal(pixRows(app).at(-1), 'Con Pix de Cocos: Cotización de más de 24 horas.');

  // It is not saved either: with no connection the last current one is shown.
  const reopened = openApp(phone, offline);
  reopened.type('amount', '12,50');
  await settle();
  assert.equal(pixRows(reopened)[0], 'Con Pix de Cocos: $ 3.900');
});

test('ignores damaged saved quotes', async () => {
  const notDated = JSON.stringify({ price: 1500 });
  for (const damaged of ['not json', 'null', '5', '{}', '{"price":"x","date":"21/12/2026"}', notDated, '{"cocos":null}']) {
    const phone = new Map(['official', 'mep', 'ptax', 'pix'].map((name) => [`quote.${name}`, damaged]));

    const app = openApp(phone, offline);
    app.type('amount', '12,50');
    await settle();

    assert.equal(app.text('cardCost'), `Con tarjeta en pesos: ${failed}`, damaged);
    assert.ok(app.list({ pix: true }).every((row) => !row.includes('$')), damaged);
    assert.equal(app.text('cardDetail'), '', damaged);

    // The next good answer replaces the damaged data.
    const online = openApp(phone, rates().fetch);
    online.type('amount', '12,50');
    await settle();
    assert.equal(online.text('cardCost'), 'Con tarjeta en pesos: $ 4.875', damaged);
    assert.equal(pixRows(online)[0], 'Con Pix de Cocos: $ 3.900', damaged);
  }
});

test('coming back to the app fetches the quotes again', async () => {
  const official = {};
  const app = openApp(new Map(), rates({ official }).fetch);
  app.type('amount', '12,50');
  await settle();

  official.venta = 1000;
  app.comeBack();
  await settle();

  assert.equal(app.text('cardCost'), 'Con tarjeta en pesos: $ 3.250');
  assert.doesNotMatch(app.text('cardDetail'), /Sin actualizar\./);
});

test('recovering the connection fetches the quotes again', async () => {
  const official = { answer: offline };
  const app = openApp(new Map(), rates({ official }).fetch);
  app.type('amount', '12,50');
  await settle();

  delete official.answer;
  app.reconnect();
  await settle();

  assert.equal(app.text('cardCost'), 'Con tarjeta en pesos: $ 4.875');
});

test('Pix recovers after opening with no connection and nothing saved', async () => {
  const pix = { answer: offline };
  const app = openApp(new Map(), rates({ pix }).fetch);
  app.type('amount', '12,50');
  await settle();

  delete pix.answer;
  app.reconnect();
  await settle();

  assert.equal(pixRows(app)[0], 'Con Pix de Cocos: $ 3.900');
});

test('an expired Pix quote never becomes a saved one', async (t) => {
  const now = atNow(t);
  const pix = { body: { cocos: { 'BRL-ARS': { ask: 200, time: now / 1000 - 25 * 60 * 60 } } } };
  const app = openApp(new Map(), rates({ pix }).fetch);
  app.type('amount', '12,50');
  await settle();

  pix.body = {};
  app.comeBack();
  await settle();

  assert.ok(pixRows(app).includes('Con Pix de Cocos: Sin cotización.'), pixRows(app).join(' | '));
});

test('ignores a saved quote with an empty date', async () => {
  const damaged = JSON.stringify({ price: 1500, date: '' });
  const phone = new Map(['official', 'ptax'].map((name) => [`quote.${name}`, damaged]));
  const app = openApp(phone, offline);
  app.type('amount', '12,50');
  await settle();

  assert.equal(app.text('cardCost'), `Con tarjeta en pesos: ${failed}`);
});

test('ignores saved Pix quotes stored as a list', async () => {
  const phone = new Map([['quote.pix', JSON.stringify([{ price: 312, date: '22/12/2026' }])]]);
  const app = openApp(phone, offline);
  app.type('amount', '12,50');
  await settle();

  assert.deepEqual(pixRows(app), pixNames.map((name) => `Con Pix de ${name}: ${failed}`));
});

const threeDollars = { official: { venta: 1500 }, mep: { venta: 1600 }, blue: { venta: 1700 } };

async function openWithThreeDollars(sources = {}, phone = new Map()) {
  const app = openApp(phone, rates({ ...threeDollars, ...sources }).fetch);
  app.type('brlPerUsd', '5');
  app.type('amount', '12,50');
  await settle();
  return app;
}

test('values dollar bills at blue and Chaco debit at MEP when no type was ever chosen', async () => {
  const app = await openWithThreeDollars();

  assert.equal(app.text('dollarResult'), 'Con dólar billete: $ 4.250');
  assert.equal(app.text('chacoCost'), 'Con débito Banco del Chaco: $ 4.000');
});

test('choosing official for dollar bills shows $ 3.750 and reorders, leaving the other costs unchanged', async () => {
  const app = await openWithThreeDollars();
  const others = [
    'Con Pix de Cocos: $ 3.900',
    'Con Pix de Fiwind: $ 3.950',
    'Con débito Banco del Chaco: $ 4.000',
    'Con Pix de Mercado Pago: $ 4.000',
    'Con Pix de Lemon: $ 4.050',
    'Con Pix de Belo: $ 4.100',
    'Con débito Cocos: $ 4.120',
  ];
  const rest = ['Con tarjeta en pesos: $ 4.875', `${fromDollars}: $ 5.000`, 'Con reales en efectivo: Escribe los pesos por 1 real.'];
  assert.deepEqual(app.list({ pix: true }), [...others, 'Con dólar billete: $ 4.250', ...rest]);

  app.type('cashDollar', 'official');

  assert.deepEqual(app.list({ pix: true }), ['Con dólar billete: $ 3.750', ...others, ...rest]);
});

test('choosing a type for debit changes both debit cards, leaving dollar bills unchanged', async () => {
  const app = await openWithThreeDollars();
  const costs = () => ['dollarResult', 'chacoCost', 'cocosCost'].map((id) => app.text(id).split(': ')[1]);

  app.type('debitDollar', 'blue');
  assert.deepEqual(costs(), ['$ 4.250', '$ 4.250', '$ 4.378']);

  app.type('debitDollar', 'official');
  assert.deepEqual(costs(), ['$ 4.250', '$ 3.750', '$ 3.863']);
});

test('keeps both dollar choices after reopening, with and without connection', async () => {
  const phone = new Map();
  const first = await openWithThreeDollars({}, phone);
  first.type('cashDollar', 'official');
  first.type('debitDollar', 'blue');

  for (const fetch of [rates(threeDollars).fetch, offline]) {
    const reopened = openApp(phone, fetch);
    reopened.type('amount', '12,50');
    await settle();

    assert.equal(reopened.value('cashDollar'), 'official');
    assert.equal(reopened.value('debitDollar'), 'blue');
    assert.equal(reopened.text('dollarResult'), 'Con dólar billete: $ 3.750');
    assert.equal(reopened.text('chacoCost'), 'Con débito Banco del Chaco: $ 4.250');
  }
});

const blueDate = { venta: 1700, fechaActualizacion: '2026-12-20T18:05:00.000Z' };

test('dollar bill detail names the chosen type and its date', async () => {
  const app = await openWithThreeDollars({ blue: blueDate });
  assert.equal(app.text('dollarDetail'), 'Dólar blue del 20/12/2026.');

  app.type('cashDollar', 'mep');
  assert.equal(app.text('dollarDetail'), 'Dólar MEP del 22/12/2026.');
});

test('debit details name the chosen type and its date', async () => {
  const app = await openWithThreeDollars({ blue: blueDate });

  app.type('debitDollar', 'blue');

  const dates = 'Dólar blue del 20/12/2026. Banco Central de Brasil del 21/12/2026.';
  assert.equal(app.text('chacoDetail'), `Estimado, comisión 0%. ${dates}`);
  assert.equal(app.text('cocosDetail'), `Estimado, comisión 3% (sin confirmar). ${dates}`);
});

test('a failed chosen type leaves only the methods using it without cost, with no substitute', async () => {
  const app = await openWithThreeDollars({ blue: { answer: offline } });
  const debits = () => [app.text('chacoCost'), app.text('cocosCost')];

  assert.equal(app.text('dollarResult'), `Con dólar billete: ${failed}`);
  assert.equal(app.text('dollarDetail'), '');
  assert.deepEqual(debits(), ['Con débito Banco del Chaco: $ 4.000', 'Con débito Cocos: $ 4.120']);

  app.type('cashDollar', 'official');
  app.type('debitDollar', 'blue');

  assert.equal(app.text('dollarResult'), 'Con dólar billete: $ 3.750');
  assert.deepEqual(debits(), [`Con débito Banco del Chaco: ${failed}`, `Con débito Cocos: ${failed}`]);
  assert.equal(app.text('chacoDetail'), '');
  assert.equal(app.text('cardCost'), 'Con tarjeta en pesos: $ 4.875');
});

test('a saved blue quote is used offline and marked as not updated', async () => {
  const phone = new Map();
  await openWithThreeDollars({}, phone);

  const app = openApp(phone, offline);
  app.type('amount', '12,50');
  await settle();

  assert.equal(app.text('dollarResult'), 'Con dólar billete: $ 4.250');
  assert.equal(app.text('dollarDetail'), 'Sin actualizar. Dólar blue del 22/12/2026.');
});

test('a damaged saved dollar choice falls back to the default', async () => {
  for (const damaged of ['invalido', '']) {
    const phone = new Map([['cashDollar', damaged], ['debitDollar', damaged]]);
    const app = await openWithThreeDollars({}, phone);

    assert.equal(app.value('cashDollar'), 'blue', damaged);
    assert.equal(app.value('debitDollar'), 'mep', damaged);
    assert.equal(app.text('dollarResult'), 'Con dólar billete: $ 4.250', damaged);
    assert.equal(app.text('chacoCost'), 'Con débito Banco del Chaco: $ 4.000', damaged);
  }
});

// Another app, quoted right now unless a time is given.
const otherApp = (ask, time = Math.floor(Date.now() / 1000)) => ({ 'BRL-ARS': { ask, bid: ask, time } });

test('suggests Pix with Saldo at $ 3.750, $ 150 less than Cocos, with its quote date and time', async (t) => {
  atNow(t);
  const app = await openWithPix(pixQuotes({ saldo: otherApp(300, Date.parse('2026-12-22T18:05:00Z') / 1000) }));

  assert.equal(app.text('pixTip'), 'Con Pix de Saldo pagarías $ 3.750, $ 150 menos que con Cocos. Estimado. Cotización del 22/12/2026, 15:05.');
  assert.deepEqual(pixRows(app), pixRowsWithout('none', '').slice(0, -1));
});

test('shows no notice when no other app is at least 1% better', async () => {
  // Cocos at 312 is my best: 309 is 0,96% cheaper, 312 is the same and 330 is worse.
  for (const ask of [309, 312, 330]) {
    const app = await openWithPix(pixQuotes({ saldo: otherApp(ask) }));
    assert.equal(app.text('pixTip'), '', `Saldo at ${ask}`);
  }
});

test('ignores another app whose quote is invalid or older than 24 hours, and suggests the next best', async (t) => {
  const now = atNow(t);
  const app = await openWithPix(pixQuotes({
    prex: otherApp(200, now / 1000 - 24 * 60 * 60 - 1),
    astropay: otherApp(0),
    wayni: {},
    saldo: otherApp(300),
  }));

  assert.match(app.text('pixTip'), /^Con Pix de Saldo pagarías \$ 3\.750,/);
});

test('shows no notice with saved quotes that are not updated', async () => {
  const phone = await phoneWithQuotes({ pix: { body: pixQuotes({ saldo: otherApp(300) }) } });

  const app = openApp(phone, offline);
  app.type('amount', '12,50');
  await settle();

  assert.equal(pixRows(app)[0], 'Con Pix de Cocos: $ 3.900');
  assert.equal(app.text('pixTip'), '');
});

test('compares only against my apps with a current quote', async (t) => {
  const now = atNow(t);
  // Cocos would be the best of mine, but its quote is too old.
  const app = await openWithPix(pixQuotes({
    cocos: otherApp(280, now / 1000 - 24 * 60 * 60 - 1),
    saldo: otherApp(300),
  }));

  assert.match(app.text('pixTip'), /^Con Pix de Saldo pagarías \$ 3\.750, \$ 200 menos que con Fiwind\./);
});

test('shows no notice when none of my apps has a cost, or without a valid amount', async () => {
  const onlyOthers = await openWithPix({ saldo: otherApp(300) });
  assert.equal(onlyOthers.text('pixTip'), '');

  const app = await openWithPix(pixQuotes({ saldo: otherApp(300) }));
  for (const amount of ['', '0', 'abc']) {
    app.type('amount', amount);
    assert.equal(app.text('pixTip'), '', `amount "${amount}"`);
  }
});

test('names an unknown app as CriptoYa calls it', async () => {
  for (const [key, name] of [['nuevapix', 'nuevapix'], ['global66', 'Global66']]) {
    const app = await openWithPix(pixQuotes({ [key]: otherApp(300) }));
    assert.ok(app.text('pixTip').startsWith(`Con Pix de ${name} pagarías`), app.text('pixTip'));
  }
});

test('ignores another app left with a saved quote while mine are updated', async () => {
  const phone = await phoneWithQuotes({ pix: { body: pixQuotes({ saldo: otherApp(300) }) } });

  // The new answer no longer brings Saldo, so the phone keeps its saved quote.
  const app = openApp(phone, rates().fetch);
  app.type('amount', '12,50');
  await settle();

  assert.equal(app.text('cocosPixDetail').includes('Sin actualizar'), false);
  assert.equal(app.text('pixTip'), '');
});

test('shows no notice when the saving is less than a peso on screen', async () => {
  for (const [ask, amount] of [[300, '0,01'], [308, '0,10']]) {
    const app = await openWithPix(pixQuotes({ saldo: otherApp(ask) }));
    app.type('amount', amount);
    assert.equal(app.text('pixTip'), '', `Saldo at ${ask} for ${amount}`);
  }
});

test('names an app after an object property as CriptoYa calls it', async () => {
  const app = await openWithPix(pixQuotes({ toString: otherApp(300) }));

  assert.match(app.text('pixTip'), /^Con Pix de toString pagarías/);
});

// Pix from dollars in Cocos.
test('changing the account dollar updates Cocos Pix from dollars and both debits, not Pix in pesos', async () => {
  const app = await openWithThreeDollars();
  const costs = () => ['Con Pix de Cocos con dólares', 'Con débito Banco del Chaco', 'Con débito Cocos', 'Con Pix de Cocos']
    .map((name) => app.list({ pix: true }).find((row) => row.startsWith(`${name}:`)).split(': ')[1]);
  assert.deepEqual(costs(), ['$ 5.000', '$ 4.000', '$ 4.120', '$ 3.900']);

  app.type('debitDollar', 'blue');

  assert.deepEqual(costs(), ['$ 5.313', '$ 4.250', '$ 4.378', '$ 3.900']);
});

test('Cocos Pix from dollars says it is estimated, the dollar type and the date of each quote', async (t) => {
  atNow(t);
  const app = await openWithThreeDollars({ blue: blueDate });
  assert.equal(app.text('cocosUsdPixDetail'), 'Estimado. Dólar MEP del 22/12/2026. Cotización de Cocos del 22/12/2026, 16:00.');

  app.type('debitDollar', 'blue');

  assert.equal(app.text('cocosUsdPixDetail'), 'Estimado. Dólar blue del 20/12/2026. Cotización de Cocos del 22/12/2026, 16:00.');
});

// Cocos quoted in pesos as usual, with the given quote in dollars.
const cocosWithUsd = (usd) => pixQuotes({ cocos: { 'BRL-ARS': { ask: 312, time: Math.floor(Date.now() / 1000) }, 'USD-BRL': usd } });

// Everything else keeps its cost, and the method in dollars is listed after all of them.
function assertOnlyFromDollarsFails(app, notice, label) {
  const rows = app.list({ pix: true });
  const row = `${fromDollars}: ${notice}`;
  assert.ok(rows.includes(row), `${label}: ${rows.join(' | ')}`);
  assert.equal(rows.filter((other) => other.includes('$')).length, 8, label);
  assert.ok(rows.indexOf(row) >= 8, label);
  assert.equal(app.text('cocosUsdPixDetail'), '', label);
}

test('without a Cocos quote in dollars only that method has no cost, and says why', async () => {
  for (const usd of [undefined, null]) {
    const app = await openWithPix(cocosWithUsd(usd));

    assertOnlyFromDollarsFails(app, 'Sin cotización.', String(usd));
  }
});

test('a Cocos quote in dollars with an invalid price or date has no cost and says why', async () => {
  const time = Math.floor(Date.now() / 1000);
  for (const usd of [{ time }, { bid: 0, time }, { bid: '4', time }, { bid: 4 }, { bid: 4, time: time + 3600 }]) {
    const app = await openWithPix(cocosWithUsd(usd));

    assertOnlyFromDollarsFails(app, 'Cotización inválida.', JSON.stringify(usd));
  }
});

test('a Cocos quote in dollars older than 24 hours has no cost, and Pix in pesos keeps its own', async (t) => {
  const now = atNow(t);
  const app = await openWithPix(cocosWithUsd({ bid: 4, time: now / 1000 - 24 * 60 * 60 - 1 }));

  assertOnlyFromDollarsFails(app, 'Cotización de más de 24 horas.', 'old');
  assert.equal(pixRows(app)[0], 'Con Pix de Cocos: $ 3.900');
});

test('a failed account dollar leaves Cocos Pix from dollars without cost and says why', async () => {
  const app = await openWithThreeDollars({ mep: { answer: offline } });

  assert.ok(app.list({ pix: true }).includes(`${fromDollars}: ${failed}`));
  assert.equal(app.text('cocosUsdPixDetail'), '');
});

test('with no connection shows the saved cost of Cocos Pix from dollars, marked as not updated', async (t) => {
  const now = atNow(t);
  const phone = await phoneWithQuotes();
  t.mock.timers.setTime(now + 25 * 60 * 60 * 1000);

  const app = openApp(phone, offline);
  app.type('amount', '12,50');
  await settle();

  assert.equal(app.text('cocosUsdPixCost'), `${fromDollars}: $ 4.688`);
  assert.equal(app.text('cocosUsdPixDetail'), 'Estimado. Sin actualizar. Dólar MEP del 22/12/2026. Cotización de Cocos del 22/12/2026, 16:00.');
});

test('a new answer without a usable quote in dollars keeps the saved one, marked', async (t) => {
  const now = atNow(t);
  for (const usd of [undefined, { bid: 0, time: now / 1000 }]) {
    const phone = await phoneWithQuotes();
    const app = openApp(phone, rates({ pix: { body: cocosWithUsd(usd) } }).fetch);
    app.type('amount', '12,50');
    await settle();
    const label = JSON.stringify(usd);

    assert.equal(app.text('cocosUsdPixCost'), `${fromDollars}: $ 4.688`, label);
    assert.match(app.text('cocosUsdPixDetail'), /Sin actualizar\./, label);
    assert.doesNotMatch(app.text('cocosPixDetail'), /Sin actualizar\./, label);
  }
});

test('a quote in dollars delivered already expired is never saved', async (t) => {
  const now = atNow(t);
  const phone = await phoneWithQuotes();
  const old = cocosWithUsd({ bid: 5, time: now / 1000 - 25 * 60 * 60 });

  const app = openApp(phone, rates({ pix: { body: old } }).fetch);
  app.type('amount', '12,50');
  await settle();
  assert.equal(app.text('cocosUsdPixCost'), `${fromDollars}: Cotización de más de 24 horas.`);

  const reopened = openApp(phone, offline);
  reopened.type('amount', '12,50');
  await settle();
  assert.equal(reopened.text('cocosUsdPixCost'), `${fromDollars}: $ 4.688`);
});

test('the quote in dollars does not raise or change the better Pix app notice', async () => {
  const time = Math.floor(Date.now() / 1000);
  // A price in dollars is a far smaller number than any price in pesos.
  const usdOnly = await openWithPix(pixQuotes({ saldo: { 'USD-BRL': { bid: 4, time } } }));
  assert.equal(usdOnly.text('pixTip'), '');

  const app = await openWithPix(pixQuotes({ saldo: { ...otherApp(300), 'USD-BRL': { bid: 9, time } } }));
  assert.match(app.text('pixTip'), /^Con Pix de Saldo pagarías \$ 3\.750, \$ 150 menos que con Cocos\./);
});

test('shows how much more each method costs than the cheapest one', async () => {
  const app = openApp(new Map(), blueOnly());
  app.type('rate', '280');
  app.type('brlPerUsd', '5');
  app.type('amount', '12,50');
  await settle();

  assert.equal(app.part('result', 'difference').textContent, 'El más barato');
  assert.equal(app.part('dollarResult', 'difference').textContent, '+$ 250');
  assert.equal(app.part('cardCost', 'difference').textContent, '');
});

test('marks a row with a saved quote as not updated without opening its detail', async () => {
  const phone = new Map();
  openApp(phone, rates().fetch);
  await settle();
  const app = openApp(phone, async () => { throw new TypeError('Failed to fetch'); });
  await settle();

  assert.equal(app.part('cocosPixCost', 'stale').textContent, 'Sin actualizar');
  assert.equal(app.part('cardCost', 'stale').textContent, 'Sin actualizar');
  assert.equal(app.part('result', 'stale').textContent, '');
});

test('dates and sources open and close with their button', () => {
  const app = openApp();

  app.press('detailsToggle');
  assert.equal(app.className('options'), 'detailed');
  assert.equal(app.text('detailsToggle'), 'Ocultar fechas y fuentes');
  app.press('detailsToggle');
  assert.equal(app.className('options'), '');
  assert.equal(app.text('detailsToggle'), 'Ver fechas y fuentes');
});

test('every method has a logo saved for offline use', () => {
  const app = openApp();
  const worker = read('sw.js');

  for (const label of ['result', 'dollarResult', 'cardCost', 'chacoCost', 'cocosCost', 'mercadopagoPixCost',
    'cocosPixCost', 'belopixPixCost', 'lemoncashpixPixCost', 'fiwindPixCost', 'cocosUsdPixCost']) {
    const { src } = app.part(label, 'logo');
    assert.ok(fs.existsSync(path.join(__dirname, '..', src)), src);
    assert.ok(worker.includes(`'${src}'`), `${src} is not saved by sw.js`);
  }
});
