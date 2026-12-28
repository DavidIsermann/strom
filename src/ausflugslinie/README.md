# Haltestellen der Linie 218

Die beiden Halte „Havelchaussee“ (km 8,77–8,81) und „Lindwerder“ (km 9,85–9,90)
mit Unterständen, Haltestellenmasten, Aushang, Sitzen, Gehweg und Auftrittsflächen.
Keine Busse, Fahrgäste, Betreiberzeichen oder Werbung.

```ts
import { createStops, groundExclusions, stopExclusions } from '../ausflugslinie'

const trees = [...andere, ...stopExclusions] // Baumplan in havelSites
const verges = [...andere, ...groundExclusions(course)] // Farne und Gras in havelSites
stages.push(createStops(course, ground))
```

Beide Listen werden gebraucht. Der Baumplan schlägt auf jeden Radius noch mindestens
2,7 m auf. `stopExclusions` ist deshalb eng gefasst, sonst entfiele die Eiche hinter
dem Unterstand Lindwerder. `groundExclusions` deckt Platten und Gehweg vollständig ab.

## Standorte

Streckenmeter und Seitenabstand zur Fahrlinie, negativ ist links (Richtung Pfaueninsel).
Der Asphalt reicht von −5,80 bis +1,70 m. Unterstände mit Mittelpunkt und Dachfläche.

| Halt                 | Objekt     |  Meter | Abstand | Ausdehnung                     |
| -------------------- | ---------- | -----: | ------: | ------------------------------ |
| Havelchaussee links  | Mast       | 8800,4 |   −6,60 |                                |
| Havelchaussee links  | Unterstand | 8809,1 |  −11,66 | 8806,7–8811,5, −10,8 bis −12,5 |
| Havelchaussee rechts | Mast       | 8768,2 |   +2,15 |                                |
| Havelchaussee rechts | Unterstand | 8767,2 |   +4,10 | 8765,1–8769,2, +3,2 bis +5,0   |
| Lindwerder links     | Mast       | 9900,1 |   −6,50 |                                |
| Lindwerder links     | Unterstand | 9892,6 |  −11,24 | 9890,1–9895,1, −10,4 bis −12,1 |
| Lindwerder rechts    | Mast       | 9852,5 |   +2,65 | kein Unterstand                |

Für den haltenden Bus von 8797 bis 8808 m ist die Kante frei. Bei der Tür um 8799 m
steht zwischen −5,75 und −7,85 m nichts. Der Mast folgt erst bei 8800,4 m, die Tafel
hält 56 cm Abstand zur Fahrbahnkante.

## Belegt und geschätzt

**Belegt.** Lage, Länge, Tiefe und Bogenform der drei Dächer (Traufe 2,28 m, Scheitel
2,45 m), Schildoberkante bei 3,1 m und Aushangkasten am Mast stammen aus der
Laserpunktwolke von 2021. Die Polygone der Straßenbefahrung von 2014 lagen bis zu
2,6 m und die Schilder bis zu 5 m daneben. Rechts am Halt Lindwerder gibt es weder in OSM noch in der
Befahrung einen Unterstand. Der Gehweg links ist als Asphaltweg kartiert. Freie Fotos
zeigen an beiden linken Halten den gelben Rohrpfosten mit weißer Tafel, Namensstreifen
und Linienstreifen.

**Übertragen.** Von den drei Unterständen selbst gibt es kein frei zugängliches Foto.
Dunkler Stahlrahmen, Glasfelder und Sitze folgen Aufnahmen der Halte Grunewaldturm und
Schildhorn mit gleicher Dachform. Drei schwarze Metallsitze ohne Lehne sind in OSM am
Grunewaldturm erfasst.

**Geschätzt.** Profilstärken, Sprossenteilung, Farbtöne, Plattenbelag, Lage der Sitze
und des Aushangs, Breite der Auftrittsflächen. Der Aushang trägt nur Strichmuster.
Der rechte Mast am Halt Havelchaussee steht 25 cm weiter außen als im Scan, weil die
Fahrbahn im Spiel breiter ist.

**Weggelassen.** Die Holz- und Steinpoller entlang der Kante, die Halteverbotsschilder
und die Hangstufe hinter dem rechten Unterstand. Zur Beleuchtung widersprechen sich die
OSM-Angaben, daher gibt es keine zusätzliche Leuchte. Abends reflektieren nur die Schilder.
Alles Übrige nimmt das Fahrradlicht über `roadLight` auf.

## Kosten

Ein Halt braucht höchstens drei Aufrufe (Ausstattung, Glas, Wege) und einen im
Schattendurchlauf. Havelchaussee hat 3.572, Lindwerder 2.320 Dreiecke in voller
Detailstufe. Außerhalb von etwa 200 m bleibt die Stage unsichtbar. Der Aufbau dauerte in
Node unter Last 90 ms. Drei Materialien, eine 512er Schildertafel und eine
256er Körnungstextur. Die Bildrate ist nicht gemessen.

Im groben Basisrelief ohne DGM1 liegt der linke Unterstand Havelchaussee über einen Meter
tief in der Böschung. Er entfällt dort automatisch, Mast und Gehweg bleiben.

## Bildabnahme

Verfolgerkamera, Bildhöhe 1080. Die Höhen sind gerechnet, nicht am Bild gemessen.

| Meter | Motiv                                      | Unterstand | Schild |
| ----: | ------------------------------------------ | ---------: | -----: |
|  8752 | Rechter Unterstand und Mast                |     137 px |  39 px |
|  8785 | Linker Unterstand hinter dem Gehweg        |     104 px |  43 px |
|  8794 | Linker Halt aus der Nähe, Schild und Sitze |     152 px |  78 px |
|  9838 | Lindwerder rechts, einzelner Mast          |            |  43 px |
|  9870 | Lindwerder links mit Eiche dahinter        |     105 px |  24 px |

8794 m zusätzlich mit Seitenkamera und bei Abendlicht prüfen.

## Prüfen

```sh
nice -n 18 npx vitest run src/ausflugslinie --maxWorkers=1
```

Geprüft werden Fahrbahn samt Seitenkamera, Türbereich und Buskontur, Fußgänger, Waldwege,
Leuchten, Bodenkontakt in beiden Geländevarianten, Sichtlinien zwischen den Stämmen,
Kosten und Ressourcenfreigabe. `STROM_ASSETS` wählt das Verzeichnis mit dem DGM1. Ohne
dieses Verzeichnis entfallen zwei der neun Tests.

## Quellen

Alle Abfragen vom 27.12.2026. Fotos dienten nur der Orientierung, nichts davon ist im Code.

- [Laserscandaten Berlin 2021](https://gdi.berlin.de/data/a_als/atom/), Kacheln 377/5813 und 377/5814,
  [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0)
- [Straßenbefahrung Berlin](https://gdi.berlin.de/services/wfs/strassenbefahrung), Unterstände und Verkehrszeichen,
  dieselbe Lizenz
- © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), ODbL 1.0: Bahnsteige
  391880771, 391880772, 391880775, 391880777, Gehweg 486395722, Sitze 12071625159
- [BVG-Linie 218](https://www.bvg.de/de/verbindungen/linienuebersicht/218), Haltestellennamen und Fahrtziele
- Wikimedia Commons, CC BY-SA 2.0:
  [Havelchaussee](https://commons.wikimedia.org/wiki/File:Grunewald_-_Havelchaussee_-_geo.hlipp.de_-_30284.jpg),
  [Lindwerder](https://commons.wikimedia.org/wiki/File:Havelchaussee_bei_Lindwerder_-_geo.hlipp.de_-_26252.jpg),
  [Grunewaldturm](https://commons.wikimedia.org/wiki/File:Historisches_Autobus_an_der_Havelchaussee_-_geo.hlipp.de_-_26245.jpg),
  [Schildhorn](https://commons.wikimedia.org/wiki/File:Haltestelle_Schildhorn_-_geo.hlipp.de_-_37230.jpg)
