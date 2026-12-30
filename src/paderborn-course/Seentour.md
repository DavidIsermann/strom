# Paderborner Seentour

Die zweite Paderborner Runde (`seentour`) fährt vom westlichen Maspernplatz gegen den Uhrzeigersinn zu den Seen und über Schloss Neuhaus zurück. Strom zählt **25.875,94 m und 65,54 Höhenmeter**. Die Strecke hat 25 Einstiege und keine durchgehende gewertete Auffahrt. Die [Kurzbeschreibung](../../docs/Paderborn.md#paderborner-seentour) nennt geeignete Startpunkte.

## Fahrlinie

Die [Stadt Paderborn](https://www.paderborn.de/sport-freizeit/aktive-freizeit/radfahren/routen_touren/109010100000049678.php) und ihr [PB-1-Faltblatt](https://www.paderborn.de/sport-freizeit/download/Flyer_PB1_Paderborner-Seentour_2023.pdf) beschreiben die etwa 26 km lange Hauptroute. Die Variante am Nesthauser See entfällt. Grundlage des Nachbaus ist die [OSM-Radroutenrelation 1069753](https://www.openstreetmap.org/relation/1069753). Die [Liste der 232 gerichteten Wege](../../tools/paderborn-course/seentour_ways.py) kürzt vier Wege am Anschlussknoten. Sie lässt die Stichfahrt zur Infotafel und die Gegenrichtung an der Fürstenallee aus. An Dubelohstraße und Bielefelder Straße folgt sie den begleitenden Radwegen. Es wurde kein GPS-Track importiert.

Die 1.035 Punkte der ungerundeten Wegekette ergeben 26.468,83 m. [seentour.py](../../tools/paderborn-course/seentour.py) rundet die kurze Kehre am Platz aus, versetzt die Fahrlinie um 70 cm nach rechts, glättet enge Bögen und verlegt sie an zehn Stellen lokal um Gebäudeecken. Die Spielstraße bietet vier Meter ebene Fahrbahn. Ihre Breite und die Radien sind auf den Trainer abgestimmt. Aus den OSM-Oberflächen entstehen Asphalt, Pflaster, wassergebundene Abschnitte und die Bohlenbeläge von vier Holzbrücken.

Die 6.810 endgültigen Stützpunkte haben rund 3,80 m Abstand. Bei 95 % der Punkte beträgt der Abstand zur ursprünglichen Wegekette höchstens 2,26 m. Am größten ist er mit 12,83 m bei km 21,20 am Zugang zum Auenpark. Der kleinste Kurvenradius liegt bei etwa 15 m bei km 21,86. Die erste und letzte Kante am Maspernplatz sind je rund 3,80 m lang. Der [Nahttest](seentour.test.ts) misst zusätzlich Radius und Höhenwechsel der versetzten Linie sowie Blick- und Zielpunkte aller vier Fahrkameras im Bereich von 38 m vor und nach dem Start. Eine 22-sekündige Fahrt aus der Verfolgerperspektive überquert den Start von km 25,793 bis 90 m in die neue Runde.

Vor engen Kurven wie hinter Schloss Neuhaus bei km 21,86 bremst das virtuelle Rad wie am Haxterberg.
Die [Kurvengrenze](../world/cornerSpeed.ts) richtet sich nach dem Radius und gilt auch für die
Zielprognose und beim Fortsetzen einer Fahrt. Die Leistung der Rolle bleibt davon unberührt.

## Quellen

| Grundlage                                                                                                                                            | Stand und Verwendung                                                                                                                                                                                                          |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Geofabrik, Regierungsbezirk Detmold](https://download.geofabrik.de/europe/germany/nordrhein-westfalen/detmold-regbez/detmold-regbez-261227.osm.pbf) | 27.12.2026, 21:21:36 UTC. Wege, Brücken, Ufer, Inseln, Häuser, Stege, Bänke und Laternen. © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). |
| [Geobasis NRW, DGM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dgm1_tiff/dgm1_tiff/)                                                       | 70 GeoTIFFs von 2022 und 2023, je 1 km². Boden, Höhenprofil, Ufer und Annäherung an lokale Wasserstände.                                                                                                                      |
| [Geobasis NRW, DOM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dom1_tiff/dom1_tiff/)                                                       | 34 GeoTIFFs von 2022 und 2023 entlang des Kurses. Gebäudehöhen, Kronen, Brückenoberkanten.                                                                                                                                    |
| [Geobasis NRW, digitale Orthophotos](https://www.wms.nrw.de/geobasis/wms_nw_dop?SERVICE=WMS&REQUEST=GetCapabilities)                                 | 34 Ausschnitte des Layers `nw_dop_rgb` mit 1 m je Pixel. 27 vom 06.04.2024, sieben vom 25.06.2024 laut Fluginformation `nw_dop_utm_info`. Dienen zur Sichtkontrolle und Auswertung der Bodenfarben und Vegetation.            |

Die NRW-Produkte verwenden EPSG:25832 und die [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0). Der Maspernplatz bei 51,723106° N und 8,751818° E ist wie bei [Haxterberg](README.md) der Ursprung. Ein Meter nach Osten erhöht x, ein Meter nach Süden z. y ist die Höhe über NHN abzüglich 100 m. Zu den [139 Eingaben](../../tools/paderborn-course/seentour.sha256) der Strecke kommen [50 LoD2-Kacheln](../../tools/paderborn-city/seentour.sha256) von Geobasis NRW aus dem Februar 2026 für die Gebäude.

Die OSM-Ableitungen in [seen.json](seen.json), [lake-relief.json](../paderborn/lake-relief.json), [lake-sites.json](../paderborn/lake-sites.json), [lakes.json](../paderborn/lakes.json), [shores.json](../paderborn/shores.json), [lake-crossings.json](../paderborn/lake-crossings.json) und der [gemeinsamen Karte](../cartography/paderborn.json) stehen unter ODbL 1.0. Referenzfotos dienen ausschließlich dem Sichtvergleich. Sie werden weder ausgeliefert noch als Texturen genutzt.

## Messung und Gestaltung

| Bestandteil              | Aus den Daten                                                                                                                                             | Vereinfachung im Spiel                                                                                                                                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fahrbahn                 | OSM-Wege und DGM1. Die Höhe weicht an 95 % der Stützpunkte höchstens 0,27 m vom Geländemodell ab.                                                         | Glättung und Übergänge an den Brücken. Die größte Abweichung von 5,18 m bei 17.137 m ist der Höhenunterschied zwischen der Franz Dirksmeyer-Brücke und dem Gelände darunter. Die Steigung reicht von −4,57 bis +5,39 %. |
| Gewässer                 | 74 Flächen mit getrennten Höhen, OSM-Ufer und Inseln. Uferpunkte und DGM1 liefern lokale Wasserspiegel, keine Pegelmessung.                               | Für sieben offene OSM-Wegstücke wird die kartierte Mittellinie auf 3 bis 10 m Breite erweitert. Gelände und Wasser verwenden dieselben Ringe. Die nächste Uferkante bestimmt die Höhe der Spiegelkamera.                |
| Straßen und Brücken      | 354 Nebenwege, 16 überquerte Brücken und acht Unterführungen. Lage und Richtung aus OSM, Oberkanten der querenden Straßen und der Bahn aus dem DOM1.      | Für die Unterführungen gelten mindestens 2,98 m lichte Höhe bei einer 53 cm dicken Platte. Widerlager, Geländer und Pfeiler sind nachgebildet.                                                                          |
| Bebauung                 | [6.487 Gebäudeteile](../../tools/paderborn-city/Seentour.md) im Paket, davon 38 OSM-Ergänzungen. Gelände, Dächer und Korrekturen aus LoD2, DGM1 und DOM1. | 4.693 vereinfachte Teile ohne Paket. Fenster, Türen und Materialien sind gestaltet.                                                                                                                                     |
| Pflanzen und Ausstattung | 37.574 Baumpositionen aus den Höhenmodellen, Orthophotos und OSM, 6.408 Uferproben, 104 Lampenstandorte, 36 Bänke und 97 Stege.                           | Baumarten, Schilf und 36 Boote sind gestaltet. Die Stege geben die Lage der Liegeplätze vor. Lampen stehen mit Abstand zu Fahrweg, Nebenstraßen, Wasser und Häusern.                                                    |
| Radverkehr               | Die freien Abschnitte werden mit der Fahrbahn und den Kameras abgeglichen.                                                                                | 33 Begegnungen mit 38 Personen einschließlich zweier Kuriere. Die Zahl ist eine Szenenentscheidung.                                                                                                                     |

Die eigenen Modelle der [Fischteiche](../fischteiche/README.md), des [Hermann-Löns-Stadions](../loensstadion/README.md), des [Lippesees](../lippesee/README.md) und von [Schloss Neuhaus](../neuhaus/README.md) dokumentieren ihre Maße, Fotoreferenzen und Annahmen getrennt.

Die [Straßenräume und Vorgärten](../paderborn/lakeLife/README.md) verwenden 42 Querschnitte mit 84 seitlichen Öffnungen. Auf den breiteren Straßen bleibt die vier Meter breite Fahrspur für Rad, Begegnungen und Zielband eben. Die zusätzlichen Flächen, Hecken, parkenden Autos und Menschen sind auch ohne das Paket sichtbar.

## Nachbau

Die folgenden Befehle laufen vom Projektverzeichnis aus. `uv` lädt die in den Skripten angegebenen Python-Versionen und Bibliotheken. Für die Quellen ein eigenes Verzeichnis verwenden. Der Abruf prüft jede Datei, auch schon vorhandene. Bei einer geänderten Kachel zuerst den neuen Datenstand ansehen und die Höhen und Bilder erneut vergleichen. Die Prüfsummen gehören zum dokumentierten Stand.

```sh
cache="$HOME/.cache/strom-paderborn-seen"
uv run --python 3.12 tools/paderborn-course/prepare.py --seentour "$cache"
uv run --python 3.12 tools/paderborn-course/seentour.py "$cache" --check
uv run --python 3.12 tools/paderborn-course/lakes.py "$cache" --check
mkdir -p .cache
uv run --python 3.13 tools/cartography/generate.py "$cache/seentour.osm.pbf" \
  --region paderborn --output .cache/map-check.json
cmp .cache/map-check.json src/cartography/paderborn.json
```

Ohne `--check` schreiben die beiden Generatoren die Kurs- und Umgebungsdateien neu. Der größere Kartenausschnitt deckt beide Paderborner Strecken ab. Der südliche Kurs verwendet weiterhin seinen [eigenen Quellensatz](README.md). Nach Geometrieänderungen auch die Tabellen für [Zielbanner](../world/finishLine/README.md) und [Publikum](../world/finishCrowd/README.md) mit `-t Seentour` erneuern. Die [Menüaufnahmen](../../tools/welcome/README.md#paderborner-seentour) sind ein getrennter Download.

Nach der Landschaft die [Seentour-Gebäude](../../tools/paderborn-city/Seentour.md) und anschließend den [Straßenraum](../paderborn/lakeLife/README.md) erzeugen. Die Reihenfolge verhindert, dass die Ausstattung mit neuen Gebäuden kollidiert.

## Sichtvergleich

Die Vergleichsserie umfasst je 44 Stellen auf der Fahrbahn ohne Ortsmodelle und mit der ausgestalteten Umgebung. Jeweils dieselben Meter bei Tag, Abendlicht und Dämmerung, mit Verfolgerkamera, 1.280 × 720 Bildpunkten und 195 s Szenenzeit. Die zusätzliche Prüfung in Bewegung umfasst den Rundenwechsel, die Fischteiche, das Stadion, den Hafen, die Wehrbrücke, das Schloss, die kurzen Paderbrücken und den Padersee in allen drei Lichtstimmungen. Nach der ersten Durchsicht kamen 26 Vergleichspaare je Lichtstimmung dazu. Die Fahrten unter der B 1, am Düker sowie über die Holzbrücken am Auenpark und an der Pader wurden ebenfalls in Bewegung geprüft.

| Meter ab Maspernplatz                                | Befund und Ursache                                                                                                                                                    | Entscheidung                                                                                                                                                                                                                                |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 125–163 und 25.728–25.758                            | Die Auffahrten liegen neben der unteren Fahrbahn. Eine breite Böschung des Heierswalls ragte in den Kameraraum.                                                       | Den seitlichen Abschluss am östlichen Durchlass verkürzen und die hohe Kamera vor niedrigen Brücken absenken.                                                                                                                               |
| 980, 3.622, 10.781, 12.441, 13.857 und 15.882        | Kleine Gewässer liegen in OSM nur als Linien vor. Unter den Brücken war Wiese zu sehen.                                                                               | Wasserflächen entlang von Rothebach, Lippe, Thune, Boker-Heide-Kanal und Roter Bach ergänzen. Unter sämtlichen 16 Brücken die Wasserfläche mit einem senkrechten Strahl prüfen.                                                             |
| 2.949–3.013, 12.448, 22.217–22.228 und 25.758–25.762 | Das interpolierte Ufer ragte an elf Stellen bis 14,5 cm über den Rand der Straße.                                                                                     | Die ebene Auflage seitlich verbreitern. Die Vermessung prüft die ganze Breite der Zielmarkierung.                                                                                                                                           |
| 3.220–3.277                                          | An der B 1 schnitten Widerlager und Böschung die Dubelohstraße. Das 3-m-Raster ließ Gras durch den Asphalt ragen.                                                     | Die Öffnung über beide Fahrbahnen ziehen und hier ein 1,5-m-Raster verwenden. Zwischen m 3.193 und 3.338 lag der Asphalt an allen 10.494 Stichproben mindestens 3,9 cm über dem Gelände.                                                    |
| 3.402 und weitere Zweiergruppen                      | Die seitliche Staffelung der ersten Person überschritt die Außenkante der Gegenfahrspur.                                                                              | Den vorderen Fahrer auf der normalen Gegenlinie belassen und den zweiten nach innen staffeln.                                                                                                                                               |
| 779, 12.248, 15.023 und 24.022                       | Zwei Lampen standen in Nebenstraßen, zwei Schilder an der Straße und im Kanal.                                                                                        | Die beiden Wegweiser zum Lippesee auf die linke Seite setzen. Alle Lampen und die volle Schildbreite gegen Nebenstraßen und Wasser prüfen.                                                                                                  |
| 12.239                                               | Der Mast schien durch den Schriftzug „Lippesee“. Sein Radius von 6 cm überstieg den Abstand der Schriftfläche von 5,2 cm zur Mittelachse.                             | Das Schild auf den Mast setzen. Ein [Sichttest](../paderborn/roadsides.test.ts) trifft bei allen 14 Schildern zuerst die Schriftfläche.                                                                                                     |
| 15.251                                               | Eine offene Querung verband Thune und Boker-Heide-Kanal auf unterschiedlichen Höhen. Die Thune verläuft hier im [Düker](https://www.openstreetmap.org/way/106287152). | Die Thune beiderseits auf 95,60 m NHN modellieren, den Kanal auf 97,50 m. Der PB-1-Weg bleibt durchgängig am Ufer. Der querende [Fußsteg](https://www.openstreetmap.org/way/33294102) gehört nicht zur Route und ist im Modell ausgelassen. |
| 21.199                                               | Der geglättete Bogen im Auenpark weicht um bis zu 12,83 m von der Wegachse ab.                                                                                        | Den größeren Radius für die Fahrt auf dem Trainer beibehalten. Der Schlossgrundriss bleibt am vermessenen Ort.                                                                                                                              |
| 21.206, 22.099, 22.316 und 22.870                    | Der Standardbelag für Brücken überdeckte den in OSM verzeichneten Holzbelag.                                                                                          | Querbohlen mit 16 cm Abstand zeichnen. Die Fahrfläche bleibt eben.                                                                                                                                                                          |
| 22.829 und 23.197                                    | Bei zwei sehr kurzen Brücken trafen sich die Böschungen über dem Wasser.                                                                                              | Die Brückenfläche beim Angleichen des Bodens aussparen.                                                                                                                                                                                     |
| 143, 14.635, 23.480 und 25.740                       | Die normale Bannerhöhe samt Sicherheitsraum passt nicht unter jede Brücke.                                                                                            | Dort schmale Zieltafeln tiefer anbringen. Die lichte Höhe der Bauwerke bleibt unverändert.                                                                                                                                                  |

```sh
for light in day sunset dusk; do
  COURSES=seentour WIDTH=1280 HEIGHT=720 CAMERA=chase DPR=1 STATION_TIME=195 \
    STATIONS='0 89 890 1700 2780 3035 3200 3840 5510 6060 6510 7760 9235 9420 10850 11330 13975 14560 15130 15650 16160 16550 16840 17005 17140 17340 18700 20000 21110 21370 21500 21550 21610 21760 21820 22060 22300 22840 23230 23555 23860 25150 25670 25810' \
    LIGHT="$light" STROM_REPORT="$PWD/.cache/seen-views-$light" npm run test:rides
done
```

Für den zweiten Vergleich dieselben Einstellungen mit `STATIONS='755 774 3200 3230 3255 3269 3280 3300 12222 12239 14985 15005 15220 15236 15251 15260 21200 21234 22094 22300 22324 22860 22880 23995 24015 25611'` verwenden. Das Schild am Eschenweg ist bei 12.239 m am linken Bildrand zu sehen.

## Fahrprüfung

Die [Korridorprüfung](../../tools/clearance/README.md) untersucht Fahrbahn, Gelände, Gewässer, Bauten und Kameras mit Datenpaket und in der Offline-Szene. Die [Begegnungsprüfung](../../tools/encounters/README.md) erfasst bei 33 Begegnungen alle 38 entgegenkommenden Personen. In 51.494 geprüften Positionen lag der kleinste Abstand bei 7,3 cm nahe Meter 8.831. Das ist der Abstand der modellierten Körper im Spiel.

An 51.749 von 51.752 in 50-cm-Schritten geprüften Zielpositionen passen beide Banner. Bei 25.737, 25.737,5 und 25.738 m bleibt nur die rechte Tafel. Bei 6.684, 9.556, 11.179 und 18.497 m steht die linke Tafel weiter außen, damit auch in der Kurve Platz für den Gegenverkehr bleibt. Für das Publikum gibt es an 738 von 1.522 Stichproben acht Plätze, an 235 Stellen drei bis sieben Plätze und an 549 Stellen keinen freien Platz.

```sh
STROM_ASSETS="$PWD/public" STROM_FALLBACK=1 \
  npx vitest run tools/clearance tools/encounters --maxWorkers=1 --reporter=verbose
for light in day sunset dusk; do
  COURSES=seentour WIDTH=1280 HEIGHT=720 CAMERA=chase DPR=1 SIGHT=1 \
    STEP=.25 SHOTS=135 WATTS=177 QUALITY=auto LIGHT="$light" \
    STROM_REPORT="$PWD/.cache/pb1-runde-$light" npm run test:rides
done
```

### Messfahrten

Messung am 31.12.2026 mit detaillierten Gebäuden, neuem Straßenraum und Kurvenbremse. Chrome auf dem Basis-M1 mit 8 GB, automatische Qualität, Verfolgerkamera, 1.280 × 720, DPR 1 und 177 W. Die Simulation rückte pro gezeichnetem Bild 0,25 Sekunden vor. Je Lichtstimmung eine vollständige beschleunigte Runde ohne Bildauslese oder zweite 3D-Szene. Die Bildrate bezieht sich auf den Renderer. Einzelne lange Bilder sind im Mittel kaum zu erkennen.

| Licht      | Bilder | Bilder je Sekunde |  Median | 99. Perzentil | Längstes Bild | Über 50 ms |
| ---------- | -----: | ----------------: | ------: | ------------: | ------------: | ---------: |
| Tageslicht | 11.597 |             59,90 | 16,7 ms |       16,8 ms |      100,0 ms |          3 |
| Abendlicht | 11.597 |             59,91 | 16,7 ms |       16,8 ms |       66,7 ms |          1 |
| Dämmerung  | 11.597 |             59,98 | 16,7 ms |       16,8 ms |       66,7 ms |          1 |

Die frühere Messung vom 28.12.2026 auf einem M1 Pro bezog sich auf die erste Fassung vor dem Ausbau von Gebäuden und Straßenraum. Für die separate Sichtprüfung mit Bildauslese gelten die Befehle oben.

### Fahrt mit simulierter Rolle

Die App-Fahrt begann bei der Franz Dirksmeyer-Brücke mit einem Ziel nach 515 m. Rolle und Pulsgurt wurden im Test je einmal getrennt und neu verbunden. Nach 615 m war die Fahrt gespeichert. Beim Vergleich von CSV und TCX stimmten 76 Messzeilen überein, davon 70 mit Puls. Echte Bluetooth-Geräte wurden nicht geprüft.

```sh
COURSES=seentour START_M=17095 WATTS=204 UNTIL=585 TARGET_M=515 \
  PULSE=band DROP=1 BAND_DROP=1 WIDTH=1280 HEIGHT=720 DPR=1 npm run test:app-rides
```
