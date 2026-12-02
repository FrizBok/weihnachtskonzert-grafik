// Donation total sources ("integrations"). Each source returns euros, either as a number
// or as { betrag, ziel } when the source also knows the goal.
'use strict';

/** Read a value from an object by a dotted path, e.g. "data.total" or "items.0.sum". */
function readPath(obj, path) {
  if (!path) return obj;
  return String(path)
    .split('.')
    .filter(Boolean)
    .reduce((cur, key) => (cur == null ? undefined : cur[key]), obj);
}

/** Parse numbers like 12480, "12480.5", "12.480,50 €", "12,480.50". */
function toNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (typeof value !== 'string') return NaN;
  let s = value.replace(/[^\d.,-]/g, '');
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma > lastDot) {
    // German style: dots are thousands separators, comma is decimal
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (lastDot > lastComma && lastComma !== -1) {
    // English style: commas are thousands separators
    s = s.replace(/,/g, '');
  } else if (lastComma === -1 && /^\d{1,3}(\.\d{3})+$/.test(s)) {
    // "12.480" → German thousands separator, not a decimal
    s = s.replace(/\./g, '');
  }
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : NaN;
}

/**
 * Reads the public page of a PayPal fundraiser (paypal.com/pools/c/...). There is no official API
 * for it: the page embeds its data as JSON, from which only the totals are taken. Donor names on
 * the page are never read or stored.
 */
function parsePaypalSeite(html) {
  const summary = html.match(/"transactionSummary":\{[^{}]*?"total_amount":"([\d.]+)"[^{}]*?\}/);
  const waehrung = summary && summary[0].match(/"currency_code":"([A-Z]{3})"/);
  let betrag = summary ? Number(summary[1]) : NaN;
  if (Number.isNaN(betrag)) {
    const cv = html.match(/"current_value":([\d.]+)/);
    betrag = cv ? Number(cv[1]) : NaN;
  }
  if (Number.isNaN(betrag)) throw new Error('Auf der PayPal-Seite wurde kein Spendenstand gefunden. Hat PayPal die Seite umgebaut? Betrag bitte von Hand eintragen.');
  if (waehrung && waehrung[1] !== 'EUR') throw new Error(`Die Spendenaktion läuft in ${waehrung[1]}, nicht in Euro.`);
  const ziel = html.match(/"goal":(\d+(?:\.\d+)?)[,}]/);
  const anzahl = summary && summary[0].match(/"total_number_of_transactions":(\d+)/);
  return { betrag, ziel: ziel ? Number(ziel[1]) : undefined, anzahl: anzahl ? Number(anzahl[1]) : undefined };
}

/** Accepts the share link of a PayPal fundraiser; anything else is rejected (the server only ever fetches paypal.com). */
function paypalUrl(eingabe) {
  let u;
  try { u = new URL(String(eingabe || '').trim()); } catch { throw new Error('Bitte den Link der PayPal-Spendenaktion einfügen (https://www.paypal.com/pools/c/…).'); }
  if (u.protocol !== 'https:' || !/(^|\.)paypal\.com$/i.test(u.hostname) || !/^\/pools\/c\/[A-Za-z0-9]+\/?$/.test(u.pathname)) {
    throw new Error('Das ist kein Link zu einer PayPal-Spendenaktion. Erwartet: https://www.paypal.com/pools/c/…');
  }
  return `https://www.paypal.com${u.pathname.replace(/\/$/, '')}`;
}

const QUELLEN = {
  manuell: null,

  // PayPal fundraiser for a charity (no webhooks possible): read the public page
  async paypal(q, fetchFn = fetch) {
    const url = paypalUrl(q.paypalUrl);
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 15000);
    try {
      const res = await fetchFn(url, {
        signal: ctrl.signal,
        headers: { accept: 'text/html', 'accept-language': 'de-DE', 'user-agent': 'WeihnachtskonzertGrafik/1.0 (Spendenstand, Abruf 1x pro Minute)' },
      });
      if (res.status === 403 || res.status === 429) throw new Error(`PayPal hat die Abfrage abgelehnt (${res.status}). Abstand vergrößern oder Betrag von Hand eintragen.`);
      if (!res.ok) throw new Error(`PayPal antwortet mit ${res.status}.`);
      return parsePaypalSeite(await res.text());
    } catch (e) {
      if (e.name === 'AbortError') throw new Error('PayPal antwortet nicht (Zeitüberschreitung nach 15 s).');
      throw e;
    } finally {
      clearTimeout(t);
    }
  },

  // betterplace.org public API v4 (no key needed)
  async betterplace(q, fetchFn) {
    const id = String(q.betterplaceId || '').trim();
    if (!/^\d+$/.test(id)) throw new Error('Betterplace-ID fehlt oder ist keine Zahl.');
    const typ = q.betterplaceTyp === 'project' ? 'projects' : 'fundraising_events';
    const url = `https://api.betterplace.org/de/api_v4/${typ}/${id}.json`;
    const json = await getJson(url, fetchFn);
    const cents = json.donated_amount_in_cents;
    if (typeof cents !== 'number') throw new Error('Antwort von betterplace enthält keinen Spendenbetrag.');
    return cents / 100;
  },

  // Any JSON endpoint (own backend, Google Apps Script, Spendenplattform …)
  async json(q, fetchFn) {
    if (!/^https?:\/\//i.test(q.url || '')) throw new Error('JSON-URL fehlt oder beginnt nicht mit http(s)://');
    const json = await getJson(q.url, fetchFn);
    const raw = readPath(json, q.pfad);
    const n = toNumber(raw);
    if (Number.isNaN(n)) throw new Error(`Unter "${q.pfad || '(Wurzel)'}" steht keine Zahl.`);
    const faktor = toNumber(String(q.faktor ?? 1)) || 1;
    return n * faktor;
  },
};

async function getJson(url, fetchFn = fetch) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 10000);
  try {
    const res = await fetchFn(url, { signal: ctrl.signal, headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error(`Server antwortet mit ${res.status}.`);
    return await res.json();
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('Zeitüberschreitung nach 10 s.');
    throw e;
  } finally {
    clearTimeout(t);
  }
}

/** Fetch the current state for a source config: { betrag, ziel?, anzahl? } in euros (before "zusatz"). */
async function abrufenErgebnis(quelle, fetchFn) {
  const fn = QUELLEN[quelle && quelle.art];
  if (!fn) throw new Error('Keine automatische Quelle gewählt.');
  const r = await fn(quelle, fetchFn);
  return typeof r === 'number' ? { betrag: r } : r;
}

/** Fetch only the total in euros. */
async function abrufen(quelle, fetchFn) {
  return (await abrufenErgebnis(quelle, fetchFn)).betrag;
}

/** Seconds between two automatic fetches; PayPal pages are fetched at most once a minute. */
function intervall(quelle) {
  const min = quelle && quelle.art === 'paypal' ? 60 : 10;
  return Math.max(min, Number(quelle && quelle.intervall) || (quelle && quelle.art === 'paypal' ? 60 : 30));
}

module.exports = { readPath, toNumber, abrufen, abrufenErgebnis, intervall, parsePaypalSeite, paypalUrl, QUELLEN };
