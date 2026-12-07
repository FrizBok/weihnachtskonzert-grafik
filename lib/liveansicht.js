// Live view: graphics arranged in columns the operator names and fills by drag & drop.
// The arrangement is separate from the running order (list numbers, Stream Deck), so moving a
// card never changes what a Stream Deck key shows. Stored in einstellungen.liveAnsicht.
'use strict';

const MAX_SPALTEN = 20;
const MAX_TITEL = 40;

// Starting columns: lower thirds by kind, fullscreen boards on their own.
const STANDARD = [
  { titel: 'Personen', typen: ['person'] },
  { titel: 'Lieder & Titel', typen: ['titel'] },
  { titel: 'Spenden & Opener', typen: ['spende', 'opener'] },
  { titel: 'Vollbilder', typen: null }, // everything else
];

let n = 0;
const neueSpaltenId = () => 's' + (++n).toString(36) + Date.now().toString(36);

function standardSpalten(grafiken) {
  const spalten = STANDARD.map((s) => ({ id: neueSpaltenId(), titel: s.titel, ids: [] }));
  for (const g of grafiken) {
    let i = STANDARD.findIndex((s) => s.typen && s.typen.includes(g.typ));
    if (i < 0) i = STANDARD.length - 1;
    spalten[i].ids.push(g.id);
  }
  return spalten;
}

/**
 * Checks and repairs an arrangement against the current graphics:
 * unknown or doubled ids are dropped, graphics in no column are added (next to the graphic
 * before them in the running order, else at the end of the first column). Never throws.
 */
function normalisiere(la, grafiken) {
  const roh = la && Array.isArray(la.spalten) ? la.spalten : null;
  if (!roh || !roh.length) return { spalten: standardSpalten(grafiken) };
  const bekannt = new Set(grafiken.map((g) => g.id));
  const gesehen = new Set();
  const spaltenIds = new Set();
  const spalten = [];
  for (const s of roh.slice(0, MAX_SPALTEN)) {
    if (!s || typeof s !== 'object') continue;
    let id = typeof s.id === 'string' && /^[a-z0-9_-]{1,40}$/i.test(s.id) ? s.id : neueSpaltenId();
    while (spaltenIds.has(id)) id = neueSpaltenId();
    spaltenIds.add(id);
    const titel = (typeof s.titel === 'string' ? s.titel.trim() : '').slice(0, MAX_TITEL) || 'Spalte';
    const ids = [];
    for (const gid of Array.isArray(s.ids) ? s.ids : []) {
      if (typeof gid === 'string' && bekannt.has(gid) && !gesehen.has(gid)) { ids.push(gid); gesehen.add(gid); }
    }
    spalten.push({ id, titel, ids });
  }
  if (!spalten.length) return { spalten: standardSpalten(grafiken) };
  grafiken.forEach((g, i) => {
    if (gesehen.has(g.id)) return;
    const vorher = i > 0 ? grafiken[i - 1].id : null;
    const neben = vorher && spalten.find((s) => s.ids.includes(vorher));
    if (neben) neben.ids.splice(neben.ids.indexOf(vorher) + 1, 0, g.id);
    else spalten[0].ids.push(g.id);
    gesehen.add(g.id);
  });
  return { spalten };
}

/** Validates an arrangement sent by the editor; throws on a malformed request. */
function pruefe(b) {
  if (!b || !Array.isArray(b.spalten)) throw new Error('Spalten fehlen.');
  if (!b.spalten.length) throw new Error('Mindestens eine Spalte wird gebraucht.');
  if (b.spalten.length > MAX_SPALTEN) throw new Error(`Höchstens ${MAX_SPALTEN} Spalten.`);
  for (const s of b.spalten) {
    if (!s || typeof s !== 'object' || !Array.isArray(s.ids)) throw new Error('Eine Spalte ist unvollständig.');
  }
}

module.exports = { normalisiere, pruefe, standardSpalten, MAX_SPALTEN, MAX_TITEL };
