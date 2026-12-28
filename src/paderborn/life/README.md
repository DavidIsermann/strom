# Leben an der Runde „Haxterberg und Almetal“

Laternen, Straßenmöbel, Zäune, Schilder, parkende Autos und Menschen für die Paderborner Strecke. Alle Standorte stehen in [life.json](life.json). Zur Laufzeit lädt das Modul nur die gemeinsamen Porträts der Fußgänger. Fehlen sie, entstehen die Köpfe aus einfacher Geometrie.

## Einbindung

```ts
const level = life.createLevel(course, field)
stages.push(life.streetLights(course, level))
stages.push(life.createStreet(course, level))
stages.push(life.createSigns(course, level))
stages.push(life.createParking(course, level))
stages.push(...(await vegetation(course, field.ground, [...exclusions, ...life.exclusions], step)))
stages.push(life.createPassers(course, level, await portraits))
```

| Datei                                    | Inhalt                                                                                                                                                            |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [level.ts](level.ts)                     | Höhe der gezeichneten Fläche: Dreiecke des Geländes, Querschnitt der Fahrbahn und Nebenstraßen. `field.ground` glättet anders und läge einige Zentimeter daneben. |
| [lamps.ts](lamps.ts)                     | Laternen in drei Bauformen: Aufsatzleuchte in der Altstadt, Mast mit Ausleger an Straßen, niedrige Leuchte an Parkwegen                                           |
| [street.ts](street.ts)                   | Bänke, Körbe, Fahrradbügel, Poller, Tafeln, Haltestellen, Schranken, Überwege, Ampeln, Zäune, Mauern und Cafétische                                               |
| [signs.ts](signs.ts)                     | Ortstafeln und rot-weiße Radwegweiser                                                                                                                             |
| [cars.ts](cars.ts)                       | Parkende Autos mit den Karosserien aus [Eichkamp](../../eichkamp/coachwork.ts)                                                                                    |
| [people.ts](people.ts)                   | Passanten, Läufer, Sitzende und Hunde, gezeichnet von [promenade-people](../../promenade-people/README.md) und [rheinpark](../../rheinpark/README.md)             |
| [exclusions.ts](exclusions.ts)           | Kleine Kreise, in denen keine Kräuter und Sträucher wachsen. Gemessene Bäume entfallen dadurch nicht.                                                             |
| [ranges.ts](ranges.ts), [kit.ts](kit.ts) | Sichtweiten, gemeinsames Material und zusammengefasste Abschnitte                                                                                                 |

## Gemessen und geschätzt

Der Generator behält jeden kartierten Standort bei, solange er frei ist. Liegt er im Fahrkorridor, rückt er quer zur Straße nach außen, im Mittel um 0,28 m und höchstens um 3,2 m. Neben der Fahrlinie bleiben überall mindestens 3,1 m frei. Steht dort ein Haus, ein Stamm oder ein anderer Gegenstand, entfällt das Objekt. Hauswände stammen aus LoD2 und `buildings.json`, Stämme aus `trees.json`.

| Teil                        | Aus Daten                                                                                                                                                                         | Geschätzt                                                                                                                                                                                                      |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 281 Laternen                | 152 Standorte aus OSM (`highway=street_lamp`). Sonst nur entlang gefahrener Wege mit `lit=yes`.                                                                                   | 129 Standorte in üblichen Abständen von 26 bis 38 m, wo der Weg als beleuchtet gilt, aber keine Leuchte kartiert ist. Bauform, Masthöhe und Lichtfarbe.                                                        |
| Bänke, Körbe, Bügel, Tafeln | 134 Bänke, 56 Körbe, 54 Anlagen mit Fahrradbügeln, 28 Tafeln, 15 Poller, 7 Briefkästen, 6 Schranken, 5 Picknicktische. Rückenlehne, Material und Blickrichtung, wo OSM sie nennt. | Bauform. Ohne Angabe schaut eine Bank zur Straße. An knapp jedem zweiten Bügel lehnt ein Rad. Die Tafeln zeigen Farbflächen statt erfundener Texte.                                                            |
| 30 Haltestellen             | Lage, Name und Wartehalle (`shelter=yes`) aus OSM                                                                                                                                 | Maße der Halle                                                                                                                                                                                                 |
| 41 Überwege, 76 Ampelmasten | Lage und Art aus OSM                                                                                                                                                              | Standorte der Masten neben dem Überweg. Die Ampeln der Strecke zeigen immer Grün.                                                                                                                              |
| 139 Zäune und Mauern        | Verlauf aus OSM, zusammen rund 4 km. Höhe der Mauern aus DOM1 minus DGM1.                                                                                                         | Zäune ohne Höhenangabe sind 1,2 m hoch. Von Stützmauern ist nur die Krone zu sehen, weil das Geländeraster keine Stufen kennt.                                                                                 |
| 12 Terrassen                | Gaststätten mit `outdoor_seating` in OSM. Sonnenschirme laut OSM oder Luftbild, am Markt auch die Farbe.                                                                          | Zahl und Anordnung der Tische, die Gäste                                                                                                                                                                       |
| 747 parkende Autos          | **Annäherung.** Die Plätze folgen der Befliegung: Dort stand 2023 etwas von der Größe eines Autos, 0,6 bis 2,3 m hoch, am Rand einer Straße oder auf einer kartierten Parkfläche. | Modell und Farbe. Autos direkt an der Strecke rücken bis zu 2,8 m nach außen und stehen deshalb teils auf dem Gehweg. Die Kennzeichen tragen nur Striche, keine lesbaren Zeichen. In Kreuzungen steht niemand. |
| 6 Ortstafeln                | Lage und Name aus OSM (`traffic_sign=city_limit`)                                                                                                                                 | Die Zeile „Kreis Paderborn“ und die Rückseite folgen den Zeichen 310 und 311 der StVO.                                                                                                                         |
| 37 Radwegweiser             | Lage aus OSM. Bei 21 sind Ziele, Entfernungen und Himmelsrichtungen erfasst, je Arm erscheinen die ersten zwei.                                                                   | 16 Pfosten ohne erfassten Text tragen nur ein Fahrradzeichen.                                                                                                                                                  |
| 219 Menschen, 3 Hunde       | Orte mit Anlass: Markt, Läden, Parks, Haltestellen, Bänke und Wanderwege                                                                                                          | Anzahl, Wege und Aussehen, von Hand in [life_walks.py](../../../tools/paderborn-course/life_walks.py) gewählt                                                                                                  |

Die früheren 17 Schilder aus `places.ts` waren erfunden, etwa „Altenau“ und „Alme“ auf Blau und Wegweiser mit der Aufschrift „PB 3“. Sie sind entfallen, ebenso die Leitpfosten an den Feldwegen. Für beides gab es keine Quelle.

## Kosten

Der Test fährt die Runde in Schritten von 20 m ab und zählt, was die Fahrkamera sieht.

| Größe                                                | Höchstwert | Stelle                 |
| ---------------------------------------------------- | ---------: | ---------------------- |
| Zeichenaufrufe                                       |         21 | km 24,14               |
| Dreiecke                                             |    115.376 | Parkplatz bei km 20,58 |
| Zusätzliche Aufrufe für Schatten an derselben Stelle |          4 | km 24,14               |
| `life.json`                                          |      76 kB | –                      |

Laternen, Möbel und Pfosten sind je 240 m zu einem Mesh zusammengefasst. Drei Detailstufen teilen sich einen Puffer. Gleichzeitig sind höchstens 60 Menschen zu sehen, davon 8 aus der Nähe. Alle Sichtweiten stehen in [ranges.ts](ranges.ts).

## Quellen und Nachbau

- [OpenStreetMap](https://www.openstreetmap.org/copyright), Geofabrik-Auszug vom 27.12.2026, ODbL 1.0. `life.json` steht deshalb unter der ODbL.
- DOM1 und DGM1 von 2023, LoD2 und digitale Orthophotos von Geobasis NRW, [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0). Die Orthophotos dienten dem Abgleich und der Prüfung, ob ein Platz für ein Auto begrünt ist.

```sh
uv run --python 3.12 tools/paderborn-course/life.py CACHE WORK
uv run --python 3.12 tools/paderborn-course/life.py CACHE WORK --check
```

`CACHE` enthält `detmold.osm.pbf` und die Ordner `lod2`, `dgm`, `dom` und `dop`. Er wird nur gelesen. In `WORK` legt der Generator Zwischenstände ab. Nach einer Änderung an Fahrlinie, Häusern, Bäumen oder Nebenstraßen muss er neu laufen.

## Prüfung

```sh
npx vitest run src/paderborn/life --maxWorkers=1
STROM_ASSETS="$PWD/public" STROM_FALLBACK=1 npx vitest run tools/clearance tools/encounters tools/lampenfeld \
  -t 'Haxterberg|haxterberg' --maxWorkers=1
```

Die eigenen Tests prüfen Abstände zu Fahrlinie, Häusern und Autos, den Bodenkontakt, das Budget und die Freigabe des Speichers. `tools/clearance` misst alle festen Teile und jedes Auto am Fahrkorridor und an den Kameras, `tools/encounters` alle Wege der Menschen und Hunde.

**Grenzen:** Hecken (`barrier=hedge`) zeichnet das Vegetationsmodul aus der Befliegung. Wegkreuze und Bildstöcke fehlen. Wege mit `lit=limited` bleiben dunkel. Fahrende Autos gibt es nicht.
