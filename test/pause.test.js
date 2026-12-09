'use strict';
// Pause countdown on the Pausentafel: parsing of the field and the target time (render.js runs in the browser, loaded here in a sandbox).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const sandbox = { window: {}, Intl, Date, Math, Number, String, JSON, Object, Array };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/render.js'), 'utf8'), sandbox);
const WK = sandbox.window.WK;

test('pause: a number means minutes, a time of day means until then', () => {
  assert.deepStrictEqual({ ...WK.pauseLesen('15') }, { minuten: 15 });
  assert.deepStrictEqual({ ...WK.pauseLesen(' 7,5 ') }, { minuten: 7.5 });
  assert.deepStrictEqual({ ...WK.pauseLesen('21:15') }, { h: 21, min: 15, text: '21:15' });
  assert.deepStrictEqual({ ...WK.pauseLesen('9.05') }, { h: 9, min: 5, text: '09:05' });
  assert.deepStrictEqual({ ...WK.pauseLesen('21 Uhr') }, { h: 21, min: 0, text: '21:00' });
  for (const leer of ['', '  ', null, undefined]) assert.strictEqual(WK.pauseLesen(leer), null);
  for (const falsch of ['bald', '25:00', '0', '-5', '21:75']) assert.strictEqual(WK.pauseLesen(falsch), null, falsch);
});

test('pause: minutes count from going on air, a time of day is today', () => {
  const seit = new Date(2026, 11, 13, 20, 40, 0).getTime();
  assert.strictEqual(WK.pauseZiel(WK.pauseLesen('15'), seit), seit + 15 * 60000);
  assert.strictEqual(WK.pauseZiel(WK.pauseLesen('21:15'), seit), new Date(2026, 11, 13, 21, 15, 0).getTime());
});

test('pause: new Pausentafel starts with 15 minutes on golden lights', () => {
  const f = WK.standardFelder('fs-pause');
  assert.strictEqual(f.weiter, '15');
  assert.strictEqual(f.hintergrund, 'lichter');
  assert.ok(WK.HINTERGRUENDE.lichter);
});

test('logo: every fullscreen board can show the Kinderträume logo, on by default', () => {
  for (const typ of Object.keys(WK.TYPEN).filter((t) => /^fs-/.test(t))) assert.strictEqual(WK.standardFelder(typ).zeigeLogo, true, typ);
});
