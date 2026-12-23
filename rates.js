// Fetches the automatic exchange rates.
// A weak signal can leave a request hanging.
function getJson(url) {
  const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('No answer')), 10000));
  return Promise.race([requestJson(url), timeout]);
}
async function requestJson(url) {
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error(`${url} answered with an error`);
  return response.json();
}
// The sources are not ours: a rate is used only with a usable price and date.
const isPrice = (value) => Number.isFinite(value) && value > 0;

async function loadDollar(house) {
  const quote = await getJson(`https://dolarapi.com/v1/dolares/${house}`);
  // Date also accepts numbers and arrays, so only a date text is read.
  const stamp = quote.fechaActualizacion;
  const updatedAt = new Date(typeof stamp === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(stamp) ? stamp : NaN);
  if (!isPrice(quote.venta) || Number.isNaN(updatedAt.getTime())) throw new Error('Incomplete rate');
  return {
    price: quote.venta,
    date: updatedAt.toLocaleDateString('es-AR', {
      timeZone: 'America/Argentina/Buenos_Aires', day: '2-digit', month: '2-digit', year: 'numeric',
    }),
  };
}

async function loadPtax() {
  const two = (number) => String(number).padStart(2, '0');
  const day = (date) => `${two(date.getMonth() + 1)}-${two(date.getDate())}-${date.getFullYear()}`;
  const today = new Date();
  // No PTAX on weekends or holidays, so several days are requested.
  const from = new Date(today);
  from.setDate(from.getDate() - 10);
  const ptax = await getJson('https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/'
    + 'CotacaoDolarPeriodo(dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)'
    + `?@dataInicial='${day(from)}'&@dataFinalCotacao='${day(today)}'&$format=json`);
  const latest = ptax.value.at(-1);
  const publishedOn = String(latest?.dataHoraCotacao).match(/^\d{4}-\d{2}-\d{2}/)?.[0];
  if (!isPrice(latest?.cotacaoVenda) || Number.isNaN(Date.parse(publishedOn))) throw new Error('Incomplete rate');
  // PTAX comes as Brazilian local time, so its date is taken as written.
  return { price: latest.cotacaoVenda, date: publishedOn.split('-').reverse().join('/') };
}

// One request brings the price in pesos of 1 real in every app.
// Checked on every calculation, because the app can stay open for days.
const isExpired = (quotedAt) => Date.now() - quotedAt > 24 * 60 * 60 * 1000;

const fetchPix = () => getJson('https://criptoya.com/api/pix');

// Reads one pair of currencies from every app of a CriptoYa answer.
function readPix(quotes, pair, side) {
  return Object.fromEntries(Object.entries(quotes).map(([app, quote]) => {
    if (!quote?.[pair]) return [app, undefined];
    const { [side]: price, time } = quote[pair];
    // CriptoYa gives the time in seconds.
    const quotedAt = new Date(isPrice(time) ? time * 1000 : NaN);
    // The phone clock can be a few minutes behind. A date further ahead is wrong.
    const ahead = quotedAt - Date.now() > 5 * 60 * 1000;
    if (!isPrice(price) || Number.isNaN(quotedAt.getTime()) || ahead) return [app, { error: 'Cotización inválida.' }];
    const date = quotedAt.toLocaleString('es-AR', {
      timeZone: 'America/Argentina/Buenos_Aires', day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    });
    return [app, { price, date, quotedAt }];
  }));
}
