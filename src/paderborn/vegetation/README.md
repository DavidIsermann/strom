# Paderborn · Vegetation und Boden

Bäume, Hecken, Bodenfarben und Bodenpflanzen der Runde [Haxterberg und Almetal](../../paderborn-course/README.md). Jeder Baum steht für eine gemessene Krone. Nur das Unterholz im Wald und die Bodenpflanzen sind innerhalb kartierter Flächen gestreut. Das Modul braucht kein Datenpaket.

`vegetation(course, ground, exclusions, step)` liefert drei Szenen: Wald und Gärten, Hecken und Straßenbäume, Wegrain und Waldboden. `exclusions` sind Kreise `{ x, z, radius }`, in denen nichts wächst. [`ground.ts`](ground.ts) liefert das Material für das [Gelände](../terrain.ts).

## Gemessen und geschätzt

| Teil                      | Gemessen                                                                              | Geschätzt                                                                                                                                  |
| ------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Bäume ab 4 m              | Ort, Höhe und Kronenbreite aus DOM1 minus DGM1                                        | Baumform. Kronen über 72 % der Höhe werden schmaler gezeichnet. Im offenen Land rückt ein Baum bis 1,44 m, damit er weit sichtbar bleibt.  |
| Hecken und Gebüsch        | Ort und Höhe von 1 bis 4,6 m aus DOM1 minus DGM1, grün im Luftbild                    | Form                                                                                                                                       |
| Arten                     | OSM-Angaben zu Gattung und Blattart, soweit eingetragen                               | Alle übrigen, siehe unten                                                                                                                  |
| Unterholz im Wald         | Waldfläche aus OSM und Kronendichte                                                   | Ort, Höhe und Dichte der Sträucher. Unter Kronen sieht das Oberflächenmodell nichts.                                                       |
| Bodenfarbe                | Luftbild in 6 m je Bildpunkt, geglättet, ohne Dächer und Kronen                       | Grundton je Fläche und die Umrechnung von der Aufnahme in die Oberflächenfarbe. Waldboden ist aus der Luft verdeckt und fast ganz gesetzt. |
| Äcker                     | 104 Schläge: Fläche aus OSM, Grenze und Bearbeitungsrichtung aus dem Luftbild         | Kultur nach der Farbe: Stoppel, Getreide, grüne Frucht oder offener Boden. Reihen- und Fahrgassenabstand.                                  |
| Pflaster, Höfe und Gärten | OSM-Flächen. In Siedlungen entscheidet das Grün im Luftbild zwischen Belag und Rasen. | Einheitlicher Belag                                                                                                                        |
| Bodenpflanzen             | Art der Fläche beiderseits des Wegs, alle 6 m in 12 Abständen bis 46 m                | Einzelne Pflanzen und ihre Mischung                                                                                                        |

### Aufnahmedaten

- Oberflächen- und Geländemodell: Laserbefliegung am **09.02.2023** für die nördlichen Kacheln ab 5725, am **10.03.2023** für die Kacheln 5722 bis 5724. Die Laubbäume waren kahl. Die Höhen stimmen, Kronen erscheinen eher zu schmal.
- Luftbild: **25.06.2024** für die meisten Kacheln, **22.08.2024** für 483/5722, 484/5722 und 480 bis 484/5723. Für Kachel 484/5725 ließ sich das Datum nicht abfragen. Die Äcker zeigen deshalb Kulturen des Sommers 2024.

### Kronen und Arten

[`crowns.py`](../../../tools/paderborn-course/crowns.py) sucht Spitzen im Höhenunterschied. Gebäude aus LoD2 und OSM sowie Brücken sind maskiert. Straßen und Parkplätze zählen nicht als Gebüsch, weil dort Autos stehen. Einzelne Bildpunkte wie Leitungen fallen heraus.

[`plants.py`](../../../tools/paderborn-course/plants.py) wählt daraus aus. Bis 120 m vom Weg bleibt jede Krone. Dahinter dünnt der Wald aus, einzeln stehende Bäume bleiben bis 330 m vollständig.

| Zeichen | Form           | Regel                                                                                     |
| ------- | -------------- | ----------------------------------------------------------------------------------------- |
| `L` `I` | Laubbaum       | Regelfall, `I` im Inneren eines Waldes                                                    |
| `T`     | Straßenbaum    | OSM-Baumreihe, kartierter Baum auf Pflaster oder typische Alleegattung wie Linde, ab 11 m |
| `P`     | Säulenpappel   | OSM-Gattung Pappel, sonst nur über 15 m Höhe und schlanker als 1 : 3,6                    |
| `K`     | Nadelbaum      | OSM, sonst dichte Krone im Winterflug und dunkel im Luftbild, mindestens drei beieinander |
| `B`     | Birke          | nur OSM                                                                                   |
| `H` `S` | Hecke, Strauch | gemessenes Gebüsch außerhalb und innerhalb des Waldes                                     |

Von 9.386 Bäumen im gesamten OSM-Ausschnitt gehören 2.612 zu einer gemessenen Krone. Sie übernehmen den Standort aus OSM. Kartierte Bäume ohne Krone werden nicht gezeichnet, sie sind meist jung, klein oder gefällt. Nadelbäume lassen sich aus diesen Daten nicht sicher trennen, ihre Zahl ist eher zu klein. Obstbäume haben keine eigene Form.

### Genauigkeit

[`audit.py`](../../../tools/paderborn-course/audit.py) vergleicht Bäume ab 4 m bis 40 m Abstand vom Weg:

| Wert                                             | Vorher |  Jetzt |
| ------------------------------------------------ | -----: | -----: |
| Bäume unter einer gemessenen Krone               | 55,0 % | 94,7 % |
| davon auch in der Höhe auf 25 % genau            | 13,6 % | 94,3 % |
| Gemessene Kronen mit einem Baum in höchstens 3 m | 21,5 % | 86,9 % |
| Gemessene Kronen mit einem Baum in höchstens 6 m | 44,2 % | 96,2 % |

Plan und Vergleich benutzen dieselbe Kronensuche. Die Tabelle belegt die Übertragung in die App, keine unabhängige Kontrolle im Gelände.

2.426 Pflanzen rücken zur Seite, im Median 2,06 m und höchstens 5,5 m. Sie stünden sonst über der Fahrbahn, auf Nebenstraßen, Gleisen, Brücken oder an Hauswänden. Findet sich im Umkreis kein Platz, entfällt die Pflanze. Der Test prüft den gezeichneten Standort aller Pflanzen gegen Häuser, [Kreuzungen](../crossings/README.md) und Gleise.

## Abstände

Gemessen von der Fahrlinie: Stämme mindestens 7,1 m, unter 11 m Höhe 7,6 m. Sträucher 6,2 m plus das 1,25-Fache ihrer Höhe. Bis 6,7 m bleiben Gräser unter 26 cm und Kräuter unter 19 cm, damit die Zuschauer frei stehen. Der Test prüft jede Pflanze der Runde.

## Sichtweiten und Kosten

| Teil                | Wert                                     | Konstante                              |
| ------------------- | ---------------------------------------- | -------------------------------------- |
| Bodenpflanzen       | 16 bis 46 m, danach verblassen sie       | `RANGE`, `HORIZON` in `scatter.ts`     |
| Dichte am Weg       | 44 Büschel je 6 m und Seite              | `PATCHES` in `scatter.ts`              |
| Puffer              | 61.020 Dreiecke an der vollsten Stelle   | `CAPACITY` in `undergrowth.ts`         |
| Unterholz           | bis 34 m vom Weg, sichtbar bis etwa 86 m | `DENSITY`, `REACH` in `understorey.ts` |
| Reihen und Struktur | bis 155 m                                | `NEAR_DETAIL` in `ground.ts`           |

Wald und Straßenbäume verwenden die Stufen von [Grunewald](../../grunewald/README.md) und [Nordrunde](../../nordgruen/README.md) unverändert. Die Bildrate auf einem Apple M1 ist noch nicht gemessen.

## Dateien

- `../trees.json`: 48.288 Pflanzen in Blöcken von 128 m, acht Zeichen je Pflanze. Ort und Höhe in Dezimetern, Kronenbreite in halben Metern, Art.
- `ground.webp`: 1392 × 1536 Bildpunkte zu 6 m. Der Alphakanal trennt Belag, Acker, Gras und Wald. Kann der Browser das Bild nicht lesen, färbt das 24-m-Raster aus `relief.json` den Boden.
- `fields.json`: Umriss, Kultur und Richtung der Äcker.
- `roadside.json`: Flächenart entlang des Wegs, zuerst links, dann rechts.

## Neu berechnen

`.cache/pb` enthält `dgm/`, `dom/`, `lod2/`, `dop/` und `paderborn.osm.pbf`. `prepare.py` der Fahrlinie lädt davon nur das DGM1, acht Kacheln DOM1 und den OSM-Auszug. Die übrigen Kacheln für Ost 478 bis 486 und Nord 5722 bis 5731 kommen vom selben Anbieter. Das Luftbild liegt mit 0,5 m je Bildpunkt als `dop_32_<Ost>_<Nord>.jpg` vor. Die beiden anderen Ordner sind Arbeitsordner.

```sh
uv run --python 3.12 tools/paderborn-course/overview.py .cache/pb-luftbild
uv run --python 3.12 tools/paderborn-course/crowns.py .cache/pb .cache/pb-gruen
uv run --python 3.12 tools/paderborn-course/cover.py .cache/pb .cache/pb-luftbild .cache/pb-gruen
uv run --python 3.12 tools/paderborn-course/plants.py .cache/pb .cache/pb-gruen
uv run --python 3.12 tools/paderborn-course/audit.py .cache/pb .cache/pb-gruen src/paderborn/trees.json
npx vitest run src/paderborn/vegetation
STROM_ASSETS="$PWD/public" STROM_FALLBACK=1 npx vitest run tools/clearance -t Haxterberg
```

Nach einer Änderung an Gebäuden, Nebenstraßen (`streets.json`) oder Kreuzungen läuft `plants.py` erneut. Nach einer Änderung der Fahrlinie muss auch `roadside.json` neu entstehen, weil es ihre Meter zählt. Bodenbild und Äcker hängen nicht an einzelnen Metern.

## Quellen

- [DOM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dom1_tiff/dom1_tiff/), [DGM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dgm1_tiff/dgm1_tiff/), [LoD2](https://www.opengeodata.nrw.de/produkte/geobasis/3dg/lod2_gml/lod2_gml/) und [digitale Orthophotos](https://www.wms.nrw.de/geobasis/wms_nw_dop?SERVICE=WMS&REQUEST=GetCapabilities) von Geobasis NRW, [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0).
- Flächen, Wege und Einzelbäume: © OpenStreetMap-Mitwirkende, [ODbL 1.0](https://www.openstreetmap.org/copyright). Die JSON-Dateien und `ground.webp` sind davon abgeleitet.
