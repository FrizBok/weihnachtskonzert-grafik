# Spendenstand

Beim ersten Start steht der Spendenstand auf 0 € und es ist kein Spendenziel gesetzt. Eine schon vorhandene `daten.json` behält ihre Werte: dann im Editor `0` eintippen und **Setzen**, und das Ziel in den **Einstellungen** (⚙ oben rechts im Editor) eintragen.

- **Manuell**: neuen Stand eintippen (`12480` oder `12.480`) und „Setzen“. Oder einen beliebigen Betrag hinzufügen bzw. abziehen, auch mit Cent (`37,50`), über „+ Hinzufügen“ / „− Abziehen“ oder die Schnelltasten +10 / +50 …. Die Änderung wird erst übernommen, wenn du sie im Kasten darunter bestätigst (dort steht auch der neue Stand). Ein Betrag, der gerade eingeblendet ist, zählt sichtbar hoch.
- **Zusatzbetrag**: zum Beispiel die Spendendose vor Ort. Er wird immer addiert, auch bei automatischer Quelle.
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

Zurück zur [Übersicht](../README.md).
