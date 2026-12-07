// Countdown to the start of the broadcast: either a fixed time of day or a number of minutes.
// The target is only computed when the operator confirms ("Bestätigen"), then stored as a timestamp.
'use strict';

const COUNTDOWN = { modus: 'minuten', minuten: 10, uhrzeit: '18:00', titel: 'Die Übertragung beginnt in', ziel: null };

/** "18:00", "18.00", "1800", "18" → [18, 0] or null */
function leseUhrzeit(text) {
  const m = String(text ?? '').trim().match(/^(\d{1,2})(?:[:.]?(\d{2}))?(?:\s*uhr)?$/i);
  if (!m) return null;
  const h = Number(m[1]), min = Number(m[2] || 0);
  return h < 24 && min < 60 ? [h, min] : null;
}

/**
 * Target timestamp (ms) for the given settings, counted from `jetzt`.
 * Times of day are the server computer's local time; a time already passed is an error.
 */
function berechneZiel(c, jetzt = Date.now()) {
  if (c.modus === 'uhrzeit') {
    const hm = leseUhrzeit(c.uhrzeit);
    if (!hm) throw new Error('Uhrzeit bitte als HH:MM angeben, z. B. 18:00.');
    const d = new Date(jetzt);
    d.setHours(hm[0], hm[1], 0, 0);
    if (d.getTime() <= jetzt) throw new Error(`${c.uhrzeit} Uhr ist heute schon vorbei.`);
    return d.getTime();
  }
  const min = Number(String(c.minuten ?? '').replace(',', '.'));
  if (!Number.isFinite(min) || min <= 0 || min > 24 * 60) throw new Error('Minuten bitte als Zahl zwischen 1 und 1440 angeben.');
  return jetzt + Math.round(min * 60000);
}

/** Fills in missing or invalid settings. */
function normalisiere(c) {
  const n = { ...COUNTDOWN, ...(c || {}) };
  if (n.modus !== 'uhrzeit') n.modus = 'minuten';
  if (typeof n.titel !== 'string') n.titel = COUNTDOWN.titel;
  if (typeof n.uhrzeit !== 'string') n.uhrzeit = COUNTDOWN.uhrzeit;
  if (!(Number(n.minuten) > 0)) n.minuten = COUNTDOWN.minuten;
  n.minuten = Number(n.minuten);
  if (!Number.isFinite(n.ziel)) n.ziel = null;
  return n;
}

/** Confirmed new settings (partial) on top of the old ones, with a freshly computed target. Throws on bad input. */
function uebernehmen(alt, b, jetzt = Date.now()) {
  const roh = { ...alt };
  for (const k of ['modus', 'minuten', 'uhrzeit', 'titel']) if (b[k] != null) roh[k] = b[k];
  if (roh.modus !== 'uhrzeit') roh.modus = 'minuten';
  const ziel = berechneZiel(roh, jetzt);
  return normalisiere({ ...roh, minuten: Number(String(roh.minuten).replace(',', '.')), uhrzeit: String(roh.uhrzeit).trim(), ziel });
}

module.exports = { COUNTDOWN, leseUhrzeit, berechneZiel, normalisiere, uebernehmen };
