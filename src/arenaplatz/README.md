# Vom Lohauser Deich zur Arena

[createArenaplatz](./index.ts) ergänzt die Große Rheinschleife um die Zugänge zum Stadion, die Rotterdamer Straße, Teile des Arena-Sportparks und die Wiesen am Wasserwerk Am Staad. [country](../world/country.ts) platziert die Stage direkt nach `createFairgrounds`.

```ts
import { createArenaplatz } from '../arenaplatz'

stages.push(createArenaplatz(course, ground))
```

Der Aufruf ist synchron. Er erwartet den ganzen `Circuit` und die fertige Höhenabfrage `ground(x, z)` aus Fernrelief oder Ersatzgelände. Auf anderen Kursen bleibt die Gruppe leer. Die Stage verwendet das übliche `update`, `setDusk` und `dispose`. Fünf weitere Leuchtglasmitten gehen über `lamps` an [lamplight](../world/lamplight.ts). Die vorhandenen Laternen am Deich, Fahnen, Zuschauer, Gebäude und die Radfahrbahn bleiben in ihren jeweiligen Modulen.

## Was aus der Fahrt sichtbar ist

- Auf der Hinfahrt verbinden kurze gepflasterte Wege die Deichkante bei rund 1.781 und 1.822 m mit dem Fußweg. Die Zufahrt bei 1.906 m trifft auf den Lohauser Deich. Die Wegenden und die nördlichen Parkbuchten sind an die Breite der simulierten Fahrbahn angepasst. Die Querungen über die Rotterdamer Straße führen zum Tribünenweg und zum Vorplatz.
- Bei 1.885 m liegen Bänke, abgestellte Räder und die Wegweisung seitlich der Gruppe. Der zusätzliche Wegweiser weist zurück zum ausgeschilderten Zugang. Ständer, Sperren, Bänke, die Belegung am Spieltag und das Aussehen der Schilder sind gestalterische Annahmen. Zwei Räder stehen am kartierten Abstellplatz, drei an zusätzlichen Bügeln. Die ausgewählten Sportflächen sind aus der Ferne sichtbar.
- Auf der Rückfahrt bei 33.410 m folgen Zaun, niedrige Gehölze und Fahrspuren dem Wasserwerk und der städtischen Baumschule. Die Pflanzreihen sind dem Luftbild angenähert. Auf dem höheren Ersatzgelände begrenzt die Deichhöhe die Kronen im Sichtfenster von [Messe](../messe/README.md).

## Darstellung und Kosten

[Wege](./paths.ts) haben Höhenprofile, meterbezogene Texturkoordinaten, Bordsteine und Markierungen. Körnung, Fugen, Schilder und Vegetation entstehen lokal aus reproduzierbaren Mustern. Die Möblierung verwendet den Geometriebauer aus [Kaiserswerth](../kaiserswerth/fabric.ts). Es gibt keine zusätzlichen Netzabrufe, Lichtquellen oder Schattenkarten.

Ein sortierter Indexpuffer pro Flächenart begrenzt Wege, Pflanzen und Kontaktschatten auf einen Ausschnitt entlang des Deichs. Boden und Ausstattung blenden zwischen 243 und 345 m aus. Die gestaffelten Reichweiten der Gräser und Gehölze enden bei 48 bis 109 m. Kleine Anbauteile verschwinden bereits bei 58 und 138 m. Nur die nahe Möblierung wirft dynamische Schatten.

Über alle Stützpunkte des Kurses ergab der [Budgettest](./index.test.ts) bis zu sechs zusätzliche Zeichenaufrufe und 24.946 Dreiecke im Hauptdurchlauf vor der Sichtfeldprüfung. Hinzu kommt höchstens ein Schattenaufruf. Die Geometriepuffer belegen rund 2,57 MiB. Das sind Geometriekosten. Die Bildrate auf dem M1 ist offen.

## Herkunft und Reproduktion

- [sites.json](./sites.json) enthält 76 Wege und 16 Einzelpunkte in Kurskoordinaten, auf Dezimeter gerundet. Geodaten © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [BBBike Düsseldorf](https://download.bbbike.org/osm/bbbike/Duesseldorf/), Stand 19.12.2026. Abgeleitete Koordinatendaten unter [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Es gilt der sichtbare OSM-Hinweis des Kurses.
- Die Objekt-IDs stammen aus dem lokalen Extrakt. Beispiele sind der [Fußweg](https://www.openstreetmap.org/way/444281600), der [Lohauser Deich](https://www.openstreetmap.org/way/949216948), der [Abstellplatz](https://www.openstreetmap.org/way/1512991809), das [Wasserwerk](https://www.openstreetmap.org/way/984097062) und die [Baumschule](https://www.openstreetmap.org/way/142744758). Bei einem neuen Datenstand die Teilstücke an den Kreuzungen erneut prüfen.
- Höhen und Abgleich mit den Orthophotos aus dem lokalen Bestand von [Fernrelief](../../tools/fernrelief/README.md). Land NRW, Geobasis NRW, [DGM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dgm1_tiff/dgm1_tiff/) und [digitale Orthophotos](https://www.wms.nrw.de/geobasis/wms_nw_dop?service=WMS&request=GetCapabilities), [dl-de/zero-2-0](https://www.govdata.de/dl-de/zero-2-0). Die Stage enthält keine Bildausschnitte.

[Das Extraktionsskript](../../tools/arenaplatz/survey.py) benötigt osmium-tool und das Python-Paket osmium. Unter Linux liegen die Eingabedaten unter `~/.cache/fernkurs/local.pbf`. Zur normalen Laufzeit genügt das eingecheckte JSON.

```sh
~/.cache/rheinkurs/.venv/bin/python -B tools/arenaplatz/survey.py
export STROM_ASSETS="$HOME/.cache/strom-assets"
npx vitest run src/arenaplatz tools/arenaplatz --maxWorkers=1
```

Der [Szenentest](../../tools/arenaplatz/scene.test.ts) prüft Rad, vier Kameras, die Reserve der freien Fotokamera, Laufwege und Sichtstrahlen zur Arena, zur Fahne, zu Gesichtern und zum Flugzeug. Mit `STROM_ASSETS` werden auch das reale Höhenfeld, Gebäude und Pflanzpunkte geprüft.

Nach dem Einbau in die Gesamtszene folgen die beiden Freiraumtests und Bildproben in der Fahrkamera.

```sh
STROM_FALLBACK=1 npx vitest run tools/clearance/live.test.ts --maxWorkers=1 -t 'Große Rheinschleife'
for light in day dusk; do
  COURSES=long STATIONS="1782 1885 1922 33410" SOFTWARE=1 CHROME=chrome \
    LIGHT="$light" DPR=1 WIDTH=1140 HEIGHT=656 \
    STROM_REPORT="$HOME/.cache/strom-review/arenaplatz/$light" \
    nice -n 16 node tools/rides/run.mjs
done
```
