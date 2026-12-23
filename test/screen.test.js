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

// Runs the scripts of index.html against a minimal fake DOM, the way a browser would.
// Passing the same storage again is reopening the app on the same phone.
function openApp(storage = new Map(), fetch = () => new Promise(() => {})) {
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
  // An item with its own parts reads as its first one; the rest is its detail.
  const firstPart = new Map(
    [...items.matchAll(/<li id="([^"]+)">\s*<\w+ id="([^"]+)"/g)].map(([, item, part]) => [item, part]),
  );
  const context = vm.createContext({
    fetch,
    Date,
    // Unref'd so a rate that never answers does not keep the test run waiting.
    setTimeout: (...args) => setTimeout(...args).unref?.(),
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
  const reading = (id) => text(firstPart.get(id) ?? id);
  const list = () => order.map(reading);

  const highlighted = () => order.filter((id) => element(id).className === 'cheapest').map(reading);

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

  assert.deepEqual(app.list(), ['Con reales en efectivo: $ 3.500', 'Con dólar billete: $ 3.750', pendingCard, ...pendingDebits]);
});

test('moves dollar bills first when pesos per dollar drops to 1.300', () => {
  const app = openApp();
  app.type('rate', '280');
  app.type('brlPerUsd', '5');
  app.type('arsPerUsd', '1.500');
  app.type('amount', '12,50');

  app.type('arsPerUsd', '1.300');

  assert.deepEqual(app.list(), ['Con dólar billete: $ 3.250', 'Con reales en efectivo: $ 3.500', pendingCard, ...pendingDebits]);
});

test('orders by exact cost when both round to the same peso', () => {
  const app = openApp();

  // Exact costs: 3000.20 with reais and 3000.10 with dollar bills.
  app.type('rate', '300,02');
  app.type('brlPerUsd', '5');
  app.type('arsPerUsd', '1.500,05');
  app.type('amount', '10');

  assert.deepEqual(app.list(), ['Con dólar billete: $ 3.000', 'Con reales en efectivo: $ 3.000', pendingCard, ...pendingDebits]);
});

test('keeps cash reais first on a tie', () => {
  const app = openApp();
  app.type('rate', '300');
  app.type('brlPerUsd', '5');
  app.type('arsPerUsd', '1.400');
  app.type('amount', '10');

  // Dollar bills were first; now both cost 3000 pesos.
  app.type('arsPerUsd', '1.500');

  assert.deepEqual(app.list(), ['Con reales en efectivo: $ 3.000', 'Con dólar billete: $ 3.000', pendingCard, ...pendingDebits]);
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
    assert.deepEqual(app.list(), ['Con dólar billete: $ 3.750', noRate, pendingCard, ...pendingDebits], `rate "${invalid}"`);
  }

  app.type('rate', '280');
  for (const invalid of ['', '0', '-5', 'abc']) {
    app.type('brlPerUsd', invalid);
    assert.deepEqual(app.list(), ['Con reales en efectivo: $ 3.500', noBrl, pendingCard, ...pendingDebits], `reais "${invalid}"`);
    app.type('brlPerUsd', '5');
    app.type('arsPerUsd', invalid);
    assert.deepEqual(app.list(), ['Con reales en efectivo: $ 3.500', noArs, pendingCard, ...pendingDebits], `pesos "${invalid}"`);
    app.type('arsPerUsd', '1.500');
  }

  // Neither has a cost: the original order is kept.
  app.type('rate', '');
  app.type('arsPerUsd', '');
  assert.deepEqual(app.list(), [noRate, noArs, pendingCard, ...pendingDebits]);
});

test('shows the amount warning once and no costs', () => {
  const names = ['Con reales en efectivo', 'Con dólar billete', pendingCard, ...pendingDebits];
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

  assert.equal(fields.length, 5);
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
function rates({ official = {}, mep = {}, ptax = {} } = {}) {
  const json = (body) => ({ ok: true, json: async () => body });
  const requests = [];
  const fetch = async (url, options) => {
    requests.push({ url, options });
    if (url.startsWith('https://dolarapi.com/')) {
      const dollar = url.endsWith('/bolsa') ? mep : official;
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

const settle = () => new Promise((resolve) => setImmediate(resolve));

test('shows the card at $ 4.875, sorted with the other methods, without typing its rates', async () => {
  const app = openApp(new Map(), rates().fetch);
  app.type('rate', '280');
  app.type('brlPerUsd', '5');
  app.type('arsPerUsd', '1.500');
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
  assert.deepEqual(source.requests.map(({ options }) => options?.cache), ['no-store', 'no-store', 'no-store']);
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
  app.type('arsPerUsd', '1.500');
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
