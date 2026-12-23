// A dot followed by exactly three digits separates thousands; a comma or any other dot is decimal.
const THOUSANDS = /^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/;
const PLAIN = /^\d+(,\d+|\.(\d{1,2}|\d{4,}))?$/;

function parseNumber(text) {
  if (THOUSANDS.test(text)) return Number(text.replaceAll('.', '').replace(',', '.'));
  if (PLAIN.test(text)) return Number(text.replace(',', '.'));
  return NaN;
}

// toFixed removes floating point noise, so an exact half peso is not rounded down later.
const cashCost = (rate, amount) => Number((parseNumber(rate) * parseNumber(amount)).toFixed(6));

const dollarCost = (brlPerUsd, arsPerUsd, amount) =>
  Number(((parseNumber(amount) / parseNumber(brlPerUsd)) * parseNumber(arsPerUsd)).toFixed(6));

// Debit in dollars: fetched rates are numbers and there is no tax perception.
const debitCost = (brlPerUsd, arsPerUsd, amount, fee = '0') =>
  Number(((parseNumber(amount) / brlPerUsd) * arsPerUsd * (1 + parseNumber(fee) / 100)).toFixed(6));

// Cards paid in pesos carry a 30% tax perception over the official dollar.
const cardCost = (brlPerUsd, arsPerUsd, amount) =>
  Number(((parseNumber(amount) / brlPerUsd) * arsPerUsd * 1.3).toFixed(6));

const pixCost = (arsPerBrl, amount) => Number((arsPerBrl * parseNumber(amount)).toFixed(6));

const isPositive = (text) => parseNumber(text) > 0;
