/* Settings page: donation link, goal, automatic donation total, Stream Deck / Companion, footer.
   Saves only these settings (PUT /api/einstellungen), so an editor with unsaved graphics loses nothing. */
'use strict';

const $ = (s) => document.querySelector(s);
const clone = (o) => JSON.parse(JSON.stringify(o));
const { esc, euro } = WK;

let server = null;   // last state from the server { daten, live }
let entwurf = null;  // the settings being edited

async function api(method, pfad, body) {
  const res = await fetch(pfad, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.fehler || `Fehler ${res.status}`);
  return json;
}
let toastTimer;
function toast(text, fehler) {
  const t = $('#toast');
  t.textContent = text; t.classList.toggle('err', !!fehler); t.classList.add('zeigen');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('zeigen'), fehler ? 5000 : 2200);
}

/** The part of daten.einstellungen this page owns. */
function auszug(e) {
  const s = e.spenden;
  return clone({
    spenden: { link: s.link || '', linkAnzeige: s.linkAnzeige || '', ziel: Number(s.ziel) || 0, quelle: s.quelle },
    companion: e.companion || { aktiv: false, adresse: '127.0.0.1:8000' },
    fusszeile: e.fusszeile ?? '',
    bauchbinden: { ausrichtung: WK.standardAusrichtung('person', e) },
    spendenEcke: WK.ecke(e),
    qrStil: WK.qrStil(e),
  });
}
const istDirty = () => server && entwurf && JSON.stringify(entwurf) !== JSON.stringify(auszug(server.daten.einstellungen));
const sp = () => entwurf.spenden;
const qs = () => entwurf.qrStil;
const q = () => entwurf.spenden.quelle;

// ---------- render ----------
function setze(id, v, prop = 'value') {
  const el = $(id);
  if (document.activeElement !== el) el[prop] = v ?? '';
}
function renderFelder() {
  const s = sp(), qu = q();
  setze('#sLink', s.link); setze('#sLinkAnzeige', s.linkAnzeige); setze('#sZiel', s.ziel);
  setze('#qArt', qu.art); setze('#qPaypalUrl', qu.paypalUrl); setze('#qZielUebernehmen', !!qu.zielUebernehmen, 'checked');
  setze('#qBpTyp', qu.betterplaceTyp); setze('#qBpId', qu.betterplaceId);
  setze('#qUrl', qu.url); setze('#qPfad', qu.pfad); setze('#qFaktor', qu.faktor); setze('#qIntervall', qu.intervall);
  $('#qIntervall').min = qu.art === 'paypal' ? 60 : 10;
  $('#qPaypal').hidden = qu.art !== 'paypal';
  $('#qBetterplace').hidden = qu.art !== 'betterplace';
  $('#qJson').hidden = qu.art !== 'json';
  $('#qIntervallWrap').hidden = qu.art === 'manuell';
  $('#qKnoepfe').hidden = qu.art === 'manuell';
  setze('#cAktiv', !!entwurf.companion.aktiv, 'checked'); setze('#cAdresse', entwurf.companion.adresse);
  setze('#eFuss', entwurf.fusszeile);
  setze('#bAusrichtung', entwurf.bauchbinden.ausrichtung);
  setze('#ePosition', entwurf.spendenEcke.position); setze('#eTitel', entwurf.spendenEcke.titel); setze('#eSkala', !!entwurf.spendenEcke.skala, 'checked');
  setze('#eTransparent', !!entwurf.spendenEcke.transparent, 'checked'); setze('#eQrPosition', entwurf.spendenEcke.qrPosition); setze('#eQrTransparent', !!entwurf.spendenEcke.qrTransparent, 'checked');
  const qg = Number(entwurf.spendenEcke.qrGroesse) || 100;
  setze('#eQrGroesse', qg); $('#eQrGroesseWert').textContent = `${qg} %`;
}

let qrFuer = null;
function renderQr() {
  const link = sp().link;
  const schluessel = link + '|' + JSON.stringify(qs());
  if (schluessel === qrFuer) return;
  qrFuer = schluessel;
  const box = $('#qrBox');
  box.innerHTML = link ? '<canvas data-qr></canvas>' : '<div class="qr-leer">Noch kein Spendenlink</div>';
  if (link) WK.fertigstellen(box, { spenden: { link }, qrStil: qs() }, 0);
  $('#qrText').textContent = link ? (sp().linkAnzeige || link.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')) : '';
}

// ---------- QR design ----------
const QR_OPTIONEN = {
  muster: [['quadrat', 'Quadrate'], ['abgerundet', 'Abgerundet'], ['punkte', 'Punkte'], ['klein', 'Kleine Quadrate'], ['raute', 'Rauten']],
  ecken: [['quadrat', 'Eckig'], ['abgerundet', 'Abgerundet'], ['rund', 'Rund'], ['blatt', 'Blatt']],
  mitte: [['keine', 'Nichts'], ['stern', 'Goldener Stern'], ['logo', 'Eigenes Logo']],
};
const QR_PRESETS = [
  { name: 'Nachtblau auf Elfenbein', farbe: '#0a1430', verlauf: 'keiner', farbe2: '', eckenFarbe: '', hintergrund: '#fff8e6' },
  { name: 'Schwarz auf Weiß', farbe: '#000000', verlauf: 'keiner', farbe2: '', eckenFarbe: '', hintergrund: '#ffffff' },
  { name: 'Tannengrün', farbe: '#1e5c45', verlauf: 'keiner', farbe2: '', eckenFarbe: '', hintergrund: '#fff8e6' },
  { name: 'Verlauf Grün → Rot', farbe: '#1e5c45', verlauf: 'diagonal', farbe2: '#7a2e2e', eckenFarbe: '', hintergrund: '#fbf3e4' },
  { name: 'Weinrot', farbe: '#7a1f2b', verlauf: 'keiner', farbe2: '', eckenFarbe: '', hintergrund: '#fff8e6' },
  { name: 'Nachtblau mit roten Ecken', farbe: '#0a1430', verlauf: 'keiner', farbe2: '', eckenFarbe: '#9b1b30', hintergrund: '#ffffff' },
];
const BEISPIEL = 'https://thommysgala.de';
const HEX = /^#[0-9a-f]{6}$/i;
const passtPreset = (p) => ['farbe', 'verlauf', 'farbe2', 'eckenFarbe', 'hintergrund'].every((k) => String(qs()[k] || '').toLowerCase() === String(p[k] || '').toLowerCase());

function wahlKnoepfe(id, art) {
  const box = $(id);
  if (!box.children.length) {
    box.innerHTML = QR_OPTIONEN[art].map(([w, t]) => `<button type="button" data-wert="${w}" title="${esc(t)}"><canvas></canvas><span>${esc(t)}</span></button>`).join('');
    box.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-wert]'); if (!b) return;
      if (art === 'mitte' && b.dataset.wert === 'logo' && !qs().logo) { $('#fLogo').click(); return; }
      qs()[art] = b.dataset.wert; renderAlles();
    });
  }
  for (const b of box.querySelectorAll('button')) {
    b.classList.toggle('is-on', qs()[art] === b.dataset.wert);
    WK.drawQR(b.querySelector('canvas'), BEISPIEL, 3, false, { ...qs(), [art]: b.dataset.wert, ...(art === 'mitte' ? {} : { mitte: 'keine' }) }, true);
  }
}

let qrStilFuer = null;
function renderQrStil() {
  const st = qs();
  const sig = JSON.stringify(st) + '|' + sp().link;
  if (sig === qrStilFuer) return;
  qrStilFuer = sig;
  wahlKnoepfe('#wMuster', 'muster'); wahlKnoepfe('#wEcken', 'ecken'); wahlKnoepfe('#wMitte', 'mitte');

  const pr = $('#wPresets');
  if (!pr.children.length) {
    pr.innerHTML = QR_PRESETS.map((p, i) => {
      const code = p.verlauf === 'keiner' ? p.farbe : `linear-gradient(135deg,${p.farbe},${p.farbe2})`;
      return `<button type="button" data-preset="${i}" title="${esc(p.name)}" aria-label="${esc(p.name)}" style="background:radial-gradient(circle,${p.hintergrund} 0 34%,transparent 35%),${code}"></button>`;
    }).join('');
    pr.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-preset]'); if (!b) return;
      const { name, ...farben } = QR_PRESETS[b.dataset.preset];
      Object.assign(qs(), farben); renderAlles();
    });
  }
  pr.querySelectorAll('button').forEach((b) => b.classList.toggle('is-on', passtPreset(QR_PRESETS[b.dataset.preset])));

  const farbFeld = (id, wert) => { setze(id, wert); setze(id + 'Hex', wert); };
  farbFeld('#fFarbe', st.farbe);
  setze('#fVerlauf', st.verlauf);
  farbFeld('#fFarbe2', st.farbe2 || st.farbe);
  $('#fFarbe2').disabled = $('#fFarbe2Hex').disabled = st.verlauf === 'keiner';
  setze('#fEckenGleich', !st.eckenFarbe, 'checked');
  farbFeld('#fEcken', st.eckenFarbe || st.farbe);
  $('#fEcken').disabled = $('#fEckenHex').disabled = !st.eckenFarbe;
  farbFeld('#fHintergrund', st.hintergrund);
  $('#logoInfo').textContent = st.logo ? `Logo geladen (${Math.round(st.logo.length * 0.75 / 1024)} KB)` : 'PNG, JPG, WebP oder SVG, am besten quadratisch';

  const gross = $('#qrGross');
  gross.style.setProperty('--qr-bg', st.hintergrund);
  WK.drawQR(gross, sp().link || BEISPIEL, 10, false, st, true); // shows a bad style as it is; the output never uses it

  const l = WK.qrLesbarkeit(st), wert = l.wert.toFixed(1).replace('.', ',');
  const el = $('#qrLesbar');
  el.className = 'src-status ' + (l.stufe === 'schlecht' ? 'err' : l.stufe === 'knapp' || l.invertiert ? 'warn' : 'ok');
  el.textContent = l.stufe === 'schlecht'
    ? `Kontrast ${wert} : 1 – zu schwach, so nicht lesbar. Speichern ist gesperrt: Code dunkler oder Hintergrund heller wählen.`
    : (l.stufe === 'knapp' ? `Kontrast ${wert} : 1 – knapp. Funktioniert meist, unbedingt mit mehreren Handys testen.` : `Kontrast ${wert} : 1 – gut lesbar.`) +
      (l.invertiert ? ' Achtung: Der Code ist heller als sein Hintergrund. Manche ältere Handys lesen das nicht.' : '');

  // download: the style shown here (also unsaved), with the donation link that is entered
  const ohneLink = !sp().link, schlecht = l.stufe === 'schlecht';
  $('#btnQrSvg').disabled = $('#btnQrPng').disabled = ohneLink || schlecht;
  $('#qrDownloadHinweis').textContent = ohneLink ? 'Zum Herunterladen erst oben einen Spendenlink eintragen.'
    : schlecht ? 'Herunterladen gesperrt, solange der Kontrast zu schwach ist.'
    : 'Lädt genau diesen Code mit Ruhezone (heller Rand) herunter. SVG für Druck in jeder Größe, PNG für Bildschirm und Web.';
}
const qrStilSchlecht = () => entwurf && WK.qrLesbarkeit(qs()).stufe === 'schlecht';

function renderStatus() {
  const ss = server.live.spendenStatus || {};
  const qs = server.daten.einstellungen.spenden.quelle;
  const el = $('#srcStatus');
  const aus = qs.art !== 'manuell' && !server.daten.einstellungen.spenden.abrufAktiv;
  el.className = 'src-status ' + (qs.art === 'manuell' || aus ? '' : ss.ok ? 'ok' : 'err');
  el.textContent = qs.art === 'manuell' ? 'Manuell – den Betrag im Editor eintippen.' :
    aus ? 'Abruf aus – im Editor beim Spendenstand mit dem Schalter einschalten. Der Link bleibt gespeichert.' :
    (ss.ok ? 'Verbunden' : 'Fehler: ' + ss.meldung) + (ss.ok && ss.anzahl != null ? ` · ${ss.anzahl} ${ss.anzahl === 1 ? 'Spende' : 'Spenden'}` : '') +
    (ss.zeit ? ` · ${new Date(ss.zeit).toLocaleTimeString('de-DE')}` : '') +
    ` · Stand ${euro(WK.stand(server.daten.einstellungen).gesamt)}`;

  const st = server.live.companionStatus || {};
  const sc = server.daten.einstellungen.companion || {};
  const c = $('#compStatus');
  c.className = 'src-status ' + (!sc.aktiv ? '' : st.ok ? 'ok' : 'err');
  c.textContent = !sc.aktiv ? 'Aus – Tasten funktionieren trotzdem, nur ohne rote Live-Anzeige.'
    : (st.ok ? 'Verbunden' : 'Fehler: ' + st.meldung) + (st.zeit ? ` · ${new Date(st.zeit).toLocaleTimeString('de-DE')}` : '');
}

function renderCompanionListe() {
  const d = server.daten, live = server.live;
  const zeile = (name, pfad, wert, aktiv) => `<div class="comp-row${aktiv ? ' is-live' : ''}">
      <span class="comp-name">${esc(name)}${wert ? `<small>Feedback: wk_${wert}</small>` : ''}</span>
      <code class="url" data-copy data-roh title="Klicken zum Kopieren">${esc(pfad)}</code></div>`;
  $('#compList').innerHTML = d.grafiken.map((g) => zeile(g.name, `/api/zeigen/${g.kuerzel}?toggle`, `live = ${g.kuerzel}`, live.aktiv === g.id)).join('') +
    zeile('Alles ausblenden', '/api/aus', '', false) +
    zeile('Logo-Ecke an/aus', '/api/logo/toggle', 'logo = an', live.bug) +
    zeile('Spendenstand-Ecke an/aus', '/api/spendenecke/toggle', '', live.spendenEcke) +
    zeile('Skala an/aus', '/api/spendenecke/skala/toggle', '', false) +
    zeile('Transparent an/aus', '/api/spendenecke/transparent/toggle', '', false) +
    zeile('QR-Code-Ecke an/aus', '/api/spendenqr/toggle', '', live.spendenQr) +
    zeile('QR-Code transparent an/aus', '/api/spendenqr/transparent/toggle', '', false) +
    zeile('QR-Code größer (+10 %)', '/api/spendenqr/groesse/plus', '', false) +
    zeile('QR-Code kleiner (−10 %)', '/api/spendenqr/groesse/minus', '', false) +
    zeile('QR-Code auf feste Größe, z. B. 150 %', '/api/spendenqr/groesse/150', '', false);
}

function renderSpeicherStatus() {
  const d = istDirty();
  $('#saveStatus').innerHTML = d ? '<span class="dot warn"></span><span>Nicht gespeicherte Änderungen</span>' : '<span class="dot ok"></span><span>Gespeichert</span>';
  $('#btnSpeichern').disabled = !d || qrStilSchlecht();
  $('#btnVerwerfen').disabled = !d;
}

function renderAlles() {
  if (!server || !entwurf) return;
  renderFelder(); renderQr(); renderQrStil(); renderStatus(); renderCompanionListe(); renderSpeicherStatus();
}

// ---------- inputs ----------
const feld = (id, fn, ev = 'input') => $(id).addEventListener(ev, (e) => { fn(e.target.type === 'checkbox' ? e.target.checked : e.target.value); renderAlles(); });
feld('#sLink', (v) => { sp().link = v.trim(); });
feld('#sLinkAnzeige', (v) => { sp().linkAnzeige = v; qrFuer = null; });
feld('#sZiel', (v) => { sp().ziel = Math.max(0, Number(v) || 0); });
feld('#qArt', (v) => { q().art = v; if (v === 'paypal' && !(q().intervall >= 60)) q().intervall = 60; }); // PayPal: at most once a minute
feld('#qPaypalUrl', (v) => { q().paypalUrl = v.trim(); });
feld('#qZielUebernehmen', (v) => { q().zielUebernehmen = v; });
feld('#qBpTyp', (v) => { q().betterplaceTyp = v; });
feld('#qBpId', (v) => { q().betterplaceId = v.trim(); });
feld('#qUrl', (v) => { q().url = v.trim(); });
feld('#qPfad', (v) => { q().pfad = v.trim(); });
feld('#qFaktor', (v) => { q().faktor = Number(v) || 1; });
feld('#qIntervall', (v) => { const min = q().art === 'paypal' ? 60 : 10; q().intervall = Math.max(min, Number(v) || min); });
feld('#cAktiv', (v) => { entwurf.companion.aktiv = v; });
feld('#cAdresse', (v) => { entwurf.companion.adresse = v.trim(); });
feld('#eFuss', (v) => { entwurf.fusszeile = v; });
feld('#bAusrichtung', (v) => { entwurf.bauchbinden.ausrichtung = v; });
feld('#ePosition', (v) => { entwurf.spendenEcke.position = v; });
feld('#eTitel', (v) => { entwurf.spendenEcke.titel = v; });
feld('#eSkala', (v) => { entwurf.spendenEcke.skala = v; });
feld('#eTransparent', (v) => { entwurf.spendenEcke.transparent = v; });
feld('#eQrPosition', (v) => { entwurf.spendenEcke.qrPosition = v; });
feld('#eQrTransparent', (v) => { entwurf.spendenEcke.qrTransparent = v; });
// QR size works live like the editor buttons: sent right away (saved by the server), not part of "Speichern"
let qrGroesseTimer;
function setzeQrGroesse(v) {
  v = Math.min(250, Math.max(50, Math.round(Number(v) || 100)));
  entwurf.spendenEcke.qrGroesse = v;
  server.daten.einstellungen.spendenEcke = { ...server.daten.einstellungen.spendenEcke, qrGroesse: v };
  renderAlles();
  clearTimeout(qrGroesseTimer);
  qrGroesseTimer = setTimeout(() => api('GET', `/api/spendenqr/groesse/${v}`).catch((e) => toast(e.message, true)), 120);
}
$('#eQrGroesse').addEventListener('input', (e) => setzeQrGroesse(e.target.value));
$('#btnQrGroesseStandard').addEventListener('click', (e) => { e.preventDefault(); setzeQrGroesse(100); });

// colours: picker and hex field stay in sync; a hex value only counts once it is complete
function farbe(id, fn) {
  feld(id, (v) => fn(v.toLowerCase()));
  $(id + 'Hex').addEventListener('input', (e) => {
    let v = e.target.value.trim(); if (v && v[0] !== '#') v = '#' + v;
    if (HEX.test(v)) { fn(v.toLowerCase()); renderAlles(); }
  });
  $(id + 'Hex').addEventListener('blur', () => { qrStilFuer = null; renderAlles(); });
}
farbe('#fFarbe', (v) => { qs().farbe = v; });
farbe('#fFarbe2', (v) => { qs().farbe2 = v; });
farbe('#fEcken', (v) => { qs().eckenFarbe = v; });
farbe('#fHintergrund', (v) => { qs().hintergrund = v; });
feld('#fVerlauf', (v) => { qs().verlauf = v; if (v !== 'keiner' && !qs().farbe2) qs().farbe2 = qs().farbe === '#7a2e2e' ? '#1e5c45' : '#7a2e2e'; if (v === 'keiner') qs().farbe2 = ''; });
feld('#fEckenGleich', (v) => { qs().eckenFarbe = v ? '' : qs().farbe; });
async function qrHerunterladen(art) {
  try {
    const { blob, name } = await WK.qrDatei(sp().link, qs(), art, Number($('#qrPngGroesse').value));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    toast(`${name} heruntergeladen`);
  } catch (err) { toast('Download fehlgeschlagen: ' + err.message, true); }
}
$('#btnQrSvg').addEventListener('click', () => qrHerunterladen('svg'));
$('#btnQrPng').addEventListener('click', () => qrHerunterladen('png'));
$('#btnQrStandard').addEventListener('click', () => { entwurf.qrStil = { ...WK.QR_STIL }; renderAlles(); });

// own logo: rasterised to a square PNG (max 256 px) so the saved settings stay small
$('#fLogo').addEventListener('change', async (e) => {
  const datei = e.target.files[0]; e.target.value = '';
  if (!datei) return;
  try {
    const url = URL.createObjectURL(datei);
    const img = new Image();
    await new Promise((ok, fehler) => { img.onload = ok; img.onerror = () => fehler(new Error('Bild konnte nicht gelesen werden')); img.src = url; });
    URL.revokeObjectURL(url);
    let daten = '';
    for (const groesse of [256, 192, 128]) {
      const w = img.naturalWidth || groesse, h = img.naturalHeight || groesse, f = Math.min(groesse / w, groesse / h, 1) || 1;
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(w * f)); cv.height = Math.max(1, Math.round(h * f));
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      daten = cv.toDataURL('image/png');
      if (daten.length <= 400000) break;
    }
    if (daten.length > 400000) throw new Error('Logo ist zu groß');
    qs().logo = daten; qs().mitte = 'logo'; renderAlles();
    toast('Logo übernommen – mit „Speichern“ übernehmen');
  } catch (err) { toast(err.message, true); }
});

$('#btnPaypalQr').addEventListener('click', () => {
  if (!q().paypalUrl) { toast('Erst den Link der Spendenaktion eintragen.', true); return; }
  sp().link = q().paypalUrl; // shown under the QR code as "paypal.com/pools/c/…" unless a short text is set
  renderAlles();
  toast('QR-Code zeigt jetzt auf die Spendenaktion – mit „Speichern“ übernehmen');
});
$('#btnTest').addEventListener('click', async () => {
  const el = $('#srcStatus'); el.className = 'src-status'; el.textContent = 'Teste …';
  const r = await api('POST', '/api/spenden/test', q()).catch((e) => ({ ok: false, fehler: e.message }));
  el.className = 'src-status ' + (r.ok ? 'ok' : 'err');
  el.textContent = r.ok
    ? `Test erfolgreich: ${euro(r.betrag)}${r.ziel ? ` von ${euro(r.ziel)}` : ''}${r.anzahl != null ? ` · ${r.anzahl} Spenden` : ''}. Mit „Speichern“ aktivieren.`
    : 'Test fehlgeschlagen: ' + r.fehler;
});
$('#btnJetzt').addEventListener('click', () => api('POST', '/api/spenden/jetzt').then(() => toast('Abgerufen')).catch((e) => toast(e.message, true)));
$('#btnCompTest').addEventListener('click', async () => {
  const el = $('#compStatus'); el.className = 'src-status'; el.textContent = 'Teste …';
  const r = await api('POST', '/api/companion/test', { adresse: entwurf.companion.adresse }).catch((e) => ({ ok: false, meldung: e.message }));
  el.className = 'src-status ' + (r.ok ? 'ok' : 'err');
  el.textContent = r.ok ? 'Test erfolgreich: Companion hat wk_live und wk_logo bekommen. Mit „Speichern“ aktivieren.' : 'Test fehlgeschlagen: ' + r.meldung;
});

// ---------- save ----------
async function speichern() {
  if (!istDirty()) { toast('Nichts zu speichern'); return; }
  if (qrStilSchlecht()) { toast('QR-Code hat zu wenig Kontrast – so wird nicht gespeichert.', true); return; }
  try {
    await api('PUT', '/api/einstellungen', entwurf);
    server.daten.einstellungen = { ...server.daten.einstellungen, ...clone(entwurf), spenden: { ...server.daten.einstellungen.spenden, ...clone(entwurf.spenden) } };
    renderAlles();
    toast('Gespeichert');
  } catch (e) { toast('Speichern fehlgeschlagen: ' + e.message, true); }
}
$('#btnSpeichern').addEventListener('click', speichern);
$('#btnVerwerfen').addEventListener('click', () => { entwurf = auszug(server.daten.einstellungen); qrFuer = null; qrStilFuer = null; document.activeElement?.blur(); renderAlles(); });
addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); speichern(); } });
addEventListener('beforeunload', (e) => { if (istDirty()) { e.preventDefault(); e.returnValue = ''; } });

// copy on click
document.addEventListener('click', async (e) => {
  const c = e.target.closest('[data-copy]'); if (!c) return;
  const text = 'roh' in c.dataset || !c.textContent.startsWith('/') ? c.textContent : location.origin + c.textContent;
  try { await navigator.clipboard.writeText(text); toast('Kopiert'); }
  catch { const r = document.createRange(); r.selectNodeContents(c); getSelection().removeAllRanges(); getSelection().addRange(r); }
});

// fixed texts
$('#obsUrl').textContent = location.origin + '/ausgabe.html';
$('#compBase').textContent = location.origin;
$('#modHost').textContent = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) ? '127.0.0.1' : location.hostname;
$('#modPort').textContent = location.port || '80';
api('GET', '/api/companion-modul')
  .then((m) => { $('#modulInfo').textContent = `${m.datei} · ${Math.round(m.groesse / 1024)} KB · für Bitfocus Companion 5`; })
  .catch((e) => { $('#btnModul').classList.add('disabled'); $('#btnModul').removeAttribute('href'); $('#modulInfo').textContent = e.message; });

// ---------- connection ----------
function verbinden() {
  WKVerbindung.verbinde((neu) => {
    $('#connStatus').innerHTML = '<span class="dot ok"></span><span>Verbunden</span>';
    const warDirty = istDirty();
    server = neu;
    if (!entwurf || !warDirty) entwurf = auszug(server.daten.einstellungen);
    renderAlles();
  }, () => { $('#connStatus').innerHTML = '<span class="dot err"></span><span>Server nicht erreichbar – läuft start.bat?</span>'; });
}
document.fonts.ready.then(verbinden);
