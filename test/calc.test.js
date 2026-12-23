const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// calc.js is a plain browser script, so it is evaluated to reach its functions.
const code = fs.readFileSync(path.join(__dirname, '..', 'calc.js'), 'utf8');
const { parseNumber, isPositive, cashCost, dollarCost, cardCost, suggestPix } = vm.runInNewContext(
  `${code}\n;({ parseNumber, isPositive, cashCost, dollarCost, cardCost, suggestPix })`,
);

test('reads comma and dot as decimal separators', () => {
  assert.equal(parseNumber('12,50'), 12.5);
  assert.equal(parseNumber('12.50'), 12.5);
  assert.equal(parseNumber('281,5'), 281.5);
  assert.equal(parseNumber('281.5'), 281.5);
});

test('reads a dot followed by three digits as a thousands separator', () => {
  assert.equal(parseNumber('1.500'), 1500);
  assert.equal(parseNumber('1.500,50'), 1500.5);
  assert.equal(parseNumber('1.500.000'), 1500000);
  assert.equal(parseNumber('1,500'), 1.5);
});

test('rejects zero, negatives and non-numbers', () => {
  for (const text of ['0', '0,00', '-280', '-1.500', 'abc', '12 reales', '1,2,3', '', '  ']) {
    assert.equal(isPositive(text), false, `"${text}"`);
  }
  assert.equal(isPositive('0,01'), true);
});

test('accepts only valid number formats', () => {
  const valid = [['280', 280], ['12,50', 12.5], ['12.50', 12.5], ['1.500', 1500], ['1.500,50', 1500.5]];
  for (const [text, number] of valid) assert.equal(parseNumber(text), number, `"${text}"`);

  const invalid = ['0.500', '.500', '1000.500', '1..500', '1,.500', '1.23.456', '1.50.000',
    '1.234.5', '1,234.567', 'Infinity', '1e3', '0x10'];
  assert.equal(invalid.filter((text) => !Number.isNaN(parseNumber(text))).join(' | '), '');
});

test('multiplies the rate by the amount', () => {
  assert.equal(cashCost('280', '12,50'), 3500);
});

test('converts reais to dollars and then to pesos', () => {
  assert.equal(dollarCost('5', 1500, '12,50'), 3750);
});

test('card cost adds the 30% perception to the official dollar cost', () => {
  assert.equal(cardCost(5, 1500, '12,50'), 4875);
});

test('dollar cost uses a fetched price with three decimals as a number', () => {
  // 10 reais are 2 dollars, at 999.125 pesos each.
  assert.equal(dollarCost('5', 999.125, '10'), 1998.25);
});

test('suggests nothing just under 1%', () => {
  assert.equal(suggestPix([['cocos', 300]], [['saldo', 297.01]]), undefined);
});

test('suggests an app exactly 1% cheaper', () => {
  // Compared as JSON because calc.js runs in another context.
  assert.equal(JSON.stringify(suggestPix([['cocos', 300]], [['saldo', 297]])), '{"mine":["cocos",300],"other":["saldo",297]}');
});

test('suggests an app exactly 1% cheaper when the prices have decimals', () => {
  assert.notEqual(suggestPix([['cocos', 290]], [['saldo', 287.1]]), undefined);
  assert.notEqual(suggestPix([['cocos', 315]], [['saldo', 311.85]]), undefined);
});

test('suggests the cheapest of several other apps', () => {
  const tip = suggestPix([['cocos', 312]], [['prex', 305], ['saldo', 300], ['wayni', 303]]);

  assert.equal(JSON.stringify(tip.other), '["saldo",300]');
});
