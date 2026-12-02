// Bitfocus Companion: stable short names ("Kürzel") for graphics and on-air feedback
// via Companion's HTTP API (custom variables wk_live and wk_logo).
'use strict';

/** "Lied: O du fröhliche" → "lied-o-du-froehliche" */
function slug(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'grafik';
}

/** Gives every graphic a valid, unique Kürzel; keeps existing ones where possible. Mutates and returns the list. */
function kuerzelVergeben(grafiken) {
  const vergeben = new Set();
  for (const g of grafiken) {
    let basis = slug(g.kuerzel || g.name);
    // plain numbers would clash with /api/zeigen/<position>
    if (/^\d+$/.test(basis)) basis = 'g-' + basis;
    let k = basis, n = 2;
    while (vergeben.has(k)) k = `${basis}-${n++}`;
    g.kuerzel = k;
    vergeben.add(k);
  }
  return grafiken;
}

const STANDARD = { aktiv: false, adresse: '127.0.0.1:8000' };

/** Pushes values to Companion custom variables; only sends what changed (or everything after an error). */
function erstelleMelder(fetchFn = fetch) {
  let zuletzt = {};
  let status = { ok: true, zeit: null, meldung: 'Aus' };

  async function setze(adresse, name, wert) {
    const basis = /^https?:\/\//i.test(adresse) ? adresse : `http://${adresse}`;
    const url = `${basis.replace(/\/+$/, '')}/api/custom-variable/${encodeURIComponent(name)}/value?value=${encodeURIComponent(wert)}`;
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 2000);
    try {
      const res = await fetchFn(url, { method: 'POST', signal: ctrl.signal });
      if (res.status === 404) throw new Error(`Variable „${name}“ fehlt in Companion (unter Variables → Custom Variables anlegen).`);
      if (!res.ok) throw new Error(`Companion antwortet mit ${res.status}.`);
    } catch (e) {
      if (e.name === 'AbortError') throw new Error(`Companion unter ${adresse} antwortet nicht.`);
      if (e.cause && e.cause.code === 'ECONNREFUSED') throw new Error(`Companion unter ${adresse} nicht erreichbar. Läuft Companion?`);
      throw e;
    } finally {
      clearTimeout(t);
    }
  }

  /** werte: { wk_live, wk_logo }. erzwingen: send everything even if unchanged. */
  async function melde(einst, werte, erzwingen) {
    const c = { ...STANDARD, ...(einst || {}) };
    if (!c.aktiv) { status = { ok: true, zeit: null, meldung: 'Aus' }; zuletzt = {}; return status; }
    try {
      for (const [name, wert] of Object.entries(werte)) {
        if (!erzwingen && status.ok && zuletzt[name] === wert) continue;
        await setze(c.adresse, name, wert);
        zuletzt[name] = wert;
      }
      status = { ok: true, zeit: Date.now(), meldung: 'Verbunden' };
    } catch (e) {
      status = { ok: false, zeit: Date.now(), meldung: e.message };
    }
    return status;
  }

  return { melde, status: () => status };
}

module.exports = { slug, kuerzelVergeben, erstelleMelder, STANDARD };
