# Stinger-Übergang für OBS

Fertige Datei: **`obs/stinger.webm`** (1920×1080, 60 fps, 1,5 s, VP9 mit Transparenz).

Ablauf: Ein Nachthimmel-Vorhang mit goldener Kante fährt schräg von links ins Bild, in der Mitte
erscheint kurz „THOMMYS *Weihnachtskonzert*“, dann fährt der Vorhang nach rechts wieder raus.
Zwischen **620 ms und 880 ms** ist das Bild komplett bedeckt, dort schaltet OBS die Szene um.

## In OBS einrichten

1. Im Dock **Szenenübergänge** auf **+** klicken → **Stinger** → Name z. B. „Weihnachten“.
2. **Videodatei:** `obs/stinger.webm` aus dem Repo-Ordner wählen.
3. **Übergangspunkt-Typ:** *Zeit (Millisekunden)*, **Übergangspunkt: `750`**.
4. **Track-Matte** aus lassen. **Audio-Überblendung:** egal (die Datei hat keinen Ton).
5. Rechts im Dock als aktiven Übergang auswählen. Die Dauer-Angabe darunter ignoriert OBS bei
   Stingern, es zählt die Videolänge.

Tipp: Mit Rechtsklick auf eine Szene → **Übergang überschreiben** lässt sich der Stinger auch nur für
bestimmte Szenenwechsel nutzen (z. B. Pause → Bühne) und sonst ein normaler Schnitt.

Falls die Datei in OBS schwarz statt durchsichtig erscheint: OBS auf aktuellen Stand bringen
(VP9-Transparenz kann OBS seit Version 26). Alternativ die ProRes-Fassung rendern (siehe unten).

## Neu rendern

Die Animation steckt in `tools/stinger/stinger.html` (Farben, Schriften und Sterne wie bei den
Bauchbinden). Zum Anschauen die Datei einfach im Browser öffnen, `?t=750` zeigt ein Standbild.

```
npm i --no-save playwright && npx playwright install chromium   # einmalig
node tools/stinger/render.js            # -> obs/stinger.webm
node tools/stinger/render.js --mov      # zusätzlich obs/stinger.mov (ProRes 4444, ca. 80 MB)
node tools/stinger/render.js --fps 30   # andere Bildrate
```

Braucht außerdem `ffmpeg` im PATH. Wer die Zeiten in `stinger.html` ändert (`REIN`, `RAUS`,
`UEBERGANG`), muss den Übergangspunkt in OBS anpassen; das Skript gibt ihn am Ende aus.
