'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wk-'));
process.env.DATA_FILE = path.join(tmp, 'daten.json');
const { server } = require('../server');
const spenden = require('../lib/spenden');

let base;
test.before(() => new Promise((r) => server.listen(0, '127.0.0.1', () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.close(); server.closeAllConnections?.(); fs.rmSync(tmp, { recursive: true, force: true }); });

const get = (p) => fetch(base + p).then((r) => r.json());
const send = (m, p, b) => fetch(base + p, { method: m, headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(async (r) => ({ status: r.status, body: await r.json() }));

test('toNumber understands German and English formats', () => {
  assert.strictEqual(spenden.toNumber('12.480 €'), 12480);
  assert.strictEqual(spenden.toNumber('12.480,50'), 12480.5);
  assert.strictEqual(spenden.toNumber('12,480.50'), 12480.5);
  assert.strictEqual(spenden.toNumber('99.5'), 99.5);
  assert.strictEqual(spenden.toNumber(1234), 1234);
  assert.ok(Number.isNaN(spenden.toNumber('abc')));
});

test('readPath follows dotted paths', () => {
  assert.strictEqual(spenden.readPath({ a: { b: [{ c: 5 }] } }, 'a.b.0.c'), 5);
  assert.deepStrictEqual(spenden.readPath({ x: 1 }, ''), { x: 1 });
  assert.strictEqual(spenden.readPath({ x: 1 }, 'y.z'), undefined);
});

test('betterplace source converts cents to euros', async () => {
  const fakeFetch = async (url) => {
    assert.match(url, /api_v4\/fundraising_events\/123\.json$/);
    return { ok: true, json: async () => ({ donated_amount_in_cents: 1248050 }) };
  };
  assert.strictEqual(await spenden.abrufen({ art: 'betterplace', betterplaceId: '123' }, fakeFetch), 12480.5);
  await assert.rejects(spenden.abrufen({ art: 'betterplace', betterplaceId: 'abc' }, fakeFetch), /ID/);
});

test('json source reads path and applies factor', async () => {
  const fakeFetch = async () => ({ ok: true, json: async () => ({ data: { total: '5.000' } }) });
  assert.strictEqual(await spenden.abrufen({ art: 'json', url: 'https://x.test/a', pfad: 'data.total', faktor: 1 }, fakeFetch), 5000);
  const cents = async () => ({ ok: true, json: async () => ({ sum: 250000 }) });
  assert.strictEqual(await spenden.abrufen({ art: 'json', url: 'https://x.test/a', pfad: 'sum', faktor: 0.01 }, cents), 2500);
  const bad = async () => ({ ok: false, status: 500 });
  await assert.rejects(spenden.abrufen({ art: 'json', url: 'https://x.test/a', pfad: 'sum' }, bad), /500/);
});

test('starts with default graphics', async () => {
  const { daten, live } = await get('/api/daten');
  assert.ok(daten.grafiken.length >= 10);
  assert.strictEqual(live.aktiv, null);
});

test('saving persists to disk but never overwrites the donation total', async () => {
  await get('/api/spendenstand?betrag=777');
  const { daten } = await get('/api/daten');
  daten.grafiken[0].felder.name = 'Geändert';
  daten.einstellungen.spenden.betrag = 1; // stale value from an editor
  const r = await send('PUT', '/api/daten', daten);
  assert.strictEqual(r.status, 200);
  const disk = JSON.parse(fs.readFileSync(process.env.DATA_FILE, 'utf8'));
  assert.strictEqual(disk.grafiken[0].felder.name, 'Geändert');
  assert.strictEqual(disk.einstellungen.spenden.betrag, 777);
});

test('rejects malformed data', async () => {
  const r = await send('PUT', '/api/daten', { grafiken: 'nein' });
  assert.strictEqual(r.status, 400);
});

test('show by number, toggle, hide, logo', async () => {
  let r = await get('/api/zeigen/2');
  const { daten } = await get('/api/daten');
  assert.strictEqual(r.aktiv, daten.grafiken[1].id);
  r = await get('/api/zeigen/2?toggle');
  assert.strictEqual(r.aktiv, null);
  await get('/api/zeigen/1');
  await get('/api/aus');
  assert.strictEqual((await get('/api/daten')).live.aktiv, null);
  assert.strictEqual((await get('/api/logo/toggle')).bug, true);
  assert.strictEqual((await get('/api/logo/aus')).bug, false);
  assert.strictEqual((await fetch(base + '/api/zeigen/999')).status, 404);
});

test('donation corner: toggle, settings with defaults and validation', async () => {
  assert.strictEqual((await get('/api/daten')).live.spendenEcke, false);
  assert.strictEqual((await get('/api/spendenecke/toggle')).spendenEcke, true);
  assert.strictEqual((await get('/api/daten')).live.spendenEcke, true);
  assert.strictEqual((await get('/api/spendenecke/aus')).spendenEcke, false);
  await send('POST', '/api/live', { spendenEcke: true });
  assert.strictEqual((await get('/api/daten')).live.spendenEcke, true);
  await get('/api/spendenecke/aus');

  let e = (await get('/api/daten')).daten.einstellungen.spendenEcke;
  assert.deepStrictEqual(e, { position: 'unten-rechts', titel: 'Bisher gespendet', skala: true, transparent: false, qrPosition: 'unten-links', qrTransparent: false, qrGroesse: 100 });
  await send('PUT', '/api/einstellungen', { spendenEcke: { position: 'oben-links', titel: 'Spenden', skala: false, transparent: true } });
  e = (await get('/api/daten')).daten.einstellungen.spendenEcke;
  assert.deepStrictEqual(e, { position: 'oben-links', titel: 'Spenden', skala: false, transparent: true, qrPosition: 'unten-links', qrTransparent: false, qrGroesse: 100 });
  await send('PUT', '/api/einstellungen', { spendenEcke: { position: 'mitte', qrPosition: 'irgendwo' } });
  e = (await get('/api/daten')).daten.einstellungen.spendenEcke;
  assert.strictEqual(e.position, 'unten-rechts');
  assert.strictEqual(e.qrPosition, 'unten-links');

  // scale and transparent switch live and are saved; an editor save with stale values keeps them
  assert.strictEqual((await get('/api/spendenecke/skala/toggle')).skala, true);
  assert.strictEqual((await get('/api/spendenecke/transparent/aus')).transparent, false);
  assert.strictEqual((await get('/api/spendenecke/transparent/toggle')).transparent, true);
  const { daten } = await get('/api/daten');
  daten.einstellungen.spendenEcke.transparent = false;
  await send('PUT', '/api/daten', daten);
  assert.strictEqual((await get('/api/daten')).daten.einstellungen.spendenEcke.transparent, true);
  assert.strictEqual(JSON.parse(fs.readFileSync(process.env.DATA_FILE, 'utf8')).einstellungen.spendenEcke.transparent, true);

  // QR corner
  assert.strictEqual((await get('/api/spendenqr/toggle')).spendenQr, true);
  assert.strictEqual((await get('/api/daten')).live.spendenQr, true);
  assert.strictEqual((await get('/api/spendenqr/aus')).spendenQr, false);
  assert.strictEqual((await get('/api/spendenqr/transparent/toggle')).qrTransparent, true);
  assert.strictEqual((await get('/api/daten')).daten.einstellungen.spendenEcke.qrTransparent, true);
  assert.strictEqual((await get('/api/spendenqr/transparent/aus')).qrTransparent, false);

  // QR corner size: steps of 10 %, a fixed value, limits 50–250 %, back to standard; saved
  assert.strictEqual((await get('/api/spendenqr/groesse/plus')).qrGroesse, 110);
  assert.strictEqual((await get('/api/qr/groesse/groesser')).qrGroesse, 120);
  assert.strictEqual((await get('/api/spendenqr/groesse/minus')).qrGroesse, 110);
  assert.strictEqual((await get('/api/spendenqr/groesse/175')).qrGroesse, 175);
  assert.strictEqual(JSON.parse(fs.readFileSync(process.env.DATA_FILE, 'utf8')).einstellungen.spendenEcke.qrGroesse, 175);
  assert.strictEqual((await get('/api/spendenqr/groesse/999')).qrGroesse, 250);
  assert.strictEqual((await get('/api/spendenqr/groesse/plus')).qrGroesse, 250);
  assert.strictEqual((await get('/api/spendenqr/groesse/10')).qrGroesse, 50);
  assert.strictEqual((await get('/api/spendenqr/groesse/kleiner')).qrGroesse, 50);
  await send('PUT', '/api/einstellungen', { spendenEcke: { qrGroesse: 'quatsch' } });
  assert.strictEqual((await get('/api/daten')).daten.einstellungen.spendenEcke.qrGroesse, 100);
  await send('PUT', '/api/einstellungen', { spendenEcke: { qrGroesse: 133.6 } });
  assert.strictEqual((await get('/api/daten')).daten.einstellungen.spendenEcke.qrGroesse, 134);
  assert.strictEqual((await get('/api/spendenqr/groesse/standard')).qrGroesse, 100);
  await send('PUT', '/api/einstellungen', { spendenEcke: { titel: 'Bisher gespendet', skala: true, transparent: false } });
});

test('QR style: defaults, saving, validation, editor save keeps it', async () => {
  let q = (await get('/api/daten')).daten.einstellungen.qrStil;
  assert.deepStrictEqual(q, { muster: 'quadrat', ecken: 'quadrat', farbe: '#0a1430', farbe2: '', verlauf: 'keiner', eckenFarbe: '', hintergrund: '#fff8e6', mitte: 'stern', logo: '' });
  const logo = 'data:image/png;base64,iVBORw0KGgo=';
  await send('PUT', '/api/einstellungen', { qrStil: { muster: 'punkte', ecken: 'blatt', farbe: '#1E5C45', farbe2: '#7a2e2e', verlauf: 'diagonal', mitte: 'logo', logo } });
  q = (await get('/api/daten')).daten.einstellungen.qrStil;
  assert.strictEqual(q.muster, 'punkte'); assert.strictEqual(q.ecken, 'blatt'); assert.strictEqual(q.farbe2, '#7a2e2e'); assert.strictEqual(q.logo, logo);
  await send('PUT', '/api/einstellungen', { qrStil: { muster: 'stern', farbe: 'rot', farbe2: 'x', logo: 'javascript:alert(1)', fremd: 1 } });
  q = (await get('/api/daten')).daten.einstellungen.qrStil;
  assert.strictEqual(q.muster, 'quadrat'); assert.strictEqual(q.farbe, '#0a1430'); assert.strictEqual(q.farbe2, ''); assert.strictEqual(q.logo, '');
  assert.ok(!('fremd' in q));
  await send('PUT', '/api/einstellungen', { qrStil: { muster: 'raute' } });
  const { daten } = await get('/api/daten');
  daten.einstellungen.qrStil.muster = 'quadrat';
  await send('PUT', '/api/daten', daten);
  assert.strictEqual((await get('/api/daten')).daten.einstellungen.qrStil.muster, 'raute');
  await send('PUT', '/api/einstellungen', { qrStil: { muster: 'quadrat', ecken: 'quadrat', farbe2: '', verlauf: 'keiner', mitte: 'stern' } });
});

test('lower third alignment: default, saving, validation, editor save keeps it', async () => {
  assert.deepStrictEqual((await get('/api/daten')).daten.einstellungen.bauchbinden, { ausrichtung: 'links' });
  await send('PUT', '/api/einstellungen', { bauchbinden: { ausrichtung: 'rechts' } });
  assert.strictEqual((await get('/api/daten')).daten.einstellungen.bauchbinden.ausrichtung, 'rechts');
  const { daten } = await get('/api/daten');
  daten.einstellungen.bauchbinden.ausrichtung = 'links';
  await send('PUT', '/api/daten', daten);
  assert.strictEqual((await get('/api/daten')).daten.einstellungen.bauchbinden.ausrichtung, 'rechts');
  await send('PUT', '/api/einstellungen', { bauchbinden: { ausrichtung: 'schief', fremd: 1 } });
  assert.deepStrictEqual((await get('/api/daten')).daten.einstellungen.bauchbinden, { ausrichtung: 'links' });
});

test('standzeit hides automatically', async () => {
  const { daten } = await get('/api/daten');
  daten.grafiken[0].standzeit = 0.2;
  await send('PUT', '/api/daten', daten);
  await get('/api/zeigen/1');
  await new Promise((r) => setTimeout(r, 400));
  assert.strictEqual((await get('/api/daten')).live.aktiv, null);
});

test('donation total: set, add, reject garbage', async () => {
  await send('POST', '/api/spendenstand', { betrag: '12.480' });
  assert.strictEqual((await get('/api/spendenstand')).betrag, 12480);
  await get('/api/spendenstand?plus=20');
  assert.strictEqual((await get('/api/spendenstand')).betrag, 12500);
  const r = await send('POST', '/api/spendenstand', { betrag: 'viel' });
  assert.strictEqual(r.status, 400);
});

test('donation total: add and subtract odd amounts with cents, never below 0', async () => {
  await send('POST', '/api/spendenstand', { betrag: 100 });
  await send('POST', '/api/spendenstand', { plus: 37.5 });
  assert.strictEqual((await get('/api/spendenstand')).betrag, 137.5);
  await send('POST', '/api/spendenstand', { plus: '-12,30' });
  assert.strictEqual((await get('/api/spendenstand')).betrag, 125.2);
  const r = await send('POST', '/api/spendenstand', { plus: -500 });
  assert.strictEqual(r.status, 400);
  assert.strictEqual((await get('/api/spendenstand')).betrag, 125.2);
});

test('manual amounts survive the automatic poll (kept as extra amount on top)', async () => {
  const http = require('http');
  let quelleWert = 1000;
  const quelle = http.createServer((q, r) => { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify({ sum: quelleWert })); });
  await new Promise((r) => quelle.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${quelle.address().port}/`;
  const warte = () => new Promise((r) => setTimeout(r, 300));
  try {
    await send('POST', '/api/spendenstand', { zusatz: 0 });
    await send('POST', '/api/spendenstand', { betrag: 5 });
    await send('PUT', '/api/einstellungen', { spenden: { quelle: { art: 'json', url, pfad: 'sum', intervall: 600 } } });
    await warte();
    // the link is saved, but fetching stays off until switched on
    assert.strictEqual((await get('/api/daten')).daten.einstellungen.spenden.abrufAktiv, false);
    assert.strictEqual((await get('/api/spendenstand')).betrag, 5);
    assert.strictEqual((await get('/api/spenden/abruf/toggle')).abrufAktiv, true);
    await warte();
    assert.strictEqual((await get('/api/spendenstand')).betrag, 1000);
    // "+ Hinzufügen" with an automatic source goes into the extra amount
    await send('POST', '/api/spendenstand', { plus: 250 });
    await get('/api/spendenstand?plus=-10,50');
    let st = await get('/api/spendenstand');
    assert.deepStrictEqual([st.betrag, st.zusatz, st.gesamt], [1000, 239.5, 1239.5]);
    // next poll brings a new source total; the manual part stays
    quelleWert = 1100;
    await send('PUT', '/api/einstellungen', { spenden: { quelle: { intervall: 601 } } });
    await warte();
    st = await get('/api/spendenstand');
    assert.deepStrictEqual([st.betrag, st.zusatz, st.gesamt], [1100, 239.5, 1339.5]);
    // an editor save with a stale value doesn't undo it
    const { daten } = await get('/api/daten');
    daten.einstellungen.spenden.zusatz = 0;
    await send('PUT', '/api/daten', daten);
    assert.strictEqual((await get('/api/spendenstand')).zusatz, 239.5);
    // can't take more than the shown total; correct and reset
    assert.strictEqual((await send('POST', '/api/spendenstand', { plus: -5000 })).status, 400);
    await send('POST', '/api/spendenstand', { zusatz: '300' });
    assert.strictEqual((await get('/api/spendenstand')).gesamt, 1400);
    await get('/api/spendenstand?zusatz=0');
    assert.strictEqual((await get('/api/spendenstand')).zusatz, 0);
    // switched off: the next fetch doesn't happen, the total stays
    await get('/api/spenden/abruf/aus');
    quelleWert = 2000;
    await send('POST', '/api/spenden/jetzt');
    assert.strictEqual((await get('/api/spendenstand')).betrag, 1100);
    // an editor save can't flip the switch
    const d2 = (await get('/api/daten')).daten;
    d2.einstellungen.spenden.abrufAktiv = true;
    await send('PUT', '/api/daten', d2);
    assert.strictEqual((await get('/api/daten')).daten.einstellungen.spenden.abrufAktiv, false);
  } finally {
    await send('PUT', '/api/einstellungen', { spenden: { quelle: { art: 'manuell' } } });
    quelle.close();
  }
});

test('older daten.json without or with a text extra amount still loads', async () => {
  const { daten } = await get('/api/daten');
  delete daten.einstellungen.spenden.zusatz;
  await send('POST', '/api/import', daten);
  assert.strictEqual((await get('/api/spendenstand')).zusatz, 0);
  daten.einstellungen.spenden.zusatz = '25';
  await send('POST', '/api/import', daten);
  assert.strictEqual((await get('/api/spendenstand')).gesamt, (await get('/api/spendenstand')).betrag + 25);
});

test('serves pages but not files outside public', async () => {
  assert.strictEqual((await fetch(base + '/ausgabe.html')).status, 200);
  assert.strictEqual((await fetch(base + '/fonts/Cinzel-700.woff2')).headers.get('content-type'), 'font/woff2');
  assert.notStrictEqual((await fetch(base + '/..%2Fserver.js')).status, 200);
});

test('footer of fullscreen boards: default, editable, older files get it filled in', async () => {
  const { daten } = await get('/api/daten');
  assert.match(daten.einstellungen.fusszeile, /Löwenbräukeller/);
  daten.einstellungen.fusszeile = 'Live aus München';
  await send('PUT', '/api/daten', daten);
  assert.strictEqual((await get('/api/daten')).daten.einstellungen.fusszeile, 'Live aus München');
  daten.einstellungen.fusszeile = ''; // empty = no footer, must stay empty
  await send('PUT', '/api/daten', daten);
  assert.strictEqual((await get('/api/daten')).daten.einstellungen.fusszeile, '');
  delete daten.einstellungen.fusszeile; // like a daten.json from before this setting existed
  await send('POST', '/api/import', daten);
  assert.match((await get('/api/daten')).daten.einstellungen.fusszeile, /Löwenbräukeller/);
});

test('a fresh start begins at 0 € with no example goal', () => {
  const { spenden: s } = require('../lib/standard').standardDaten().einstellungen;
  assert.strictEqual(s.betrag, 0);
  assert.strictEqual(s.zusatz, 0);
  assert.strictEqual(s.ziel, 0);
});

test('settings page saves only its settings and leaves graphics, total and extra amount alone', async () => {
  const vorher = (await get('/api/daten')).daten;
  await get('/api/spendenstand?betrag=321');
  const r = await send('PUT', '/api/einstellungen', {
    spenden: { link: 'https://example.org/spenden', linkAnzeige: 'example.org', ziel: 5000, quelle: { art: 'manuell' }, betrag: 1, zusatz: 99 },
    companion: { aktiv: false, adresse: '127.0.0.1:8000' },
    fusszeile: 'Neu',
  });
  assert.strictEqual(r.status, 200);
  const { daten } = await get('/api/daten');
  assert.strictEqual(daten.einstellungen.spenden.link, 'https://example.org/spenden');
  assert.strictEqual(daten.einstellungen.spenden.ziel, 5000);
  assert.strictEqual(daten.einstellungen.fusszeile, 'Neu');
  assert.strictEqual(daten.einstellungen.spenden.betrag, 321);
  assert.strictEqual(daten.einstellungen.spenden.zusatz, vorher.einstellungen.spenden.zusatz);
  assert.deepStrictEqual(daten.grafiken, vorher.grafiken);
  assert.strictEqual((await send('PUT', '/api/einstellungen', { spenden: { ziel: 'viel' } })).status, 400);
});

test('companion module package can be downloaded', async () => {
  const info = await get('/api/companion-modul');
  assert.match(info.datei, /\.tgz$/);
  const res = await fetch(base + '/download/companion-modul');
  assert.strictEqual(res.status, 200);
  assert.match(res.headers.get('content-disposition'), /attachment; filename=".+\.tgz"/);
  assert.strictEqual((await res.arrayBuffer()).byteLength, info.groesse);
});

test('countdown: only a confirmed time is used, by minutes or time of day', async () => {
  const vorher = Date.now();
  let r = await send('POST', '/api/countdown', { modus: 'minuten', minuten: '12,5', titel: 'Gleich live', an: true });
  assert.strictEqual(r.status, 200);
  assert.ok(Math.abs(r.body.ziel - (vorher + 750000)) < 2000);
  let { daten, live } = await get('/api/daten');
  assert.strictEqual(live.countdown, true);
  assert.strictEqual(daten.einstellungen.countdown.minuten, 12.5);
  assert.strictEqual(daten.einstellungen.countdown.titel, 'Gleich live');
  assert.ok(live.serverZeit > 0);

  // an editor save never changes the countdown
  daten.einstellungen.countdown = { modus: 'minuten', minuten: 1, ziel: 1 };
  assert.strictEqual((await send('PUT', '/api/daten', daten)).status, 200);
  assert.strictEqual((await get('/api/countdown')).ziel, r.body.ziel);

  // invalid input is rejected and keeps the old target
  r = await send('POST', '/api/countdown', { modus: 'minuten', minuten: 'abc' });
  assert.strictEqual(r.status, 400);
  r = await send('POST', '/api/countdown', { modus: 'uhrzeit', uhrzeit: '25:00' });
  assert.strictEqual(r.status, 400);
  assert.ok((await get('/api/countdown')).rest > 700);

  // Companion: time of day (in the future) and on/off
  const d = new Date(Date.now() + 2 * 3600 * 1000);
  const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (d.getDate() === new Date().getDate()) {
    const s = await get('/api/countdown/start?uhrzeit=' + hhmm);
    assert.strictEqual(new Date(s.ziel).getHours(), d.getHours());
    assert.strictEqual((await get('/api/daten')).daten.einstellungen.countdown.modus, 'uhrzeit');
  }
  assert.strictEqual((await get('/api/countdown/aus')).countdown, false);
  assert.strictEqual((await get('/api/countdown/toggle')).countdown, true);
  assert.strictEqual((await get('/api/countdown/start?minuten=5&an=1')).an, true);
});

test('Kinderträume logo: on by default, live switch saved, editor save keeps it', async () => {
  let d = (await get('/api/daten')).daten;
  assert.strictEqual(d.einstellungen.partnerLogo, true);
  assert.ok(d.grafiken.filter((g) => /^fs-/.test(g.typ)).every((g) => g.felder.zeigeLogo === true));
  assert.strictEqual((await get('/api/partnerlogo/toggle')).partnerLogo, false);
  d = (await get('/api/daten')).daten;
  d.einstellungen.partnerLogo = true;
  assert.strictEqual((await send('PUT', '/api/daten', d)).status, 200);
  assert.strictEqual((await get('/api/daten')).daten.einstellungen.partnerLogo, false);
  assert.strictEqual((await get('/api/kindertraeume/an')).partnerLogo, true);
  assert.strictEqual((await send('POST', '/api/live', { partnerLogo: false })).body.ok, true);
  assert.strictEqual((await get('/api/daten')).daten.einstellungen.partnerLogo, false);
  await get('/api/partnerlogo/an');
});
