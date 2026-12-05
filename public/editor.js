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
const ohneBetrag = (d) => { const c = clone(d); delete c.einstellungen.spenden.betrag; return JSON.stringify(c); };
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
function renderFormular() {
  const g = auswahl && grafik(auswahl);
  const card = $('#formCard');
  if (!g) { card.innerHTML = '<div class="empty">Links eine Grafik wählen oder mit „+ Neu“ anlegen.</div>'; formFuer = null; return; }
  const sig = JSON.stringify(g);
  if (formFuer === sig + auswahl) return;
  formFuer = sig + auswahl;
  const t = TYPEN[g.typ];
  const felder = t.felder.map(([k, label, art]) => {
    const v = g.felder[k];
    if (art === 'bool') return `<label class="check"><input type="checkbox" data-feld="${k}" id="f_${k}" ${v ? 'checked' : ''}>${esc(label)}</label>`;
    if (art === 'bg') return `<label class="f">${esc(label)}<select data-feld="${k}" id="f_${k}"><option value="nacht"${v !== 'plakat' ? ' selected' : ''}>Nachtblau</option><option value="plakat"${v === 'plakat' ? ' selected' : ''}>Plakat (unscharf)</option></select></label>`;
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
  if (el.dataset.feld) g.felder[el.dataset.feld] = el.type === 'checkbox' ? el.checked : el.value;
  else if (el.dataset.meta === 'name') g.name = el.value;
  else if (el.dataset.meta === 'standzeit') g.standzeit = Math.max(0, Number(el.value) || 0);
  else if (el.dataset.meta === 'kuerzel') { g.kuerzel = el.value.trim().toLowerCase(); pruefeKuerzel(); renderCompanion(); }
  else return;
  formFuer = JSON.stringify(g) + auswahl;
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

function renderLive() {
  const { live, daten } = server;
  const g = live.aktiv && grafik(live.aktiv, daten);
  $('#monitor').classList.toggle('onair', !!g);
  $('#monTag').textContent = g ? 'AUF SENDUNG' : 'PROGRAMM';
  $('#btnBug').classList.toggle('is-on', !!live.bug);
  $('#btnBug').textContent = live.bug ? 'Logo-Ecke an' : 'Logo-Ecke aus';
  const sel = auswahl && grafik(auswahl);
  $('#btnTake').disabled = !sel;
  $('#btnTake').textContent = sel && istDirty() ? 'Speichern & einblenden' : 'Einblenden';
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

// ---------- donations ----------
const sp = () => entwurf.einstellungen.spenden;
function renderSpenden() {
  const s = server.daten.einstellungen.spenden;
  const st = WK.stand(server.daten.einstellungen);
  $('#betragGross').textContent = euro(st.gesamt);
  $('#betragBar').style.width = st.prozent + '%';
  $('#betragSub').textContent = (st.ziel ? `${Math.floor(st.prozent)} % von ${euro(st.ziel)}` : 'Kein Ziel gesetzt') +
    (Number(s.zusatz) ? ` · davon ${euro(s.zusatz)} Zusatz` : '');

  // settings fields (do not overwrite a field the user is typing in)
  const e = sp(), q = e.quelle;
  const setze = (id, v) => { const el = $(id); if (document.activeElement !== el) el.value = v ?? ''; };
  setze('#eFuss', entwurf.einstellungen.fusszeile);
  setze('#sLink', e.link); setze('#sLinkAnzeige', e.linkAnzeige); setze('#sZiel', e.ziel); setze('#sZusatz', e.zusatz);
  setze('#qPaypalUrl', q.paypalUrl); if (document.activeElement !== $('#qZielUebernehmen')) $('#qZielUebernehmen').checked = !!q.zielUebernehmen;
  $('#qPaypal').hidden = q.art !== 'paypal';
  $('#qIntervall').min = q.art === 'paypal' ? 60 : 10;
  setze('#qArt', q.art); setze('#qBpTyp', q.betterplaceTyp); setze('#qBpId', q.betterplaceId); setze('#qUrl', q.url); setze('#qPfad', q.pfad); setze('#qFaktor', q.faktor); setze('#qIntervall', q.intervall);
  $('#qBetterplace').hidden = q.art !== 'betterplace';
  $('#qJson').hidden = q.art !== 'json';
  $('#qIntervallWrap').hidden = q.art === 'manuell';
  $('#btnJetzt').hidden = q.art === 'manuell';
  $('#btnTest').hidden = q.art === 'manuell';

  const ss = server.live.spendenStatus || {};
  const qs = server.daten.einstellungen.spenden.quelle;
  const el = $('#srcStatus');
  el.className = 'src-status ' + (qs.art === 'manuell' ? '' : ss.ok ? 'ok' : 'err');
  el.textContent = qs.art === 'manuell' ? 'Manuell – Betrag oben eintippen.' :
    (ss.ok ? 'Verbunden' : 'Fehler: ' + ss.meldung) + (ss.ok && ss.anzahl != null ? ` · ${ss.anzahl} ${ss.anzahl === 1 ? 'Spende' : 'Spenden'}` : '') +
    (ss.zeit ? ` · ${new Date(ss.zeit).toLocaleTimeString('de-DE')}` : '');
  $('#quelleHinweis').textContent = qs.art === 'manuell' ? '' : 'Automatische Quelle aktiv: Ein eingetippter Betrag wird beim nächsten Abruf überschrieben. Bar-Spenden als Zusatzbetrag eintragen.';
}
const spendenFeld = (id, fn) => $(id).addEventListener('input', (ev) => { fn(ev.target.value); renderVorschau(); renderSpeicherStatus(); renderListe(); renderSpenden(); renderLive(); renderUebersicht(); });
spendenFeld('#eFuss', (v) => { entwurf.einstellungen.fusszeile = v; });
spendenFeld('#sLink', (v) => { sp().link = v.trim(); });
spendenFeld('#sLinkAnzeige', (v) => { sp().linkAnzeige = v; });
spendenFeld('#sZiel', (v) => { sp().ziel = Math.max(0, Number(v) || 0); });
spendenFeld('#sZusatz', (v) => { sp().zusatz = Math.max(0, Number(v) || 0); });
spendenFeld('#qArt', (v) => {
  const q = sp().quelle;
  q.art = v;
  if (v === 'paypal' && !(q.intervall >= 60)) q.intervall = 60; // PayPal: at most once a minute
});
spendenFeld('#qPaypalUrl', (v) => { sp().quelle.paypalUrl = v.trim(); });
$('#qZielUebernehmen').addEventListener('input', (ev) => { sp().quelle.zielUebernehmen = ev.target.checked; renderSpeicherStatus(); renderLive(); });
$('#btnPaypalQr').addEventListener('click', () => {
  const url = sp().quelle.paypalUrl;
  if (!url) { toast('Erst den Link der Spendenaktion eintragen.', true); return; }
  sp().link = url; // shown under the QR code as "paypal.com/pools/c/…" unless a short text is set
  renderSpenden(); renderVorschau(); renderSpeicherStatus(); renderLive();
  toast('QR-Code zeigt jetzt auf die Spendenaktion – mit „Speichern“ übernehmen');
});
spendenFeld('#qBpTyp', (v) => { sp().quelle.betterplaceTyp = v; });
spendenFeld('#qBpId', (v) => { sp().quelle.betterplaceId = v.trim(); });
spendenFeld('#qUrl', (v) => { sp().quelle.url = v.trim(); });
spendenFeld('#qPfad', (v) => { sp().quelle.pfad = v.trim(); });
spendenFeld('#qFaktor', (v) => { sp().quelle.faktor = Number(v) || 1; });
spendenFeld('#qIntervall', (v) => { const min = sp().quelle.art === 'paypal' ? 60 : 10; sp().quelle.intervall = Math.max(min, Number(v) || min); });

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
$('#quick').innerHTML = [10, 50, 100, 500].map((n) => `<button class="btn ghost sm" data-plus="${n}">+${n} €</button>`).join('') + '<button class="btn ghost sm" data-plus="-10">−10 €</button>';
$('#quick').addEventListener('click', (e) => { const b = e.target.closest('[data-plus]'); if (b) setzeBetrag({ plus: Number(b.dataset.plus) }); });

$('#btnTest').addEventListener('click', async () => {
  const el = $('#srcStatus'); el.className = 'src-status'; el.textContent = 'Teste …';
  const r = await api('POST', '/api/spenden/test', sp().quelle).catch((e) => ({ ok: false, fehler: e.message }));
  el.className = 'src-status ' + (r.ok ? 'ok' : 'err');
  el.textContent = r.ok
    ? `Test erfolgreich: ${euro(r.betrag)}${r.ziel ? ` von ${euro(r.ziel)}` : ''}${r.anzahl != null ? ` · ${r.anzahl} Spenden` : ''}. Mit „Speichern“ aktivieren.`
    : 'Test fehlgeschlagen: ' + r.fehler;
});
$('#btnJetzt').addEventListener('click', () => api('POST', '/api/spenden/jetzt').then(() => toast('Abgerufen')).catch((e) => toast(e.message, true)));

// copy URLs
$('#obsUrl').textContent = location.origin + '/ausgabe.html';
$('#compBase').textContent = location.origin;
$('#compBase').dataset.roh = '';

// ---------- Stream Deck (Companion) ----------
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
function renderCompanion() {
  const d = server.daten, live = server.live;
  const zeile = (name, pfad, wert, aktiv) => `<div class="comp-row${aktiv ? ' is-live' : ''}">
      <span class="comp-name">${esc(name)}${wert ? `<small>Feedback: wk_${wert}</small>` : ''}</span>
      <code class="url" data-copy data-roh title="Klicken zum Kopieren">${esc(pfad)}</code></div>`;
  $('#compList').innerHTML = d.grafiken.map((g) => zeile(g.name, `/api/zeigen/${g.kuerzel}?toggle`, `live = ${g.kuerzel}`, live.aktiv === g.id)).join('') +
    zeile('Alles ausblenden', '/api/aus', '', false) +
    zeile('Logo-Ecke an/aus', '/api/logo/toggle', 'logo = an', live.bug);
  const c = entwurf.einstellungen.companion || {};
  const setze = (id, v, prop = 'value') => { const el = $(id); if (document.activeElement !== el) el[prop] = v; };
  setze('#cAktiv', !!c.aktiv, 'checked'); setze('#cAdresse', c.adresse || '');
  const st = live.companionStatus || {};
  const sc = d.einstellungen.companion || {};
  const el = $('#compStatus');
  el.className = 'src-status ' + (!sc.aktiv ? '' : st.ok ? 'ok' : 'err');
  el.textContent = !sc.aktiv ? 'Aus – Tasten funktionieren trotzdem, nur ohne rote Live-Anzeige.'
    : (st.ok ? 'Verbunden' : 'Fehler: ' + st.meldung) + (st.zeit ? ` · ${new Date(st.zeit).toLocaleTimeString('de-DE')}` : '');
}
const compEinst = () => (entwurf.einstellungen.companion ||= { aktiv: false, adresse: '127.0.0.1:8000' });
$('#cAktiv').addEventListener('input', (e) => { compEinst().aktiv = e.target.checked; renderSpeicherStatus(); renderLive(); });
$('#cAdresse').addEventListener('input', (e) => { compEinst().adresse = e.target.value.trim(); renderSpeicherStatus(); renderLive(); });
$('#btnCompTest').addEventListener('click', async () => {
  const el = $('#compStatus'); el.className = 'src-status'; el.textContent = 'Teste …';
  const r = await api('POST', '/api/companion/test', { adresse: compEinst().adresse }).catch((e) => ({ ok: false, meldung: e.message }));
  el.className = 'src-status ' + (r.ok ? 'ok' : 'err');
  el.textContent = r.ok ? 'Test erfolgreich: Companion hat wk_live und wk_logo bekommen. Mit „Speichern“ aktivieren.' : 'Test fehlgeschlagen: ' + r.meldung;
});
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
let modus = localStorage.getItem('wk-modus') === 'uebersicht' ? 'uebersicht' : 'editor';
let uebersichtSig = null;
function setzeModus(m) {
  modus = m;
  localStorage.setItem('wk-modus', m);
  document.body.classList.toggle('modus-uebersicht', m === 'uebersicht');
  $('#uebersicht').hidden = m !== 'uebersicht';
  $('#modusSeg').querySelectorAll('button').forEach((b) => b.classList.toggle('is-on', b.dataset.modus === m));
  uebersichtSig = null;
  if (m === 'editor') { formFuer = null; renderAlles(); } else renderUebersicht();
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

// ---------- connection ----------
function renderAlles() {
  if (!server || !entwurf) return;
  if (auswahl && !grafik(auswahl)) auswahl = null;
  if (!auswahl && entwurf.grafiken.length) auswahl = entwurf.grafiken[0].id;
  renderListe(); renderFormular(); renderVorschau(); renderLive(); renderSpenden(); renderCompanion(); renderSpeicherStatus(); pruefeKuerzel();
  renderUebersicht();
}

function verbinden() {
  const es = new EventSource('/api/events');
  es.addEventListener('zustand', (ev) => {
    $('#connStatus').innerHTML = '<span class="dot ok"></span><span>Verbunden</span>';
    const neu = JSON.parse(ev.data);
    const warDirty = istDirty();
    server = neu;
    if (!entwurf || !warDirty) entwurf = clone(neu.daten);
    else entwurf.einstellungen.spenden.betrag = neu.daten.einstellungen.spenden.betrag;
    renderAlles();
  });
  es.onerror = () => { $('#connStatus').innerHTML = '<span class="dot err"></span><span>Server nicht erreichbar – läuft start.bat?</span>'; };
}
setzeModus(modus);
document.fonts.ready.then(verbinden);
