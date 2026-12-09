# Thommys Weihnachtskonzert – Grafik-Editor

Bauchbinden und Vollbild-Grafiken im Design System „Thommys Weihnachtskonzert“: bearbeiten, duplizieren, speichern und live in OBS einblenden.

## Starten

| System | Starten |
|---|---|
| **Windows** | Doppelklick auf `start.bat` |
| **Mac** | Doppelklick auf `start.command`. Beim allerersten Mal: Rechtsklick → **Öffnen** → **Öffnen**, weil macOS Skripte aus dem Internet erst nach Bestätigung startet. |
| Linux | `./start.command` im Terminal |

Der Editor öffnet sich danach von selbst im Browser (http://localhost:8080/editor.html). Zum Beenden schließt du das schwarze Fenster. Fehlt Node.js, lädt der Start es beim ersten Mal automatisch (einmal Internet nötig, keine Admin-Rechte, Details in [docs/technik.md](docs/technik.md)).

Ein zweiter Doppelklick, während der Server schon läuft, öffnet nur den Editor erneut.

Soll Companion oder ein zweiter Rechner im Netzwerk die Grafiken steuern, startest du stattdessen `start-netzwerk.bat` (Windows) bzw. `start-netzwerk.command` (Mac). Das Fenster zeigt dann die Netzwerk-Adresse an (mehr in [docs/stream-deck.md](docs/stream-deck.md)).

## OBS einrichten

1. Quelle hinzufügen → **Browser**
2. URL: `http://localhost:8080/ausgabe.html`, Breite **1920**, Höhe **1080**
3. „Quelle herunterfahren, wenn nicht sichtbar“ **aus** lassen

Die Ausgabe ist transparent. Bauchbinden liegen über dem Bild, Vollbilder decken alles ab. Die Logo-Ecke, die Spendenstand-Ecke (Betrag mit Skala bis zum Ziel, unten rechts) und die QR-Code-Ecke (unten links) blenden sich hinter Vollbildern automatisch aus. Bauchbinden sind wahlweise linksbündig, mittig oder rechtsbündig (Einstellungen → Bauchbinden, pro Bauchbinde im Editor überschreibbar); eine Ecke, die eine laufende Bauchbinde überdecken würde, blendet sich so lange aus.

## Editor

| Bereich | Was |
|---|---|
| Links | Alle Grafiken. Die Nummer ist die Adresse für Stream Deck. Mit „+ Neu“ legst du eine Grafik an. |
| Mitte | Vorschau (mit Plakat, transparent oder schwarz, Safe-Area, Animation) und Formular: **Speichern**, **Duplizieren**, ↑↓, Verwerfen, Löschen |
| Rechts | Programm-Monitor, **Einblenden** / **Ausblenden**, Kasten **Ecken** (Schalter für Logo, Spendenstand und QR-Code, darunter Häkchen für Skala/Transparent), Kasten **Countdown-Tafel**, Kasten **Spendenstand** („Stand setzen · Zusatzbetrag“ klappt auf) |

- Änderungen gehen erst mit **Speichern** (Strg+S) in die Sendung. „Einblenden“ speichert offene Änderungen vorher automatisch.
- Wird eine Grafik bearbeitet, während sie läuft, ändert sich der Text in der Sendung ohne neue Animation.
- **Standzeit** 0 bedeutet: bleibt stehen, bis du „Ausblenden“ drückst.
- Ein gelber Hinweis erscheint, wenn ein Text aus dem sicheren Bildbereich ragt.
- Gespeichert wird in `daten.json`. Die vorige Fassung liegt jeweils als `daten.backup.json` daneben. Mit **Exportieren** und **Importieren** sicherst du alles als Datei oder bringst es auf einen anderen Rechner.

## Einstellungen

Oben rechts im Editor öffnet **⚙ Einstellungen** eine eigene Seite (`http://localhost:8080/einstellungen.html`) mit allem, was man vor dem Abend einmal einrichtet:

- **Spendenlink** für den QR-Code, **Link als Text** und **Spendenziel**, mit QR-Code zum Testen mit dem Handy
- **Automatischer Spendenstand** (PayPal, betterplace, eigene Quelle), siehe [docs/spendenstand.md](docs/spendenstand.md)
- **Stream Deck**: Download des Companion-Moduls mit Kurzanleitung, dazu die Pfade für Generic HTTP
- **Fußzeile der Vollbilder** (leer = keine Fußzeile) und die OBS-Adresse

Gespeichert wird dort mit eigenem **Speichern** (Strg+S). Grafiken, die im Editor gerade bearbeitet werden, bleiben davon unberührt.

## Übersicht & Ablauf

Oben rechts schaltest du zwischen **Editor** und **Übersicht & Ablauf** um. Die Übersicht zeigt alle Bauchbinden und Vollbilder als Kacheln mit kleiner Vorschau, durchnummeriert in der Reihenfolge des Abends.

- **Reihenfolge ändern:** Kachel an die neue Stelle ziehen oder die Pfeile ◀ ▶ nutzen, dann **Reihenfolge speichern**.
- **Suche:** Das Suchfeld oben (und links in der Liste im Editor) filtert nach Name, Text auf der Grafik, Kürzel oder Nummer. Mehrere Wörter müssen alle vorkommen. Esc leert die Suche.
- **Klick** wählt eine Grafik aus, **Doppelklick** oder „Bearbeiten“ öffnet sie im Editor.
- **Einblenden / Ausblenden** direkt auf jeder Kachel. Die laufende Grafik ist rot markiert.
- **▶ Nächste einblenden** nimmt die Grafik nach der ausgewählten („Als Nächstes“ markiert). So klickst du dich am Abend einfach durch den Ablauf.
- Die Nummer ist auch die Stream-Deck-Nummer (`/api/zeigen/3`). Tasten mit Kürzel oder aus dem Companion-Modul bleiben beim Umsortieren richtig.

## Live-Ansicht

Der dritte Reiter oben rechts, **● Live**, ist für die Sendung gedacht. Oben siehst du alles auf einen Blick: Programm-Monitor mit Restzeit, Ecken (Logo, Spendenstand, QR-Code), Countdown-Tafel und Spendenstand. Darunter liegen alle Grafiken als Karten in Spalten.

- **Klick** auf eine Karte wählt sie vor („Vorgewählt“ unter dem Monitor). **Einblenden** (oder Strg+Enter) bringt sie auf Sendung, **Doppelklick** auf eine Karte ebenso. Doppelklick auf die laufende Karte blendet sie aus, Esc auch.
- **Umsortieren:** Karte am Griff ⋮⋮ in eine andere Spalte oder an eine andere Stelle ziehen. Mit der Tastatur: Karte anwählen, dann Alt + Pfeiltasten.
- **Spalten:** „+ Spalte“ legt eine neue an. Doppelklick auf den Spaltennamen benennt sie um. Über ⋯ lässt sich eine Spalte umbenennen, nach links/rechts schieben oder löschen (ihre Karten wandern in die Nachbarspalte).
- Die Anordnung wird **sofort gespeichert**, auch für andere offene Editoren. Sie ist unabhängig vom Ablauf: Nummern und Stream-Deck-Tasten ändern sich dadurch nicht. Neue Grafiken erscheinen nach dem Speichern in der Spalte der Grafik, die im Ablauf davor steht.

## Grafiktypen

Bauchbinden: Person · Titel/Lied · Opener · Spendenbinde (QR + Stand)
Vollbild: QR-Code · Spendenstand (mit Ziel-Balken) · QR + Stand · Pausentafel · Endtafel. Als Hintergrund gibt es Nachtblau, Goldene Lichter (aufsteigendes Bokeh wie auf der Countdown-Tafel) oder das Plakat unscharf. Neben dem THOMMYS-Logo steht auf Wunsch „zugunsten von“ mit dem Logo von Kinderträume e.V. in Gold (`public/img/kindertraeume.png`, Schalter pro Grafik).

Die **Pausentafel** kann einen Pausen-Countdown zeigen („Weiter in 14:32“, darunter die Uhrzeit). Feld „Pausen-Countdown“: eine Zahl wie `15` zählt 15 Minuten ab dem Einblenden herunter, eine Uhrzeit wie `21:15` bis zu dieser Uhrzeit (Uhr des Grafik-Rechners); leer = ohne. Bei 0 steht dort „Weiter geht’s!“. Die Pausenmusik kommt aus OBS, die Tafel selbst hat keinen Ton.

## Weitere Anleitungen

| Thema | Datei |
|---|---|
| Spendenstand: manuell, PayPal, betterplace, eigene Quelle, von außen setzen, Spendenstand-Ecke | [docs/spendenstand.md](docs/spendenstand.md) |
| Stream Deck: eigenes Companion-Modul, Generic HTTP, Steuerung über das Netzwerk | [docs/stream-deck.md](docs/stream-deck.md) |
| Countdown bis zum Sendebeginn: Minuten oder Uhrzeit, Stream Deck | [docs/countdown.md](docs/countdown.md) |
| Technik: Node.js-Download, Tests, Dateien im Projekt | [docs/technik.md](docs/technik.md) |
| OBS-Stinger (Szenenübergang mit Transparenz) einbinden und neu rendern | [docs/obs-stinger.md](docs/obs-stinger.md) |
