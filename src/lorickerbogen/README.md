# Löricker Bogen

`createLoerickerBogen(course, ground)` liefert synchron eine [Stage](../world/renderer.ts). Auf der Löricker Runde lädt [urban](../world/urban.ts) sie nach `createKaiserufer`.

```ts
import { createLoerickerBogen } from '../lorickerbogen'

// In urban(), sobald ground verfügbar ist
if (course.id === 'north') stages.push(createLoerickerBogen(course, ground.ground))
```

Die Stage braucht keine neuen Dateien im Asset-Paket und keine Änderung der Bepflanzung. Die übrigen Kurse erhalten bei direktem Aufruf eine leere Stage. Die vorhandenen Menschen, ihre Bewegungen, Gebäude und Bäume bleiben bei ihren bisherigen Modulen.

## Lage und Auswahl

Die Fahrt verlässt die Rheinrunde beim Pappelwäldchen. Bei 5.100 m liegen die Achsen in der Draufsicht rund 217 m auseinander. Unter der Theodor-Heuss-Brücke kreuzen sie sich auf verschiedenen Höhen. Auf der Rückfahrt beginnt die idealisierte Auffahrt bei rund 9.520 m. Die Objekte stehen zwischen 5.262 und 9.628 m. Der Brückenraum, die Badmintonpause bei 6.569 m und die Wege der Paare bei 7.834–7.862 und 8.906–8.939 m bleiben frei.

Für die Platzierung wurden die OSM-Punkte in die [lokale Projektion](../course/README.md) umgerechnet und auf die geglättete Linie von `circuits.north` projiziert. Die Stationierung aus horizontalen Segmentlängen weicht hier um weniger als einen Meter von der 3D-Fahrdistanz ab. In [Place](./place.ts) weist die erste Achse in Fahrtrichtung, die zweite horizontale Achse nach rechts. Bei einer schrägen Grenze verbindet das Modell die projizierten Ecken direkt. Es dreht sie nicht abschnittsweise parallel zur Fahrbahn.

| Fahrmeter ca. | Sichtbarer Bezug und Quelle                                                                                                                                                                                                                                                                                                                                             | Umsetzung                                                                                                                                             |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| 5.262–5.614   | Links zwei [Gartenflächen](https://www.openstreetmap.org/way/779325263) mit [Unterbrechung](https://www.openstreetmap.org/way/779325262) und [Tor](https://www.openstreetmap.org/node/13687012730) am [Wirtschaftsweg](https://www.openstreetmap.org/way/1493686512)                                                                                                    | Hecken, Staketen, Bohnenstangen, Blüten und zweiflügeliges Tor. Die Lücke zwischen den Flächen bleibt offen.                                          |
| 5.876 / 6.120 | [Radwegweiser](https://www.openstreetmap.org/node/11895644774) an der Abzweigung und [Erlebnisweg Rheinschiene](https://www.openstreetmap.org/node/4031385589) am Parallelweg                                                                                                                                                                                           | Drei Richtungen am Brückenabgang. Die kleine Tafel mit Dampfschiff steht rechts in 11,5 m Abstand.                                                    |
| 6.487–6.490   | [Bank](https://www.openstreetmap.org/node/9901248363) und [Myriadenstein](https://www.openstreetmap.org/node/5700168823)                                                                                                                                                                                                                                                | Bank mit Blick zum Fluss und heller Stein auf Sockel. Die Beschriftung ist angedeutet.                                                                |
| 6.796–7.108   | [Zaun am Strandbad](https://www.openstreetmap.org/way/616348251), [Gehölz](https://www.openstreetmap.org/way/618602540)                                                                                                                                                                                                                                                 | Die Zaunecken knicken zur Wiese ab. Die entfernten Spielfelder hinter der Böschung bleiben frei.                                                      |
| 7.294–7.790   | [Gehölzsaum](https://www.openstreetmap.org/way/763928422), [Strandzugang](https://www.openstreetmap.org/way/617376355), [Altarm](https://www.openstreetmap.org/way/160149983) und [Fußsteg am Wehr](https://www.openstreetmap.org/way/48918573)                                                                                                                         | Unterbrochener Uferbewuchs und zwei kurze Brüstungen auf gemauerten Wangen an der verbreiterten Querung. Die Stage ergänzt keine eigene Wasserfläche. |
| 7.875–7.986   | [Zaun](https://www.openstreetmap.org/way/108973622) und [Tor](https://www.openstreetmap.org/node/1248976289) an der Zufahrt zum [Sporthafen](https://www.openstreetmap.org/way/981527821)                                                                                                                                                                               | Der Zaun endet vor der geglätteten Kurve. Das Tor ist auf dem Zufahrtsweg einige Meter vom Gebüsch abgerückt.                                         |
| 8.144–8.397   | [Wiese](https://www.openstreetmap.org/way/618602537) des [Sonnendecks](https://www.openstreetmap.org/way/618602534), [Zaun](https://www.openstreetmap.org/way/618602536) und [Badgelände](https://www.openstreetmap.org/way/693984297)                                                                                                                                  | Rechts Schirme, Liegestühle und Lichterkette. Links beginnt die Einfriedung des Bades.                                                                |
| 8.451–8.736   | [Drehkreuz](https://www.openstreetmap.org/node/13235076023), [Stellplätze](https://www.openstreetmap.org/way/1442420189), [Deichzugang](https://www.openstreetmap.org/node/5827526992), [Automat](https://www.openstreetmap.org/node/6515648810), [Radständer](https://www.openstreetmap.org/way/616370014), [Wegweiser](https://www.openstreetmap.org/node/2573485576) | Zwei getrennte Eingänge, kleine Bankgruppe und eine Auswahl abgestellter Räder. Der Deichzugang steht vor dem vorhandenen Gebäude.                    |
| 9.010–9.318   | Rückseiten der Gärten am Deich und [Treppe mit Handlauf](https://www.openstreetmap.org/way/694835409)                                                                                                                                                                                                                                                                   | Einzelne Gartengrenzen unten am Hang. Oben führt der Zugang zur Treppe mit acht Stufen.                                                               |

### Gärten vor der Auffahrt, 9.474–9.628 m

Ab 9.525 m setzt die allgemeine Bepflanzung wegen der Rampe aus. Neben den Häusern blieb die Fläche deshalb leer. Tatsächlich folgen rechts unter dem Deich geschlossene Gärten mit hohem Baumbestand. [grove.ts](./grove.ts) setzt 23 Gehölze und fünf Hecken an ihre Stelle, darunter eine breite, blaugraue Zeder. Der Fußweg links und der Trampelpfad sind bereits im Gelände enthalten.

| Angabe                                                                            | Grundlage                                                                                                         |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Lage und Farbe der Kronen, Gartengrenzen                                          | Abgelesen aus dem Orthophoto, entzerrt auf Fahrmeter und Querabstand                                              |
| Höhen                                                                             | DOM1 minus DGM1, beispielsweise 13,5 m bei 9.512 m, 16,7 m bei 9.536 m, 15,6 m bei 9.588 m und 11,2 m bei 9.604 m |
| Gehölzarten, Kronenform, sommerliches Laub des hellen Blütenbaums, Heckenmaterial | Geschätzt                                                                                                         |
| Schlanker Baum mit 19,4 m bei 9.519 m                                             | Nur wenige Rasterzellen im DOM1, daher unsicher                                                                   |

Der Hang verdeckt von der Fahrbahn aus alles unterhalb von etwa 7 m Modellhöhe. Rasen, Teich und Terrassen fehlen deshalb, ebenso die Hauszugänge. Sie liegen an den Stichstraßen auf der abgewandten Seite. Ein helles Objekt am Hang bei 9.575 m ist im Luftbild nicht eindeutig und wurde ausgelassen. Der Laubbaum bei 9.477 m entfällt, weil dort bereits eine Platane aus `plantBanks` steht.

Zur Abnahme in der Verfolgeransicht eignen sich **9.440, 9.480, 9.496, 9.519 und 9.560 m**, bei 9.500 m zusätzlich die Seitenansicht. Abends fallen die Baumschatten zum Weg.

Die Befunde legen Ort, Abfolge und Nutzung fest. Gestaltung und Material der Tore, Schilder, Einfassung des Wehrs, Gartenpflanzen, Beleuchtung und Zahl der belegten Radplätze sind eigene Annäherungen. Bei der breiteren Fahrbahn rücken Objekte am Wegesrand seitlich aus dem Kamerabereich. Die Treppen am Bad und am Deich folgen dem Gefälle der Spielfläche. Am letzten Zugang beginnt das Gefälle erst etwa 15 m rechts der Achse. Bei zu flachem Ersatzgelände entfallen die betreffenden Stufen und Geländer. Pfosten und Stuhlbeine haben einzeln abgetastete Fußpunkte.

## Herkunft

- **© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)**, [BBBike Düsseldorf](https://download.bbbike.org/osm/bbbike/Duesseldorf/), Replikationszeit 19.12.2026, 00:00 UTC. Die daraus bearbeiteten Standortdaten in diesem Verzeichnis und die zugehörigen Referenzpunkte im Test stehen unter [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Die Attributions- und Veröffentlichungshinweise des [Kurses](../course/README.md) gelten auch hier.
- Land NRW, Geobasis NRW, [DGM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dgm1_tiff/dgm1_tiff/) über den bestehenden [Geländesampler](../terrain/field.ts). [DOM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dom1_tiff/dom1_tiff/), Kacheln 342_5679 und 343_5679 von 2022, für die Baumhöhen am Deich. [Digitale Orthophotos](https://www.wms.nrw.de/geobasis/wms_nw_dop?SERVICE=WMS&REQUEST=GetCapabilities) als Sichtreferenz für die Grenzen, Lichtungen und Zugänge, Layer `nw_dop_rgb`, EPSG:25832. [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0).
- Ergänzender Abgleich mit den [Bädern Düsseldorf](https://www.baeder-duesseldorf.de/baeder/freibaeder/strandbad-loerick/anfahrt-und-kontakt/) und dem [Lageplan des Sonnendecks, Seite 3](https://sonnendeck-duesseldorf.de/images/pdf/24-Seiter-2025.pdf#page=3). Alle Schilder, Illustrationen, Blätter und Oberflächen entstehen lokal im [Canvas-Atlas](./atlas.ts). Es wurden keine Fotoausschnitte, Logos oder fremden Spielmodelle übernommen.

## Darstellung und Prüfung

Alle Zellen nutzen dasselbe Lambert-Material und eine Textur mit 1024 × 640 Pixeln. [Batch und Frame](../kaiserufer/batch.ts) liefern die Geometrie. Die Indexbereiche wechseln bei 52 und 105 m Abstand zur jeweiligen Hülle. Ab 185 m entfällt die Zelle. Die hohen Gärten bei 9,5 km reichen bis 245 m und lösen sich zuvor zwischen 196 und 240 m auf. Die Meshes empfangen Schatten. Nur diese Gärten werfen welche, solange ihre Hülle höchstens 40 m entfernt ist. Die Leuchtpunkte am Bad und am Sonnendeck nutzen `pendants` und die gemeinsame [Beleuchtung](../world/lamplight.ts).

Die Messung alle zwei Fahrmeter über die gesamte Runde ergibt vor der Sichtfeldprüfung höchstens fünf aktive Zellen. Die Speicherwerte enthalten Attribute und Indexdaten.

| Gelände       | Zellen | Geometrie in Byte | Dreiecke gesamt | Gleichzeitig aktiv |
| ------------- | -----: | ----------------: | --------------: | -----------------: |
| DGM1          |     20 |         1.936.900 |          38.738 |  ≤ 11.442 Dreiecke |
| Ersatzgelände |     19 |         1.867.200 |          37.344 |  ≤ 10.364 Dreiecke |

Die Gärten bei 9,5 km sind ein einziges Mesh mit 7.676 Dreiecken und rund 384 KB. Es ist nur von 9.230 bis 9.970 m aktiv und kostet dort einen Drawcall, von 9.440 bis 9.665 m einen weiteren im Schattenpass. Der [Test am Deich](../../tools/lorickerbogen/grove.test.ts) misst 13,8 m Abstand zur Fahrlinie und zu allen vier Kameras. Er prüft außerdem Höhen, Sicht über die Böschung und den aktiven Bereich. Die Umrisse füllen an den fünf Abnahmepunkten rechnerisch 4 bis 10 % des Bildes. Verdeckung durch das Geländer ist dabei nicht berücksichtigt. Eine Abnahme im Browser steht für diesen Abschnitt noch aus.

Für die früheren Zellen gilt: Im integrierten Renderer auf Basis von `78dae8f` kamen bei allen 20 Vorher-Nachher-Vergleichen ein bis zwei Drawcalls pro Bild hinzu. Die Verfolgerkamera erfasst bei hoher Qualität und DPR 1 tagsüber 1000 × 568 Pixel und bei Dämmerung 960 × 540 Pixel. Chrome mit SwiftShader liefert die tatsächlichen WebGL-Aufrufe und Dreiecke pro Bild. Aus der Laufzeit des Software-Renderers lässt sich keine Bildrate auf dem Zielgerät ableiten.

| Fahrmeter | Motiv                     | Drawcalls vorher | Drawcalls nachher | Zusätzliche Dreiecke |
| --------- | ------------------------- | ---------------: | ----------------: | -------------------: |
| 5.555     | Gartentor                 |              124 |               125 |                2.594 |
| 5.866     | Radwegweiser              |              136 |               137 |                  126 |
| 6.479     | Bank und Myriadenstein    |              115 |               116 |                  206 |
| 7.760     | Wehr                      |              109 |               110 |                1.960 |
| 8.137     | Sonnendeck                |              137 |               139 |                3.788 |
| 8.143     | Sonnendeck bei Dämmerung  |              141 |               143 |                3.788 |
| 8.500     | Radständer                |              131 |               133 |                5.644 |
| 8.673     | Deichzugang               |              133 |               134 |                6.460 |
| 8.673     | Deichzugang bei Dämmerung |              137 |               138 |                6.460 |

Der [Geometrietest](../../tools/lorickerbogen/scene.test.ts) gleicht Referenzpunkte ab und prüft alle Detailstufen gegen einen beidseitig 3,06 m breiten Sicherheitsraum, die Laufwege, die Gebäudekanten aus City und die Stammfüße aus `plantBanks`. Die Live-Prüfung benötigt den obigen Einbau. Für die Standbilder steuert `tools/rides` ein leeres Chrome-Profil mit fester Uhrzeit an.

```sh
npm run assets:check
npm run typecheck
STROM_ASSETS=public STROM_REPORT=1 nice -n 14 npx vitest run --maxWorkers=1 tools/lorickerbogen
STROM_ASSETS=public STROM_FALLBACK=1 nice -n 14 npx vitest run --maxWorkers=1 tools/clearance/live.test.ts -t 'Löricker Runde'
COURSES=north STATIONS='5307 5555 5866 6103 6479 6780 7010 7440' WIDTH=1000 HEIGHT=568 DPR=1 QUALITY=high SOFTWARE=1 CHROME=chrome nice -n 14 node tools/rides/run.mjs
COURSES=north STATIONS='7760 7973 8137 8172 8500 8673 8700 9166' WIDTH=1000 HEIGHT=568 DPR=1 QUALITY=high SOFTWARE=1 CHROME=chrome nice -n 14 node tools/rides/run.mjs
COURSES=north STATIONS='5555 7760 8143 8673' LIGHT=dusk WIDTH=960 HEIGHT=540 DPR=1 QUALITY=high SOFTWARE=1 CHROME=chrome nice -n 14 node tools/rides/run.mjs
```
