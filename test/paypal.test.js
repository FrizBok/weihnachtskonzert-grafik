'use strict';
const test = require('node:test');
const assert = require('node:assert');
const spenden = require('../lib/spenden');

// Shape of the data PayPal embeds in a fundraiser page (trimmed, with an example donor that must be ignored)
const seite = (total, goal = 100000, waehrung = 'EUR', anzahl = 3) => `<html><script>window.__DATA__={"campaign":{"type":"gnc",
  "current_value":${Number(total)},"goal":${goal},"share_contributors":true,
  "transactions":[{"name":"Maria Muster","amount":"50.00"}],
  "transactionSummary":{"currency_code":"${waehrung}","country_code":"DE","total_amount":"${total}","total_number_of_transactions":${anzahl},"tid":"x"},
  "i18n":{"goal":"Ziel: {value}"}}}</script></html>`;

test('parsePaypalSeite reads total, goal and count – and nothing about donors', () => {
  const r = spenden.parsePaypalSeite(seite('12480.50'));
  assert.deepStrictEqual(r, { betrag: 12480.5, ziel: 100000, anzahl: 3 });
  assert.ok(!JSON.stringify(r).includes('Maria'));
});

test('parsePaypalSeite falls back to current_value and rejects unknown pages', () => {
  assert.strictEqual(spenden.parsePaypalSeite('{"current_value":250,"goal":5000}').betrag, 250);
  assert.throws(() => spenden.parsePaypalSeite('<html>Wartungsarbeiten</html>'), /kein Spendenstand/);
  assert.throws(() => spenden.parsePaypalSeite(seite('10.00', 100, 'USD')), /USD/);
});

test('paypalUrl only accepts PayPal fundraiser links', () => {
  assert.strictEqual(spenden.paypalUrl(' https://www.paypal.com/pools/c/9uT0sJOxPY/ '), 'https://www.paypal.com/pools/c/9uT0sJOxPY');
  assert.strictEqual(spenden.paypalUrl('https://paypal.com/pools/c/abc123'), 'https://www.paypal.com/pools/c/abc123');
  for (const falsch of ['', 'http://www.paypal.com/pools/c/abc', 'https://www.paypal.com.evil.test/pools/c/abc', 'https://evil.test/pools/c/abc', 'https://www.paypal.com/donate?x=1']) {
    assert.throws(() => spenden.paypalUrl(falsch), undefined, falsch);
  }
});

test('paypal source fetches with an honest user agent and reports blocking', async () => {
  let gesehen;
  const ok = async (url, opt) => { gesehen = { url, ua: opt.headers['user-agent'] }; return { ok: true, status: 200, text: async () => seite('99.00') }; };
  const r = await spenden.abrufenErgebnis({ art: 'paypal', paypalUrl: 'https://www.paypal.com/pools/c/abc' }, ok);
  assert.strictEqual(r.betrag, 99);
  assert.strictEqual(gesehen.url, 'https://www.paypal.com/pools/c/abc');
  assert.match(gesehen.ua, /WeihnachtskonzertGrafik/);
  assert.strictEqual(await spenden.abrufen({ art: 'paypal', paypalUrl: 'https://www.paypal.com/pools/c/abc' }, ok), 99);

  const gesperrt = async () => ({ ok: false, status: 429, text: async () => '' });
  await assert.rejects(spenden.abrufen({ art: 'paypal', paypalUrl: 'https://www.paypal.com/pools/c/abc' }, gesperrt), /abgelehnt \(429\)/);
});

test('PayPal is never polled more often than once a minute', () => {
  assert.strictEqual(spenden.intervall({ art: 'paypal', intervall: 10 }), 60);
  assert.strictEqual(spenden.intervall({ art: 'paypal', intervall: 120 }), 120);
  assert.strictEqual(spenden.intervall({ art: 'paypal' }), 60);
  assert.strictEqual(spenden.intervall({ art: 'json', intervall: 15 }), 15);
});
