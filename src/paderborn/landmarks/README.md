# Wahrzeichen von Paderborn, Borchen und Wewer

Das Modul baut die Orte, an denen man die Strecke „Haxterberg und Almetal“ ohne Schild erkennt: Hoher Dom, Gaukirche, Markt mit Neptunbrunnen, die Kirchen im Blickfeld und Schloß Hamborn. Es ersetzt die früheren Turmkegel aus `places.ts`. Alle Formen entstehen beim Aufbau aus eigener Geometrie. Zur Laufzeit wird nichts geladen.

## Einbindung

```ts
import { createPaderbornCity } from '../paderborn/city'
import { createLandmarks, exclusions } from '../paderborn/landmarks'

stages.push(await createPaderbornCity(course, field.ground, exclusions, signal))
stages.push(createLandmarks(course, field))
```

- `exclusions` enthält Kreise in Kurskoordinaten. Ein Haus entfällt, wenn sein Mittelpunkt oder der Mittelpunkt eines seiner LoD2-Teile in einem Kreis liegt. Große Bauten mit engen Nachbarn haben deshalb viele kleine Kreise statt eines großen. `replaced` in [town.ts](../town.ts) wendet diese Regel auf eine Zeile aus `buildings.json` an. Die letzten drei Kreise treffen die OSM-Umrisse von Dom, Gleseker-Haus und Michaelskloster.
- Höhen sind absolut, als NHN minus 100 m. Nur Haussockel, Türen und Brunnen folgen `field.ground`.
- `setDusk` erhellt Wohn- und Ladenfenster. Kirchenfenster bleiben dunkel. Turmkopf des Doms und Achteck der Gaukirche sind warm angestrahlt. Farbiges Licht von Veranstaltungen fehlt absichtlich.

| Datei                                                | Inhalt                                                              |
| ---------------------------------------------------- | ------------------------------------------------------------------- |
| [bake.py](bake.py), [shells.json](shells.json)       | Wände und Dächer aus LoD2, Traufen und Firste an das DOM1 angepasst |
| [shell.ts](shell.ts)                                 | baut diese Hüllen und setzt Bauteile auf eine Wand                  |
| [openings.ts](openings.ts), [paints.ts](paints.ts)   | Maßwerk, Rosen, Klangarkaden, Sprossenfenster, Figuren und Farben   |
| [dom.ts](dom.ts), [markt.ts](markt.ts)               | Dom, Gaukirche, Markthäuser, Neptunbrunnen, Diözesanmuseum          |
| [churches.ts](churches.ts), [hamborn.ts](hamborn.ts) | übrige Kirchen und Schloß Hamborn                                   |
| [dusk.ts](dusk.ts)                                   | Dämmerung                                                           |

`uv run src/paderborn/landmarks/bake.py CACHE` erzeugt die Hüllen neu, `--check` vergleicht nur. `CACHE` enthält die Ordner `lod2` und `dom` von Geobasis NRW und wird nur gelesen.

## Warum nicht einfach LoD2?

Die LoD2-Dächer sind in Paderborn zu niedrig. Beim Domturm fehlen 17 m, bei den Quergiebeln des Langhauses 2,4 m. Grundriss und Dachform stammen deshalb aus LoD2, Traufe und First je Bauteil aus einer robusten Anpassung an das DOM1. Schlanke Türme sind im 1-m-Raster zu grob. Ihre Höhen stehen als abgelesene Werte in `FIXED`, die Helme sind von Hand gebaut.

## Position und Restabweichung

Senkrechter Vergleich des fertigen Modells mit dem DOM1 im 0,5-m-Raster, nur Zellen über Dachhöhe. „Median“ ist der mittlere Betrag der Abweichung. Ausreißer liegen an Wandkanten, Gesimsen und unter Bäumen.

| Ort                   | Turm oder Mitte (x / z)         | Alt in `places.ts` | Median | unter 1 m | unter 2 m | Spitze Modell / DOM1 |
| --------------------- | ------------------------------- | ------------------ | -----: | --------: | --------: | -------------------- |
| Hoher Dom             | 229,95 / 464,2                  | 233 / 455          | 0,53 m |      71 % |      86 % | 102,6 / 101,8        |
| Gaukirche             | 292,0 / 549,2                   | 300 / 541          | 0,35 m |      82 % |      91 % | 61,0 / 61,0          |
| Markt                 | –                               | –                  | 0,39 m |      76 % |      87 % | 39,5 / 39,8          |
| Abdinghofkirche       | 68,1 / 476,6 und 489,3          | 71 / 478, 74 / 492 | 0,23 m |      85 % |      90 % | 50,3 / 50,2          |
| Michaelskloster       | 101 / 325                       | –                  | 0,30 m |      90 % |      94 % | 26,8 / 27,0          |
| Alexius, Bartholomäus | 136 / 456, 266 / 428            | –                  | 0,40 m |      87 % |      94 % | 33,4 / 33,6          |
| Marktkirche           | 141 / 750 (Giebel)              | 139 / 781          | 0,60 m |      73 % |      90 % | 60,4 / 60,2          |
| Busdorfkirche         | 591,0 / 470,8                   | –                  | 0,50 m |      80 % |      86 % | 71,0 / 70,0          |
| Herz-Jesu-Kirche      | −451,6 / 848,1                  | −459 / 857         | 0,84 m |      55 % |      78 % | 78,0 / 74,7          |
| Schloß Hamborn        | 1.331,1 / 6.760,8               | unverändert        | 0,37 m |      81 % |      91 % | 109,1 / 109,5        |
| Nordborchen           | −2.042,6 und −2.031,7 / 6.093,4 | −2.035 / 6.073     | 0,18 m |      90 % |      94 % | 69,0 / 68,3          |
| Kirchborchen          | −1.683,3 / 7.157,0              | –                  | 0,71 m |      62 % |      84 % | 67,9 / 67,8          |
| Wewer                 | −3.762,1 / 4.207,0              | −3.757 / 4.209     | 0,45 m |      73 % |      85 % | 61,5 / 60,9          |

Die Spitzen sind ohne Kreuz und Wetterfahne angegeben. Das DOM1 trifft eine schmale Spitze selten genau, deshalb liegen die Helme bis zu 1 m höher. Bei Herz Jesu sind es 3,3 m, dort ist die Spitze aus der Neigung des Helms verlängert.

Den achteckigen Helm auf der Marktkirche, den das alte Modell zeigte, gibt es nicht. Am Stephanus-Bau in Kirchborchen und an den kleineren Kapellen, die von der Strecke verdeckt sind, bleibt das allgemeine Stadtmodell zuständig.

## Gemessen und geschätzt

| Ort            | Gemessen (LoD2, DOM1, Luftbild)                                                                                                                                          | Geschätzt nach freien Fotos                                                                                                                           |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dom            | Turmkörper 14,1 × 14,8 m, Helm, vier Giebel und Ecktürmchen, runde Treppentürme, Quergiebel, Querhaus, Chor, Dachreiter, Paradies, Verteilung von grünem und grauem Dach | Zahl und Höhe der Klangarkaden, Rose, Uhren, Teilung des Maßwerks, Giebelschmuck, Fialen, Bogenstellung des Paradieses                                |
| Gaukirche      | Achteck, Helm, Schiff, Lage der Westfront                                                                                                                                | Säulenordnung, Figur in der Nische, Strahlenkranz, Portal                                                                                             |
| Markt          | Grundrisse, Traufen, Firste, Mansarde und Quergiebel, Lage des Brunnens                                                                                                  | Fensterachsen, Umriss der Schweifgiebel, Läden, Balkone, Gauben, Brunnenfigur, Fensterlage am Museum, Fenster und Tür an der Gassenseite von Markt 10 |
| Kirchen        | Körper, Dächer, Türme, Lage der Fassaden                                                                                                                                 | Fenster, Gesimse, Portale, Voluten, Kreuze                                                                                                            |
| Schloß Hamborn | Flügel, Quergiebel, drei Türme, Terrasse, Vordach über dem Portal (4,4 × 5,1 m, Oberkante 94,95)                                                                         | Fensterachsen, Staffeln des Südgiebels, Glockenhauben mit Laterne, Fachwerk am Treppenturm, Säulen und Stufen, Gauben, Uhr                            |

Farben sind durchweg nach Fotos bei bedecktem Himmel geschätzt.

**Bewusste Abweichungen, damit Fahrkorridor und Fotokamera frei bleiben:**

- Die Gasse hinter dem Markt ist bei Meter 665 bis 672 enger als der Korridor. Zwei Hausecken sind deshalb zurückgenommen: Markt 10 um 0,68 m, das Pfarrhaus gegenüber um 1,33 m. Alle anderen Ecken stehen auf dem vermessenen Grundriss. Die Werte stehen als `corners` in [markt.ts](markt.ts).
- Foto- und Seitenkamera rücken in der Gasse und neben dem Brunnen näher an das Rad, siehe `photoCamera.ts` und `rideCamera.ts` in `src/world`. Dafür hat das Brunnenbecken seinen echten Radius von 4,55 m.
- Der flache Mittelrisalit von Markt 8 (0,6 m) ist in der ebenen Front aufgegangen.

**Weggelassen, weil nicht ausreichend belegt:** Fenster an der Ostseite des Domchors, Fenster der Alexius- und der Bartholomäuskapelle, Fenster an den Schiffen von Busdorf, Kirchborchen und Wewer, Schornsteine. Die Stützmauer vor dem Domturm, der Kump am Liboriberg und die Gartenmauer am Michaelskloster sind auf Fotos zu sehen, aber noch nicht vermessen. Die Rückseiten am Markt, auch die von Markt 10, sind glatte Wände.

## Was man vom Rad aus sieht

Sichtstrahlen durch das DOM1 aus Kamerahöhe, Blick nach vorn ±48°. Danach ist der Aufwand verteilt.

| Ort             | Streckenmeter    | Größte Höhe im Bild |
| --------------- | ---------------- | ------------------: |
| Gaukirche       | 592–648          |                 48° |
| Domturm         | 120–168, 312–496 |                 40° |
| Schloß Hamborn  | 8.728–8.744      |                 34° |
| Michaelskloster | 320–328          |                 29° |
| Wewer           | 17.448–17.576    |                3,7° |
| Nordborchen     | 13.984–14.088    |                1,5° |
| Kirchborchen    | 13.328–13.352    |                0,9° |
| Busdorf         | kurz, sehr fern  |                0,6° |
| Herz Jesu       | kurz, sehr fern  |                0,1° |

Abdinghofkirche, Marktkirche, Alexius- und Bartholomäuskapelle sind in Wirklichkeit aus dieser Kamera von Häusern verdeckt. Sie haben Umriss und Hauptfassade, aber wenig Nahdetail.

## Kosten

Je Ort ein Netz und ein Zeichenaufruf, alle mit demselben Material und einer Textur von 256 × 256 Punkten. Die Dreiecke liegen in einem Indexpuffer nach Wichtigkeit sortiert, beim Wechsel der Stufe ändert sich nur der sichtbare Bereich. Die Sichtweiten stehen in `ranges` in [index.ts](index.ts).

| Ort                         |    nah | mittel |  fern |
| --------------------------- | -----: | -----: | ----: |
| Hoher Dom                   | 19.240 | 14.070 | 5.376 |
| Gaukirche und Gleseker-Haus |  4.777 |  3.285 | 2.417 |
| Markt und Neptunbrunnen     |  6.648 |  5.542 | 2.712 |
| Abdinghofkirche             |  3.269 |  1.861 | 1.781 |
| Michaelskloster             |  1.429 |  1.109 | 1.021 |
| Alexius und Bartholomäus    |    233 |    233 |   233 |
| Marktkirche                 |  1.985 |  1.617 | 1.489 |
| Busdorfkirche               |  1.493 |  1.133 | 1.133 |
| Herz-Jesu-Kirche            |  2.781 |  2.381 | 1.501 |
| Schloß Hamborn              |  9.043 |  7.769 | 4.379 |
| Nordborchen                 |  1.700 |  1.166 | 1.110 |
| Kirchborchen                |  1.677 |  1.077 | 1.077 |
| Wewer                       |    751 |    607 |   607 |

Am teuersten ist Meter 540 mit rund 39.000 Dreiecken und 9 Zeichenaufrufen, ohne die zusätzlichen Aufrufe der Schattenkarte. Alle Puffer zusammen belegen 3,2 MB. Die Bildrate auf einem Apple M1 ist noch nicht gemessen.

## Quellen

- Geobasis NRW: [3D-Gebäudemodell LoD2](https://www.opengeodata.nrw.de/produkte/geobasis/3dg/lod2_gml/), [DOM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dom1_tiff/) und [Digitale Orthophotos](https://www.opengeodata.nrw.de/produkte/geobasis/lusat/akt/dop/), abgerufen im Dezember 2026, [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0).
- © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/): Hausnummern am Markt und Lage des Brunnens.
- [Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:Paderborn), Fotos zu Dom, Markt, Kirchen und Schloß Hamborn. Nur zum Vergleich von Umriss, Gliederung und Farbe. Kein Bild ist enthalten, nachgezeichnet oder als Textur verwendet.
