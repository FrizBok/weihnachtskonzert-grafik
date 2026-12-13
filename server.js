// Thommys Weihnachtskonzert – graphics server.
// No dependencies: `node server.js`, then open http://localhost:8080
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { standardDaten, FUSSZEILE, SPENDEN_ECKE, QR_STIL, BAUCHBINDEN } = require('./lib/standard');
const spenden = require('./lib/spenden');
const companion = require('./lib/companion');
const countdown = require('./lib/countdown');
const liveansicht = require('./lib/liveansicht');

const PORT = Number(process.env.PORT) || 8080;
// 127.0.0.1 = only this computer. Set HOST=0.0.0.0 to allow e.g. Companion on another machine.
const HOST = process.env.HOST || '127.0.0.1';
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'daten.json');
const PUBLIC = path.join(__dirname, 'public');
const MODUL_ORDNER = path.join(__dirname, 'companion-modul');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
};

// ---------- state ----------
function ladeDaten() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch (e) {
    if (e.code !== 'ENOENT') console.warn('daten.json konnte nicht gelesen werden, starte mit Standard:', e.message);
    return standardDaten();
  }
}

function speichereDaten() {
  const tmp = DATA_FILE + '.tmp';
  if (fs.existsSync(DATA_FILE)) fs.copyFileSync(DATA_FILE, DATA_FILE.replace(/\.json$/, '') + '.backup.json');
  fs.writeFileSync(tmp, JSON.stringify(daten, null, 2));
  fs.renameSync(tmp, DATA_FILE);
}

// Fills in what older daten.json files lack (Kürzel, Companion settings, footer).
function normalisiere(d) {
  companion.kuerzelVergeben(d.grafiken);
  // fullscreen boards from before the recipient logo show it unless switched off
  for (const g of d.grafiken) if (/^fs-/.test(g.typ) && g.felder && !('zeigeLogo' in g.felder)) g.felder.zeigeLogo = true;
  // live switch for the Kinderträume logo on fullscreen boards (on by default, saved)
  if (typeof d.einstellungen.partnerLogo !== 'boolean') d.einstellungen.partnerLogo = true;
  // manual extra amount on top of the (automatic) total; older files may lack it or store a string
  if (d.einstellungen.spenden) {
    const z = Number(d.einstellungen.spenden.zusatz);
    d.einstellungen.spenden.zusatz = Number.isFinite(z) ? Math.round(z * 100) / 100 : 0;
    // automatic fetch (PayPal …) is off until switched on in the editor, also for older files
    if (typeof d.einstellungen.spenden.abrufAktiv !== 'boolean') d.einstellungen.spenden.abrufAktiv = false;
  }
  if (typeof d.einstellungen.fusszeile !== 'string') d.einstellungen.fusszeile = FUSSZEILE;
  d.einstellungen.companion = { ...companion.STANDARD, ...(d.einstellungen.companion || {}) };
  const alt = d.einstellungen.spendenEcke;
  // the first version stored "oben-links" as default without a "transparent" field: move it to the new default corner
  if (alt && !('transparent' in alt) && alt.position === 'oben-links') alt.position = SPENDEN_ECKE.position;
  d.einstellungen.spendenEcke = pruefeEcke({ ...SPENDEN_ECKE, ...(alt || {}) });
  d.einstellungen.bauchbinden = pruefeBauchbinden({ ...BAUCHBINDEN, ...(d.einstellungen.bauchbinden || {}) });
  d.einstellungen.qrStil = pruefeQrStil({ ...QR_STIL, ...(d.einstellungen.qrStil || {}) });
  d.einstellungen.countdown = countdown.normalisiere(d.einstellungen.countdown);
  d.einstellungen.liveAnsicht = liveansicht.normalisiere(d.einstellungen.liveAnsicht, d.grafiken);
  return d;
}

const ECKEN = ['oben-links', 'oben-rechts', 'unten-rechts', 'unten-links'];

// QR style: only known values; colours as #rrggbb; logo as a small image data URL (max ~300 KB)
const QR_WAHL = {
  muster: ['quadrat', 'abgerundet', 'punkte', 'klein', 'raute'],
  ecken: ['quadrat', 'abgerundet', 'rund', 'blatt'],
  verlauf: ['keiner', 'diagonal', 'senkrecht'],
  mitte: ['keine', 'stern', 'logo'],
};
const HEX = /^#[0-9a-f]{6}$/i;
function pruefeQrStil(s) {
  for (const [k, werte] of Object.entries(QR_WAHL)) if (!werte.includes(s[k])) s[k] = QR_STIL[k];
  for (const k of ['farbe', 'hintergrund']) if (!HEX.test(s[k])) s[k] = QR_STIL[k];
  for (const k of ['farbe2', 'eckenFarbe']) if (s[k] !== '' && !HEX.test(s[k])) s[k] = '';
  if (typeof s.logo !== 'string' || (s.logo && (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s.logo) || s.logo.length > 400000))) s.logo = '';
  for (const k of Object.keys(s)) if (!(k in QR_STIL)) delete s[k];
  return s;
}
// Lower thirds: default alignment for all of them (each graphic can override it in the editor)
const AUSRICHTUNGEN = ['links', 'mitte', 'rechts'];
function pruefeBauchbinden(b) {
  if (!AUSRICHTUNGEN.includes(b.ausrichtung)) b.ausrichtung = BAUCHBINDEN.ausrichtung;
  for (const k of Object.keys(b)) if (!(k in BAUCHBINDEN)) delete b[k];
  return b;
}
// QR corner size in percent of the normal size (136 px code): 50 to 250, in whole percent
const QR_GROESSE = { min: 50, max: 250, schritt: 10 };
function qrGroesse(v) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(QR_GROESSE.max, Math.max(QR_GROESSE.min, n)) : SPENDEN_ECKE.qrGroesse;
}
function pruefeEcke(e) {
  if (!ECKEN.includes(e.position)) e.position = SPENDEN_ECKE.position;
  if (!ECKEN.includes(e.qrPosition)) e.qrPosition = SPENDEN_ECKE.qrPosition;
  if (typeof e.titel !== 'string') e.titel = SPENDEN_ECKE.titel;
  e.skala = e.skala !== false;
  e.transparent = e.transparent === true;
  e.qrTransparent = e.qrTransparent === true;
  e.qrGroesse = qrGroesse(e.qrGroesse);
  return e;
}

let daten = normalisiere(ladeDaten());
const live = { aktiv: null, seit: null, bug: false, spendenEcke: false, spendenQr: false, countdown: false, spendenStatus: { ok: true, zeit: null, meldung: 'Manuell' }, companionStatus: { ok: true, zeit: null, meldung: 'Aus' } };
let holdTimer = null;

// ---------- server-sent events ----------
const clients = new Set();
function senden(typ, nutzlast, ziel) {
  const msg = `event: ${typ}\ndata: ${JSON.stringify(nutzlast)}\n\n`;
  for (const res of ziel ? [ziel] : clients) res.write(msg);
}
// ---------- Companion feedback ----------
const melder = companion.erstelleMelder();
function companionWerte() {
  const g = live.aktiv && daten.grafiken.find((x) => x.id === live.aktiv);
  return { wk_live: g ? g.kuerzel : 'aus', wk_logo: live.bug ? 'an' : 'aus' };
}
let meldeKette = Promise.resolve();
function meldeCompanion(erzwingen) {
  // serialised so a slow Companion never receives values out of order
  meldeKette = meldeKette.then(async () => {
    const vorher = JSON.stringify(melder.status());
    const st = await melder.melde(daten.einstellungen.companion, companionWerte(), erzwingen);
    live.companionStatus = st;
    if (JSON.stringify(st) !== vorher) senden('zustand', { daten, live });
  });
  return meldeKette;
}

function sendeZustand(ziel) {
  live.serverZeit = Date.now();   // lets outputs correct their clock for the countdown
  senden('zustand', { daten, live }, ziel);
  if (!ziel) meldeCompanion(false);
}
setInterval(() => { for (const res of clients) res.write(': ping\n\n'); }, 20000).unref();

// ---------- live control ----------
// Accepts the Kürzel (recommended for Stream Deck), the internal id, or the list position.
function finde(schluessel) {
  const g = daten.grafiken;
  const s = String(schluessel).toLowerCase();
  if (/^\d+$/.test(s)) return g[Number(s) - 1];
  return g.find((x) => x.kuerzel === s) || g.find((x) => x.id === schluessel);
}

function einblenden(grafik) {
  clearTimeout(holdTimer);
  live.aktiv = grafik ? grafik.id : null;
  live.seit = grafik ? Date.now() : null;
  if (grafik && grafik.standzeit > 0) holdTimer = setTimeout(() => einblenden(null), grafik.standzeit * 1000);
  sendeZustand();
}

function setzeBetrag(betrag) {
  const n = spenden.toNumber(String(betrag));
  if (Number.isNaN(n) || n < 0) throw new Error('Betrag ist keine gültige Zahl.');
  daten.einstellungen.spenden.betrag = Math.round(n * 100) / 100;
  speichereDaten();
  sendeZustand();
}

// Manual extra amount (cash, bank transfer …): added on top of the total and never touched by the
// automatic source, so the PayPal poll can't wipe out what was added by hand. May be negative
// (e.g. to take out a test donation), as long as the shown total stays at or above 0 €.
function setzeZusatz(wert) {
  const n = typeof wert === 'number' ? wert : spenden.toNumber(String(wert).replace(/^\s*[−–]/, '-'));
  if (Number.isNaN(n)) throw new Error('Zusatzbetrag ist keine gültige Zahl.');
  const z = Math.round(n * 100) / 100;
  if ((Number(daten.einstellungen.spenden.betrag) || 0) + z < 0) throw new Error('Der Spendenstand kann nicht unter 0 € fallen.');
  daten.einstellungen.spenden.zusatz = z;
  speichereDaten();
  sendeZustand();
}
const automatisch = () => { const q = daten.einstellungen.spenden.quelle; return !!q && q.art !== 'manuell'; };

// ---------- donation polling ----------
let pollTimer = null;
let letzterAbruf = 0;
async function abfragen() {
  const q = daten.einstellungen.spenden.quelle;
  if (!q || q.art === 'manuell' || !daten.einstellungen.spenden.abrufAktiv) return;
  // never hit PayPal more often than every 20 s, even with "Jetzt abrufen"
  if (q.art === 'paypal' && Date.now() - letzterAbruf < 20000) return;
  letzterAbruf = Date.now();
  try {
    const { betrag, ziel, anzahl } = await spenden.abrufenErgebnis(q);
    live.spendenStatus = { ok: true, zeit: Date.now(), meldung: 'Abgerufen', anzahl };
    const s = daten.einstellungen.spenden;
    if (q.zielUebernehmen && ziel > 0 && ziel !== s.ziel) {
      s.ziel = ziel;
      speichereDaten();
    }
    if (betrag !== s.betrag) setzeBetrag(betrag);
    else sendeZustand();
  } catch (e) {
    live.spendenStatus = { ok: false, zeit: Date.now(), meldung: e.message };
    sendeZustand();
  }
}
function planeAbfrage() {
  clearInterval(pollTimer);
  const q = daten.einstellungen.spenden.quelle;
  if (!q || q.art === 'manuell') {
    live.spendenStatus = { ok: true, zeit: null, meldung: 'Manuell' };
    return;
  }
  if (!daten.einstellungen.spenden.abrufAktiv) {
    live.spendenStatus = { ok: true, zeit: null, meldung: 'Abruf aus' };
    return;
  }
  const sek = spenden.intervall(q);
  pollTimer = setInterval(abfragen, sek * 1000);
  letzterAbruf = 0;
  abfragen();
}

// ---------- http helpers ----------
function json(res, status, obj) {
  res.writeHead(status, { 'content-type': MIME['.json'], 'cache-control': 'no-store' });
  res.end(JSON.stringify(obj));
}
function body(req) {
  return new Promise((resolve, reject) => {
    let s = '';
    req.on('data', (c) => { s += c; if (s.length > 5e6) req.destroy(); });
    req.on('end', () => { try { resolve(s ? JSON.parse(s) : {}); } catch { reject(new Error('Ungültiges JSON.')); } });
    req.on('error', reject);
  });
}
function statisch(req, res, pfad) {
  const datei = path.normalize(path.join(PUBLIC, decodeURIComponent(pfad)));
  if (!datei.startsWith(PUBLIC)) return json(res, 403, { fehler: 'Verboten' });
  fs.readFile(datei, (err, buf) => {
    if (err) return json(res, 404, { fehler: 'Nicht gefunden' });
    res.writeHead(200, { 'content-type': MIME[path.extname(datei)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(buf);
  });
}

function pruefeDaten(d) {
  if (!d || !Array.isArray(d.grafiken) || !d.einstellungen || !d.einstellungen.spenden) throw new Error('Datei hat nicht das erwartete Format.');
  for (const g of d.grafiken) if (!g.id || !g.typ || typeof g.felder !== 'object') throw new Error('Eine Grafik ist unvollständig.');
}

function modulPaket() {
  try {
    return fs.readdirSync(MODUL_ORDNER).filter((f) => /^[\w.-]+\.tgz$/.test(f))
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))[0] || null;
  } catch { return null; }
}

// ---------- routes ----------
async function route(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  const m = req.method;

  if (p === '/') { res.writeHead(302, { location: '/editor.html' }); return res.end(); }

  if (p === '/api/events') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
    res.write('retry: 1000\n\n');
    clients.add(res);
    sendeZustand(res);
    req.on('close', () => clients.delete(res));
    return;
  }

  if (p === '/api/daten' && m === 'GET') return json(res, 200, { daten, live });

  if (p === '/api/daten' && m === 'PUT') {
    const neu = await body(req);
    pruefeDaten(neu);
    // The donation total is owned by /api/spendenstand and the poller, never by an editor save;
    // the donation corner's look by the settings page and /api/spendenecke/…
    neu.einstellungen.spenden.betrag = daten.einstellungen.spenden.betrag;
    // likewise the manual extra amount (set via /api/spendenstand, so a stale editor can't undo it)
    neu.einstellungen.spenden.zusatz = daten.einstellungen.spenden.zusatz;
    // and the on/off switch of the automatic fetch (/api/spenden/abruf/…)
    neu.einstellungen.spenden.abrufAktiv = daten.einstellungen.spenden.abrufAktiv;
    // The countdown is owned by /api/countdown (set only on „Bestätigen“).
    neu.einstellungen.countdown = daten.einstellungen.countdown;
    neu.einstellungen.spendenEcke = daten.einstellungen.spendenEcke;
    neu.einstellungen.qrStil = daten.einstellungen.qrStil;
    neu.einstellungen.bauchbinden = daten.einstellungen.bauchbinden;
    neu.einstellungen.partnerLogo = daten.einstellungen.partnerLogo;
    // The live view's columns are owned by /api/liveansicht (saved on every drag).
    neu.einstellungen.liveAnsicht = daten.einstellungen.liveAnsicht;
    normalisiere(neu);
    const quelleAlt = JSON.stringify(daten.einstellungen.spenden.quelle);
    daten = neu;
    if (live.aktiv && !finde(live.aktiv)) einblenden(null);
    speichereDaten();
    if (JSON.stringify(neu.einstellungen.spenden.quelle) !== quelleAlt) planeAbfrage();
    sendeZustand();
    return json(res, 200, { ok: true });
  }

  // Settings page: only the settings it owns (link, goal, source, Companion, footer).
  // Graphics, donation total and extra amount are left alone, so an open editor loses nothing.
  if (p === '/api/einstellungen' && m === 'PUT') {
    const b = await body(req);
    const e = daten.einstellungen;
    const quelleAlt = JSON.stringify(e.spenden.quelle);
    if (b.spenden && typeof b.spenden === 'object') {
      for (const k of ['link', 'linkAnzeige', 'empfaenger']) if (typeof b.spenden[k] === 'string') e.spenden[k] = b.spenden[k];
      if (b.spenden.ziel != null) {
        const z = Number(b.spenden.ziel);
        if (!Number.isFinite(z) || z < 0) throw new Error('Spendenziel ist keine gültige Zahl.');
        e.spenden.ziel = z;
      }
      if (b.spenden.quelle && typeof b.spenden.quelle === 'object') e.spenden.quelle = { ...e.spenden.quelle, ...b.spenden.quelle };
    }
    if (b.companion && typeof b.companion === 'object') e.companion = { ...e.companion, ...b.companion };
    if (typeof b.fusszeile === 'string') e.fusszeile = b.fusszeile;
    if (b.spendenEcke && typeof b.spendenEcke === 'object') e.spendenEcke = { ...e.spendenEcke, ...b.spendenEcke };
    if (b.qrStil && typeof b.qrStil === 'object') e.qrStil = { ...e.qrStil, ...b.qrStil };
    if (b.bauchbinden && typeof b.bauchbinden === 'object') e.bauchbinden = { ...e.bauchbinden, ...b.bauchbinden };
    normalisiere(daten);
    speichereDaten();
    if (JSON.stringify(e.spenden.quelle) !== quelleAlt) planeAbfrage();
    sendeZustand();
    return json(res, 200, { ok: true });
  }

  // Live view: columns of graphics, saved right away on every drag. Only the arrangement changes.
  if (p === '/api/liveansicht' && m === 'PUT') {
    const b = await body(req);
    liveansicht.pruefe(b);
    daten.einstellungen.liveAnsicht = liveansicht.normalisiere(b, daten.grafiken);
    speichereDaten();
    sendeZustand();
    return json(res, 200, { ok: true, liveAnsicht: daten.einstellungen.liveAnsicht });
  }

  // Companion module package for download on the settings page (newest .tgz in companion-modul/)
  if (p === '/api/companion-modul' || p === '/download/companion-modul') {
    const datei = modulPaket();
    if (!datei) return json(res, 404, { fehler: 'Kein Modul-Paket (.tgz) im Ordner companion-modul gefunden.' });
    const voll = path.join(MODUL_ORDNER, datei);
    if (p.startsWith('/api/')) return json(res, 200, { datei, groesse: fs.statSync(voll).size });
    res.writeHead(200, { 'content-type': 'application/gzip', 'content-disposition': `attachment; filename="${datei}"`, 'cache-control': 'no-store' });
    return fs.createReadStream(voll).pipe(res);
  }

  // Import replaces everything, including the donation total.
  if (p === '/api/import' && m === 'POST') {
    const neu = await body(req);
    pruefeDaten(neu);
    daten = normalisiere(neu);
    einblenden(null);
    speichereDaten();
    planeAbfrage();
    sendeZustand();
    return json(res, 200, { ok: true });
  }

  // Live control – GET variants exist so Bitfocus Companion / Stream Deck can call them directly.
  if (p === '/api/live' && m === 'POST') {
    const b = await body(req);
    if ('bug' in b) live.bug = !!b.bug;
    if ('spendenEcke' in b) live.spendenEcke = !!b.spendenEcke;
    if ('countdown' in b) live.countdown = !!b.countdown;
    if ('spendenQr' in b) live.spendenQr = !!b.spendenQr;
    if ('partnerLogo' in b) { daten.einstellungen.partnerLogo = !!b.partnerLogo; speichereDaten(); }
    if ('aktiv' in b) {
      const g = b.aktiv ? finde(b.aktiv) : null;
      if (b.aktiv && !g) return json(res, 404, { fehler: 'Grafik nicht gefunden.' });
      einblenden(g);
    } else sendeZustand();
    return json(res, 200, { ok: true, live });
  }
  let r;
  if ((r = p.match(/^\/api\/(zeigen|show)\/([^/]+)$/))) {
    const g = finde(decodeURIComponent(r[2]));
    if (!g) return json(res, 404, { fehler: 'Grafik nicht gefunden.' });
    if (url.searchParams.has('toggle') && live.aktiv === g.id) einblenden(null); else einblenden(g);
    return json(res, 200, { ok: true, aktiv: live.aktiv });
  }
  if (p === '/api/aus' || p === '/api/hide') { einblenden(null); return json(res, 200, { ok: true }); }
  if ((r = p.match(/^\/api\/(logo|bug)\/(an|aus|on|off|toggle)$/))) {
    live.bug = r[2] === 'toggle' ? !live.bug : r[2] === 'an' || r[2] === 'on';
    sendeZustand();
    return json(res, 200, { ok: true, bug: live.bug });
  }
  // Kinderträume logo next to THOMMYS on fullscreen boards; without it THOMMYS moves back to the centre
  if ((r = p.match(/^\/api\/(partnerlogo|kindertraeume)\/(an|aus|on|off|toggle)$/))) {
    const e = daten.einstellungen;
    e.partnerLogo = r[2] === 'toggle' ? !e.partnerLogo : r[2] === 'an' || r[2] === 'on';
    speichereDaten();
    sendeZustand();
    return json(res, 200, { ok: true, partnerLogo: e.partnerLogo });
  }
  // QR code in a corner (default bottom left), next to the donation corner if both share a corner
  if ((r = p.match(/^\/api\/(spendenqr|qr)\/(an|aus|on|off|toggle)$/))) {
    live.spendenQr = r[2] === 'toggle' ? !live.spendenQr : r[2] === 'an' || r[2] === 'on';
    sendeZustand();
    return json(res, 200, { ok: true, spendenQr: live.spendenQr, link: !!daten.einstellungen.spenden.link });
  }
  // Donation corner options, switchable live (and saved): scale with goal, transparent (no box)
  if ((r = p.match(/^\/api\/(spendenecke\/skala|spendenecke\/transparent|spendenqr\/transparent)\/(an|aus|on|off|toggle)$/))) {
    const e = daten.einstellungen.spendenEcke;
    const k = { 'spendenecke/skala': 'skala', 'spendenecke/transparent': 'transparent', 'spendenqr/transparent': 'qrTransparent' }[r[1]];
    e[k] = r[2] === 'toggle' ? !e[k] : r[2] === 'an' || r[2] === 'on';
    speichereDaten();
    sendeZustand();
    return json(res, 200, { ok: true, [k]: e[k] });
  }
  // QR corner size, live (and saved): /api/spendenqr/groesse/plus, /minus, /standard or a percentage like /150
  if ((r = p.match(/^\/api\/(?:spendenqr|qr)\/groesse\/(plus|minus|groesser|kleiner|standard|\d{1,3})$/))) {
    const e = daten.einstellungen.spendenEcke;
    const w = r[1], alt = e.qrGroesse;
    e.qrGroesse = qrGroesse(w === 'standard' ? SPENDEN_ECKE.qrGroesse
      : w === 'plus' || w === 'groesser' ? alt + QR_GROESSE.schritt
      : w === 'minus' || w === 'kleiner' ? alt - QR_GROESSE.schritt : Number(w));
    speichereDaten();
    sendeZustand();
    return json(res, 200, { ok: true, qrGroesse: e.qrGroesse });
  }
  // Donation corner: total with progress bar towards the goal, in a corner of the output
  if ((r = p.match(/^\/api\/(spendenecke|donations)\/(an|aus|on|off|toggle)$/))) {
    live.spendenEcke = r[2] === 'toggle' ? !live.spendenEcke : r[2] === 'an' || r[2] === 'on';
    sendeZustand();
    return json(res, 200, { ok: true, spendenEcke: live.spendenEcke });
  }

  // Countdown to the start of the broadcast.
  //   POST /api/countdown {modus: 'minuten'|'uhrzeit', minuten, uhrzeit, titel, an?}  – confirms new settings
  //   GET  /api/countdown/start?minuten=10  or  ?uhrzeit=18:00  (&an=1 shows it at once) – for Companion
  //   GET  /api/countdown/an|aus|toggle  ·  GET /api/countdown → {ziel, rest, an}
  if (p === '/api/countdown' && m === 'POST') {
    const b = await body(req);
    daten.einstellungen.countdown = countdown.uebernehmen(daten.einstellungen.countdown, b);
    if ('an' in b) live.countdown = !!b.an;
    speichereDaten();
    sendeZustand();
    return json(res, 200, { ok: true, ziel: daten.einstellungen.countdown.ziel, an: live.countdown });
  }
  if (p === '/api/countdown/start') {
    const q = Object.fromEntries(url.searchParams);
    const b = q.uhrzeit ? { modus: 'uhrzeit', uhrzeit: q.uhrzeit } : q.minuten ? { modus: 'minuten', minuten: q.minuten } : {};
    daten.einstellungen.countdown = countdown.uebernehmen(daten.einstellungen.countdown, b);
    if (q.an === '1' || q.an === 'true') live.countdown = true;
    speichereDaten();
    sendeZustand();
    return json(res, 200, { ok: true, ziel: daten.einstellungen.countdown.ziel, an: live.countdown });
  }
  if ((r = p.match(/^\/api\/countdown\/(an|aus|on|off|toggle)$/))) {
    live.countdown = r[1] === 'toggle' ? !live.countdown : r[1] === 'an' || r[1] === 'on';
    sendeZustand();
    return json(res, 200, { ok: true, countdown: live.countdown });
  }
  if (p === '/api/countdown' && m === 'GET') {
    const z = daten.einstellungen.countdown.ziel;
    return json(res, 200, { ziel: z, rest: z ? Math.max(0, Math.ceil((z - Date.now()) / 1000)) : null, an: live.countdown });
  }

  // Donation total: GET ?betrag=… / ?plus=… / ?zusatz=…, or POST {betrag} / {plus: 50} / {zusatz: 300}.
  // With an automatic source (PayPal …) "plus" goes into the manual extra amount, so the next poll keeps it.
  if (p === '/api/spendenstand') {
    const stand = () => {
      const s = daten.einstellungen.spenden;
      const zusatz = Number(s.zusatz) || 0;
      return { betrag: s.betrag, zusatz, gesamt: Math.round((s.betrag + zusatz) * 100) / 100, ziel: s.ziel };
    };
    const q = url.searchParams;
    if (m === 'GET' && !q.has('betrag') && !q.has('plus') && !q.has('zusatz')) return json(res, 200, stand());
    const b = m === 'POST' ? await body(req) : Object.fromEntries(q);
    if (b.plus != null) {
      const plus = spenden.toNumber(String(b.plus).replace(/^\s*[−–]/, '-'));
      if (Number.isNaN(plus)) return json(res, 400, { fehler: 'plus ist keine Zahl.' });
      if (automatisch()) setzeZusatz((Number(daten.einstellungen.spenden.zusatz) || 0) + plus);
      else setzeBetrag(daten.einstellungen.spenden.betrag + plus);
    } else if (b.zusatz != null) setzeZusatz(b.zusatz);
    else setzeBetrag(b.betrag);
    return json(res, 200, { ok: true, ...stand() });
  }

  if (p === '/api/spenden/test' && m === 'POST') {
    const q = await body(req);
    try { return json(res, 200, { ok: true, ...(await spenden.abrufenErgebnis(q)) }); }
    catch (e) { return json(res, 200, { ok: false, fehler: e.message }); }
  }
  if (p === '/api/companion/test' && m === 'POST') {
    const b = await body(req);
    const einst = { ...daten.einstellungen.companion, ...b, aktiv: true };
    const test = companion.erstelleMelder();
    const st = await test.melde(einst, companionWerte(), true);
    return json(res, 200, st);
  }
  // Automatic fetch on/off (link stays saved): /api/spenden/abruf/toggle, /an, /aus (GET for Companion)
  if ((r = p.match(/^\/api\/spenden\/abruf\/(toggle|an|aus)$/))) {
    const s = daten.einstellungen.spenden;
    s.abrufAktiv = r[1] === 'toggle' ? !s.abrufAktiv : r[1] === 'an';
    speichereDaten();
    planeAbfrage();
    sendeZustand();
    return json(res, 200, { ok: true, abrufAktiv: s.abrufAktiv });
  }
  if (p === '/api/spenden/jetzt' && m === 'POST') { await abfragen(); return json(res, 200, { ok: true, live }); }

  if (m === 'GET' && !p.startsWith('/api/')) return statisch(req, res, p);
  return json(res, 404, { fehler: 'Unbekannte Adresse.' });
}

const server = http.createServer((req, res) => {
  route(req, res).catch((e) => json(res, 400, { fehler: e.message }));
});

// Opens the editor in the default browser (OPEN_BROWSER=1, set by start.bat / start.command).
function oeffneBrowser(url) {
  if (process.env.OPEN_BROWSER !== '1') return;
  const { spawn } = require('child_process');
  const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]]
    : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  try { spawn(cmd, args, { stdio: 'ignore', detached: true }).unref(); } catch { /* browser is optional */ }
}

if (require.main === module) {
  const editorUrl = `http://localhost:${PORT}/editor.html`;
  server.on('error', (e) => {
    if (e.code === 'EADDRINUSE') {
      console.log(`\n  Der Grafik-Server läuft bereits (Port ${PORT}). Der Editor wird geöffnet.`);
      console.log('  Dieses Fenster kann geschlossen werden.\n');
      oeffneBrowser(editorUrl);
      setTimeout(() => process.exit(0), 500);
    } else throw e;
  });
  server.listen(PORT, HOST, () => {
    const base = `http://localhost:${PORT}`;
    console.log('\n  Thommys Weihnachtskonzert – Grafik');
    console.log(`  Editor:            ${base}/editor.html`);
    console.log(`  OBS Browser-Quelle: ${base}/ausgabe.html   (1920 × 1080)`);
    console.log(`  Daten:             ${DATA_FILE}`);
    if (HOST === '0.0.0.0' || HOST === '::') {
      const ips = Object.values(require('os').networkInterfaces()).flat()
        .filter((a) => a && a.family === 'IPv4' && !a.internal).map((a) => a.address);
      console.log(`\n  Im Netzwerk erreichbar unter: ${ips.map((ip) => `http://${ip}:${PORT}`).join('  ') || '(keine Netzwerkadresse gefunden)'}`);
      console.log('  Achtung: Jeder im Netzwerk kann jetzt Grafiken steuern.');
    }
    console.log('\n  Zum Beenden dieses Fenster schließen (oder Strg+C).\n');
    oeffneBrowser(editorUrl);
    planeAbfrage();
    meldeCompanion(true);
  });
}

module.exports = { server, planeAbfrage };
