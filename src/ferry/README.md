# Michaela II zwischen Langst-Kierst und Kaiserswerth

Für den Fernkurs [Golzheim – Uerdingen](../long-course/README.md). Die Fähre verwendet die lokalen Meterkoordinaten der Runde, Wasser auf `y = 0` und die korrigierte Höhenabfrage von `createLongTerrain`. Sie benötigt keine eigenen Dateien in `public`.

## Einbau

```ts
import * as geography from '../long-course'
import { createFerry, exclusions as ferryExclusions } from '../ferry'
import { createRiverLife } from '../riverlife'

const ferry = createFerry(geography, terrain.ground)
const ships = createRiverLife(geography)
scene.userData.riverBanks = geography
scene.add(ferry.root, ships.root)

// Im selben Frame mit derselben absoluten Simulationszeit
ferry.update(x, z, timeSeconds)
ships.update(x, z, timeSeconds)

// Beim Abbau
ferry.dispose()
ships.dispose()
```

- `ferryExclusions` einmal in die Ausschlusslisten von `createNorthTrees` und `createNorthCity` aufnehmen. Dieselben Kreise sind auch als `ferry.exclusions` verfügbar.
- `createOldTowns(geography, terrain.ground)` separat beibehalten. In Kaiserswerth liefert dieses Modul den Steinsockel, die Randsteine, Dalben, das Wärterhaus und die Ampel. Die Fähre ergänzt dort die Fahrbahndecke, die Signallichter und die bewegliche Klappe. In Langst gehören die gesamte Rampe, ein Wartehäuschen, Uferbefestigung und Leuchten zur Fähre.
- Die Optionen von `createNorthBridges` funktionieren ebenfalls. Ohne explizite Uferlinien verwendet die Fähre die Linien aus `long-course`. Für die Schifffahrt die vollständige Geografie einschließlich `bridges` übergeben. Die Rheinbrücke Uerdingen kennzeichnet die lange Runde.
- Bei Pause die Zeit festhalten. Nach einem Sprung genügt ein einzelner Aufruf je Modul. Der Fahrplan liegt in [navigation.ts](../riverlife/navigation.ts). Er funktioniert auch bei unterschiedlichen Sichtweiten der beiden Gruppen.

## Blaue Stunde

`ferry.setDusk(true)` schaltet die warmen Fenster des Aufenthaltsraums, das schwächere Licht im Steuerhaus und die Leuchten an beiden Klappen ein. Am versetzten Mast sitzt ein grünes Licht über einem weißen. Beim Richtungswechsel wechseln auch die Seitenlichter und das Hecklicht. Die Ampeln an Land folgen der vorhandenen Freigabe und sind nur von der Zufahrt aus hell. Die hohen Leuchten der Rampe in Langst bleiben Teil der Fährszene.

Zum Sichtvergleich eignet sich auf der Großen Rheinschleife die Seitenkamera bei 28.587 m und 252 s Simulationszeit. Bei 215 s liegt die Fähre noch am Fährerweg. [Schnittstelle zum Wasser, Referenz und Grenzen](../riverlife/README.md#blaue-stunde) gelten auch für die Fähre.

## Fahrbetrieb

Ein Umlauf dauert 336 s. Davon entfallen je 64 s auf den Wechsel von Autos und Radfahrern und je 104 s auf die Fahrt. Die beidseitigen Schranken öffnen erst nach dem Aufsetzen der Klappe. Fahrzeuge verwenden dasselbe Höhenprofil wie die Rampe. Die bewegliche Klappe misst 5,5 m, der Rumpf zwischen den Scharnieren 33 m. Die Doppelendfähre korrigiert ihren Kurs gegen die Strömung und richtet sich vor den Dalben zur jeweiligen Auffahrt aus.

| Zeit in s | Ansicht |
| --- | --- |
| 0 | Ankunft in Langst-Kierst |
| 32 | Auffahrt in Langst und Vorbeifahrt eines Bergfahrers |
| 116 | Fahrt nach Kaiserswerth |
| 168 | Ankunft am Fährerweg |
| 200 | Talverkehr vor der Fähre |
| 214 | Radgruppe und Autos beim Auffahren |
| 284 | Rückfahrt nach Langst |

Der Fahrplan, die Beladung, Uferausstattung und Bemalung sind für die Simulation angenähert. Der Straßenverkehr beginnt und endet an den modellierten Zufahrten. Die Räder rollen als Gruppe mit festen Fahrerposen. Personen auf dem Oberdeck bleiben an ihren Plätzen. Gischt, Krängung und Abdrift sind visuelle Näherungen.

## Prüfung

`npm test -- src/ferry src/riverlife --maxWorkers=1` prüft unter anderem die freie Durchfahrt, beide Schiffsrichtungen, die Auflager und den vollständigen Umlauf mit der echten Kursgeometrie. Die Tests benötigen weder Browser noch Geländedateien.

Für die Sichtprüfung in Chrome wurden das lokale Fernrelief, Flusslicht, Nordstadt, Nordgrün und Kaiserswerth zusammen gerendert. Referenzstände waren `f38d8d4` für die Runde, `c842372` für das Gelände und `f028733` für Kaiserswerth. Eine gute Seitenansicht erhält man bei 212 s von `(-2789, 4.35, -7476)` mit Blick auf `(-2938, 1, -7490)`. Für die Klappe eignet sich bei 214 s die Position `(-2876, 7, -7418)` mit Blick auf `(-2900, 2, -7475)`. Das Modul nutzt drei Detailstufen, indizierte Geometrien und ein gemeinsames Schiffs-Material. Bei der Sichtprüfung waren vor Frustum-Culling höchstens 23 Zeichenaufrufe und weniger als 30.000 Dreiecke für das Fährmodul aktiv.

## Vorland am Fährerweg

[foreland.ts](foreland.ts) verbindet die Runde in Kaiserswerth mit der Fährstraße und gliedert die Wiese zwischen Radweg und Anleger (Runde ab etwa 28.555 m bis 28.675 m). Lage und Verlauf stammen aus OSM und dem Luftbild:

- [Herbert-Eulenberg-Weg](https://www.openstreetmap.org/way/144489529) als Asphaltweg von der Runde bei etwa 28.675 m bis auf die Fahrbahn des Fährerwegs, mit dem [herausnehmbaren Poller](https://www.openstreetmap.org/node/7726507661).
- [Uferpfad](https://www.openstreetmap.org/way/495043304) mit [Nebenspur](https://www.openstreetmap.org/way/495043307) an der Böschung und zwei Trampelpfaden zur Runde, davon einer nach [OSM](https://www.openstreetmap.org/way/692495032). Der nördliche Stich und der sandige Durchgang zum Strand sind nur im Luftbild zu sehen.
- Steinschüttung mit niedrigem Gebüsch zwischen Pfad und Strand, Wasserbausteine an beiden Flanken der Rampe, ungemähte Säume.
- [Radwegweiser](https://www.openstreetmap.org/node/34914585) an der kartierten Stelle. Die drei Arme zeigen in die kartierten Richtungen. Ziele und Entfernungen sind dort nicht erfasst, die Arme tragen deshalb nur das Fahrradsymbol.

Pflanzenarten, einzelne Steine und Halme sind gestalterisch gesetzt. Die Runde verlässt hier den realen Herbert-Eulenberg-Weg und schwingt rund 30 m zum Rhein aus. Dessen paralleles Stück nördlich der Kreuzung ist nicht modelliert. An der Fährstraße läuft der Weg über den vorhandenen Bordstein aus `kaiserswerth`.

Uferpfad und Nebenspur erreichen den Bordstein auf einer bewachsenen Anschüttung mit 1:2 Neigung, die ohne Knick in die vorhandene Böschung ausläuft. Auf DGM1 steigt der Uferpfad dort mit höchstens 47 %, die schräg geführte Nebenspur mit 35 %. Der Bordstein steht 10 cm über dem Weg und bleibt als durchgehende Linie sichtbar. Flanken mit 1:1,5, längeres Gras und einzelne Wasserbausteine fassen den Fuß ein. Die Anschüttung gehört zum Netz des Bewuchses, das Gelände und die Fährstraße bleiben unverändert. Ihre Form ist angenommen. Stufen sind in den Quellen nicht belegt und deshalb nicht modelliert.

Halme beginnen in der Farbe der Wiese und werden erst zur Spitze hin trocken. Büschel streuen auch entlang der Wege, damit keine Reihen entstehen.

Die Wege folgen `ground()` mit und ohne Höhenmodell. Der Shader hebt sie mit wachsender Entfernung um 2 mm je Meter an, damit das vergröberte Fernrelief sie nicht verdeckt. Auf der Anschüttung genügt ein Fünftel davon. Steine, Poller und Wegweiser liegen im vorhandenen Netz der Zufahrt. Neu sind zwei Zeichenaufrufe mit rund 14.000 Dreiecken, sichtbar im Umkreis von 225 m. Bewuchs in der Sichtachse endet unter 2,3 m über dem Wasser oder bleibt 10 cm kurz.

```sh
STROM_ASSETS="$HOME/.cache/strom-assets" npx vitest run src/ferry/foreland.test.ts --maxWorkers=1
```

[Der Test](foreland.test.ts) prüft Auflage, Steigung, Anschlüsse, Freihaltung und Sicht auf die Fähre auf dem Basisgelände, mit `STROM_ASSETS` auch auf DGM1.

Referenzen, nur zur Ansicht verwendet: [digitales Orthophoto](https://www.wms.nrw.de/geobasis/wms_nw_dop) von Geobasis NRW ([dl-de/zero-2-0](https://www.govdata.de/dl-de/zero-2-0)), Wikimedia Commons mit [Anleger und Wiese 2013](https://commons.wikimedia.org/wiki/File:D%C3%BCsseldorf,_Kaiserswerth,_Rheinf%C3%A4hre,_2013-06_CN-01.jpg), [Steinschüttung und Kiesstrand 2009](https://commons.wikimedia.org/wiki/File:F%C3%A4hrschiff_Michaela_II.jpg) und [Radwegweiser am Fährerweg 2023](https://commons.wikimedia.org/wiki/File:Kaiserswerth_-_Radwegweiser_F%C3%A4hrerweg,_Lohauser_Deich.jpg). OSM-Daten abgerufen am 27.12.2026.

## Fahrzeuge

[coachwork.ts](coachwork.ts) baut Kompaktwagen und Transporter für die Fähre und die [AVUS](../avus/README.md). Länge, Höhe, Achslagen und der Lack je Fahrzeug entsprechen den früheren Quadermodellen. Radläufe sind aus der Flanke ausgeschnitten, eine dunkle Fläche schließt sie nach innen. Lackierte A- und C-Säulen fassen die Scheiben, der Kompaktwagen hat eine Dachkante über der Heckscheibe, der Transporter zwei Hecktüren mit eigenen Fenstern. Die Leuchten folgen den gerundeten Ecken.

| Dreiecke je Stufe | 0 | 1 | 2 |
| --- | --: | --: | --: |
| Kompaktwagen, früher | 116 | 384 | 664 |
| Kompaktwagen | 114 | 382 | 594 |
| Transporter, früher | 120 | 388 | 668 |
| Transporter | 112 | 378 | 568 |

Material, Shader und Zeichenaufrufe bleiben gleich. Jede Farbe auf der A115 wird dort über ihren exakten Farbton als Lack, Scheinwerfer oder Rücklicht erkannt. Neue Teile dürfen deshalb kein neutrales Grau und nicht die Farbtöne der Leuchten verwenden, sofern sie nicht mitleuchten sollen. [Der Test](coachwork.test.ts) prüft Maße, Budget, geschlossene Außenhaut, Fensterrahmen und Radläufe mit Strahlen gegen die Geometrie.

Für den Bildvergleich eignen sich in der Fernrunde 28.620 m bei 208 s (Verfolger, sieben Fahrzeuge ab 115 m) und 28.640 m bei 160 s (Seite, vier wartende Fahrzeuge in 103 m). Aus der Nähe zeigt die freie Kamera bei 214 s von `(-2876, 7, -7418)` mit Blick auf `(-2900, 2, -7475)` die Hecks beim Auffahren.

## Grundlagen

- [Technische Daten des Betreibers](https://rhein-faehre.de/index.php/technik/) und [Fährstelle Langst–Kaiserswerth](https://rhein-faehre.de/index.php/langst-kaiserswerth/). Ansichtsreferenzen von [Meerbusch](https://meerbusch.de/fileadmin/_processed_/2/a/csm_Faehrschiff_Michaela_II_c426fcd562.webp), [WDR](https://www1.wdr.de/nrw/duesseldorf/rhein-faehre-michaela-anlegen-meerbusch-100~_v-gseagaleriexl.jpg) und [Schiffbilder](https://www.schiffbilder.de/bild/motor---binnenschiffe~faehren~deutschland---rhein/1800/die-rheinfaehre-michaela-ii-beim-uebersetzten.html). Geometrie, Schrift, Flaggen und Wellenmotiv sind prozedural erzeugt.
- Geodaten © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), Auszug [BBBike Düsseldorf](https://download.bbbike.org/osm/bbbike/Duesseldorf/) vom 19.12.2026. [Fährverbindung](https://www.openstreetmap.org/way/5172541), [Westrampe](https://www.openstreetmap.org/way/36336855), [Zur Rheinfähre](https://www.openstreetmap.org/way/53048921), [Ostrampe](https://www.openstreetmap.org/way/6992660) und [Fährerweg](https://www.openstreetmap.org/way/36336854). Bearbeitete Geodaten einschließlich der daraus abgeleiteten Koordinaten stehen unter [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Die Attribution der App beibehalten.
