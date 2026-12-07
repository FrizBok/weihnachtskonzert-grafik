'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const la = require('../lib/liveansicht');

const G = [
  { id: 'a', typ: 'person' }, { id: 'b', typ: 'titel' }, { id: 'c', typ: 'opener' },
  { id: 'd', typ: 'spende' }, { id: 'e', typ: 'fs-qr' }, { id: 'f', typ: 'person' },
];

test('default columns sort graphics by kind', () => {
  const { spalten } = la.normalisiere(undefined, G);
  assert.deepStrictEqual(spalten.map((s) => s.titel), ['Personen', 'Lieder & Titel', 'Spenden & Opener', 'Vollbilder']);
  assert.deepStrictEqual(spalten.map((s) => s.ids), [['a', 'f'], ['b'], ['c', 'd'], ['e']]);
});

test('repairs arrangements: drops unknown and doubled ids, adds missing graphics next to their predecessor', () => {
  const { spalten } = la.normalisiere({ spalten: [
    { id: 'x', titel: '  Begrüßung ', ids: ['c', 'a', 'zzz', 'a'] },
    { id: 'x', titel: '', ids: ['e', 'a', 7] },
    'kaputt',
  ] }, G);
  assert.strictEqual(spalten.length, 2);
  assert.strictEqual(spalten[0].titel, 'Begrüßung');
  assert.strictEqual(spalten[1].titel, 'Spalte');
  assert.notStrictEqual(spalten[0].id, spalten[1].id);
  // b follows a, d follows c, f follows e
  assert.deepStrictEqual(spalten[0].ids, ['c', 'd', 'a', 'b']);
  assert.deepStrictEqual(spalten[1].ids, ['e', 'f']);
  const alle = spalten.flatMap((s) => s.ids).sort();
  assert.deepStrictEqual(alle, ['a', 'b', 'c', 'd', 'e', 'f']);
});

test('empty or broken arrangements fall back to the default', () => {
  assert.strictEqual(la.normalisiere({ spalten: [] }, G).spalten.length, 4);
  assert.strictEqual(la.normalisiere({ spalten: 'x' }, G).spalten.length, 4);
  assert.strictEqual(la.normalisiere(null, []).spalten.length, 4);
});

test('pruefe rejects malformed requests', () => {
  assert.throws(() => la.pruefe({}));
  assert.throws(() => la.pruefe({ spalten: [] }));
  assert.throws(() => la.pruefe({ spalten: [{ titel: 'x' }] }));
  assert.throws(() => la.pruefe({ spalten: Array.from({ length: 21 }, () => ({ ids: [] })) }));
  la.pruefe({ spalten: [{ titel: 'x', ids: [] }] });
});

// ---------- through the server ----------
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wk-la-'));
process.env.DATA_FILE = path.join(tmp, 'daten.json');
const { server } = require('../server');
let base;
test.before(() => new Promise((r) => server.listen(0, '127.0.0.1', () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.close(); server.closeAllConnections?.(); fs.rmSync(tmp, { recursive: true, force: true }); });
const get = (p) => fetch(base + p).then((r) => r.json());
const send = (m, p, b) => fetch(base + p, { method: m, headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(async (r) => ({ status: r.status, body: await r.json() }));

test('server: arrangement is saved, kept by editor saves and never changes the running order', async () => {
  const { daten } = await get('/api/daten');
  const reihenfolge = daten.grafiken.map((g) => g.id);
  const spalten = daten.einstellungen.liveAnsicht.spalten;
  assert.strictEqual(spalten.flatMap((s) => s.ids).length, reihenfolge.length);

  // move everything into two new columns, last graphic first
  const neu = [{ id: 'eins', titel: 'Teil 1', ids: [...reihenfolge].reverse().slice(0, 3) }, { id: 'zwei', titel: 'Teil 2', ids: [] }];
  const r = await send('PUT', '/api/liveansicht', { spalten: neu });
  assert.strictEqual(r.status, 200);
  let d = (await get('/api/daten')).daten;
  assert.deepStrictEqual(d.grafiken.map((g) => g.id), reihenfolge, 'running order unchanged');
  assert.deepStrictEqual(d.einstellungen.liveAnsicht.spalten[0].ids.slice(0, 3), [...reihenfolge].reverse().slice(0, 3));
  assert.strictEqual(d.einstellungen.liveAnsicht.spalten.flatMap((s) => s.ids).length, reihenfolge.length, 'nothing lost');
  assert.strictEqual(JSON.parse(fs.readFileSync(process.env.DATA_FILE, 'utf8')).einstellungen.liveAnsicht.spalten[0].titel, 'Teil 1');

  // an editor save with a stale arrangement keeps the server's; a new graphic lands after its predecessor
  const stale = JSON.parse(JSON.stringify(daten));
  stale.grafiken.splice(1, 0, { id: 'neu1', name: 'Neu', typ: 'person', standzeit: 8, felder: { name: 'X', rolle: 'Y' } });
  assert.strictEqual((await send('PUT', '/api/daten', stale)).status, 200);
  d = (await get('/api/daten')).daten;
  assert.strictEqual(d.einstellungen.liveAnsicht.spalten[0].titel, 'Teil 1');
  const mit = d.einstellungen.liveAnsicht.spalten.find((s) => s.ids.includes(reihenfolge[0]));
  assert.strictEqual(mit.ids[mit.ids.indexOf(reihenfolge[0]) + 1], 'neu1');

  // deleting a graphic removes it from its column
  stale.grafiken = stale.grafiken.filter((g) => g.id !== 'neu1');
  await send('PUT', '/api/daten', stale);
  d = (await get('/api/daten')).daten;
  assert.ok(!d.einstellungen.liveAnsicht.spalten.some((s) => s.ids.includes('neu1')));

  // malformed requests change nothing
  assert.strictEqual((await send('PUT', '/api/liveansicht', { spalten: [] })).status, 400);
  assert.strictEqual((await send('PUT', '/api/liveansicht', { x: 1 })).status, 400);
  assert.strictEqual((await get('/api/daten')).daten.einstellungen.liveAnsicht.spalten[0].titel, 'Teil 1');
});
