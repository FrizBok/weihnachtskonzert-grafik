# Intro (Opener) für den Beginn der Übertragung

Fertige Dateien im Ordner `obs/` (1920×1080, 60 fps, VP9 mit Transparenz, ohne Ton):

| Datei | Länge | Inhalt |
|---|---|---|
| `obs/intro-kurz.webm` | 12 s | Nachtblau mit goldenen Lichtpunkten (Bokeh), „THOMMYS Weihnachtskonzert“, Benefiz-Gala, Datum und Ort |
| `obs/intro-lang.webm` | 20 s | gleicher Ablauf, ruhiger, Schriftzug steht länger |
| `obs/intro-plakat.webm` | 12 s | wie kurz, Hintergrund ist das unscharfe Plakat |

Stil wie das Intro vom Vorjahr: goldene Lichtpunkte in Unschärfe, die langsam nach oben treiben, großes
„THOMMYS“ in Gold, „Weihnachtskonzert“ in weißer Schreibschrift darüber, „BENEFIZ-GALA“ gesperrt in Gold.

Ablauf: Aufblenden aus Schwarz → „THOMMYS“ leuchtet auf → „Weihnachtskonzert“ wird von links nach rechts
geschrieben → Benefiz-Gala, Goldlinie, Datum und Ort → Lichtreflex über den Schriftzug → am Ende fährt die Goldkante wie beim Stinger durchs Bild und **gibt den Hintergrund frei**
(das letzte Bild ist komplett durchsichtig).

## In OBS einrichten

Am einfachsten liegt das Intro direkt über der ersten Kamera-Szene, dann deckt die Goldkante am Ende das
Konzert auf:

1. In der Start-Szene (z. B. Bühne) **+** → **Medienquelle** → Name „Intro“.
2. **Lokale Datei:** `obs/intro-kurz.webm` (oder eine andere Variante).
3. **Wiederholen** aus, **Wiedergabe neu starten, wenn Quelle aktiv wird** an,
   **Nichts anzeigen, wenn die Wiedergabe endet** an.
4. Die Quelle in der Liste ganz nach oben schieben.

Zum Start der Sendung die Quelle sichtbar schalten (Auge) oder auf die Szene wechseln. Alternativ eine
eigene Szene „Intro“ anlegen und nach dem Intro mit dem Stinger auf die Bühne schalten. Musik zum Intro
kann als eigene Audioquelle dazugelegt werden.

## Neu rendern

Die Animation steckt in `tools/intro/intro.html`, Texte stehen oben in `TEXT`, die Zeiten je Variante in
`VARIANTEN`. Zum Anschauen die Datei im Browser öffnen, `?v=lang` wählt die Variante, `?t=6000` zeigt ein
Standbild bei 6 s.

```
npm i --no-save playwright && npx playwright install chromium   # einmalig
node tools/intro/render.js                                      # -> obs/intro.webm (Variante kurz)
node tools/intro/render.js --variante lang --name intro-lang    # Variante: kurz|lang|plakat
node tools/intro/render.js --mov                                # zusätzlich ProRes 4444 (groß)
```

Braucht `ffmpeg` im PATH. Ein Durchlauf dauert einige Minuten (jedes Bild wird einzeln gerendert).
