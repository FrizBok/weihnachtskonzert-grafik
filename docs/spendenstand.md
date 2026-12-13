# Spendenstand

Beim ersten Start steht der Spendenstand auf 0 € und es ist kein Spendenziel gesetzt. Eine schon vorhandene `daten.json` behält ihre Werte: dann im Editor `0` eintippen und **Setzen**, und das Ziel in den **Einstellungen** (⚙ oben rechts im Editor) eintragen.

- **Manuell**: neuen Stand eintippen (`12480` oder `12.480`) und „Setzen“. Oder einen beliebigen Betrag hinzufügen bzw. abziehen, auch mit Cent (`37,50`), über „+ Hinzufügen“ / „− Abziehen“ oder die Schnelltasten +10 / +50 …. Die Änderung wird erst übernommen, wenn du sie im Kasten darunter bestätigst (dort steht auch der neue Stand). Ein Betrag, der gerade eingeblendet ist, zählt sichtbar hoch.
- **Manuell dazu** (früher „Zusatzbetrag“): Bar-Spenden, Überweisungen, Spendendose. Dieser Betrag wird immer zum Stand addiert und vom automatischen Abruf nie überschrieben. Ist eine automatische Quelle (PayPal …) eingestellt, landen „+ Hinzufügen“, „− Abziehen“ und die Schnelltasten automatisch hier, der angezeigte Stand ist dann PayPal-Stand + manuell. Im Editor unter „Stand setzen · Manuell dazu“ sieht man den Betrag, kann ihn korrigieren („Setzen“, wirkt sofort) oder mit „Auf 0“ zurücksetzen. Von außen: `/api/spendenstand?zusatz=300`.
- **Abruf ein/aus**: Der PayPal-Link (oder eine andere Quelle) kann schon eingetragen sein, abgerufen wird aber erst, wenn der Schalter **PayPal-Abruf** im Editor beim Spendenstand an ist. Standardmäßig ist er aus, auch nach dem Update. Ausschalten hält den Stand an, der Link bleibt gespeichert. Von außen: `/api/spenden/abruf/toggle` (auch `/an`, `/aus`).
- **Automatisch** (in den **Einstellungen**, ⚙ oben rechts im Editor, unter „Automatischer Spendenstand“):
  - *PayPal-Spendenaktion* (für das Konzert): Quelle „PayPal-Spendenaktion“ wählen und den Link `https://www.paypal.com/pools/c/9uT0sJOxPY` einfügen. Dann „Verbindung testen“ und **Speichern**. Mit „Spendenziel von PayPal übernehmen“ kommt das Ziel (100.000 €) automatisch. „Link auch für den QR-Code nutzen“ lässt alle QR-Codes auf die Spendenaktion zeigen.
    - Der Server liest höchstens einmal pro Minute die öffentliche Seite der Spendenaktion und übernimmt nur den Gesamtbetrag. Namen von Spendern werden nicht gelesen oder gespeichert.
    - Das ist keine offizielle PayPal-Schnittstelle (für Spendenaktionen gibt es keine). Ändert PayPal die Seite oder blockiert die Abfrage, erscheint unter „Automatischer Spendenstand“ ein Fehler. Dann auf „Manuell“ umstellen und den Betrag von Hand eintragen.
    - Neue Spenden erscheinen mit bis zu etwa einer Minute Verzögerung. Am Vorabend einmal testen.
  - *betterplace.org*: Spendenaktion oder Projekt, dazu die ID aus der Adresse
  - *Eigene JSON-Adresse*: eine beliebige URL, die JSON liefert, mit Pfad zum Betrag (z. B. `data.total`) und einem Faktor (`0.01`, wenn der Wert in Cent kommt). Das passt zu eigenen Backends, Google Apps Script und Plattformen mit JSON-API.
  - Erst „Verbindung testen“, dann **Speichern**. Danach ruft der Server im eingestellten Takt ab.
- **Von außen setzen** (z. B. aus Companion, einem Skript oder einem Webhook):
  `GET /api/spendenstand?betrag=12480` · `GET /api/spendenstand?plus=50` · `POST /api/spendenstand {"betrag": 12480}`

## Spendenstand-Ecke (mit Skala)

Ein kleines Feld mit dem aktuellen Spendenstand und einem Fortschrittsbalken bis zum Spendenziel, in einer Ecke der OBS-Ausgabe. Es läuft unabhängig von den Bauchbinden und kann den ganzen Abend stehen bleiben.

- **Ein- und ausblenden**: im Editor rechts mit **Spendenstand-Ecke**, auf dem Stream Deck mit der Taste **SPENDEN ECKE** (Companion-Modul ab 1.3.0, rot, solange an) oder per `GET /api/spendenecke/toggle` (auch `/an` und `/aus`).
- **Standard**: unten rechts, mit Kasten und Skala.
- **Skala** und **Transparent** (ohne Hintergrundkasten, nur Schrift und Balken mit Schatten) lassen sich live umschalten: im Editor im Kasten „Ecken“ mit den Häkchen **Skala** und **Transparent** unter der Spendenstand-Ecke (gold mit ✓ = an), auf dem Stream Deck mit **SKALA** und **TRANSPARENT** (Modul ab 1.4.0) oder per `/api/spendenecke/skala/toggle` und `/api/spendenecke/transparent/toggle` (auch `/an`, `/aus`). Die Wahl wird gespeichert. Der Wechsel ist animiert: Die Skala klappt weich auf und zu (der Balken füllt sich neu), bei Transparent blenden Kasten, Goldkante und Goldstreifen sanft aus und ein.
- **Einstellen** (⚙ Einstellungen → „Spendenstand-Ecke“): welche Ecke, die Überschrift (Standard „Bisher gespendet“), Skala, Transparent und die Ecke für den QR-Code. Die Skala geht von 0 bis zum Spendenziel, mit Strichen bei 25, 50 und 75 %. Ohne Spendenziel zeigt die Ecke nur den Betrag.
- Neue Spenden zählen sichtbar hoch, der Balken wächst mit.
- **QR-Code-Ecke**: der Spenden-QR-Code als kleine Kachel, standardmäßig **unten links**. Darunter steht der kurze Link aus den Einstellungen („Link als Text“, z. B. `thommysgala.de`). Ist das Feld leer, steht nichts darunter. **Transparent** (Editor-Knopf neben „QR-Code-Ecke“, Taste QR TRANSPARENT oder `/api/spendenqr/transparent/toggle`) blendet die helle Kachel weich aus und zeigt den Code in hellen Linien mit dunklem Schatten. Solche invertierten Codes lesen aktuelle iPhone- und Android-Kameras, trotzdem vorher mit dem Handy am Sendebild testen. Ein/aus im Editor mit **QR-Code-Ecke**, auf dem Stream Deck mit **QR ECKE** oder per `/api/spendenqr/toggle`. Sie braucht einen Spendenlink. Würde sie eine laufende Bauchbinde überdecken (je nach Ausrichtung und Breite der Bauchbinde), blendet sie sich so lange aus und kommt danach wieder. Stehen QR-Code und Spendenstand in derselben Ecke, rückt der QR-Code daneben.
- **Größe der QR-Code-Ecke**: 50 bis 250 % (100 % = Code 136 px breit im 1080p-Bild), wirkt sofort und weich animiert. Im Editor mit **−** / **+** neben „QR-Code-Ecke“ (Klick auf die Prozentzahl = zurück auf 100 %), in den Einstellungen mit dem Regler, auf dem Stream Deck mit **QR −** / **QR +** (Modul ab 1.7.0) oder per `/api/spendenqr/groesse/plus`, `/minus`, `/standard` bzw. einer Zahl wie `/api/spendenqr/groesse/150`. Die Größe wird gespeichert. Kachel, Rand und Linktext wachsen mit, die Ecke bleibt verankert.
- Hinter Vollbildern blendet sich die Ecke von selbst aus und kommt danach wieder. Außerdem weicht sie Bauchbinden aus: Würde sie eine laufende Bauchbinde überdecken, blendet sie sich so lange aus. Welche Ecke betroffen ist, hängt von der Ausrichtung ab (links: unten links, rechts: unten rechts, mittig: je nach Breite der Bauchbinde). **Oben rechts** rutscht sie unter die Logo-Ecke, wenn die an ist.

## QR-Code mit Stern

Alle Spenden-QR-Codes (Vollbild, Spendenbinde, QR-Code-Ecke, Vorschau in den Einstellungen) haben in der Mitte einen goldenen Stern. Die Mitte bleibt dafür frei. Die erhöhte Fehlerkorrektur (Stufe Q, bis 25 %) gleicht das aus, der Stern verdeckt nur 5 bis 6 % des Codes. Getestet mit dem PayPal-Link und einem Kurz-Link, normal und transparent. Trotzdem vor der Sendung einmal mit dem Handy am Sendebild scannen.

## QR-Code gestalten

Unter **Einstellungen → QR-Code gestalten** lässt sich der Code selbst zusammenstellen. Die Wahl gilt für alle QR-Codes und wird mit „Speichern“ übernommen.

- **Muster:** Quadrate, Abgerundet, Punkte, Kleine Quadrate, Rauten.
- **Ecken** (die drei großen Erkennungsquadrate): Eckig, Abgerundet, Rund, Blatt.
- **Farben:** fertige Vorschläge oder eigene Hex-Werte für Code, Ecken und Hintergrund, wahlweise mit Verlauf (diagonal oder von oben nach unten), zum Beispiel Grün → Rot.
- **Mitte:** nichts, goldener Stern oder eigenes Logo (PNG, JPG, WebP oder SVG; wird auf höchstens 256 px verkleinert).

Die Vorschau zeigt den Code live. Darunter steht der Kontrast zwischen Code und Hintergrund: ab 4,5 : 1 gut lesbar, ab 3 : 1 knapp (mit mehreren Handys testen), darunter zu schwach. Ein zu schwacher Stil lässt sich nicht speichern, und die Ausgabe würde ihn ohnehin nicht verwenden, sondern auf Nachtblau auf Elfenbein zurückfallen. Ein heller Code auf dunklem Grund wird mit einem Hinweis markiert, weil ältere Handys so etwas manchmal nicht lesen.

Beim transparenten QR-Code wird der Code in der hellen Farbe des Stils gezeichnet, damit er über dem Kamerabild lesbar bleibt.

Zurück zur [Übersicht](../README.md).
