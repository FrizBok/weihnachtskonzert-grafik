# Technik

## Node.js

**Node.js wird automatisch geladen.** Fehlt Node.js auf dem Rechner (oder ist es älter als Version 18), lädt der Start beim ersten Mal die aktuelle LTS-Version von nodejs.org in einen eigenen Unterordner je System (z. B. `.node-win-AMD64` oder `.node-darwin-arm64`). So stören sich Windows-PC und Mac im synchronisierten NAS-Ordner nicht gegenseitig. Dafür braucht es einmal Internet, etwa 30 MB, und keine Admin-Rechte. Am System wird nichts installiert, und die Prüfsumme des Downloads wird kontrolliert. Danach läuft alles offline. Ist Node.js schon installiert, wird es einfach benutzt.

Weitere Pakete braucht es nicht. Schriften, QR-Erzeugung und das Plakat liegen im Projekt.

## Tests

```
npm test
```

Die Tests laufen außerdem automatisch auf GitHub bei jedem Push und jedem Pull Request (siehe `.github/workflows/tests.yml`). Das Ergebnis steht im Pull Request als grüner Haken oder rotes Kreuz.

## Dateien

| Datei / Ordner | Inhalt |
|---|---|
| `start.bat`, `start.command` | Starten (Windows / Mac), lädt bei Bedarf Node.js |
| `start-netzwerk.bat`, `start-netzwerk.command` | Wie oben, aber im Netzwerk erreichbar |
| `server.js` | Webserver, Speichern, Live-Steuerung, Abruf des Spendenstands |
| `lib/standard.js` | Grafiken und Einstellungen beim allerersten Start |
| `lib/spenden.js` | Quellen für den Spendenstand (PayPal, betterplace, JSON) |
| `lib/companion.js` | Kürzel und Live-Rückmeldung an Bitfocus Companion |
| `lib/liveansicht.js` | Spalten der Live-Ansicht (prüfen, reparieren, Standardspalten) |
| `public/editor.*` | Oberfläche (Editor, Übersicht und Live-Ansicht) |
| `public/einstellungen.*` | Einstellungsseite (Spenden, Stream Deck, Fußzeile) |
| `public/verbindung.js`, `public/sse-worker.js` | Eine gemeinsame Live-Verbindung für alle offenen Editor- und Einstellungs-Tabs (Browser erlauben nur 6 Verbindungen je Server) |
| `public/ausgabe.html` | OBS-Ausgabe |
| `public/render.js`, `public/grafik.css` | Grafiktypen und Aussehen aller Grafiken (gemeinsam für Vorschau und Sendung) |
| `public/qrcode.js` | QR-Erzeugung (qrcode-generator, MIT, Kazuhiko Arase) |
| `companion-modul/` | Eigenes Modul für Companion 5 (Quellcode, Icons, fertiges Paket `.tgz`) |
| `tools/node-installieren.ps1` | Lädt Node.js unter Windows (wird von `start.bat` aufgerufen) |
| `test/` | Tests (`npm test`) |
| `docs/` | Ausführliche Anleitungen |
| `.github/workflows/` | Automatischer Testlauf auf GitHub |

Zurück zur [Übersicht](../README.md).
