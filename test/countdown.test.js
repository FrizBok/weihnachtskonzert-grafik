'use strict';
const test = require('node:test');
const assert = require('node:assert');
const cd = require('../lib/countdown');

test('countdown: reads times of day in common spellings', () => {
  assert.deepStrictEqual(cd.leseUhrzeit('18:00'), [18, 0]);
  assert.deepStrictEqual(cd.leseUhrzeit('18.30'), [18, 30]);
  assert.deepStrictEqual(cd.leseUhrzeit('1845'), [18, 45]);
  assert.deepStrictEqual(cd.leseUhrzeit('18 Uhr'), [18, 0]);
  assert.strictEqual(cd.leseUhrzeit('24:00'), null);
  assert.strictEqual(cd.leseUhrzeit('abends'), null);
});

test('countdown: target from minutes or a time later today', () => {
  const jetzt = new Date(2026, 11, 13, 17, 20, 0).getTime();
  assert.strictEqual(cd.berechneZiel({ modus: 'minuten', minuten: 10 }, jetzt), jetzt + 600000);
  assert.strictEqual(cd.berechneZiel({ modus: 'minuten', minuten: '2,5' }, jetzt), jetzt + 150000);
  assert.strictEqual(cd.berechneZiel({ modus: 'uhrzeit', uhrzeit: '18:00' }, jetzt), new Date(2026, 11, 13, 18, 0, 0).getTime());
  assert.throws(() => cd.berechneZiel({ modus: 'uhrzeit', uhrzeit: '17:00' }, jetzt), /schon vorbei/);
  assert.throws(() => cd.berechneZiel({ modus: 'minuten', minuten: 0 }, jetzt), /Minuten/);
  const neu = cd.uebernehmen(cd.COUNTDOWN, { modus: 'uhrzeit', uhrzeit: ' 18:00 ' }, jetzt);
  assert.strictEqual(neu.uhrzeit, '18:00');
  assert.strictEqual(neu.titel, cd.COUNTDOWN.titel);
});
