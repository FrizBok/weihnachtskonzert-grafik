// Starting content on first launch (taken from the design system's template).
'use strict';

// Bottom line of every fullscreen board; editable in the editor under „Fußzeile der Vollbilder“.
const FUSSZEILE = 'Benefiz-Gala · Löwenbräukeller München · 13.12.2026';

// Donation corner on the OBS output (Spendenstand mit Skala), switched on/off live.
// transparent: no background box, only text and bar with a shadow.
const SPENDEN_ECKE = { position: 'unten-rechts', titel: 'Bisher gespendet', skala: true, transparent: false, qrPosition: 'unten-links', qrTransparent: false, qrGroesse: 100 };

// Look of all donation QR codes ("QR-Code gestalten" in the settings).
const QR_STIL = { muster: 'quadrat', ecken: 'quadrat', farbe: '#0a1430', farbe2: '', verlauf: 'keiner', eckenFarbe: '', hintergrund: '#fff8e6', mitte: 'stern', logo: '' };

// Lower thirds: default alignment (links | mitte | rechts); a graphic can override it.
const BAUCHBINDEN = { ausrichtung: 'links' };

let n = 0;
const id = () => 'g' + (++n).toString(36) + Date.now().toString(36);

function standardDaten() {
  return {
    version: 1,
    grafiken: [
      { id: id(), name: 'Thommy', typ: 'person', standzeit: 8, felder: { name: 'Thommy Berglmeier', rolle: 'Sänger & Gastgeber des Abends' } },
      { id: id(), name: 'Gast 1', typ: 'person', standzeit: 8, felder: { name: 'Vorname Nachname', rolle: 'Gesang' } },
      { id: id(), name: 'Band', typ: 'person', standzeit: 8, felder: { name: 'Die Band', rolle: 'Musikalische Begleitung' } },
      { id: id(), name: 'Lied: O du fröhliche', typ: 'titel', standzeit: 8, felder: { kicker: 'Jetzt live', titel: 'O du fröhliche', info: 'Thommy Berglmeier' } },
      { id: id(), name: 'Opener', typ: 'opener', standzeit: 10, felder: { oben: 'THOMMYS', script: 'Weihnachtskonzert', unten: 'Benefiz-Gala · Live aus dem Löwenbräukeller München' } },
      { id: id(), name: 'Spendenaufruf', typ: 'spende', standzeit: 12, felder: { kicker: 'Jetzt spenden für', titel: 'Kinderträume e.V.', info: 'Jeder Euro schenkt Kinderträume – Danke!', zeigeQR: true, zeigeStand: true } },
      { id: id(), name: 'Danke', typ: 'titel', standzeit: 8, felder: { kicker: 'Von Herzen', titel: 'Danke fürs Zuschauen', info: 'Frohe Weihnachten aus München' } },
      { id: id(), name: 'Vollbild: QR-Code', typ: 'fs-qr', standzeit: 0, felder: { kicker: 'Jetzt spenden für', titel: 'Kinderträume e.V.', text: 'Code mit dem Handy scannen', zeigeLink: true, zeigeLogo: true, hintergrund: 'nacht' } },
      { id: id(), name: 'Vollbild: Spendenstand', typ: 'fs-stand', standzeit: 0, felder: { kicker: 'Danke!', titel: 'Bisher gespendet', text: 'für Kinderträume e.V.', zeigeZiel: true, zeigeLogo: true, hintergrund: 'nacht' } },
      { id: id(), name: 'Vollbild: QR + Stand', typ: 'fs-kombi', standzeit: 0, felder: { kicker: 'Jetzt spenden für', titel: 'Kinderträume e.V.', text: 'Jeder Euro schenkt Kinderträume', zeigeZiel: true, zeigeLink: true, zeigeLogo: true, hintergrund: 'nacht' } },
      { id: id(), name: 'Pause', typ: 'fs-pause', standzeit: 0, felder: { kicker: 'Kleine Pause', titel: 'Gleich geht’s weiter', text: 'Zeit für Glühwein – und eine Spende für Kinderträume e.V.', weiter: '15', zeigeQR: true, zeigeStand: true, zeigeLogo: true, hintergrund: 'lichter' } },
      { id: id(), name: 'Endtafel', typ: 'fs-ende', standzeit: 0, felder: { kicker: 'Von Herzen', titel: 'Danke fürs Zuschauen', text: 'Frohe Weihnachten aus München', zeigeQR: false, zeigeStand: true, zeigeLogo: true, hintergrund: 'plakat' } },
    ],
    einstellungen: {
      fusszeile: FUSSZEILE,
      bauchbinden: { ...BAUCHBINDEN },
      spendenEcke: { ...SPENDEN_ECKE },
      qrStil: { ...QR_STIL },
      spenden: {
        link: '',
        linkAnzeige: '',
        empfaenger: 'Kinderträume e.V.',
        betrag: 0,
        zusatz: 0,
        ziel: 0,
        quelle: { art: 'manuell', paypalUrl: '', zielUebernehmen: true, betterplaceTyp: 'fundraising_event', betterplaceId: '', url: '', pfad: '', faktor: 1, intervall: 30 },
      },
    },
  };
}

module.exports = { standardDaten, neueId: id, FUSSZEILE, SPENDEN_ECKE, QR_STIL, BAUCHBINDEN };
