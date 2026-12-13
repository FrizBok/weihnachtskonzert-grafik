/* Grafik-Editor: edit, duplicate, save graphics; control what is on air. */
'use strict';

const $ = (s) => document.querySelector(s);
const clone = (o) => JSON.parse(JSON.stringify(o));
const { TYPEN, esc, euro, standardFelder } = WK;

let server = null;        // last state from the server { daten, live }
let entwurf = null;       // working copy (unsaved edits live here)
let auswahl = null;       // selected graphic id
let formFuer = null;      // JSON of the graphic the form currently shows
let vorschauBg = 'plakat';

// ---------- helpers ----------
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
// the live view's columns are saved on their own (/api/liveansicht), so they never count as unsaved edits
const ohneBetrag = (d) => { const c = clone(d); delete c.einstellungen.spenden.betrag; delete c.einstellungen.spenden.zusatz; delete c.einstellungen.liveAnsicht; return JSON.stringify(c); };
const istDirty = () => server && entwurf && ohneBetrag(entwurf) !== ohneBetrag(server.daten);
const grafik = (id, d = entwurf) => d.grafiken.find((g) => g.id === id);
function grafikDirty(id) {
  const a = grafik(id), b = grafik(id, server.daten);
  return !b || JSON.stringify(a) !== JSON.stringify(b);
}
const neueId = () => 'g' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36);

// ---------- search (shared by the side list and the overview) ----------
let suche = '';
const normal = (t) => String(t ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/([aou])e/g, '$1'); // "ä", "ae" and "a" all match
/** Every word of the search must appear in the name, Kürzel, type, number or any text of the graphic. */
function trifft(g, nr) {
  if (!suche) return true;
  const heu = normal([nr, g.name, g.kuerzel, TYPEN[g.typ]?.label, ...Object.values(g.felder || {}).filter((v) => typeof v === 'string')].join(' '));
  return normal(suche).split(/\s+/).filter(Boolean).every((w) => heu.includes(w));
}
function setzeSuche(text) {
  suche = text.trim();
  for (const id of ['#sucheListe', '#sucheUe']) if ($(id).value !== text) $(id).value = text;
  renderListe(); renderUebersicht();
}
for (const id of ['#sucheListe', '#sucheUe']) {
  $(id).addEventListener('input', (e) => setzeSuche(e.target.value));
  $(id).addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); setzeSuche(''); } });
}

// ---------- list ----------
function renderListe() {
  const live = server.live;
  const html = ['bauchbinde', 'vollbild'].map((gruppe) => {
    const alle = entwurf.grafiken.map((g, i) => ({ g, nr: i + 1 })).filter(({ g }) => TYPEN[g.typ]?.gruppe === gruppe);
    const items = alle.filter(({ g, nr }) => trifft(g, nr));
    const leer = alle.length ? 'Keine Treffer.' : 'Noch keine.';
    return `<div class="grp"><h2>${gruppe === 'bauchbinde' ? 'Bauchbinden' : 'Vollbild-Grafiken'}${suche ? ` <small>${items.length} von ${alle.length}</small>` : ''}</h2>` +
      (items.length ? items.map(({ g, nr }) => `
        <button class="item${g.id === auswahl ? ' sel' : ''}" data-id="${g.id}">
          <span class="nr">${nr}</span>
          <span class="nm">${esc(g.name || '(ohne Namen)')}<small>${esc(TYPEN[g.typ].label)}</small></span>
          <span class="badges">${live.aktiv === g.id ? '<span class="pill live">Live</span>' : ''}${grafikDirty(g.id) ? '<span class="pill dirty" title="Nicht gespeichert">●</span>' : ''}</span>
        </button>`).join('') : `<p class="hint">${leer}</p>`) + '</div>';
  }).join('');
  $('#list').innerHTML = html;
}
$('#list').addEventListener('click', (e) => {
  const b = e.target.closest('.item');
  if (b) waehle(b.dataset.id);
});
function waehle(id) { auswahl = id; formFuer = null; renderAlles(); }

// ---------- form ----------
// the form is rebuilt when the graphic or the default alignment (shown as „Standard (…)“) changes
const formSig = (g) => JSON.stringify(g) + auswahl + WK.standardAusrichtung(g.typ, entwurf.einstellungen);
/** How the pause countdown field is read: [text, is it an error]. */
function zeitHinweis(v) {
  const pz = WK.pauseLesen(v);
  if (!String(v ?? '').trim()) return ['Ohne Countdown', false];
  if (!pz) return ['Nicht lesbar – bitte Minuten (z. B. 15) oder Uhrzeit (z. B. 21:15)', true];
  return [pz.minuten ? `Zählt ${String(pz.minuten).replace('.', ',')} Min. ab dem Einblenden herunter` : `Zählt bis ${pz.text} Uhr herunter`, false];
}
function renderFormular() {
  const g = auswahl && grafik(auswahl);
  const card = $('#formCard');
  if (!g) { card.innerHTML = '<div class="empty">Links eine Grafik wählen oder mit „+ Neu“ anlegen.</div>'; formFuer = null; return; }
  if (formFuer === formSig(g)) return;
  formFuer = formSig(g);
  const t = TYPEN[g.typ];
  const felder = t.felder.map(([k, label, art]) => {
    const v = g.felder[k];
    if (art === 'bool') return `<label class="check"><input type="checkbox" data-feld="${k}" id="f_${k}" ${v ? 'checked' : ''}>${esc(label)}</label>`;
    if (art === 'bg') {
      const w = WK.HINTERGRUENDE[v] ? v : 'nacht';
      return `<label class="f">${esc(label)}<select data-feld="${k}" id="f_${k}">${Object.entries(WK.HINTERGRUENDE).map(([x, t]) => `<option value="${x}"${w === x ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
    }
    if (art === 'zeit') {
      // pause countdown: minutes (counted from going on air) or a time of day; shows how it is read
      const [info, fehler] = zeitHinweis(v);
      return `<label class="f wide">${esc(label)}<input type="text" data-feld="${k}" id="f_${k}" value="${esc(v)}" placeholder="z. B. 15 oder 21:15" spellcheck="false"><span class="hint${fehler ? ' bad' : ''}" data-zeit-hinweis>${esc(info)}</span></label>`;
    }
    if (art === 'ausr') {
      // empty = follow the default from the settings page („Bauchbinden“); the Opener is centered by default
      const std = WK.AUSRICHTUNGEN[WK.standardAusrichtung(g.typ, entwurf.einstellungen)];
      const opt = [['', `Standard (${std})`], ...Object.entries(WK.AUSRICHTUNGEN)];
      return `<label class="f">${esc(label)}<select data-feld="${k}" id="f_${k}">${opt.map(([w, t]) => `<option value="${w}"${(v || '') === w ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
    }
    return `<label class="f wide">${esc(label)}<input type="text" data-feld="${k}" id="f_${k}" value="${esc(v)}"></label>`;
  }).join('');
  card.innerHTML = `
    <h2>${esc(t.label)} bearbeiten</h2>
    <div class="form-grid">
      <label class="f">Name in der Liste<input type="text" id="f__name" data-meta="name" value="${esc(g.name)}"></label>
      <label class="f">Standzeit in Sekunden (0 = bis „Ausblenden“)<input type="number" id="f__standzeit" data-meta="standzeit" min="0" step="1" value="${Number(g.standzeit) || 0}"></label>
      <label class="f wide">Kürzel für Stream Deck (klein, ohne Leerzeichen; leer = aus dem Namen)<input type="text" id="f__kuerzel" data-meta="kuerzel" value="${esc(g.kuerzel || '')}" placeholder="wird beim Speichern vergeben" spellcheck="false"><span class="hint" id="kuerzelHinweis"></span></label>
      ${felder}
    </div>
    <div class="form-actions">
      <button class="btn primary" id="btnSave" title="Strg + S">Speichern</button>
      <button class="btn" id="btnDup">Duplizieren</button>
      <button class="btn ghost" id="btnUp" title="Nach oben">↑</button>
      <button class="btn ghost" id="btnDown" title="Nach unten">↓</button>
      <button class="btn ghost" id="btnRevert">Änderungen verwerfen</button>
      <span class="spacer"></span>
      <button class="btn danger" id="btnDel">Löschen</button>
      <span class="confirm" id="delConfirm">Wirklich löschen? <button class="btn danger sm" id="delYes">Ja, löschen</button><button class="btn ghost sm" id="delNo">Nein</button></span>
    </div>`;
}

$('#formCard').addEventListener('input', (e) => {
  const g = grafik(auswahl); if (!g) return;
  const el = e.target;
  if (el.dataset.feld) {
    g.felder[el.dataset.feld] = el.type === 'checkbox' ? el.checked : el.value;
    const h = el.parentElement.querySelector('[data-zeit-hinweis]');
    if (h) { const [info, fehler] = zeitHinweis(el.value); h.textContent = info; h.classList.toggle('bad', fehler); }
  }
  else if (el.dataset.meta === 'name') g.name = el.value;
  else if (el.dataset.meta === 'standzeit') g.standzeit = Math.max(0, Number(el.value) || 0);
  else if (el.dataset.meta === 'kuerzel') { g.kuerzel = el.value.trim().toLowerCase(); pruefeKuerzel(); }
  else return;
  formFuer = formSig(g);
  renderListe(); renderVorschau(); renderSpeicherStatus(); renderLive();
});

$('#formCard').addEventListener('click', (e) => {
  const id = e.target.id;
  const i = entwurf.grafiken.findIndex((g) => g.id === auswahl);
  if (id === 'btnSave') speichern();
  if (id === 'btnDup') {
    const kopie = clone(entwurf.grafiken[i]);
    kopie.id = neueId(); kopie.name = (kopie.name || '') + ' (Kopie)'; kopie.kuerzel = '';
    entwurf.grafiken.splice(i + 1, 0, kopie);
    waehle(kopie.id);
    toast('Kopie angelegt – bearbeiten und speichern');
    setTimeout(() => { const n = $('#f__name'); if (n) { n.focus(); n.select(); } }, 0);
  }
  if (id === 'btnUp' || id === 'btnDown') {
    const j = id === 'btnUp' ? i - 1 : i + 1;
    if (j < 0 || j >= entwurf.grafiken.length) return;
    [entwurf.grafiken[i], entwurf.grafiken[j]] = [entwurf.grafiken[j], entwurf.grafiken[i]];
    renderAlles();
  }
  if (id === 'btnRevert') {
    const orig = grafik(auswahl, server.daten);
    if (orig) entwurf.grafiken[i] = clone(orig); else { entwurf.grafiken.splice(i, 1); auswahl = entwurf.grafiken[0]?.id || null; }
    formFuer = null; renderAlles();
  }
  if (id === 'btnDel') { $('#delConfirm').classList.add('zeigen'); e.target.hidden = true; }
  if (id === 'delNo') { $('#delConfirm').classList.remove('zeigen'); $('#btnDel').hidden = false; }
  if (id === 'delYes') {
    if (server.live.aktiv === auswahl) { toast('Grafik ist gerade live – erst ausblenden.', true); return; }
    entwurf.grafiken.splice(i, 1);
    auswahl = entwurf.grafiken[Math.min(i, entwurf.grafiken.length - 1)]?.id || null;
    formFuer = null; renderAlles();
    toast('Gelöscht – mit „Speichern“ endgültig übernehmen');
  }
});

// new graphic
$('#newType').innerHTML = Object.entries(TYPEN).map(([k, t]) => `<option value="${k}">${esc(t.label)}</option>`).join('');
$('#btnNew').addEventListener('click', () => {
  const typ = $('#newType').value;
  const g = { id: neueId(), name: 'Neu: ' + TYPEN[typ].label, typ, standzeit: TYPEN[typ].gruppe === 'vollbild' ? 0 : 8, felder: standardFelder(typ) };
  entwurf.grafiken.push(g);
  waehle(g.id);
});

// ---------- preview ----------
const screen = $('#screen');
let vorschauStage = null;
function renderVorschau(animiert) {
  const g = auswahl && grafik(auswahl);
  if (vorschauStage) vorschauStage.remove();
  vorschauStage = document.createElement('div');
  vorschauStage.className = 'wk-stage' + (animiert ? '' : ' static');
  screen.appendChild(vorschauStage);
  skaliere();
  $('#warn').classList.remove('zeigen');
  if (!g) return;
  const el = WK.build(g, entwurf.einstellungen);
  vorschauStage.appendChild(el);
  WK.fertigstellen(el, entwurf.einstellungen, animiert ? 1300 : 0);
  if (animiert) setTimeout(() => el.classList.add('on'), 40);
  else { el.classList.add('on'); pruefeUeberlauf(el, g); }
}
function pruefeUeberlauf(el, g) {
  let zuBreit = false;
  if (TYPEN[g.typ].gruppe === 'vollbild') {
    const b = el.querySelector('.fs-body');
    zuBreit = b.scrollWidth > b.clientWidth + 2 || b.scrollHeight > b.clientHeight + 2;
  } else if (g.typ === 'opener') zuBreit = el.offsetWidth > 1920 - 2 * 150;
  else zuBreit = el.offsetLeft + el.offsetWidth > 1920 - 100;
  const w = $('#warn');
  w.textContent = 'Der Text ist zu lang und ragt aus dem sicheren Bildbereich. Bitte kürzen.';
  w.classList.toggle('zeigen', zuBreit);
}
function skaliere() {
  if (vorschauStage) vorschauStage.style.transform = `scale(${screen.clientWidth / 1920})`;
  const mon = $('#monitor');
  $('#monFrame').style.transform = `scale(${mon.clientWidth / 1920})`;
}
new ResizeObserver(skaliere).observe(screen);
new ResizeObserver(skaliere).observe($('#monitor'));
$('#btnPlay').addEventListener('click', () => renderVorschau(true));
$('#bgSeg').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  vorschauBg = b.dataset.bg;
  screen.classList.remove('bg-plakat', 'bg-schach', 'bg-schwarz'); screen.classList.add('bg-' + vorschauBg);
  $('#bgSeg').querySelectorAll('button').forEach((x) => x.classList.toggle('is-on', x === b));
});
$('#btnSafe').addEventListener('click', (e) => { screen.classList.toggle('show-safe'); e.currentTarget.classList.toggle('is-on'); });

// ---------- save / export / import ----------
async function speichern() {
  if (!istDirty()) { toast('Nichts zu speichern'); return true; }
  try {
    const stand = clone(entwurf);
    await api('PUT', '/api/daten', stand);
    server.daten = clone(stand);
    server.daten.einstellungen.spenden.betrag = entwurf.einstellungen.spenden.betrag;
    server.daten.einstellungen.spenden.zusatz = entwurf.einstellungen.spenden.zusatz;
    renderAlles();
    toast('Gespeichert');
    return true;
  } catch (e) { toast('Speichern fehlgeschlagen: ' + e.message, true); return false; }
}
function renderSpeicherStatus() {
  const d = istDirty();
  $('#saveStatus').innerHTML = d ? '<span class="dot warn"></span><span>Nicht gespeicherte Änderungen</span>' : '<span class="dot ok"></span><span>Gespeichert</span>';
}
addEventListener('beforeunload', (e) => { if (istDirty()) { e.preventDefault(); e.returnValue = ''; } });

$('#btnExport').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(server.daten, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `weihnachtskonzert-grafiken-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
let importDaten = null;
$('#fileImport').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try { importDaten = JSON.parse(await f.text()); $('#importConfirm').classList.add('zeigen'); }
  catch { toast('Die Datei ist kein gültiges JSON.', true); }
});
$('#importNo').addEventListener('click', () => { importDaten = null; $('#importConfirm').classList.remove('zeigen'); });
$('#importYes').addEventListener('click', async () => {
  $('#importConfirm').classList.remove('zeigen');
  try { await api('POST', '/api/import', importDaten); entwurf = null; toast('Importiert'); }
  catch (e) { toast('Import fehlgeschlagen: ' + e.message, true); }
  importDaten = null;
});

// ---------- on air ----------
async function einblenden() {
  if (!auswahl) return;
  if (istDirty() && !(await speichern())) return;
  try { await api('POST', '/api/live', { aktiv: auswahl }); } catch (e) { toast(e.message, true); }
}
const ausblenden = () => api('POST', '/api/live', { aktiv: null }).catch((e) => toast(e.message, true));
$('#btnTake').addEventListener('click', einblenden);
$('#btnOff').addEventListener('click', ausblenden);
$('#btnBug').addEventListener('click', () => api('POST', '/api/live', { bug: !server.live.bug }).catch((e) => toast(e.message, true)));
$('#btnPartner').addEventListener('click', () => api('GET', '/api/partnerlogo/toggle').catch((e) => toast(e.message, true)));
$('#btnAbruf').addEventListener('click', () => api('POST', '/api/spenden/abruf/toggle').catch((e) => toast(e.message, true)));
$('#btnCountdown').addEventListener('click', () => api('POST', '/api/live', { countdown: !server.live.countdown }).catch((e) => toast(e.message, true)));
$('#btnEcke').addEventListener('click', () => api('POST', '/api/live', { spendenEcke: !server.live.spendenEcke }).catch((e) => toast(e.message, true)));
$('#btnQr').addEventListener('click', () => {
  if (!server.live.spendenQr && !server.daten.einstellungen.spenden.link) { toast('Erst in den Einstellungen einen Spendenlink eintragen.', true); return; }
  api('POST', '/api/live', { spendenQr: !server.live.spendenQr }).catch((e) => toast(e.message, true));
});
$('#btnSkala').addEventListener('click', () => api('GET', '/api/spendenecke/skala/toggle').catch((e) => toast(e.message, true)));
$('#btnTransparent').addEventListener('click', () => api('GET', '/api/spendenecke/transparent/toggle').catch((e) => toast(e.message, true)));
$('#btnQrTransparent').addEventListener('click', () => api('GET', '/api/spendenqr/transparent/toggle').catch((e) => toast(e.message, true)));
$('#btnQrKleiner').addEventListener('click', () => api('GET', '/api/spendenqr/groesse/minus').catch((e) => toast(e.message, true)));
$('#btnQrGroesser').addEventListener('click', () => api('GET', '/api/spendenqr/groesse/plus').catch((e) => toast(e.message, true)));
$('#btnQrGroesse').addEventListener('click', () => api('GET', '/api/spendenqr/groesse/standard').catch((e) => toast(e.message, true)));

// on/off switches (state shown by the switch and a green light) and option chips
const ECK_NAMEN = { 'oben-links': 'oben links', 'oben-rechts': 'oben rechts', 'unten-rechts': 'unten rechts', 'unten-links': 'unten links' };
function schalter(sel, an, led) {
  const b = $(sel);
  b.classList.toggle('is-on', !!an);
  b.setAttribute('aria-checked', an ? 'true' : 'false');
  b.querySelector('span').textContent = an ? 'An' : 'Aus';
  if (led) $(led).classList.toggle('an', !!an);
}
function chip(sel, an) {
  $(sel).classList.toggle('is-on', !!an);
  $(sel).setAttribute('aria-pressed', an ? 'true' : 'false');
}

function renderLive() {
  const { live, daten } = server;
  const g = live.aktiv && grafik(live.aktiv, daten);
  $('#monitor').classList.toggle('onair', !!g);
  $('#monTag').textContent = g ? 'AUF SENDUNG' : 'PROGRAMM';
  schalter('#btnBug', live.bug, '#ledBug');
  schalter('#btnPartner', daten.einstellungen.partnerLogo !== false, '#ledPartner');
  schalter('#btnEcke', live.spendenEcke, '#ledEcke');
  schalter('#btnCountdown', live.countdown);
  renderCountdown();
  schalter('#btnQr', live.spendenQr, '#ledQr');
  const ek = WK.ecke(server.daten.einstellungen);
  chip('#btnSkala', ek.skala);
  chip('#btnTransparent', ek.transparent);
  chip('#btnQrTransparent', ek.qrTransparent);
  const qg = Number(ek.qrGroesse) || 100;
  $('#btnQrGroesse').textContent = `${qg} %`;
  $('#btnQrKleiner').disabled = qg <= 50;
  $('#btnQrGroesser').disabled = qg >= 250;
  $('#eckePos').textContent = ECK_NAMEN[ek.position] || '';
  $('#qrPos').textContent = ECK_NAMEN[ek.qrPosition] || '';
  const sel = auswahl && grafik(auswahl);
  $('#btnTake').disabled = !sel;
  $('#btnTake').textContent = sel && istDirty() ? 'Speichern & einblenden' : 'Einblenden';
  $('#bereitLine').innerHTML = sel ? `Vorgewählt: <b>${esc(sel.name || '(ohne Namen)')}</b>` : 'Keine Grafik vorgewählt';
  $('#btnOff').disabled = !g;
  countdown();
}
function countdown() {
  const { live, daten } = server;
  const g = live.aktiv && grafik(live.aktiv, daten);
  if (!g) { $('#onairLine').textContent = 'Nichts eingeblendet'; return; }
  const rest = g.standzeit > 0 ? Math.max(0, Math.ceil((live.seit + g.standzeit * 1000 - Date.now()) / 1000)) : null;
  $('#onairLine').innerHTML = `Auf Sendung: <b>${esc(g.name)}</b> <span class="cd">${rest == null ? '· bis „Ausblenden“' : `· noch ${rest} s`}</span>`;
}
setInterval(() => server && countdown(), 250);

// ---------- countdown to the start of the broadcast ----------
// The form is a local draft: only „Bestätigen“ sends it, then the output counts down to the new time.
let cdForm = null;          // { modus, minuten, uhrzeit, titel }
let uhrVersatz = 0;         // server clock minus this clock
const cdServer = () => server.daten.einstellungen.countdown || {};
const cdAusServer = () => { const c = cdServer(); return { modus: c.modus || 'minuten', minuten: String(c.minuten ?? 10).replace('.', ','), uhrzeit: c.uhrzeit || '18:00', titel: c.titel ?? '' }; };
const cdDirty = () => cdForm && JSON.stringify(cdForm) !== JSON.stringify(cdAusServer());
function renderCountdown() {
  if (server.live.serverZeit) uhrVersatz = server.live.serverZeit - Date.now();
  if (!cdForm || !cdDirty()) cdForm = cdAusServer();
  document.querySelectorAll('#cdModus button').forEach((b) => b.classList.toggle('is-on', b.dataset.m === cdForm.modus));
  $('#cdMinuten').hidden = cdForm.modus !== 'minuten';
  $('#cdUhrzeit').hidden = cdForm.modus !== 'uhrzeit';
  for (const [sel, k] of [['#cdMinuten', 'minuten'], ['#cdUhrzeit', 'uhrzeit'], ['#cdTitel', 'titel']]) {
    if (document.activeElement !== $(sel)) $(sel).value = cdForm[k];
  }
  $('#cdDirty').hidden = !cdDirty();
  cdInfo();
}
function cdInfo() {
  const z = cdServer().ziel;
  if (!z) { $('#cdInfo').textContent = 'Noch keine Zeit bestätigt'; return; }
  const rest = z - (Date.now() + uhrVersatz);
  const bis = new Date(z).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  $('#cdInfo').innerHTML = rest > 0 ? `Noch <b>${WK.countdownText(rest)}</b> · bis ${bis} Uhr` : `Abgelaufen (${bis} Uhr) · Tafel zeigt „Gleich geht’s los“`;
}
setInterval(() => server && cdInfo(), 250);
document.querySelectorAll('#cdModus button').forEach((b) => b.addEventListener('click', () => { cdForm.modus = b.dataset.m; renderCountdown(); }));
for (const [sel, k] of [['#cdMinuten', 'minuten'], ['#cdUhrzeit', 'uhrzeit'], ['#cdTitel', 'titel']]) {
  $(sel).addEventListener('input', (ev) => { cdForm[k] = ev.target.value; $('#cdDirty').hidden = !cdDirty(); });
  $(sel).addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); cdBestaetigen(); } });
}
async function cdBestaetigen() {
  try {
    await api('POST', '/api/countdown', cdForm);
    cdForm = null;
    toast('Countdown übernommen');
  } catch (e) { toast(e.message, true); }
}
$('#cdOk').addEventListener('click', cdBestaetigen);

// ---------- donations ----------
// Link, goal, automatic source, Stream Deck and footer live on the settings page (einstellungen.html).
// Here only the live total and the extra amount (e.g. the donation box on site).
const euroGenau = (n) => new Intl.NumberFormat('de-DE', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }).format(n) + ' €';
function renderSpenden() {
  const s = server.daten.einstellungen.spenden;
  const st = WK.stand(server.daten.einstellungen);
  $('#betragGross').textContent = euro(st.gesamt);
  $('#betragBar').style.width = st.prozent + '%';
  $('#betragSub').textContent = (st.ziel ? `${Math.floor(st.prozent)} % von ${euro(st.ziel)}` : 'Kein Ziel gesetzt') +
    (Number(s.zusatz) ? ` · davon ${euroGenau(Number(s.zusatz))} manuell` : '');
  renderAenderung();
  const z = $('#sZusatz');
  if (document.activeElement !== z && !zusatzGetippt) z.value = Number(s.zusatz) ? String(s.zusatz).replace('.', ',') : '';

  const ss = server.live.spendenStatus || {};
  const qs = s.quelle;
  $('#abrufZeile').hidden = qs.art === 'manuell';
  $('#abrufName').textContent = { paypal: 'PayPal-Abruf', betterplace: 'betterplace-Abruf' }[qs.art] || 'Automatischer Abruf';
  schalter('#btnAbruf', s.abrufAktiv);
  const el = $('#srcStatus');
  el.hidden = qs.art === 'manuell';
  if (!s.abrufAktiv) {
    el.className = 'src-status';
    el.textContent = 'Automatisch: aus – Stand bleibt, bis du den Abruf einschaltest';
  } else {
  el.className = 'src-status ' + (ss.ok ? 'ok' : 'err');
  el.textContent = (ss.ok ? 'Automatisch: verbunden' : 'Automatisch: Fehler – ' + ss.meldung) + (ss.zeit ? ` · ${new Date(ss.zeit).toLocaleTimeString('de-DE')}` : '');
  }
  $('#quelleHinweis').textContent = qs.art === 'manuell' ? '' : 'Automatische Quelle aktiv: „+ Hinzufügen“ und „− Abziehen“ landen unter „Manuell dazu“ und bleiben beim nächsten Abruf erhalten. „Stand setzen“ wird dagegen überschrieben.';
}
// Manual extra amount: saved on the server right away (not with „Speichern“), so the PayPal poll keeps it.
let zusatzGetippt = false;
$('#sZusatz').addEventListener('input', () => { zusatzGetippt = true; });
async function setzeZusatz(wert) {
  try {
    await api('POST', '/api/spendenstand', { zusatz: wert });
    zusatzGetippt = false; $('#sZusatz').blur();
    toast(Number(wert) === 0 ? 'Manueller Betrag auf 0 € gesetzt' : 'Manueller Betrag gesetzt');
  } catch (e) { toast(e.message, true); }
}
$('#btnZusatz').addEventListener('click', () => {
  const t = $('#sZusatz').value.trim();
  const n = t === '' ? 0 : (/^\s*[-−–]/.test(t) ? -1 : 1) * leseBetrag(t);
  if (!Number.isFinite(n)) { toast('Bitte einen Betrag in Euro eingeben, z. B. 250 oder 37,50.', true); return; }
  setzeZusatz(n);
});
$('#sZusatz').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#btnZusatz').click(); });
$('#btnZusatzNull').addEventListener('click', () => {
  const z = Number(server && server.daten.einstellungen.spenden.zusatz) || 0;
  if (!z) { toast('Manueller Betrag ist schon 0 €'); return; }
  if (!confirm(`Manuellen Betrag (${euroGenau(z)}) auf 0 € zurücksetzen?`)) return;
  setzeZusatz(0);
});

async function setzeBetrag(wert) {
  try { await api('POST', '/api/spendenstand', wert); $('#inBetrag').value = ''; toast('Spendenstand aktualisiert'); }
  catch (e) { toast(e.message, true); }
}
$('#btnBetrag').addEventListener('click', () => {
  const eingabe = $('#inBetrag').value.trim();
  if (!eingabe) { toast('Bitte einen Betrag in Euro eingeben.', true); return; }
  setzeBetrag({ betrag: eingabe }); // the server understands 12480, 12.480 and 12.480,50
});
$('#inBetrag').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#btnBetrag').click(); });
// Add or subtract any amount (also with cents, e.g. 37,50). Nothing changes until it is confirmed.
/** Reads 37,50 / 37.50 / 1.250 / 1.250,50 like the server does (lib/spenden.js toNumber). */
function leseBetrag(text) {
  let s = String(text).replace(/[^\d.,]/g, '');
  const komma = s.lastIndexOf(','), punkt = s.lastIndexOf('.');
  if (komma > punkt) s = s.replace(/\./g, '').replace(',', '.');
  else if (punkt > komma && komma !== -1) s = s.replace(/,/g, '');
  else if (komma === -1 && /^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Math.round(parseFloat(s) * 100) / 100;
  return Number.isFinite(n) ? n : NaN;
}
let offeneAenderung = null; // amount in euros, negative = subtract
function renderAenderung() {
  const box = $('#aenderung');
  box.hidden = offeneAenderung == null;
  if (box.hidden || !server) return;
  const s = server.daten.einstellungen.spenden;
  const alt = Math.round(((Number(s.betrag) || 0) + (Number(s.zusatz) || 0)) * 100) / 100;
  const neu = Math.round((alt + offeneAenderung) * 100) / 100;
  const zeichen = offeneAenderung < 0 ? '−' : '+';
  const auto = s.quelle && s.quelle.art !== 'manuell';
  $('#aenderungText').innerHTML = `<b>${zeichen} ${euroGenau(Math.abs(offeneAenderung))}</b> ${offeneAenderung < 0 ? 'abziehen' : 'hinzufügen'}?<br>` +
    `<span class="hint">${euroGenau(alt)} ${zeichen} ${euroGenau(Math.abs(offeneAenderung))} = <b>${euroGenau(neu)}</b>${auto ? ' (bleibt beim PayPal-Abruf erhalten)' : ''}</span>`;
  $('#aenderungJa').disabled = neu < 0;
  if (neu < 0) $('#aenderungText').innerHTML += '<br><span class="fehler">Der Spendenstand kann nicht unter 0 € fallen.</span>';
}
function vormerken(betrag) {
  if (!Number.isFinite(betrag) || betrag === 0) { toast('Bitte einen Betrag in Euro eingeben, z. B. 37,50.', true); return; }
  offeneAenderung = betrag;
  renderAenderung();
  $('#aenderungJa').focus();
}
const eingabeAenderung = () => leseBetrag($('#inAenderung').value);
$('#btnPlus').addEventListener('click', () => vormerken(eingabeAenderung()));
$('#btnMinus').addEventListener('click', () => vormerken(-eingabeAenderung()));
$('#inAenderung').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#btnPlus').click(); });
$('#quick').innerHTML = [10, 50, 100, 500].map((n) => `<button class="btn ghost sm" data-plus="${n}">+${n} €</button>`).join('') + '<button class="btn ghost sm" data-plus="-10">−10 €</button>';
$('#quick').addEventListener('click', (e) => { const b = e.target.closest('[data-plus]'); if (b) vormerken(Number(b.dataset.plus)); });
$('#aenderungNein').addEventListener('click', () => { offeneAenderung = null; renderAenderung(); });
$('#aenderungJa').addEventListener('click', async () => {
  const plus = offeneAenderung;
  if (plus == null) return;
  try {
    await api('POST', '/api/spendenstand', { plus });
    offeneAenderung = null; $('#inAenderung').value = ''; renderAenderung();
    toast(`${euroGenau(Math.abs(plus))} ${plus < 0 ? 'abgezogen' : 'hinzugefügt'}`);
  } catch (e) { toast(e.message, true); }
});

$('#obsUrl').textContent = location.origin + '/ausgabe.html';
// "Stand setzen · Zusatzbetrag" stays open or closed as the operator left it
$('#spendenMehr').open = localStorage.getItem('wk-spenden-mehr') === '1';
$('#spendenMehr').addEventListener('toggle', () => localStorage.setItem('wk-spenden-mehr', $('#spendenMehr').open ? '1' : '0'));

// ---------- Kürzel (Stream Deck short name) ----------
const kuerzelGueltig = (k) => /^[a-z0-9][a-z0-9-]{0,39}$/.test(k) && !/^\d+$/.test(k);
function pruefeKuerzel() {
  const h = $('#kuerzelHinweis'); if (!h) return;
  const g = auswahl && grafik(auswahl); if (!g) return;
  const k = g.kuerzel || '';
  const doppelt = k && entwurf.grafiken.some((x) => x.id !== g.id && x.kuerzel === k);
  h.textContent = !k ? 'Wird beim Speichern aus dem Namen gebildet.'
    : !kuerzelGueltig(k) ? 'Nur a–z, 0–9 und Bindestrich, nicht nur Ziffern. Wird beim Speichern angepasst.'
    : doppelt ? 'Schon vergeben – beim Speichern wird eine Zahl angehängt.'
    : `Stream-Deck-Pfad: /api/zeigen/${k}?toggle`;
  h.style.color = k && (!kuerzelGueltig(k) || doppelt) ? 'var(--warn)' : '';
}
document.addEventListener('click', async (e) => {
  const c = e.target.closest('[data-copy]'); if (!c) return;
  const text = 'roh' in c.dataset || !c.textContent.startsWith('/') ? c.textContent : location.origin + c.textContent;
  try { await navigator.clipboard.writeText(text); toast('Kopiert'); }
  catch { const r = document.createRange(); r.selectNodeContents(c); getSelection().removeAllRanges(); getSelection().addRange(r); }
});

// keyboard
addEventListener('keydown', (e) => {
  const inFeld = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName);
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); speichern(); }
  else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); einblenden(); }
  else if (e.key === 'Escape' && !inFeld) ausblenden();
});

// ---------- overview & running order ----------
// All graphics as tiles with a small static preview. The order of the tiles is the running order
// (the same order as the list and the Stream Deck numbers); it changes only with "Speichern".
const MODI = ['editor', 'uebersicht', 'live'];
let modus = MODI.includes(localStorage.getItem('wk-modus')) ? localStorage.getItem('wk-modus') : 'editor';
let uebersichtSig = null;
function setzeModus(m) {
  modus = m;
  localStorage.setItem('wk-modus', m);
  document.body.classList.toggle('modus-uebersicht', m === 'uebersicht');
  document.body.classList.toggle('modus-live', m === 'live');
  $('#uebersicht').hidden = m !== 'uebersicht';
  $('#board').hidden = m !== 'live';
  $('#modusSeg').querySelectorAll('button').forEach((b) => b.classList.toggle('is-on', b.dataset.modus === m));
  uebersichtSig = null; boardSig = null;
  if (m === 'editor') { formFuer = null; renderAlles(); } else if (m === 'uebersicht') renderUebersicht(); else renderBoard();
}
$('#modusSeg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setzeModus(b.dataset.modus); });

function naechsteNach(id) {
  const i = entwurf.grafiken.findIndex((g) => g.id === id);
  return entwurf.grafiken[i + 1] || null;
}

function renderUebersicht() {
  if (modus !== 'uebersicht' || !server || !entwurf) return;
  const live = server.live;
  const naechste = auswahl && naechsteNach(auswahl);
  $('#ueNaechste').disabled = !naechste;
  $('#ueNaechste').title = naechste ? `Blendet „${naechste.name}“ ein` : 'Die ausgewählte Grafik ist die letzte im Ablauf.';
  $('#ueSpeichern').disabled = !istDirty();
  // rebuild the tiles only when something they show has changed
  const sig = JSON.stringify([entwurf.grafiken, entwurf.einstellungen, live.aktiv, auswahl, server.daten.grafiken.map((g) => g.id), suche]);
  if (sig === uebersichtSig) return;
  uebersichtSig = sig;

  const box = $('#kacheln');
  box.innerHTML = '';
  entwurf.grafiken.forEach((g, i) => {
    const t = TYPEN[g.typ];
    if (!t || !trifft(g, i + 1)) return;
    const k = document.createElement('div');
    k.className = 'kachel' + (g.id === auswahl ? ' sel' : '') + (live.aktiv === g.id ? ' live' : '') + (naechste && naechste.id === g.id ? ' next' : '');
    k.dataset.id = g.id;
    k.draggable = true;
    k.tabIndex = 0;
    k.innerHTML = `
      <div class="k-screen ${t.gruppe === 'vollbild' ? '' : 'bg-plakat'}"></div>
      <div class="k-nr">${i + 1}</div>
      <div class="k-badges">${live.aktiv === g.id ? '<span class="pill live">Live</span>' : ''}${naechste && naechste.id === g.id ? '<span class="pill next">Als Nächstes</span>' : ''}${grafikDirty(g.id) ? '<span class="pill dirty" title="Nicht gespeichert">●</span>' : ''}</div>
      <div class="k-info">
        <span class="k-name">${esc(g.name || '(ohne Namen)')}</span>
        <small>${esc(t.label)} · ${g.standzeit > 0 ? g.standzeit + ' s' : 'bis Ausblenden'}${g.kuerzel ? ' · ' + esc(g.kuerzel) : ''}</small>
      </div>
      <div class="k-tools">
        <button class="btn ghost sm" data-k="links" title="Im Ablauf nach vorne"${i === 0 ? ' disabled' : ''}>◀</button>
        <button class="btn ghost sm" data-k="rechts" title="Im Ablauf nach hinten"${i === entwurf.grafiken.length - 1 ? ' disabled' : ''}>▶</button>
        <button class="btn ghost sm" data-k="bearbeiten">Bearbeiten</button>
        <button class="btn sm ${live.aktiv === g.id ? '' : 'k-take'}" data-k="live">${live.aktiv === g.id ? 'Ausblenden' : 'Einblenden'}</button>
      </div>`;
    box.appendChild(k);
    // static mini preview: the real graphic at 1920×1080, scaled down
    const stage = document.createElement('div');
    stage.className = 'wk-stage static';
    const el = WK.build(g, entwurf.einstellungen);
    stage.appendChild(el);
    k.querySelector('.k-screen').appendChild(stage);
    WK.fertigstellen(el, entwurf.einstellungen, 0);
    el.classList.add('on');
    if (t.gruppe === 'bauchbinde') {
      // area of the lower third in 1920×1080 coordinates (bounding box also covers CSS transforms)
      const r = el.getBoundingClientRect(), sr = stage.getBoundingClientRect(), f = sr.width / 1920;
      if (f > 0) stage.dataset.ausschnitt = JSON.stringify([(r.left - sr.left) / f, (r.top - sr.top) / f, r.width / f, r.height / f]);
    }
  });
  if (!entwurf.grafiken.length) box.innerHTML = '<div class="empty">Noch keine Grafiken. Im Editor mit „+ Neu“ anlegen.</div>';
  else if (!box.children.length) box.innerHTML = `<div class="empty">Keine Grafik passt zu „${esc(suche)}“. <button class="btn ghost sm" data-suche-leeren>Suche leeren</button></div>`;
  skaliereKacheln();
}
// Fullscreen boards are shown whole; lower thirds are zoomed in on their own area so the text stays legible.
function skaliereKacheln() {
  const s = $('#kacheln .k-screen');
  if (!s) return;
  const basis = s.clientWidth / 1920;
  document.querySelectorAll('#kacheln .wk-stage').forEach((stage) => {
    let zoom = 1, x = 0, y = 0;
    if (stage.dataset.ausschnitt) {
      const [l, t, w, h] = JSON.parse(stage.dataset.ausschnitt);
      const rand = 60;
      zoom = Math.max(1, Math.min(2.4, 1920 / (w + 2 * rand), 1080 / (h + 2 * rand)));
      // centre the graphic, but never show anything beyond the frame
      x = Math.min(0, Math.max(1920 - 1920 * zoom, 960 - (l + w / 2) * zoom));
      y = Math.min(0, Math.max(1080 - 1080 * zoom, 540 - (t + h / 2) * zoom));
    }
    stage.style.transform = `translate(${x * basis}px, ${y * basis}px) scale(${basis * zoom})`;
  });
}
new ResizeObserver(skaliereKacheln).observe($('#kacheln'));

function verschiebe(id, nachIndex) {
  const liste = entwurf.grafiken;
  const von = liste.findIndex((g) => g.id === id);
  if (von < 0 || nachIndex < 0 || nachIndex >= liste.length || von === nachIndex) return;
  const [g] = liste.splice(von, 1);
  liste.splice(nachIndex, 0, g);
  renderAlles();
}

$('#kacheln').addEventListener('click', (e) => {
  if (e.target.closest('[data-suche-leeren]')) return setzeSuche('');
  const k = e.target.closest('.kachel'); if (!k) return;
  const id = k.dataset.id;
  const aktion = e.target.closest('[data-k]')?.dataset.k;
  const i = entwurf.grafiken.findIndex((g) => g.id === id);
  if (aktion === 'links') return verschiebe(id, i - 1);
  if (aktion === 'rechts') return verschiebe(id, i + 1);
  auswahl = id; formFuer = null;
  if (aktion === 'bearbeiten') return setzeModus('editor');
  if (aktion === 'live') return server.live.aktiv === id ? ausblenden() : einblenden();
  renderAlles();
});
$('#kacheln').addEventListener('dblclick', (e) => {
  const k = e.target.closest('.kachel');
  if (k && !e.target.closest('button')) { auswahl = k.dataset.id; setzeModus('editor'); }
});
$('#kacheln').addEventListener('keydown', (e) => {
  const k = e.target.closest('.kachel');
  if (k && e.target === k && e.key === 'Enter') { auswahl = k.dataset.id; renderAlles(); }
});

// drag & drop to reorder
let ziehId = null;
$('#kacheln').addEventListener('dragstart', (e) => {
  const k = e.target.closest('.kachel'); if (!k) return;
  ziehId = k.dataset.id;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', ziehId);
  setTimeout(() => k.classList.add('zieht'), 0);
});
$('#kacheln').addEventListener('dragover', (e) => {
  const k = e.target.closest('.kachel'); if (!k || !ziehId) return;
  e.preventDefault();
  document.querySelectorAll('.kachel.drop').forEach((x) => x !== k && x.classList.remove('drop'));
  if (k.dataset.id !== ziehId) k.classList.add('drop');
});
$('#kacheln').addEventListener('drop', (e) => {
  const k = e.target.closest('.kachel'); if (!k || !ziehId) return;
  e.preventDefault();
  verschiebe(ziehId, entwurf.grafiken.findIndex((g) => g.id === k.dataset.id));
});
$('#kacheln').addEventListener('dragend', () => {
  ziehId = null;
  document.querySelectorAll('.kachel.zieht, .kachel.drop').forEach((x) => x.classList.remove('zieht', 'drop'));
});

$('#ueSpeichern').addEventListener('click', speichern);
$('#ueNaechste').addEventListener('click', () => {
  const n = auswahl && naechsteNach(auswahl);
  if (!n) return;
  auswahl = n.id; formFuer = null;
  einblenden();
  renderAlles();
});

// ---------- live view: graphics in columns ----------
// Columns are named and filled by the operator (drag a card by its handle ⋮⋮, or Alt + arrow keys).
// The arrangement is saved right away and is independent of the running order, so list numbers
// and Stream Deck keys never change. Cards show the saved graphic, i.e. what goes on air.
// A click only selects a card (no accidental take); it goes on air with „Einblenden“, Strg+Enter or a double click.
let boardSig = null;
let boardZieht = null;        // id of the card being dragged
let boardNachZiehen = false;  // a server update arrived while dragging: render afterwards
let spaltenMenue = null;      // id of the column whose menu is open
let spalteUmbenennen = null;  // id of the column whose title is being edited
let spalteLoeschen = null;    // id of the column asking "really delete?"
let baut = false;             // true while the columns are being rebuilt (removing a focused field fires focusout)

const laSpalten = () => (server.daten.einstellungen.liveAnsicht && server.daten.einstellungen.liveAnsicht.spalten) || [];
const gespeichert = (id) => server.daten.grafiken.find((g) => g.id === id);

$('#boardHinweis').textContent = 'Klick wählt vor, „Einblenden“ oder Doppelklick bringt sie auf Sendung. Zum Umsortieren am Griff ⋮⋮ ziehen.';

async function speichereSpalten(spalten) {
  const vorher = server.daten.einstellungen.liveAnsicht;
  // show the new arrangement at once; the server answers with the checked one
  server.daten.einstellungen.liveAnsicht = { spalten };
  if (entwurf) entwurf.einstellungen.liveAnsicht = clone({ spalten });
  boardSig = null; renderBoard();
  try {
    const r = await api('PUT', '/api/liveansicht', { spalten });
    server.daten.einstellungen.liveAnsicht = r.liveAnsicht;
    if (entwurf) entwurf.einstellungen.liveAnsicht = clone(r.liveAnsicht);
  } catch (e) {
    server.daten.einstellungen.liveAnsicht = vorher;
    if (entwurf) entwurf.einstellungen.liveAnsicht = clone(vorher);
    toast('Anordnung nicht gespeichert: ' + e.message, true);
  }
  boardSig = null; renderBoard();
}

function renderBoard() {
  if (modus !== 'live' || !server) return;
  if (boardZieht) { boardNachZiehen = true; return; }
  const sig = JSON.stringify([server.daten.grafiken, server.daten.einstellungen, spaltenMenue, spalteUmbenennen, spalteLoeschen]);
  if (sig !== boardSig) { boardSig = sig; baueBoard(); }
  markiereBoard();
}

function baueBoard() {
  const box = $('#spalten');
  const fokus = document.activeElement && document.activeElement.closest('.karte')?.dataset.id;
  // a title being typed survives a rebuild (e.g. when the server confirms the new column)
  const altEin = box.querySelector('.spalte-titel-in');
  const getippt = altEin && altEin.closest('.spalte').dataset.spalte === spalteUmbenennen
    ? { wert: altEin.value, von: altEin.selectionStart, bis: altEin.selectionEnd } : null;
  baut = true;
  box.innerHTML = '';
  baut = false;
  const spalten = laSpalten();
  spalten.forEach((s, si) => {
    const el = document.createElement('div');
    el.className = 'spalte';
    el.dataset.spalte = s.id;
    const ziel = spalten[si > 0 ? si - 1 : 1];
    el.innerHTML = `
      <div class="spalte-kopf">
        ${spalteUmbenennen === s.id
          ? `<input type="text" class="spalte-titel-in" value="${esc(s.titel)}" maxlength="40" aria-label="Name der Spalte">`
          : `<h3 title="Doppelklick zum Umbenennen">${esc(s.titel)}</h3>`}
        <span class="spalte-zahl">${s.ids.filter(gespeichert).length}</span>
        <button class="btn ghost sm" data-s="menue" title="Spalte umbenennen, verschieben, löschen" aria-expanded="${spaltenMenue === s.id}">⋯</button>
      </div>
      ${spaltenMenue === s.id ? `<div class="spalte-menue">
        ${spalteLoeschen === s.id
          ? `<span>Spalte löschen?${s.ids.length && ziel ? ` Die Karten kommen nach „${esc(ziel.titel)}“.` : ''}</span>
             <button class="btn danger sm" data-s="loeschen-ja">Ja, löschen</button><button class="btn ghost sm" data-s="loeschen-nein">Nein</button>`
          : `<button class="btn ghost sm" data-s="umbenennen">Umbenennen</button>
             <button class="btn ghost sm" data-s="links" title="Spalte nach links"${si === 0 ? ' disabled' : ''}>◀</button>
             <button class="btn ghost sm" data-s="rechts" title="Spalte nach rechts"${si === spalten.length - 1 ? ' disabled' : ''}>▶</button>
             <button class="btn danger sm" data-s="loeschen"${spalten.length < 2 ? ' disabled title="Die letzte Spalte bleibt"' : ''}>Löschen</button>`}
      </div>` : ''}
      <div class="spalte-inhalt"></div>`;
    const inhalt = el.querySelector('.spalte-inhalt');
    for (const id of s.ids) {
      const g = gespeichert(id);
      if (g && TYPEN[g.typ]) inhalt.appendChild(baueKarte(g));
    }
    if (!inhalt.children.length) inhalt.innerHTML = '<p class="spalte-leer">Karten hierher ziehen</p>';
    box.appendChild(el);
  });
  // mini previews need the cards in the document to measure the lower thirds
  box.querySelectorAll('.karte').forEach(miniVorschau);
  const ein = box.querySelector('.spalte-titel-in');
  if (ein && getippt) { ein.value = getippt.wert; ein.focus(); ein.setSelectionRange(getippt.von, getippt.bis); }
  else if (ein) { ein.focus(); ein.select(); }
  else if (fokus) box.querySelector(`.karte[data-id="${CSS.escape(fokus)}"]`)?.focus();
}

function baueKarte(g) {
  const t = TYPEN[g.typ];
  const k = document.createElement('div');
  k.className = 'karte';
  k.dataset.id = g.id;
  k.tabIndex = 0;
  k.setAttribute('role', 'button');
  k.title = `${g.name || '(ohne Namen)'}${g.kuerzel ? ' · Kürzel ' + g.kuerzel : ''}\nAlt + Pfeiltasten verschieben die Karte`;
  const info = `${t.label} · ${g.standzeit > 0 ? g.standzeit + ' s' : 'bis Ausblenden'}`;
  k.innerHTML = `
    <span class="griff" draggable="true" title="Ziehen zum Verschieben" aria-hidden="true">⋮⋮</span>
    <div class="mini${t.gruppe === 'vollbild' ? '' : ' bg-plakat'}"></div>
    <div class="karte-text"><b>${esc(g.name || '(ohne Namen)')}</b><small data-info="${esc(info)}">${esc(info)}</small></div>`;
  return k;
}

// The real graphic at 1920×1080, scaled down; lower thirds zoomed in on their own area (as in the overview).
function miniVorschau(k) {
  const g = gespeichert(k.dataset.id);
  const mini = k.querySelector('.mini');
  const stage = document.createElement('div');
  stage.className = 'wk-stage static';
  const el = WK.build(g, server.daten.einstellungen);
  stage.appendChild(el);
  mini.appendChild(stage);
  WK.fertigstellen(el, server.daten.einstellungen, 0);
  el.classList.add('on');
  let zoom = 1, x = 0, y = 0;
  if (TYPEN[g.typ].gruppe === 'bauchbinde') {
    const r = el.getBoundingClientRect(), sr = stage.getBoundingClientRect(), f = sr.width / 1920;
    if (f > 0) {
      const l = (r.left - sr.left) / f, t = (r.top - sr.top) / f, w = r.width / f, h = r.height / f, rand = 60;
      zoom = Math.max(1, Math.min(2.4, 1920 / (w + 2 * rand), 1080 / (h + 2 * rand)));
      x = Math.min(0, Math.max(1920 - 1920 * zoom, 960 - (l + w / 2) * zoom));
      y = Math.min(0, Math.max(1080 - 1080 * zoom, 540 - (t + h / 2) * zoom));
    }
  }
  const basis = mini.clientWidth / 1920;
  stage.style.transform = `translate(${x * basis}px, ${y * basis}px) scale(${basis * zoom})`;
}

// live marking only touches classes and the status line, so it can run several times a second
function markiereBoard() {
  if (modus !== 'live' || !server) return;
  const live = server.live;
  const g = live.aktiv && gespeichert(live.aktiv);
  const rest = g && g.standzeit > 0 ? Math.max(0, Math.ceil((live.seit + g.standzeit * 1000 - Date.now()) / 1000)) : null;
  document.querySelectorAll('#spalten .karte').forEach((k) => {
    const an = !!g && k.dataset.id === g.id;
    k.classList.toggle('live', an);
    k.classList.toggle('sel', k.dataset.id === auswahl);
    k.setAttribute('aria-pressed', an ? 'true' : 'false');
    const sm = k.querySelector('small');
    const text = an ? `● LIVE · ${rest == null ? 'bis Ausblenden' : 'noch ' + rest + ' s'}` : sm.dataset.info;
    if (sm.textContent !== text) sm.textContent = text;
  });
}
setInterval(markiereBoard, 250);

function zeigeOderVerstecke(id) {
  if (server.live.aktiv === id) return ausblenden();
  auswahl = id; formFuer = null;
  einblenden();
}

$('#spalten').addEventListener('click', (e) => {
  const sp = e.target.closest('.spalte');
  const aktion = e.target.closest('[data-s]')?.dataset.s;
  if (aktion && sp) return spaltenAktion(sp.dataset.spalte, aktion);
  const k = e.target.closest('.karte');
  if (!k || e.target.closest('.griff')) return;
  if (auswahl !== k.dataset.id) { auswahl = k.dataset.id; formFuer = null; renderAlles(); }
});
$('#spalten').addEventListener('dblclick', (e) => {
  const h = e.target.closest('.spalte-kopf h3');
  if (h) { spalteUmbenennen = h.closest('.spalte').dataset.spalte; spaltenMenue = null; renderBoard(); return; }
  const k = e.target.closest('.karte');
  if (k && !e.target.closest('.griff')) zeigeOderVerstecke(k.dataset.id);
});
$('#spalten').addEventListener('keydown', (e) => {
  const ein = e.target.closest('.spalte-titel-in');
  if (ein) {
    if (e.key === 'Enter') { e.preventDefault(); ein.blur(); }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); spalteUmbenennen = null; renderBoard(); }
    return;
  }
  const k = e.target.closest('.karte');
  if (!k || e.target !== k) return;
  if (e.altKey && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) { e.preventDefault(); return karteMitTaste(k.dataset.id, e.key); }
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); k.click(); }
});
// the title is saved when the field loses focus (Enter, Tab or a click elsewhere)
$('#spalten').addEventListener('focusout', (e) => {
  const ein = e.target.closest('.spalte-titel-in');
  if (!ein || spalteUmbenennen == null || baut) return;
  const id = spalteUmbenennen;
  spalteUmbenennen = null;
  const titel = ein.value.trim().slice(0, 40);
  const spalten = clone(laSpalten());
  const s = spalten.find((x) => x.id === id);
  if (!s || !titel || titel === s.titel) { renderBoard(); return; }
  s.titel = titel;
  speichereSpalten(spalten);
});

function spaltenAktion(id, aktion) {
  const spalten = clone(laSpalten());
  const i = spalten.findIndex((s) => s.id === id);
  if (i < 0) return;
  if (aktion === 'menue') { spaltenMenue = spaltenMenue === id ? null : id; spalteLoeschen = null; return renderBoard(); }
  if (aktion === 'umbenennen') { spalteUmbenennen = id; spaltenMenue = null; return renderBoard(); }
  if (aktion === 'loeschen') { spalteLoeschen = id; return renderBoard(); }
  if (aktion === 'loeschen-nein') { spalteLoeschen = null; return renderBoard(); }
  if (aktion === 'links' || aktion === 'rechts') {
    const j = aktion === 'links' ? i - 1 : i + 1;
    if (j < 0 || j >= spalten.length) return;
    [spalten[i], spalten[j]] = [spalten[j], spalten[i]];
    return speichereSpalten(spalten);
  }
  if (aktion === 'loeschen-ja') {
    if (spalten.length < 2) return;
    const ziel = spalten[i > 0 ? i - 1 : 1];
    ziel.ids.push(...spalten[i].ids); // cards are never lost
    spalten.splice(i, 1);
    spaltenMenue = null; spalteLoeschen = null;
    return speichereSpalten(spalten);
  }
}
$('#boardNeueSpalte').addEventListener('click', () => {
  const spalten = clone(laSpalten());
  if (spalten.length >= 20) { toast('Höchstens 20 Spalten.', true); return; }
  const id = 's' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36);
  spalten.push({ id, titel: 'Neue Spalte', ids: [] });
  spalteUmbenennen = id;
  speichereSpalten(spalten);
});

/** Moves a card to position `index` of column `nach` (index counted without the card itself). */
function verschiebeKarte(id, nach, index) {
  const spalten = clone(laSpalten());
  const von = spalten.find((s) => s.ids.includes(id));
  const ziel = spalten.find((s) => s.id === nach);
  if (!von || !ziel) return;
  const alt = von.ids.indexOf(id);
  von.ids.splice(alt, 1);
  const pos = Math.max(0, Math.min(index, ziel.ids.length));
  if (von === ziel && pos === alt) return; // dropped where it was
  ziel.ids.splice(pos, 0, id);
  speichereSpalten(spalten);
}
function karteMitTaste(id, taste) {
  const spalten = laSpalten();
  const si = spalten.findIndex((s) => s.ids.includes(id));
  if (si < 0) return;
  // positions count only cards that are shown, so one key press always moves by one visible place
  const sichtbar = (s) => s.ids.filter(gespeichert);
  const pos = sichtbar(spalten[si]).indexOf(id);
  if (taste === 'ArrowUp' || taste === 'ArrowDown') {
    const neu = pos + (taste === 'ArrowUp' ? -1 : 1);
    const liste = sichtbar(spalten[si]);
    if (neu < 0 || neu >= liste.length) return;
    const nachbar = liste[neu];
    const ohne = spalten[si].ids.filter((x) => x !== id);
    const j = ohne.indexOf(nachbar) + (taste === 'ArrowDown' ? 1 : 0);
    verschiebeKarte(id, spalten[si].id, j);
  } else {
    const sj = si + (taste === 'ArrowLeft' ? -1 : 1);
    if (sj < 0 || sj >= spalten.length) return;
    const liste = sichtbar(spalten[sj]);
    const nachbar = liste[Math.min(pos, liste.length)];
    verschiebeKarte(id, spalten[sj].id, nachbar ? spalten[sj].ids.indexOf(nachbar) : spalten[sj].ids.length);
  }
}

// drag & drop: only the handle starts a drag, so a click on the card can never move it by accident
let einfuegen = null; // { spalte, index, vor } while hovering
function linie() {
  let l = $('#spalten .einfuege-linie');
  if (!l) { l = document.createElement('div'); l.className = 'einfuege-linie'; }
  return l;
}
function entferneZiehSpuren() {
  document.querySelectorAll('#spalten .einfuege-linie').forEach((x) => x.remove());
  document.querySelectorAll('#spalten .zieht, #spalten .drop').forEach((x) => x.classList.remove('zieht', 'drop'));
}
$('#spalten').addEventListener('dragstart', (e) => {
  const griff = e.target.closest && e.target.closest('.griff');
  if (!griff) { e.preventDefault(); return; }
  const k = griff.closest('.karte');
  boardZieht = k.dataset.id;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', boardZieht);
  e.dataTransfer.setDragImage(k, 24, 24);
  setTimeout(() => k.classList.add('zieht'), 0);
});
$('#spalten').addEventListener('dragover', (e) => {
  const sp = e.target.closest('.spalte');
  if (!sp || !boardZieht) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  const inhalt = sp.querySelector('.spalte-inhalt');
  const karten = [...inhalt.querySelectorAll('.karte')].filter((k) => k.dataset.id !== boardZieht);
  const vor = karten.find((k) => { const r = k.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; }) || null;
  // index in the stored list (it may hold ids of graphics that are not shown)
  const ids = laSpalten().find((s) => s.id === sp.dataset.spalte).ids.filter((x) => x !== boardZieht);
  einfuegen = { spalte: sp.dataset.spalte, index: vor ? ids.indexOf(vor.dataset.id) : ids.length };
  const l = linie();
  if (vor) { if (l.nextSibling !== vor || l.parentNode !== inhalt) inhalt.insertBefore(l, vor); }
  else if (l.parentNode !== inhalt || l.nextSibling) inhalt.appendChild(l);
  document.querySelectorAll('#spalten .spalte.drop').forEach((x) => x !== sp && x.classList.remove('drop'));
  sp.classList.add('drop');
});
$('#spalten').addEventListener('drop', (e) => {
  if (!boardZieht || !einfuegen) return;
  e.preventDefault();
  const { spalte, index } = einfuegen;
  const id = boardZieht;
  boardZieht = null; einfuegen = null;
  entferneZiehSpuren();
  verschiebeKarte(id, spalte, index);
});
$('#spalten').addEventListener('dragend', () => {
  boardZieht = null; einfuegen = null;
  entferneZiehSpuren();
  if (boardNachZiehen) { boardNachZiehen = false; boardSig = null; }
  renderBoard();
});
new ResizeObserver(() => { if (modus === 'live') { boardSig = null; renderBoard(); } }).observe($('#spalten'));

// ---------- connection ----------
function renderAlles() {
  if (!server || !entwurf) return;
  if (auswahl && !grafik(auswahl)) auswahl = null;
  if (!auswahl && entwurf.grafiken.length) auswahl = entwurf.grafiken[0].id;
  renderListe(); renderFormular(); renderVorschau(); renderLive(); renderSpenden(); renderSpeicherStatus(); pruefeKuerzel();
  renderUebersicht();
  renderBoard();
}

function verbinden() {
  WKVerbindung.verbinde((neu) => {
    $('#connStatus').innerHTML = '<span class="dot ok"></span><span>Verbunden</span>';
    const warDirty = istDirty();
    server = neu;
    if (!entwurf || !warDirty) entwurf = clone(neu.daten);
    else {
      // unsaved edits here: keep our graphics, take all settings (incl. total and manual amount) from the server
      entwurf.einstellungen = clone(neu.daten.einstellungen);
    }
    renderAlles();
  }, () => { $('#connStatus').innerHTML = '<span class="dot err"></span><span>Server nicht erreichbar – läuft start.bat?</span>'; });
}
setzeModus(modus);
document.fonts.ready.then(verbinden);
