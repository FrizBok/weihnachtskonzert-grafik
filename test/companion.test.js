'use strict';
const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const companion = require('../lib/companion');

test('slug turns names into Stream Deck short names', () => {
  assert.strictEqual(companion.slug('Lied: O du fröhliche'), 'lied-o-du-froehliche');
  assert.strictEqual(companion.slug('  Thommy  '), 'thommy');
  assert.strictEqual(companion.slug('Straße & Grüße'), 'strasse-gruesse');
  assert.strictEqual(companion.slug('***'), 'grafik');
});

test('kuerzelVergeben keeps valid ones, fixes clashes and bare numbers', () => {
  const g = companion.kuerzelVergeben([
    { name: 'Thommy' }, { name: 'Thommy' }, { name: 'X', kuerzel: 'Mein Kürzel' }, { name: '2024' }, { name: 'Y', kuerzel: 'thommy' },
  ]);
  assert.deepStrictEqual(g.map((x) => x.kuerzel), ['thommy', 'thommy-2', 'mein-kuerzel', 'g-2024', 'thommy-3']);
});

test('melder sends only changes and reports a missing variable', async () => {
  const aufrufe = [];
  let status = 200;
  const fake = async (url) => { aufrufe.push(url); return { ok: status === 200, status }; };
  const m = companion.erstelleMelder(fake);
  const einst = { aktiv: true, adresse: '127.0.0.1:8000' };

  let st = await m.melde(einst, { wk_live: 'thommy', wk_logo: 'aus' });
  assert.ok(st.ok);
  assert.deepStrictEqual(aufrufe, [
    'http://127.0.0.1:8000/api/custom-variable/wk_live/value?value=thommy',
    'http://127.0.0.1:8000/api/custom-variable/wk_logo/value?value=aus',
  ]);
  await m.melde(einst, { wk_live: 'thommy', wk_logo: 'an' });
  assert.strictEqual(aufrufe.length, 3, 'unchanged wk_live must not be sent again');

  status = 404;
  st = await m.melde(einst, { wk_live: 'aus', wk_logo: 'an' });
  assert.strictEqual(st.ok, false);
  assert.match(st.meldung, /wk_live.*fehlt/);

  st = await m.melde({ aktiv: false }, { wk_live: 'x', wk_logo: 'y' });
  assert.strictEqual(st.meldung, 'Aus');
});

test('server reports on-air state to a (fake) Companion and finds graphics by Kürzel', async () => {
  // fake Companion that records custom variables
  const vars = {};
  const comp = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    const m = u.pathname.match(/^\/api\/custom-variable\/([^/]+)\/value$/);
    if (req.method === 'POST' && m) { vars[m[1]] = u.searchParams.get('value'); res.end('OK'); } else { res.statusCode = 404; res.end(); }
  });
  await new Promise((r) => comp.listen(0, '127.0.0.1', r));

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wk-c-'));
  process.env.DATA_FILE = path.join(tmp, 'daten.json');
  delete require.cache[require.resolve('../server')];
  const { server } = require('../server');
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const get = (p) => fetch(base + p).then((r) => r.json());

  try {
    const { daten } = await get('/api/daten');
    assert.strictEqual(daten.grafiken[0].kuerzel, 'thommy');
    daten.einstellungen.companion = { aktiv: true, adresse: `127.0.0.1:${comp.address().port}` };
    await fetch(base + '/api/daten', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(daten) });

    const r = await get('/api/zeigen/thommy?toggle');
    assert.strictEqual(r.aktiv, daten.grafiken[0].id);
    await get('/api/logo/an');
    await new Promise((res) => setTimeout(res, 200));
    assert.deepStrictEqual(vars, { wk_live: 'thommy', wk_logo: 'an' });

    await get('/api/zeigen/THOMMY?toggle'); // second press = off, case-insensitive
    await new Promise((res) => setTimeout(res, 200));
    assert.strictEqual(vars.wk_live, 'aus');

    const t = await fetch(base + '/api/companion/test', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"adresse":"127.0.0.1:1"}' }).then((x) => x.json());
    assert.strictEqual(t.ok, false);
  } finally {
    server.close(); server.closeAllConnections?.();
    comp.close(); comp.closeAllConnections?.();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
