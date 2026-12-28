# Hafenferne der beiden Stadtrunden

[createHafenferne](../../src/hafenferne/index.ts) liefert für die Rheinrunde (`city`) und die
Löricker Runde (`north`) das Gegenufer am Düsseldorfer Hafen: die Bäume der Lausward und das
Kraftwerk, für die Rheinrunde auch das Land am Rheinbogen westlich des Geländerasters.

```ts
import { createHafenferne } from '../hafenferne'

stages.push(createHafenferne(course, ground.ground))
```

## Kurse und Untergrund

Beide Stadtrunden fahren am Hafen dieselbe Strecke. Bis zum 27.12.2026 galt das Fernufer trotzdem nur
für `city`, die Mole blieb auf der Löricker Runde kahl.

| Kurs | Untergrund westlich von x = −2304 | Gruppe |
| --- | --- | --- |
| Rheinrunde | `rhine.bin` endet dort, das 40-m-Relief schließt an | Relief, 756 Kronen, 30 Baukörper |
| Löricker Runde | `north.bin` reicht bis x = −3584 | 755 Kronen, 30 Baukörper, kein Relief |
| beide mit Ersatzgelände | eigenes Land | 756 Kronen, 30 Baukörper, kein Relief |
| Große Rheinschleife | mindestens 2,39 km von jeder Krone entfernt | leer |
| Havelrunde | Berlin | leer |

Jede Krone steht auf dem Gelände des laufenden Kurses. Auf der Mole (x > −1500, 89 Kronen) stimmen die
Höhen beider Kurse auf 5 cm überein. Weiter westlich weichen sie um bis zu 3,5 m ab, weil das Relief
gröber ist als `north.bin`. Die fehlende Krone (−2319, 914) stünde dort im Wasser. Die Zahlen gelten auch für
das Geländepaket vor dem 27.12.2026 mit der hohen Kaimauer.

## Freiraum am Wasser

Der Streifen zwischen Bäumen und Rhein ist vermessen und bleibt frei. In DOM1 minus DGM1 von 2022
beginnt der Bewuchs über 2 m neben der Buhne erst bei z = 1238 bis 1251, die Bake steht bei
z = 1209. Die nächste Krone ist 54 m von der Bake entfernt. Östlich von x = −955 stehen keine Bäume: Die
Höhen über 5 m gehören dort zur Fußgängerbrücke, der flache Steindamm ab x = −905 ist leer.
Bewuchs unter 5 m ist nicht als Krone erfasst. Quelle ist Geobasis NRW, siehe unten.

## Kronen auf der Hafeneinfahrtsbrücke

DOM1 enthält die Fußgängerbrücke, DGM1 nicht. Im Wald der Lausward sah das Deck deshalb wie eine
Krone aus. Bis zum 27.12.2026 standen drei Bäume darauf:

| Krone (x, z) | Bauteil | Abstand zum Deck | Oberfläche im DOM1 |
| --- | --- | --- | --- |
| −961, 1288 | Westplattform | darauf | auf Deckhöhe, die Brücke selbst |
| −985, 1294 | Westrampe | darauf | auf Deckhöhe, die Brücke selbst |
| −1037, 1296 | Westrampe | 0,4 m neben dem Geländer | Bewuchs, mit dem Deck verschmolzen |

[build.py](build.py) verwirft jetzt jedes Höhenmaximum, das höchstens 1 m neben einem Deck liegt und
dessen Spitze höher ist als 1 m unter dem Gehweg. Niedriger Bewuchs unter der Brücke darf bleiben. Die
Umrisse und Höhen stehen in [decks.ts](decks.ts) und kommen aus
[survey.ts](../../src/handelshafen/survey.ts), also aus der gezeichneten Brücke. Wer sie ändert, erzeugt
`crowns.csv` neu. Die übrigen 756 Kronen, das Relief und die Baukörper blieben dabei bytegleich.

Ein Aussparen des Decks schon im Höhenraster findet dort auch keinen anderen Baum, verändert aber
Gleichstände bei weit entfernten Kronenflächen.

[decks.test.ts](decks.test.ts) prüft die gezeichneten Kronen beider Runden gegen alle Decks. Die
Freiraumprüfung in [sight.test.ts](../handelshafen/sight.test.ts) sieht sie nicht, weil sich die Flächen
erst im Shader an ihren Ort drehen.

## Befund km 1,07 bis 1,43

Rechts der Fahrtrichtung liegt hier kein offenes Wasser. Der Blick geht über den Rhein
auf die Lausward und weiter auf Heerdt. Im Modell fehlten drei Dinge:

- Das [Gelände](../../src/terrain/grid.ts) endet bei x = −2304. Dahinter lief die
  Wasserfläche bis zum Nebel.
- [plantBanks](../../src/world/planting.ts) spart das rechte Ufer für z zwischen −740 und
  1540 aus. Die Lausward blieb damit ohne Bäume.
- [rhine.json](../../src/city/rhine.json) enthält das Kraftwerk Lausward nicht.

Vergleich der höchsten Silhouette jenseits von 400 m, in Grad über Augenhöhe. Für das Modell
zählen Gelände und Stadtgebäude ohne deren Sichtweite von 1.500 m.

| Kilometer | Blick nach rechts | DOM1 | Modell bisher |
| --- | ---: | ---: | ---: |
| 1,07 | 26° | 1,72 (Kraftwerk, 2.252 m) | 0,61 |
| 1,07 | 32° | 0,58 (Bäume, 1.486 m) | −0,07 |
| 1,07 | 35° | 0,69 (Bäume, 1.314 m) | −0,10 |
| 1,127 | 35° | 0,55 (Bäume, 1.278 m) | −0,13 |
| 1,255 | 32° | 0,54 (Bäume, 1.154 m) | −0,14 |
| 1,433 | 38° | 1,84 (Bäume, 570 m) | 0,75 |

Ganz rechts, ab etwa 37° bei km 1,07, öffnet sich der Rhein tatsächlich stromaufwärts.
Diese Lücke bleibt.

## Darstellung

- 756 gemessene Einzelkronen als Flächen, die sich zur Kamera drehen, mit dem vorhandenen
  [Kronenatlas](../../src/fernhain/atlas.ts). Der Atlas entsteht im Speicher.
- Ein gemeinsames Netz aus 40-m-Relief und 30 Baukörpern ab 26 m über dem Wasserspiegel.
- Zwei Zeichenaufrufe, keine Schatten, keine Downloads. Beides ist statisch und immer
  vollständig vorhanden, die Ferne blendet allein der Nebel der Szene aus. Auf der Rheinrunde
  sind es 5.003 Dreiecke, auf der Löricker Runde 1.963.
- Das Relief wird nur gezeichnet, wenn `ground` westlich des Rasters 0 liefert. Das
  Ersatzgelände hat dort eigenes Land. Bäume und Gebäude, die in dessen Wasser stünden,
  entfallen.

## Quellen

Geobasis NRW, [Datenlizenz Deutschland – Zero – Version 2.0](https://www.govdata.de/dl-de/zero-2-0):

- DGM1 und DOM1, Befliegung 2022, Kacheln 340–343/5675–5678
- DOP aus dem WMS `nw_dop_rgb`, 1 m je Pixel
- LoD2-Grundrisse 341/5676, 341/5677 und 342/5675 bis 342/5677, Abruf ab 26.12.2026

Bäume sind Höhenmaxima von DOM1 minus DGM1 mit Grünanteil im Luftbild und Abstand zu
Gebäuden. Die Kronenbreite folgt aus der zugeordneten Kronenfläche. Gebäudehöhen kommen
aus dem DOM1, weil LoD2 Kesselhäuser und Schornstein zu niedrig angibt.

## Reproduktion unter Linux

[build.py](build.py) liest die vorhandenen Caches und lädt nur fehlende LoD2- und
DOP-Kacheln nach `~/.cache/strom-review/hafenferne`. Der Lauf braucht rund zwölf Sekunden
und 0,9 GB RAM. Mit `--check` vergleicht er, statt zu schreiben.

```sh
export OPENBLAS_NUM_THREADS=1 STROM_ASSETS="$HOME/.cache/strom-assets"
nice -n 18 ~/.cache/rheinkurs/.venv/bin/python -B tools/hafenferne/build.py --check
nice -n 18 npx vitest run --maxWorkers=1 src/hafenferne tools/hafenferne
```

`crowns.csv` enthält je Zeile den Ursprung eines 256-m-Quadrats und pro Krone vier
Hexbytes in Metern: X, Z, Höhe, Breite. `relief.txt` enthält je Knoten die Höhe in
Dezimetern (00 = Wasser) und eine Farbe in RGB444. `solids.json` enthält Fußhöhe und
Oberkante in Dezimetern, Farbe und Umriss.

## Grenzen

- Baumarten, Wandfarben und Fenster sind nicht erfasst. Wände tragen die Dachfarbe.
- Die nächsten Kronen an der Hafeneinfahrt stehen rund 130 m vom Weg. Dort sind es
  weiterhin Flächen ohne eigene Tiefe.
- Geprüft ist der Standort der Stämme. Breite Kronen neben der Westrampe ragen als Flächen weiterhin
  über das Geländer.
- Hafenkräne, Freileitungen und die Rauchgasrohre auf den Kesselhäusern fehlen.
- Die Stadtgebäude auf der Lausward erscheinen weiterhin erst ab 1.500 m Kachelabstand.
- Die Wasserspiegelung zeigt das Fernufer nicht.

## Abnahme unter Linux

Die folgende Bildabnahme gilt für die Rheinrunde. Die Löricker Runde ist bisher nur auf der CPU geprüft:
[courses.test.ts](courses.test.ts) vergleicht Bäume und Höhen beider Kurse und hält Buhne und Bake
bei 1.255, 1.405 und 1.430 m frei.

Bei 1.255, 1.330 und 1.433 m wurde die unveränderte Fahrkamera bei 1.600 × 900 Pixeln, Tageslicht und derselben Szenenzeit mit und ohne das Fernufer verglichen. Die Bäume und Baukörper schließen die Lücke in der Silhouette hinter dem Kran. Das Fernufer benötigt an allen drei Stellen zwei weitere Zeichenaufrufe und 5.009 zusätzliche Dreiecke. Die Prüfung der gesamten Rheinrunde mit dem Fernufer ergab bei 4.210 gerenderten Bildern keinen Treffer im Sichtkorridor. Der Bildabstand der beschleunigten Prüfung beschreibt keine Echtzeit-Bildrate. Die näheren Böschungen behandelt [das Deckwerk](../../src/hafenmund/README.md).
