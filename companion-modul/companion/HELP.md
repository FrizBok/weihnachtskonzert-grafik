## Weihnachtskonzert Grafik

Steuert den Grafik-Editor von Thommys Weihnachtskonzert (Bauchbinden und Vollbild-Grafiken in OBS).

### Einrichten

1. Den Grafik-Server starten (`start.bat` bzw. `start.command`).
2. Hier **Rechner (IP)** und **Port** eintragen. Läuft alles auf einem Rechner: `127.0.0.1` und `8080`.
3. Läuft der Grafik-Server auf einem anderen Rechner, muss er mit `start-netzwerk.bat` (Windows) bzw. `start-netzwerk.command` (Mac) gestartet werden.

### Tasten

Unter **Presets** stehen immer die aktuellen Grafiken aus dem Editor:

- **Bauchbinden** und **Vollbild-Grafiken**: eine Taste pro Grafik. Drücken blendet ein, nochmal drücken blendet aus. Solange die Grafik live ist, ist die Taste rot.
- **Steuerung & Anzeigen**: AUS (alles ausblenden), LOGO (Logo-Ecke), KINDERTRÄUME (Logo von Kinderträume e.V. neben THOMMYS auf den Vollbildern; aus = THOMMYS mittig), SPENDEN ECKE (Spendenstand mit Skala in einer Ecke), QR ECKE (Spenden-QR-Code, Standard unten links), SKALA und TRANSPARENT (Aussehen der Spendenstand-Ecke) sowie QR TRANSPARENT (QR-Code ohne Kachel), gold = an, QR − und QR + (Größe der QR-Code-Ecke, zeigt die aktuelle Größe), Anzeige „was ist live?“ und Spendenstand.
- **Countdown**: Countdown-Tafel ein/aus (die Taste zeigt die Restzeit) und Tasten, die den Countdown auf 5, 10 oder 15 Minuten stellen.

Neue oder umbenannte Grafiken erscheinen automatisch. Auf Tasten, die schon belegt sind, ändert sich der Name von selbst mit.

### Aktionen

- **Grafik einblenden / umschalten**: Grafik wählen, Verhalten „Umschalten“ oder „Nur einblenden“
- **Alles ausblenden**
- **Logo-Ecke**: Umschalten, Einblenden oder Ausblenden
- **Kinderträume-Logo (Vollbilder)**: Umschalten, Einblenden oder Ausblenden
- **Spendenstand-Ecke**: Umschalten, Einblenden oder Ausblenden. Welche Ecke, steht in den Einstellungen des Grafik-Servers.
- **Countdown-Tafel**: Umschalten, Einblenden oder Ausblenden
- **Countdown stellen**: in X Minuten oder um eine feste Uhrzeit (HH:MM), optional Tafel gleich einblenden. Wirkt sofort, wie „Bestätigen“ im Editor.
- **QR-Code-Ecke**: Umschalten, Einblenden oder Ausblenden
- **Spenden-Ecken: Skala / Transparent**: Skala mit Spendenziel, transparenten Stil der Spendenstand-Ecke oder transparenten QR-Code umschalten, ein- oder ausschalten
- **QR-Code-Ecke: Größe**: größer oder kleiner in 10-%-Schritten, feste Größe (50 bis 250 %) oder zurück auf 100 %

### Feedbacks

- **Grafik ist live**: für eine bestimmte Grafik
- **Irgendeine Grafik ist live**: optional nur Bauchbinden oder nur Vollbilder
- **Logo-Ecke ist an**
- **Kinderträume-Logo ist an**
- **Spendenstand-Ecke ist an**
- **QR-Code-Ecke ist an**
- **Spenden-Ecken: Skala / Transparent ist an**
- **Countdown-Tafel ist an**

### Variablen

`live_name`, `live_kuerzel`, `live_typ`, `logo`, `kindertraeume`, `spendenecke`, `spendenqr`, `qr_groesse` (z. B. 120 %), `countdown` (Restzeit, z. B. 12:34), `countdown_bis` (Zielzeit), `countdown_tafel`, `spendenstand`, `spendenstand_zahl`, `verbunden` sowie `name_<kürzel>` für jede Grafik.
