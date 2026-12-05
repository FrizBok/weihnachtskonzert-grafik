# Thommys Weihnachtskonzert – Grafik-Editor

Bauchbinden und Vollbild-Grafiken im Design System „Thommys Weihnachtskonzert“: bearbeiten, duplizieren, speichern und live in OBS einblenden.

## Starten

| System | Starten |
|---|---|
| **Windows** | Doppelklick auf `start.bat` |
| **Mac** | Doppelklick auf `start.command`. Beim allerersten Mal: Rechtsklick → **Öffnen** → **Öffnen**, weil macOS Skripte aus dem Internet erst nach Bestätigung startet. |
| Linux | `./start.command` im Terminal |

Der Editor öffnet sich danach von selbst im Browser (http://localhost:8080/editor.html). Zum Beenden schließt du das schwarze Fenster.

**Node.js wird automatisch geladen.** Fehlt Node.js auf dem Rechner (oder ist es älter als Version 18), lädt der Start beim ersten Mal die aktuelle LTS-Version von nodejs.org in einen eigenen Unterordner je System (z. B. `.node-win-AMD64` oder `.node-darwin-arm64`). So stören sich Windows-PC und Mac im synchronisierten NAS-Ordner nicht gegenseitig. Dafür braucht es einmal Internet, etwa 30 MB, und keine Admin-Rechte. Am System wird nichts installiert, und die Prüfsumme des Downloads wird kontrolliert. Danach läuft alles offline. Ist Node.js schon installiert, wird es einfach benutzt.

Weitere Pakete braucht es nicht. Schriften, QR-Erzeugung und das Plakat liegen im Projekt.

Ein zweiter Doppelklick, während der Server schon läuft, öffnet nur den Editor erneut.

Soll Companion oder ein zweiter Rechner im Netzwerk die Grafiken steuern, startest du stattdessen `start-netzwerk.bat` (Windows) bzw. `start-netzwerk.command` (Mac). Das Fenster zeigt dann die Netzwerk-Adresse an (siehe unten).

## OBS einrichten

1. Quelle hinzufügen → **Browser**
2. URL: `http://localhost:8080/ausgabe.html`, Breite **1920**, Höhe **1080**
3. „Quelle herunterfahren, wenn nicht sichtbar“ **aus** lassen

Die Ausgabe ist transparent. Bauchbinden liegen über dem Bild, Vollbilder decken alles ab. Die Logo-Ecke blendet sich hinter Vollbildern automatisch aus.

## Editor

| Bereich | Was |
|---|---|
| Links | Alle Grafiken. Die Nummer ist die Adresse für Stream Deck. Mit „+ Neu“ legst du eine Grafik an. |
| Mitte | Vorschau (mit Plakat, transparent oder schwarz, Safe-Area, Animation) und Formular: **Speichern**, **Duplizieren**, ↑↓, Verwerfen, Löschen |
| Rechts | Programm-Monitor, **Einblenden** / **Ausblenden**, Logo-Ecke, Spendenstand, Einstellungen |

- Änderungen gehen erst mit **Speichern** (Strg+S) in die Sendung. „Einblenden“ speichert offene Änderungen vorher automatisch.
- Wird eine Grafik bearbeitet, während sie läuft, ändert sich der Text in der Sendung ohne neue Animation.
- **Standzeit** 0 bedeutet: bleibt stehen, bis du „Ausblenden“ drückst.
- Ein gelber Hinweis erscheint, wenn ein Text aus dem sicheren Bildbereich ragt.
- **Fußzeile der Vollbilder** (z. B. „Benefiz-Gala · Löwenbräukeller München · 13.12.2026“): rechts unter „Fußzeile der Vollbilder“. Leer lassen, wenn keine Fußzeile erscheinen soll.
- Gespeichert wird in `daten.json`. Die vorige Fassung liegt jeweils als `daten.backup.json` daneben. Mit **Exportieren** und **Importieren** sicherst du alles als Datei oder bringst es auf einen anderen Rechner.

## Übersicht & Ablauf

Oben rechts schaltest du zwischen **Editor** und **Übersicht & Ablauf** um. Die Übersicht zeigt alle Bauchbinden und Vollbilder als Kacheln mit kleiner Vorschau, durchnummeriert in der Reihenfolge des Abends.

- **Reihenfolge ändern:** Kachel an die neue Stelle ziehen oder die Pfeile ◀ ▶ nutzen, dann **Reihenfolge speichern**.
- **Suche:** Das Suchfeld oben (und links in der Liste im Editor) filtert nach Name, Text auf der Grafik, Kürzel oder Nummer. Mehrere Wörter müssen alle vorkommen. Esc leert die Suche.
- **Klick** wählt eine Grafik aus, **Doppelklick** oder „Bearbeiten“ öffnet sie im Editor.
- **Einblenden / Ausblenden** direkt auf jeder Kachel. Die laufende Grafik ist rot markiert.
- **▶ Nächste einblenden** nimmt die Grafik nach der ausgewählten („Als Nächstes“ markiert). So klickst du dich am Abend einfach durch den Ablauf.
- Die Nummer ist auch die Stream-Deck-Nummer (`/api/zeigen/3`). Tasten mit Kürzel oder aus dem Companion-Modul bleiben beim Umsortieren richtig.

## Grafiktypen

Bauchbinden: Person · Titel/Lied · Opener · Spendenbinde (QR + Stand)
Vollbild: QR-Code · Spendenstand (mit Ziel-Balken) · QR + Stand · Pausentafel · Endtafel. Als Hintergrund gibt es Nachtblau oder das Plakat unscharf.

## Spendenstand

Beim ersten Start steht der Spendenstand auf 0 € und es ist kein Spendenziel gesetzt. Eine schon vorhandene `daten.json` behält ihre Werte: dann im Editor `0` eintippen und **Setzen**, und das Ziel unter „Spenden-Einstellungen“ eintragen.

- **Manuell**: Betrag eintippen (`12480` oder `12.480`) oder die Schnelltasten +10 / +50 … nutzen. Ein Betrag, der gerade eingeblendet ist, zählt sichtbar hoch.
- **Zusatzbetrag**: zum Beispiel die Spendendose vor Ort. Er wird immer addiert, auch bei automatischer Quelle.
- **Automatisch** (unter „Automatischer Spendenstand“):
  - *PayPal-Spendenaktion* (für das Konzert): Quelle „PayPal-Spendenaktion“ wählen und den Link `https://www.paypal.com/pools/c/9uT0sJOxPY` einfügen. Dann „Verbindung testen“ und **Speichern**. Mit „Spendenziel von PayPal übernehmen“ kommt das Ziel (100.000 €) automatisch. „Link auch für den QR-Code nutzen“ lässt alle QR-Codes auf die Spendenaktion zeigen.
    - Der Server liest höchstens einmal pro Minute die öffentliche Seite der Spendenaktion und übernimmt nur den Gesamtbetrag. Namen von Spendern werden nicht gelesen oder gespeichert.
    - Das ist keine offizielle PayPal-Schnittstelle (für Spendenaktionen gibt es keine). Ändert PayPal die Seite oder blockiert die Abfrage, erscheint unter „Automatischer Spendenstand“ ein Fehler. Dann auf „Manuell“ umstellen und den Betrag von Hand eintragen.
    - Neue Spenden erscheinen mit bis zu etwa einer Minute Verzögerung. Am Vorabend einmal testen.
  - *betterplace.org*: Spendenaktion oder Projekt, dazu die ID aus der Adresse
  - *Eigene JSON-Adresse*: eine beliebige URL, die JSON liefert, mit Pfad zum Betrag (z. B. `data.total`) und einem Faktor (`0.01`, wenn der Wert in Cent kommt). Das passt zu eigenen Backends, Google Apps Script und Plattformen mit JSON-API.
  - Erst „Verbindung testen“, dann **Speichern**. Danach ruft der Server im eingestellten Takt ab.
- **Von außen setzen** (z. B. aus Companion, einem Skript oder einem Webhook):
  `GET /api/spendenstand?betrag=12480` · `GET /api/spendenstand?plus=50` · `POST /api/spendenstand {"betrag": 12480}`

## Companion-Modul (empfohlen)

Im Ordner `companion-modul` liegt ein eigenes Modul für **Bitfocus Companion 5**: `weihnachtskonzert-grafik-1.1.0.tgz`. Es hält eine Live-Verbindung zum Grafik-Server und zeigt in Companion immer die aktuellen Bauchbinden und Grafiken als fertige Tasten.

**Installieren (einmalig):**
1. Companion öffnen und links auf **Modules** gehen. Dort das Modul-Paket importieren („Import module package“) und `weihnachtskonzert-grafik-1.1.0.tgz` auswählen.
2. Unter **Connections** die Verbindung **Weihnachtskonzert Grafik** hinzufügen. Rechner `127.0.0.1` und Port `8080` eintragen, wenn alles auf einem PC läuft.
3. Die Verbindung wird grün, sobald der Grafik-Server läuft.

**Tasten belegen:** Unter **Buttons → Presets → Weihnachtskonzert Grafik** stehen die Gruppen *Bauchbinden*, *Vollbild-Grafiken* und *Steuerung & Anzeigen*. Eine Taste einfach aufs Stream Deck ziehen.
- Grafik-Tasten: drücken blendet ein, nochmal drücken blendet aus. Rot, solange live.
- **AUS** blendet alles aus, **LOGO** schaltet die Logo-Ecke (rot, wenn an).
- Anzeige-Tasten zeigen, was gerade live ist, und den Spendenstand.

Legst du im Editor eine Grafik an oder benennst sie um, ist sie sofort in den Presets. Belegte Tasten übernehmen neue Namen von selbst. Eine Hilfe steht in Companion direkt beim Modul (Fragezeichen-Symbol).

**Icons:** Jede Taste hat ein kleines Piktogramm im Stil der Marke. Es zeigt in Goldlinien einen Mini-Bildschirm mit der Stelle, an der die Grafik erscheint. Eine Übersicht gibt es in `companion-modul/icons/vorschau.png`. Zum Ändern: `companion-modul/icons/generator.html` im Browser öffnen (über einen lokalen Webserver). Die Icons sind dort als SVG beschrieben. Danach die PNGs nach `src/icons.js` übernehmen und das Modul neu bauen.

Neu bauen (nur nach Änderungen am Modul, braucht Internet): im Ordner `companion-modul` `npm install` und `npm run package` ausführen. Am besten in einer Kopie außerhalb des NAS-Ordners, damit `node_modules` nicht synchronisiert wird.

## Stream Deck ohne Modul (Generic HTTP)

Falls das Modul nicht passt, geht es auch mit dem eingebauten Companion-Modul „Generic HTTP“. Jede Grafik hat ein festes **Kürzel** (z. B. `thommy`, `opener`), das du im Formular ändern kannst. Tasten sprechen Grafiken über das Kürzel an. Deshalb bleiben sie richtig, auch wenn du die Reihenfolge im Editor änderst. Alle Pfade zum Kopieren stehen im Editor rechts unter **Stream Deck (Companion)**.

### 1. Verbindung anlegen (einmalig)

In Companion unter **Connections** das Modul **Generic HTTP** hinzufügen. Als Basis-Adresse `http://localhost:8080` eintragen.

### 2. Tasten

Pro Taste eine Press-Aktion **Generic HTTP: GET** mit dem Pfad:

| Taste | Pfad |
|---|---|
| Grafik ein/aus (z. B. Thommy) | `/api/zeigen/thommy?toggle` |
| Alles ausblenden | `/api/aus` |
| Logo-Ecke an/aus | `/api/logo/toggle` |

Ohne `?toggle` blendet die Taste nur ein. Weitere Pfade: `/api/logo/an`, `/api/logo/aus`.

### 3. Rote Taste, solange die Grafik live ist (optional)

1. In Companion unter **Variables → Custom Variables** zwei Variablen anlegen: `wk_live` und `wk_logo`.
2. Im Editor unter **Stream Deck (Companion)** das Häkchen **„Zustand an Companion melden“** setzen. Die Adresse bleibt `127.0.0.1:8000`, wenn Companion auf demselben Rechner läuft. Dann **Verbindung testen** und **Speichern**.
3. Pro Taste ein Feedback **internal: Variable: Check value** anlegen: Variable `$(custom:wk_live)`, gleich dem Kürzel (z. B. `opener`), Stil Hintergrund rot. Für die Logo-Taste `$(custom:wk_logo)` gleich `an`.

Der Grafik-Server schreibt bei jeder Änderung das Kürzel der laufenden Grafik in `wk_live` (oder `aus`) und den Zustand der Logo-Ecke in `wk_logo` (`an`/`aus`). Das gilt auch, wenn im Editor oder über die Standzeit ausgeblendet wird.

Der Grafik-Server ist normalerweise nur vom eigenen Rechner aus erreichbar. Läuft Companion auf einem anderen Rechner, startest du mit `start-netzwerk.bat` (Windows) bzw. `start-netzwerk.command` (Mac). Das Fenster zeigt dann die Adresse im Netzwerk an (z. B. `http://192.168.1.20:8080`). Die trägst du in Companion als Basis-Adresse ein. Windows fragt beim ersten Mal, ob Node.js im Netzwerk erreichbar sein darf: für private Netzwerke zulassen. Achtung: Dann kann jeder im Netzwerk die Grafiken steuern.

## Tests

```
npm test
```

## Dateien

| Datei / Ordner | Inhalt |
|---|---|
| `start.bat`, `start.command` | Starten (Windows / Mac), lädt bei Bedarf Node.js |
| `start-netzwerk.bat`, `start-netzwerk.command` | Wie oben, aber im Netzwerk erreichbar |
| `server.js` | Webserver, Speichern, Live-Steuerung, Abruf des Spendenstands |
| `lib/standard.js` | Grafiken und Einstellungen beim allerersten Start |
| `lib/spenden.js` | Quellen für den Spendenstand (PayPal, betterplace, JSON) |
| `lib/companion.js` | Kürzel und Live-Rückmeldung an Bitfocus Companion |
| `public/editor.*` | Oberfläche (Editor und Übersicht) |
| `public/ausgabe.html` | OBS-Ausgabe |
| `public/render.js`, `public/grafik.css` | Grafiktypen und Aussehen aller Grafiken (gemeinsam für Vorschau und Sendung) |
| `public/qrcode.js` | QR-Erzeugung (qrcode-generator, MIT, Kazuhiko Arase) |
| `companion-modul/` | Eigenes Modul für Companion 5 (Quellcode, Icons, fertiges Paket `.tgz`) |
| `tools/node-installieren.ps1` | Lädt Node.js unter Windows (wird von `start.bat` aufgerufen) |
| `test/` | Tests (`npm test`) |
