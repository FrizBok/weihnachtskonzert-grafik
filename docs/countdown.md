# Countdown bis zum Sendebeginn

Eine Vollbild-Tafel im Stil des Intros (Nachtblau mit goldenen Lichtpunkten, „THOMMYS Weihnachtskonzert
Benefiz-Gala“) mit großer Uhr, die bis zum Start herunterzählt. Bei 00:00 erscheint „Gleich geht’s los“,
die Tafel bleibt stehen, bis du sie ausblendest.

## Im Editor (rechte Spalte „Sendung“)

1. **Minuten** oder **Uhrzeit** wählen und den Wert eintragen (z. B. `10` oder `18:00`).
2. Optional die **Überschrift** über der Uhr ändern (Standard: „Die Übertragung beginnt in“).
3. **Bestätigen** (oder Enter). Erst jetzt wird die Zeit übernommen. Läuft der Countdown schon in der
   Ausgabe, springt er sofort auf die neue Zeit. Solange etwas geändert, aber nicht bestätigt ist,
   steht ein gelber Hinweis unter den Feldern.
4. **Countdown-Tafel** schaltet die Tafel in der Ausgabe ein und aus.

Bei „Minuten“ startet jedes Bestätigen die Zeit neu. Bei „Uhrzeit“ zählt der Countdown bis zu dieser Uhrzeit
auf dem Rechner, auf dem der Grafik-Server läuft; eine Uhrzeit, die heute schon vorbei ist, wird abgelehnt.

Die Tafel liegt unter allen anderen Grafiken: Bauchbinden und Vollbilder lassen sich darüber einblenden.
Logo-Ecke und Spendenstand-Ecke blenden sich aus, solange die Tafel steht.

## Stream Deck / Companion

Im Companion-Modul (ab 1.5.0) gibt es die Gruppe **Countdown**: eine Taste für die Tafel, die die Restzeit
anzeigt, und Tasten „5 / 10 / 15 MIN“, die den Countdown sofort stellen. Die Aktion **Countdown stellen**
nimmt auch eine feste Uhrzeit. Variablen: `countdown` (Restzeit), `countdown_bis`, `countdown_tafel`.

Ohne Modul (Generic HTTP, GET):

| Taste | Adresse |
|---|---|
| Tafel an/aus | `/api/countdown/toggle` (auch `/an`, `/aus`) |
| Countdown auf 10 Minuten | `/api/countdown/start?minuten=10` |
| Countdown bis 18:00 und Tafel einblenden | `/api/countdown/start?uhrzeit=18:00&an=1` |
| Restzeit abfragen | `/api/countdown` → `{ziel, rest, an}` |

## Zusammen mit dem Intro

Typischer Ablauf: Countdown-Tafel vor dem Start, bei 00:00 das Intro (`obs/intro-*.webm`, siehe
[obs-intro.md](obs-intro.md)) abspielen, dabei die Tafel ausblenden. Das Intro endet mit der Goldkante und
deckt die Bühne auf.
