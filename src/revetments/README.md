# Steinbuhnen und Kiesufer am Niederrhein

Für die [Runde Golzheim – Uerdingen](../long-course/README.md). Das Modul baut 129 Buhnen mit rund 5 km Achslänge, 23 Abschnitte mit Steinschüttung, acht Kiesufer und zwei Plattenstreifen nördlich der Schwarzbachmündung. Es arbeitet synchron mit dem bereits geladenen Gelände. Linux und macOS brauchen keine zusätzlichen Dateien in `public`.

## Einbau

```ts
import * as options from '../long-course'
import { createRevetments } from '../revetments'

scene.userData.riverBanks = options // vor dem ersten Spiegelbild von flusslicht
const banks = createRevetments(options, terrain.ground)
scene.add(banks.root)

// In jedem Frame, auch unmittelbar nach einem Sprung
banks.update(camera.position.x, camera.position.z, timeSeconds)

// Beim Kurswechsel
banks.dispose()
```

`terrain.ground` kommt aus [createLongTerrain](../fernrelief/index.ts). Der Aufbau verwendet die Uferkurven und den korrigierten Boden in Kursmetern. Die Gruppe bleibt im Weltursprung. Dieselbe absolute Simulationszeit wie für Wasser und Schiffe übergeben und bei Pause konstant halten.

## Lage und Gestalt

- Die [Buhnenachsen](./sites.ts) laufen vom Ufer zum Kopf. Knicke bleiben erhalten. Am geglätteten Kursufer kann das landseitige Ende bis zu 16 m verlängert oder auf 13 m Einbindung gekürzt werden. Ein im Gelände endender Kopf läuft bis zu 7 m weiter ins Wasser aus. Breite, Neigung, Kronenhöhe und Abnutzung sind angenähert. Die fünf Bockumer Buhnen tragen schmalere Kronen und niedrigere Köpfe als die langen, flachen Buhnen gegenüber von Wittlaer.
- Die Kiesbreiten stammen aus Querprofilen des Luftbilds alle 5 m. Die Glättung dämpft einzelne helle Steine. Für den höheren Modellpegel bleiben 68 % der erkannten Breite, maximal rund 18 m. Deckwerke folgen abschnittsweise den Uferkurven. An den Fähranlegern, am Kai und an der Mündung bleiben Lücken. Die zwei schrägen Plattenstreifen folgen dem lokalen Gefälle.
- Die Schnittpunkte der Querschnitte mit `y = 0` tragen einen schmalen transparenten Wellensaum. Gischt und feuchte Steine reagieren auf die Zeit. Die [Wasserfläche](../flusslicht/README.md) bleibt eben. Das vereinfachte Spiegelbild erfasst die Uferlinie, einzelne Steine fehlen darin. Wellen und Höhenprofile sind gestalterische Näherungen für den Kurspegel.

## Aufwand und Kontrolle

Ein Mesh bündelt Deckwerk, Buhnen und Kies. Ab etwa 188 m genügen gröbere Dreiecke mit gemeinsamen Rändern, ab 730 bis 970 m sinken die Profile aus der Sicht. Ein zweites Mesh trägt den Wellensaum bis 165 m. Ein `InstancedMesh` setzt im Nahbereich kantige Steine direkt auf die Dreiecke. Sie blenden einzeln zwischen 26 und 46 m aus. Die Auswahl der Abschnitte und Steine läuft nach 6 m Bewegung, die Animation pro Frame. Eine prozedurale 256²-RGBA8-Textur liefert Bruchflächen, Relief und Schaum.

```sh
npx vitest run --maxWorkers=1 src/revetments
export FERNRELIEF_CACHE="$HOME/.cache/strom-assets/fernrelief"
npx vitest run --maxWorkers=1 tools/revetments --silent=false
WIDTH=1152 TIME=119 node tools/revetments/verify.mjs
```

Der [Geländetest](../../tools/revetments/cache.test.ts) verwendet die vier Originalstreifen von `fernrelief`. Ohne Cache-Variable entfällt dieser Test. Messung auf dem Kursstand `b0b14cf` unter Linux mit je einer Probe pro zwei Routenpunkten (rund 8 m).

| Messung                                                                |                Ergebnis |
| ---------------------------------------------------------------------- | ----------------------: |
| 4.613 Proben, Draw Calls im Mittel / maximal                           |                1,72 / 3 |
| Dreiecke Median / 95. Perzentil / Spitze                               | 4.936 / 13.436 / 24.438 |
| Boden an Wurzeln / an Köpfen                                           |    ≥ 0,58 m / ≤ −0,74 m |
| Freie Sichtlinien vom Cockpit bei km 24,355 auf Bockumer Köpfe         |                 4 von 5 |
| Kleinster Abstand Profilpunkte zur 3D-Fahrlinie                        |                  5,82 m |
| Einzelsteine zur Fahrlinie nach Abzug von 1,40 m Hüllradius            |                  4,42 m |
| Profilpunkte zur OSM-Fährlinie                                         |                 76,13 m |
| Restabstand zum engeren Fahrwasser bei 110 × 12 m Schiff, 4-m-Schritte |                  9,31 m |

Zusätzlich ergab ein Durchlauf der Fähre auf Stand `4220879` in 0,25-s-Schritten über 336 s mindestens 64,79 m zwischen Profilpunkten und der mitgeführten 44 × 11,2 m großen Hülle. Die Messungen beziehen sich auf das Modell. Die Zähler umfassen dieses Modul im Hauptpass. Eine Bildratenmessung auf einem M1 steht aus.

[verify.mjs](../../tools/revetments/verify.mjs) bündelt die Prüfszene im Speicher und rendert in Chrome mit SwiftShader, echtem Gelände, Tageslicht und `flusslicht`. PNGs landen unter `~/.cache/strom-review/revetments/`. Für Einzelansichten z. B. `node tools/revetments/verify.mjs 24355 -24435 bank head wittlaer strand muendelheim langst ferry` ausführen. Positive Meterwerte wählen das Cockpit, negative die Verfolgerkamera. Bei `head` prüft ein Bildvergleich die Bewegung am Stein und den Sprung zum Ausgangszeitpunkt bei festgehaltener Umgebung.

## Daten und Lizenz

**Geodaten © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)**. Die abgeleitete Geodatensammlung in [sites.ts](./sites.ts) und die Koordinaten der Fährlinie im Test stehen unter der [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Bei Veröffentlichung den sichtbaren OSM-Link des Kursmoduls übernehmen und diese Daten zugänglich machen.

- [BBBike Düsseldorf](https://download.bbbike.org/osm/bbbike/Duesseldorf/), PBF-Stand 19.12.2026 00:00 UTC. Offene Wege mit `man_made=groyne` im Uferkorridor. Beispiele sind [Bockum](https://www.openstreetmap.org/way/115164935), [Mündelheim](https://www.openstreetmap.org/way/115170740) und [Meerbusch gegenüber Wittlaer](https://www.openstreetmap.org/way/115020974). Prüfung gegen die [Rheinfähre](https://www.openstreetmap.org/way/5172541).
- Land NRW, Geobasis NRW, [DGM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dgm1_tiff/dgm1_tiff/) 2022 und 2025 über `fernrelief` und [digitale Orthophotos](https://www.wms.nrw.de/geobasis/wms_nw_dop?service=WMS&request=GetCapabilities) via `nw_dop_rgb`, Abruf 26.12.2026. Projektionsraster mit 1 m pro Pixel, zusätzliche 20-cm-Ansichten etwa von [Bockum](https://www.wms.nrw.de/geobasis/wms_nw_dop?service=WMS&version=1.1.1&request=GetMap&layers=nw_dop_rgb&styles=&format=image/jpeg&width=1600&height=1200&srs=EPSG:25832&bbox=341260,5688975,341580,5689215) und [Wittlaer](https://www.wms.nrw.de/geobasis/wms_nw_dop?service=WMS&version=1.1.1&request=GetMap&layers=nw_dop_rgb&styles=&format=image/jpeg&width=900&height=700&srs=EPSG:25832&bbox=342031,5688116,342211,5688256). [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0).

Zur Neuerzeugung liest [extract.py](../../tools/revetments/extract.py) den lokalen OSM-Ausschnitt `~/.cache/fernkurs/local.pbf`, die exportierten Kursufer und das projizierte [Orthophoto](../../tools/fernrelief/README.md) unter `~/.cache/fernrelief/photo`. Die Linien werden in die Kursprojektion übertragen, mit 0,35 m Toleranz vereinfacht und auf Dezimeter gerundet. Die von Hand abgegrenzten Deckwerke und Platten stehen in [profiles.ts](./profiles.ts).

```sh
uv run --python 3.12 --with numpy --with osmium --with scipy --with shapely tools/revetments/extract.py
```
