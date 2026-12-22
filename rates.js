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
async function loadCardRates() {
  const two = (number) => String(number).padStart(2, '0');
  const day = (date) => `${two(date.getMonth() + 1)}-${two(date.getDate())}-${date.getFullYear()}`;
  const today = new Date();
  // No PTAX on weekends or holidays, so several days are requested.
  const from = new Date(today);
  from.setDate(from.getDate() - 10);
  const [official, ptax] = await Promise.all([
    getJson('https://dolarapi.com/v1/dolares/oficial'),
    getJson('https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/'
      + 'CotacaoDolarPeriodo(dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)'
      + `?@dataInicial='${day(from)}'&@dataFinalCotacao='${day(today)}'&$format=json`),
  ]);
  const latest = ptax.value.at(-1);
  // The sources are not ours: nothing is shown unless every price and date is usable.
  const isPrice = (value) => Number.isFinite(value) && value > 0;
  const updatedAt = new Date(official.fechaActualizacion ?? NaN);
  const publishedOn = String(latest?.dataHoraCotacao).match(/^\d{4}-\d{2}-\d{2}/)?.[0];
  if (!isPrice(official.venta) || !isPrice(latest?.cotacaoVenda)
    || Number.isNaN(updatedAt.getTime()) || Number.isNaN(Date.parse(publishedOn))) {
    throw new Error('Incomplete rates');
  }
  return {
    official: official.venta,
    ptax: latest.cotacaoVenda,
    officialDate: updatedAt.toLocaleDateString('es-AR', {
      timeZone: 'America/Argentina/Buenos_Aires', day: '2-digit', month: '2-digit', year: 'numeric',
    }),
    // PTAX comes as Brazilian local time, so its date is taken as written.
    ptaxDate: publishedOn.split('-').reverse().join('/'),
  };
}
