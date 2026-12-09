# Stream Deck (Bitfocus Companion)

## Eigenes Companion-Modul (empfohlen)

Im Ordner `companion-modul` liegt ein eigenes Modul für **Bitfocus Companion 5**: `weihnachtskonzert-grafik-1.8.0.tgz`. Am einfachsten lädst du es in den **Einstellungen** (⚙ oben rechts im Editor) mit „Companion-Modul herunterladen“ herunter, auch auf einem anderen Rechner im Netzwerk. Es hält eine Live-Verbindung zum Grafik-Server und zeigt in Companion immer die aktuellen Bauchbinden und Grafiken als fertige Tasten.

**Installieren (einmalig):**
1. Companion öffnen und links auf **Modules** gehen. Dort das Modul-Paket importieren („Import module package“) und `weihnachtskonzert-grafik-1.8.0.tgz` auswählen.
2. Unter **Connections** die Verbindung **Weihnachtskonzert Grafik** hinzufügen. Rechner `127.0.0.1` und Port `8080` eintragen, wenn alles auf einem PC läuft.
3. Die Verbindung wird grün, sobald der Grafik-Server läuft.

**Tasten belegen:** Unter **Buttons → Presets → Weihnachtskonzert Grafik** stehen die Gruppen *Bauchbinden*, *Vollbild-Grafiken* und *Steuerung & Anzeigen*. Eine Taste einfach aufs Stream Deck ziehen.
- Grafik-Tasten: drücken blendet ein, nochmal drücken blendet aus. Rot, solange live.
- **AUS** blendet alles aus, **LOGO** schaltet die Logo-Ecke (rot, wenn an), **SPENDEN ECKE** den Spendenstand mit Skala in der Ecke und **QR ECKE** den Spenden-QR-Code unten links (rot, wenn an). **SKALA** und **TRANSPARENT** ändern das Aussehen der Spendenstand-Ecke, **QR TRANSPARENT** das des QR-Codes (gold, wenn an). **QR −** und **QR +** machen den QR-Code in 10-%-Schritten kleiner oder größer und zeigen die aktuelle Größe (Modul ab 1.7.0).
- Anzeige-Tasten zeigen, was gerade live ist, und den Spendenstand.

Legst du im Editor eine Grafik an oder benennst sie um, ist sie sofort in den Presets. Belegte Tasten übernehmen neue Namen von selbst. Eine Hilfe steht in Companion direkt beim Modul (Fragezeichen-Symbol).

**Icons:** Jede Taste hat ein kleines Piktogramm im Stil der Marke. Es zeigt in Goldlinien einen Mini-Bildschirm mit der Stelle, an der die Grafik erscheint. Das Piktogramm sitzt oben, der Name hat darunter einen eigenen Bereich mit dunkler Kontur und wird bei langen Namen automatisch kleiner, damit er lesbar bleibt. Eine Übersicht gibt es in `companion-modul/icons/vorschau.png`. Zum Ändern: `companion-modul/icons/generator.html` im Browser öffnen (über einen lokalen Webserver). Die Icons sind dort als SVG beschrieben. Danach die PNGs nach `src/icons.js` übernehmen und das Modul neu bauen.

**Nach einem Update des Moduls:** Companion kopiert das Aussehen einer Taste beim Hineinziehen. Damit schon belegte Tasten das neue Aussehen bekommen, die Tasten einmal neu aus den Presets aufs Stream Deck ziehen. Neue Version im Modules-Bereich importieren und bei der Verbindung die neue Version auswählen, falls Companion nicht von selbst umstellt.

Neu bauen (nur nach Änderungen am Modul, braucht Internet): im Ordner `companion-modul` `npm install` und `npm run package` ausführen. Am besten in einer Kopie außerhalb des NAS-Ordners, damit `node_modules` nicht synchronisiert wird.

## Stream Deck ohne Modul (Generic HTTP)

Falls das Modul nicht passt, geht es auch mit dem eingebauten Companion-Modul „Generic HTTP“. Jede Grafik hat ein festes **Kürzel** (z. B. `thommy`, `opener`), das du im Formular ändern kannst. Tasten sprechen Grafiken über das Kürzel an. Deshalb bleiben sie richtig, auch wenn du die Reihenfolge im Editor änderst. Alle Pfade zum Kopieren stehen in den **Einstellungen** (⚙ oben rechts im Editor) unter „Ohne Modul: Generic HTTP“.

### 1. Verbindung anlegen (einmalig)

In Companion unter **Connections** das Modul **Generic HTTP** hinzufügen. Als Basis-Adresse `http://localhost:8080` eintragen.

### 2. Tasten

Pro Taste eine Press-Aktion **Generic HTTP: GET** mit dem Pfad:

| Taste | Pfad |
|---|---|
| Grafik ein/aus (z. B. Thommy) | `/api/zeigen/thommy?toggle` |
| Alles ausblenden | `/api/aus` |
| Logo-Ecke an/aus | `/api/logo/toggle` |
| Kinderträume-Logo auf Vollbildern an/aus | `/api/partnerlogo/toggle` (auch `/an`, `/aus`) |
| Spendenstand-Ecke an/aus | `/api/spendenecke/toggle` |
| Countdown-Tafel an/aus | `/api/countdown/toggle` |
| Countdown auf 10 Minuten | `/api/countdown/start?minuten=10` |
| QR-Code-Ecke an/aus | `/api/spendenqr/toggle` |
| Skala an/aus | `/api/spendenecke/skala/toggle` |
| Transparent an/aus | `/api/spendenecke/transparent/toggle` |
| QR-Code transparent an/aus | `/api/spendenqr/transparent/toggle` |
| QR-Code größer / kleiner (10 %) | `/api/spendenqr/groesse/plus`, `/api/spendenqr/groesse/minus` |
| QR-Code feste Größe (50–250 %) | `/api/spendenqr/groesse/150`, zurück mit `/api/spendenqr/groesse/standard` |

Ohne `?toggle` blendet die Taste nur ein. Weitere Pfade: `/api/logo/an`, `/api/logo/aus`, `/api/spendenecke/an`, `/api/spendenecke/aus`.

### 3. Rote Taste, solange die Grafik live ist (optional)

1. In Companion unter **Variables → Custom Variables** zwei Variablen anlegen: `wk_live` und `wk_logo`.
2. In den **Einstellungen** unter **Stream Deck** (Generic HTTP aufklappen) das Häkchen **„Zustand an Companion melden“** setzen. Die Adresse bleibt `127.0.0.1:8000`, wenn Companion auf demselben Rechner läuft. Dann **Verbindung testen** und **Speichern**.
3. Pro Taste ein Feedback **internal: Variable: Check value** anlegen: Variable `$(custom:wk_live)`, gleich dem Kürzel (z. B. `opener`), Stil Hintergrund rot. Für die Logo-Taste `$(custom:wk_logo)` gleich `an`.

Der Grafik-Server schreibt bei jeder Änderung das Kürzel der laufenden Grafik in `wk_live` (oder `aus`) und den Zustand der Logo-Ecke in `wk_logo` (`an`/`aus`). Das gilt auch, wenn im Editor oder über die Standzeit ausgeblendet wird.

Der Grafik-Server ist normalerweise nur vom eigenen Rechner aus erreichbar. Läuft Companion auf einem anderen Rechner, startest du mit `start-netzwerk.bat` (Windows) bzw. `start-netzwerk.command` (Mac). Das Fenster zeigt dann die Adresse im Netzwerk an (z. B. `http://192.168.1.20:8080`). Die trägst du in Companion als Basis-Adresse ein. Windows fragt beim ersten Mal, ob Node.js im Netzwerk erreichbar sein darf: für private Netzwerke zulassen. Achtung: Dann kann jeder im Netzwerk die Grafiken steuern.

Zurück zur [Übersicht](../README.md).
