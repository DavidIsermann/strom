# Traditionsbus · Linie 218 Richtung Pfaueninsel

Eigenes Modell eines Büssing DE der BVG im Zustand der Serie DE 72. Das Modul enthält nur das Fahrzeug. Wegführung, Haltestelle, Position und Sichtbarkeit liegen bei der aufrufenden Szene.

```ts
const bus = createTraditionsbus()
bus.update(travelM, dusk, open) // open ist optional: 0 geschlossen, 1 geöffnet
bus.dispose()
```

Ursprung mittig zwischen den Achsen auf der Fahrbahn, vorwärts −Z, rechts für den Fahrer +X, alle Maße in Metern. `traditionsbusDimensions` exportiert die Werte. `root` muss beim Aufruf von `lamplight(stages, …)` bereits in einer Stage hängen, damit Laternen und Radlicht den Lack erreichen.

| Maß                                |                               Wert | Herkunft                                |
| ---------------------------------- | ---------------------------------: | --------------------------------------- |
| Länge × Breite × Höhe              |             11,165 × 2,50 × 4,04 m | belegt                                  |
| Achsstand                          |                             5,80 m | geschätzt, etwa ±0,15 m                 |
| Überhang vorn / hinten             |                     2,60 / 2,765 m | geschätzt, Summe aus der belegten Länge |
| Außenkante Spiegel ab Mitte        |                            1,455 m | geschätzt                               |
| **Mitte Vordertür ab Modellmitte** | **4,45 m nach vorn**, x = +1,226 m | geschätzt                               |
| Türöffnung                         |   1,24 × 1,78 m, Unterkante 0,42 m | geschätzt                               |
| Reifenradius                       |                            0,522 m | geschätzt                               |

Nur die vordere Tür öffnet. Vier Blätter falten paarweise nach innen, außen ragt nichts über den Türrahmen. `open` ist linear im Faltwinkel. Das weiche Anfahren und Abbremsen der Bewegung gibt die Szene vor.

## Vorbild

- **Belegt:** [Technische Daten](https://www.traditionsbus.de/Fahrzeuge/daten_de_frre.htm) und [Wagen 2437](https://www.traditionsbus.de/Fahrzeuge/de_2437_frre.htm) der AG Traditionsbus, [Einsatz auf der Linie 218 seit 2000](https://www.traditionsbus.de/Veranstaltungen/2010/10Jahre218_frre.htm), [Baureihe](https://de.wikipedia.org/wiki/B%C3%BCssing_DE). Der [BVG-Linienverlauf vom 13.12.2026](https://www.bvg.de/dam/jcr:5aa55392-9623-4308-b42f-d26b530de15b/218_2026-12-13.pdf) führt über die Havelchaussee und nennt historische Busse auf ausgewählten Fahrten.
- **Aus Fotos bestimmt:** Fensterteilung beider Seiten, Türen, Achsen, Schilderkästen, gebogenes Antennenrohr, Stoßstange und rotbraune Felgen. Die Tiefenverkürzung ergab sich aus dem Höhenverhältnis der Karosserie an beiden Enden. Drei Aufnahmen lieferten für den Achsstand 5,77 bis 5,89 m. Die Fotos dienten nur zur Orientierung und sind nicht im Repository.
- **Geschätzt:** Farbton des Lacks, Sitzbezüge, Innenraum, Personen, Lampenhelligkeit und Heck.
- **Abweichung:** Die BVG verwendete beim DE laut Baureihenartikel Wendeschilder aus Blech und kein Rollband. Das Modell zeigt „218“ und „218 Pfaueninsel“ deshalb in den beiden Schilderkästen, schwarz auf hell. „Einmannwagen“ ist eine zeitgenössische Betriebsaufschrift. Kennzeichen sind leer, Wappen und Werbung fehlen.

## Aufbau und Kosten

Sieben Draw Calls einschließlich Schattendurchgang, rund 20.000 Dreiecke, eine 1.024 × 512 Pixel große Canvas-Textur und keine externen Dateien. Karosserie, Innenraum und Schilder teilen ein Mesh. Räder und Türblätter sind instanziert. Außerhalb der Begegnung `root.visible = false` setzen, dann fällt kein Draw Call an.

Die Scheiben sitzen 18 mm hinter der Blechkante und zeigen Himmel und Baumkronen erst bei flachem Blick deutlich. Eine geschlossene, einfache Hülle wirft den Sonnenschatten. In der Dämmerung leuchten Scheinwerfer, Rücklichter, Innenraum und Schilder über einen gemeinsamen Uniform-Wert. Der Bus beleuchtet die Fahrbahn nicht.

## Einbau an der Havelchaussee

Die OSM-Haltestelle [„Havelchaussee“](https://www.openstreetmap.org/node/3951426017) Richtung Pfaueninsel liegt bei Meter **8.796** der Runde, der Bus kommt entgegen. OSM führt dort zwei Fahrstreifen und überwiegend 30 km/h. © OpenStreetMap-Mitwirkende, ODbL 1.0.

Der Belag reicht 5,80 m links neben die Fahrlinie. Empfohlen sind **4,20 m** Abstand zwischen Fahrlinie und Busmitte. Für die Tür am Haltepunkt gehört die Modellmitte auf Meter 8.800,45.

| Seitlicher Abstand bei 4,20 m    | Karosserie | Spiegel |
| -------------------------------- | ---------: | ------: |
| zur Fahrlinie                    |     2,95 m |  2,75 m |
| zur Seitenkamera ohne Ausweichen |     0,57 m |  0,37 m |
| zum rechten Belagrand            |     0,35 m |  0,15 m |

In der geometrischen Spurmitte bei 3,93 m blieben zwischen Spiegel und Seitenkamera nur 0,09 m. Die Szene sollte `sidePass` setzen, damit die Seitenkamera wie bei entgegenkommenden Radlern einschwenkt. Entgegenkommende Radler aus `cycling-life` benutzen dieselbe Fahrbahnseite und müssen den stehenden Bus aussparen.

Abnahmepositionen mit stehendem Bus, Verfolgerkamera, 1.080 Pixel Bildhöhe:

| Meter | Zu prüfen                                    |           Bus | Ziffern „218“ |
| ----: | -------------------------------------------- | ------------: | ------------: |
| 8.750 | Silhouette in der Kurve                      |         98 px |          6 px |
| 8.776 | Front, Liniennummer                          |        203 px |         13 px |
| 8.784 | Fahrer, Oberdeck, Zieltext                   |        305 px |         20 px |
| 8.790 | Fahrerseite, Glas, Radlauf                   |        490 px |         32 px |
| 8.796 | Vorbeifahrt, auch Seitenkamera und Dämmerung | angeschnitten |             – |

Der Zieltext ist ab etwa Meter 8.784 mit rund 9 Pixeln Versalhöhe lesbar. Bisher fährt auf der Havelchaussee kein Kraftfahrzeug, daher ist die Begegnung auf den letzten 50 m deutlich zu erkennen. Alle Angaben sind berechnet. Eine Prüfung im gerenderten Bild steht aus.

## Prüfung

```sh
npx vitest run src/traditionsbus --maxWorkers=1
```

Die Tests brauchen keine GPU. Sie prüfen Maße, Budget, Normalen, Fensteröffnungen, Schriftrichtung, schlupffreies Rollen, Türfaltung, Shader-Bausteine, Schattenhülle, Freigabe und die Abstände am Haltepunkt.
