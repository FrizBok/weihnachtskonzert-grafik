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
    spendenEcke: WK.ecke(e),
  });
}
const istDirty = () => server && entwurf && JSON.stringify(entwurf) !== JSON.stringify(auszug(server.daten.einstellungen));
const sp = () => entwurf.spenden;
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
  setze('#ePosition', entwurf.spendenEcke.position); setze('#eTitel', entwurf.spendenEcke.titel); setze('#eSkala', !!entwurf.spendenEcke.skala, 'checked');
  setze('#eTransparent', !!entwurf.spendenEcke.transparent, 'checked'); setze('#eQrPosition', entwurf.spendenEcke.qrPosition); setze('#eQrTransparent', !!entwurf.spendenEcke.qrTransparent, 'checked');
}

let qrFuer = null;
function renderQr() {
  const link = sp().link;
  if (link === qrFuer) return;
  qrFuer = link;
  const box = $('#qrBox');
  box.innerHTML = link ? '<canvas data-qr></canvas>' : '<div class="qr-leer">Noch kein Spendenlink</div>';
  if (link) WK.fertigstellen(box, { spenden: { link } }, 0);
  $('#qrText').textContent = link ? (sp().linkAnzeige || link.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')) : '';
}

function renderStatus() {
  const ss = server.live.spendenStatus || {};
  const qs = server.daten.einstellungen.spenden.quelle;
  const el = $('#srcStatus');
  el.className = 'src-status ' + (qs.art === 'manuell' ? '' : ss.ok ? 'ok' : 'err');
  el.textContent = qs.art === 'manuell' ? 'Manuell – den Betrag im Editor eintippen.' :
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
    zeile('QR-Code transparent an/aus', '/api/spendenqr/transparent/toggle', '', false);
}

function renderSpeicherStatus() {
  const d = istDirty();
  $('#saveStatus').innerHTML = d ? '<span class="dot warn"></span><span>Nicht gespeicherte Änderungen</span>' : '<span class="dot ok"></span><span>Gespeichert</span>';
  $('#btnSpeichern').disabled = !d;
  $('#btnVerwerfen').disabled = !d;
}

function renderAlles() {
  if (!server || !entwurf) return;
  renderFelder(); renderQr(); renderStatus(); renderCompanionListe(); renderSpeicherStatus();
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
feld('#ePosition', (v) => { entwurf.spendenEcke.position = v; });
feld('#eTitel', (v) => { entwurf.spendenEcke.titel = v; });
feld('#eSkala', (v) => { entwurf.spendenEcke.skala = v; });
feld('#eTransparent', (v) => { entwurf.spendenEcke.transparent = v; });
feld('#eQrPosition', (v) => { entwurf.spendenEcke.qrPosition = v; });
feld('#eQrTransparent', (v) => { entwurf.spendenEcke.qrTransparent = v; });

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
  try {
    await api('PUT', '/api/einstellungen', entwurf);
    server.daten.einstellungen = { ...server.daten.einstellungen, ...clone(entwurf), spenden: { ...server.daten.einstellungen.spenden, ...clone(entwurf.spenden) } };
    renderAlles();
    toast('Gespeichert');
  } catch (e) { toast('Speichern fehlgeschlagen: ' + e.message, true); }
}
$('#btnSpeichern').addEventListener('click', speichern);
$('#btnVerwerfen').addEventListener('click', () => { entwurf = auszug(server.daten.einstellungen); qrFuer = null; document.activeElement?.blur(); renderAlles(); });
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
