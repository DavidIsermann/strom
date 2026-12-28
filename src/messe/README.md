# Stockum und Lohausen vom Rheindeich

[createFairgrounds](./index.ts) verwendet nur `course.route` und die fertige Geländeabfrage `ground(x, z)` in [Kurskoordinaten](../course/README.md). Alle Höhen sind relativ zum örtlichen Wasserstand. Die Arena steht auf dem Mittel der vier Platzhöhen um das Spielfeld.

```ts
const fair = createFairgrounds(course, ground)
scene.add(fair.root)
// Einmal nach dem Aufbau, beim Lichtwechsel und nach einem Neuaufbau
fair.setDusk(light === 'dusk')
// Je Frame
fair.update(camera.position.x, camera.position.z, timeSeconds)
// Beim Streckenwechsel
fair.dispose()
```

- `exclusions` mit den übrigen Gebäudefiltern an `createNorthCity` übergeben. Die 14 Kreise beziehen sich auf die Gebäudemittelpunkte. Angrenzende Messehallen bleiben stehen.
- Für `createNorthTrees` zusätzlich `[...exclusions, ...arenaView]` verwenden. **Nur für Bäume** öffnet `arenaView` eine Sichtachse auf der Rückfahrt. Ohne sie verdecken Baumkronen die Arena fast vollständig.
- `fanSpots` enthält fünf Plätze am Weg und zwei am Zugang. Die ersten fünf liegen mindestens 4,4 m neben der Fahrlinie. Kleine Gruppen mit rund 1 m Radius platzieren, je Person `ground(x, z)` abfragen. `heading` ist die Y-Rotation in Radiant, 0 blickt nach −Z und π/2 nach −X. Rot-weiße Fahnen sind im Modell enthalten. Personen zeichnet die Hauptszene.
- `lamps` enthält 15 Leuchtglasmitten in Weltmetern, je 5,14 m über dem Gelände an Messe Süd und am Stadionzugang. [lamplight](../world/lamplight.ts) zeichnet die Lichtpunkte und beleuchtet die Fahrbahn. Die Masten und Gehäuse liegen in den vorhandenen Geometriepuffern.

## Sichtachsen auf dem Fernkurs

Geprüft mit Stand `f38d8d4`, 1,88 m über der jeweiligen Fahrlinie, 48° vertikal bei 16∶9. Koordinaten in der Tabelle sind (x, z) in Metern.

| Abschnitt                       | Kamerastandort                    | Blick                                                                                                                        |
| ------------------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Hinfahrt, Punkt 247             | (−1847, −2753)                    | Schnellenburg links, CCD und Spitze des Messevordachs voraus rechts                                                          |
| **Hinfahrt, Punkte 468–490**    | (−2647, −3126) bis (−2728, −3162) | Beste Gesamtansicht mit Schwenk nach rechts auf (−2615, 25, −3450). Am ersten Punkt rund 70° zur Fahrtrichtung.              |
| **Rückfahrt, Punkte 8325–8374** | (−3469, −3510) bis (−3293, −3423) | In Fahrtrichtung links über dem Wasserwerk, etwa 26–34° zur Seite. Mit `arenaView` bleiben Dachträger und Ecktafeln im Bild. |

## Blaue Stunde

Die [Fahrkamera](../world/rideCamera.ts) schwenkt bei 1.885 m zur Westseite und bei 33.410 m zurück zur Arena. Bei 1.850 m ist die Ecke mit beiden Tafeln besonders gut sichtbar. Auf der Rückfahrt verdecken die Bäume Teile der Treppen. Das kühle obere Fensterband, der rot beleuchtete Umgang und die Dachträger bleiben auch in der mittleren Detailstufe erhalten. Die gelb-weiße Schrift ist neutral. Die Lichtstimmung ist eine eigene Interpretation eines Fortuna-Heimspiels.

Das gemeinsame Material moduliert die Helligkeit hinter dem Aluminiumraster. Die Leuchtflächen folgen den zurückgesetzten Treppen, Stützen und Geschossen. Ein Uniform schaltet die Abendfassung ohne Materialwechsel. Die Fensterbelegung bleibt während der Fahrt stabil. Bei 980 m sind die Schnellenburg links und die Lichtlinien am Rautendach der Messe Süd rechts zu sehen, bei 1.460 m Tor 1 und Halle 6.

[Dach- und Anfluglichter](./signals.ts) teilen sich einen tiefengeprüften Punktpuffer mit höchstens 21 Punkten und einem zusätzlichen Zeichenaufruf in der Dämmerung. Das Flugzeug trägt rote und grüne Positionslichter, weißes Hecklicht, zwei nach vorn gerichtete Landescheinwerfer und ein sanft pulsierendes rotes Rumpflicht. Die vier roten Dachlichter bleiben konstant. Am Boden ist nur der äußere Teil der Anflugbefeuerung modelliert. Gelände, Gehölze und Gebäude verdecken aus der Fahrt meist selbst diese Punkte. Bei 4.740 m liegen sie weit links am Horizont. Mit der festen Testzeit sieht man bei 31.100 m das Flugzeug schräg von vorn. Die Szene benötigt keine zusätzlichen Lichtquellen oder Schattenkarten.

Reproduzierbare Bildprobe mit lokalem Datenpaket und Chrome unter Linux

```sh
STROM_ASSETS="$HOME/.cache/strom-assets" COURSES=long LIGHT=dusk \
  CHROME=chrome SOFTWARE=1 WIDTH=920 HEIGHT=535 DPR=1 \
  STATIONS="980 1460 1750 1850 1885 1910 4740 31100 33410" nice -n16 node tools/rides/run.mjs
```

## Modell und Kosten

Die [Arena](./arena.ts) hat eine ca. 202 × 244,5 m große Hülle mit Aluminiumraster, umlaufenden Ecktafeln, ansteigenden Zugängen, Hotel und Stadtbahndach. Zwei Fachwerkträger überspannen 180 m. Die Schiebedächer stehen offen über den Rängen. Gittertiefe, Glas und Sitzreihen entstehen im [WebGL-Material](./material.ts). Fassaden, Innenraum und Dachtechnik sind für den Blick vom Deich vereinfacht. Schrift, Fahnen und Geometrie sind selbst erstellt.

Sechs statische Meshes teilen ein Material. Drei Detailstufen verwenden denselben Indexpuffer je Standort. Die Arena wechselt bei 735 und 1460 m und verschwindet ab 3390 m. Einschließlich Flugzeug und Schatten bleiben es höchstens acht Meshes, unter 30.000 Dreiecke und unter 3 MiB Geometriepuffer. `npx vitest run src/messe` prüft unter anderem Sichtstrahlen gegen die eigenen Gebäude, Abstände, Detailstufen, Anflug und Freigabe der Ressourcen.

Der [Zweistrahler](./approach.ts) fliegt alle 233 s auf der Achse der 05L mit 70 m/s und 3° Sinkwinkel an. Bei etwa 47 s passiert er den Deich bei Lohausen. Der dezente Bodenschatten wird nur in Kameranähe bei ausreichend hoher Sonne berechnet. Dafür muss ein `DirectionalLight` neben `fair.root` im selben Elternknoten liegen. Flugplan und Ausrollen sind simuliert.

## Herkunft

- **Geodaten © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)**, [BBBike Düsseldorf](https://download.bbbike.org/osm/bbbike/Duesseldorf/), Stand 19.12.2026. Abgeleitete Koordinatendaten unter [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). OSM-Hinweis in der App sichtbar verlinken. Grundrisse und Achsen nach [Arena](https://www.openstreetmap.org/way/24547706), [Dach Ost](https://www.openstreetmap.org/way/1176968491), [Dach West](https://www.openstreetmap.org/way/1176968492), [Hotel](https://www.openstreetmap.org/way/198305304), [Messe Süd](https://www.openstreetmap.org/way/766776392), [Halle 1](https://www.openstreetmap.org/way/537701192), [Halle 6](https://www.openstreetmap.org/way/23473306), [CCD](https://www.openstreetmap.org/relation/20778217), [Schnellenburg](https://www.openstreetmap.org/way/142587225), [Wasserwerk](https://www.openstreetmap.org/way/144129922) und [05L](https://www.openstreetmap.org/way/142676595).
- Gebäudehöhen aus Profilen von Land NRW, Geobasis NRW, [DOM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dom1_tiff/dom1_tiff/) und [DGM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dgm1_tiff/dgm1_tiff/), 1 m, EPSG:25832, 2022, [dl-de/zero-2-0](https://www.govdata.de/dl-de/zero-2-0).
- Bauliche Referenzen für [Arena](https://sop-architekten.de/projekte/esprit-arena-merkur-spielarena), [Dach](https://www.swd-ag.de/magazin/innovationskraft/duesseldorfer-open-air-stadion-mit-heizung/), [Messe Süd](https://sop-architekten.de/projekte/neue-messe-sued-duesseldorf), [Halle 1](https://www.duesseldorfcongress.de/raum/messehalle-1-ccd-duesseldorf/), [Halle 6](https://www.sbp.de/projekt/messehalle-6-duesseldorf/), [Am Staad](https://www.swd-ag.de/ueber-uns/erzeugung-standorte/wasserwerk-am-staad/) und [Schnellenburg](https://schnellenburg.com/). Keine Bilder oder Logos übernommen.
- Anflug nach [Flugrouten DUS](https://www.dus.com/de-de/konzern/nachbarn/transparenz/flugbetrieb/flugrouten) und historischer Schwellenhöhe aus [AD 2 EDDL 2.12](https://flightcharts.w4f.eu/Charts/EDDL/aeronautical%20information%20publication%20-%20dus%20apr2013.pdf#page=5).
- Die [Nachtansicht der Arena bei Hertha BSC](https://www.herthabsc.com/de/nachrichten/2023/07/uff-achse-f95bsc-2324) zeigt Fensterband, Stahlstützen und zugängliche Ebenen. Das [Foto der Stadt Düsseldorf](https://www.duesseldorf.de/fileadmin/Amt13/pressebilder/2106/210624-Regenbogen-Arena2.jpeg) zeigt eine Sonderbeleuchtung. Es dient als Referenz für Lichtdurchlass, Raster und rote Dachlichter. Für die Messe wurden [Projektfotos von LED Linear](https://www.ledlinearusa.com/projects/messe-duesseldorf-roof-entrance-south/) und der [Aufbau des Membrandachs](https://lsr-stahlbau.de/Gesamtvolumen/messe-duesseldorf/) herangezogen. Alle Bilder dienten nur der Sichtprüfung.
- Lichtfarben und Blickrichtungen orientieren sich an [Airbus](https://www.airbus.com/en/newsroom/news/2017-05-red-green-and-white-shedding-light-on-aircraft-illumination) und der historischen [AD 2 EDDL 2.14](https://flightcharts.w4f.eu/Charts/EDDL/aeronautical%20information%20publication%20-%20dus%20apr2013.pdf#page=6). Standorte der Laternen und Anfluglichter, Helligkeiten, Belegung und Puls sind gestalterische Annäherungen. Das Modell bildet keinen aktuellen Flugbetrieb ab.
