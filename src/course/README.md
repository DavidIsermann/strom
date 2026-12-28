# Düsseldorfer Rheinkurs

Indoor-Runde vom unteren Rheinwerft am Burgplatz nach Süden. Die Strecke führt unter der Rheinkniebrücke hindurch, vorbei an Landtag und Rheinturm bis zum Rand des Medienhafens, südlich um den Turm und am Apollo-Platz erneut unter der Brücke hindurch. Nach der Auffahrt geht es auf der Nordseite der Rheinkniebrücke nach Oberkassel. Auf den Rheinwiesen unterquert der Kurs die Oberkasseler Brücke, folgt dem Deich nach Niederkassel und wechselt auf der Südseite der Theodor-Heuss-Brücke nach Golzheim. Über Rheinpark und Tonhallenufer geht es unter der Oberkasseler Brücke zurück zur Altstadt.

## Schnittstelle und Einbau

[Die Exporte](./index.ts) sind reine TypeScript-Daten ohne Netz-, DOM- oder Renderer-Abhängigkeit.

- `Point` hat `x` nach Osten, `z` nach Süden und `y` nach oben, jeweils in Metern. `project(lat, lon, y = 0)` verwendet WGS84-Grad, `x = (lon - 6.77) * 69700` und `z = (51.23 - lat) * 111250`. Das ist eine lokale Näherung.
- Das Modell setzt den ebenen Wasserspiegel auf `y = 0`. Für Geländedaten gilt `y = Höhe in m NHN − 27.7`. Der gewählte Bezug ist ein gestalterischer Niederwasserstand. Er entspricht keinem abgelesenen Tagespegel. Die untere Promenade liegt bei ca. 5 m, die Rheinwiesen teils bei 3,6 m, die Deiche bei ca. 8,4 m.
- `route` ist zyklisch. Zum Schließen den letzten Punkt mit Punkt 0 verbinden. 2.287 Punkte, horizontal ca. 9.149 m, ca. 32 Höhenmeter, maximal +4,08 % und −4,60 %, minimaler diskreter Kurvenradius ca. 33 m. Die ersten Meter führen südsüdwestlich. Der Rheinturm steht rund 22° rechts der Startrichtung. Diese Sichtachse über dem Fluss für die Kamera freihalten.
- `segments` enthält aufsteigende Startindizes in `route`. `landmarks` enthält Ankerpunkte am Boden. Bei Gebäuden sind es meist Grundrisszentren, bei Plätzen und Parks repräsentative Punkte. Die Gehry-Bauten sind einzeln als Neuer Zollhof 1, 2 und 3 enthalten.
- `eastBank[i]` und `westBank[i]` begrenzen denselben Querschnitt bei `y = 0`. Die 544 Paare laufen von Norden nach Süden stromaufwärts. Am Rheinknie dreht der Fluss nach Westen. Für das Wassernetz jeweils benachbarte Paare verbinden. Eine Sortierung nach `z` zerstört den Bogen. Die Ufer markieren die Wassergrenze, die Geländeoberkante liegt landeinwärts.
- `bridges[].points` beschreibt die Straßenachse von West nach Ost auf Deckhöhe. `pylons` enthält **einzelne Stiele** auf Deckhöhe. Positionen und Höhen der Radwege sind bereits in `route` enthalten. Beim Aufbau ein kleines vertikales Rendering-Offset für den Belag vorsehen.

| Bauwerk | Deckbreite ca. | Pylonstiele | Radweg über Wasser | Max. Deckhöhe |
| --- | ---: | ---: | --- | ---: |
| Rheinkniebrücke | 29 m | 2 am linken Ufer | 12,4–12,8 m nördlich der Achse | 19,1 m |
| Oberkasseler Brücke | 35 m | 1 mittig | beidseitig darunter | 19,2 m |
| Theodor-Heuss-Brücke | 27,1 m | 4 innen am Radweg | 11–12 m südlich der Achse | 18 m |

Für das Terrain die erhöhten Teile der Radwegrampen separat abstützen. Ungefähre Bereiche in der Grundrunde sind die Indizes 557–880 und 1398–1718. Unter dem Deck muss das Gelände auf der unteren Ebene bleiben. An den beiden Kreuzungen der Fahrlinie um die Rheinkniebrücke liegen die Deckoberflächen ca. 13,3 und 8,8 m auseinander. Unter der Oberkasseler Brücke beträgt der Abstand zwischen Weg und Deckoberseite links ca. 12,2 und rechts ca. 12,9 m. Die Trägerhöhe geht davon noch ab.

## Optionale Nordschleife

`northRoute` ist eine vollständige, ebenfalls zyklische Alternative mit 3.306 Punkten, ca. 13.225 m und 35 Höhenmetern. Dazu ausschließlich `northSegments` verwenden. Die Ufer und Bauwerke bleiben gleich. Die Strecke zweigt nach den Oberkasseler Rheinwiesen ab, folgt dem unteren Weg am Pappelwäldchen und unterquert die Theodor-Heuss-Brücke bei etwa `x = -1021, z = -1639`. Dort beträgt der Abstand zur Deckoberseite 10,7 m. Nach einer weiten Schleife am Löricker Rheinufer führt der Rückweg auf dem höheren Niederkasseler Deich zur Brücke. Der zweite Rampen- und Deckbereich liegt hier ungefähr zwischen Index 2382 und 2737.

Der [asphaltierte Radweg in den Rheinwiesen](https://www.openstreetmap.org/way/778100815) geht bei Lörick in einen [unbefestigten Uferpfad](https://www.openstreetmap.org/way/103956451) über. Für die Simulation sind dessen rund 1 km geglättet und befestigt. Die Querung der Senke am westlichen Ende, die Verbindung zum [Deich](https://www.openstreetmap.org/way/105217909) und die westliche Brückenzufahrt sind idealisiert. Zusätzliche Geländekacheln der Variante sind `341_5679` und `341_5680`.

## Datengrundlage und Bearbeitung

**Geodaten © OpenStreetMap contributors**, [Urheberrecht und Lizenz](https://www.openstreetmap.org/copyright). Die bearbeitete Geodatensammlung in [data.ts](./data.ts) und die daraus erzeugten Koordinatendaten stehen unter der [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Bei Veröffentlichung die [OSMF-Hinweise zur Attribution](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines) berücksichtigen, in der Ansicht beispielsweise [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) sichtbar verlinken und die abgeleitete Datenbank unter ODbL zugänglich machen. Die Lizenzangabe bezieht sich auf die Geodaten.

- [BBBike Düsseldorf, OSM-PBF](https://download.bbbike.org/osm/bbbike/Duesseldorf/), Replikationszeit laut PBF-Header 19.12.2026 00:00 UTC. Lokaler Auszug mit osmium. Ausgewählte Rad- und gemeinsame Gehwege, Straßenachsen, Brückenumrisse und Gebäude wurden in die lokale Projektion umgerechnet und als bearbeitete Stützpunkte übernommen. Beispiele sind die OSM-Wege [Rheinwerft](https://www.openstreetmap.org/way/147841549), [Rheinkniebrücke](https://www.openstreetmap.org/way/369741278), [Rheinwiesen](https://www.openstreetmap.org/way/143653731), [Deich](https://www.openstreetmap.org/way/194017244), [Theodor-Heuss-Brücke](https://www.openstreetmap.org/way/827633309), [Rheinpark](https://www.openstreetmap.org/way/29423715) und [Tonhallenufer](https://www.openstreetmap.org/way/14392272).
- Ufer aus den äußeren Wegen der OSM-Relationen [13897550](https://www.openstreetmap.org/relation/13897550) und [13166883](https://www.openstreetmap.org/relation/13166883). Die Querschnitte sind von Hand gepaart. Buhnen, kleine Buchten, Schwimmstege, Hafenbecken und die Innenkante der Mole am Robert-Lehr-Ufer sind vereinfacht oder ausgelassen.
- Land NRW, Geobasis NRW, [DGM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dgm1_tiff/dgm1_tiff/) und [DOM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dom1_tiff/dom1_tiff/), [Datenlizenz Deutschland – Zero – Version 2.0](https://www.govdata.de/dl-de/zero-2-0). GeoTIFF-Raster 1 m, Kacheljahr 2022, ETRS89/UTM 32N (EPSG:25832), Ostwerte 342–344 und Nordwerte 5676–5680 in km. Das Geländemodell liefert Bodenhöhen. Für Brückendecks und Pylonlagen wurden Längs- und Querschnitte im Oberflächenmodell ausgewertet. Hindernisse wie Seile, Autos und Vegetation führen dort zu Ausreißern. Die Höhenstützpunkte sind gerundet und auf Fahrbarkeit abgestimmt.
- Plausibilitätsabgleich mit der [Stadt Düsseldorf](https://www.duesseldorf.de/amt-fuer-bruecken-tunnel-und-stadtbahnbau/bruecken) und Baukunst NRW zu [Rheinkniebrücke](https://baukunst-nrw.de/index.php/objekte/318-rheinkniebruecke) und [Theodor-Heuss-Brücke](https://www.baukunst-nrw.de/index.php/objekte/251-theodor-heuss-bruecke).

## Grenzen und Prüfung

Die tatsächlichen engen Rampen am Johannes-Rau-Platz und in Golzheim sind für das Indoor-Fahren deutlich aufgeweitet. Hinzu kommen vereinfachte Übergänge am Medienhafen, am Deich und zur westlichen Auffahrt der Nordbrücke. Lokal weicht die Strecke dort um mehrere Dutzend Meter von den kartierten Wegen ab. Sie ist eine Simulationsstrecke. Befahrbarkeit im Straßenverkehr, Baustellen, Fußgängerregelungen und Hochwasser sind nicht abgebildet.

Die Stützpunkte sind die editierbare Quelle. Der Modulimport tastet die geschlossene Linie zunächst alle 2 m ab, glättet horizontal und vertikal mit periodischen Gauß-Filtern und verteilt die Punkte erneut alle ca. 4 m. Brücken und Ufer werden durch Chaikin-Unterteilung gerundet. Änderungen mit `npx vitest run src/course` prüfen. Rohdaten, Renderdateien und ein Download zur Laufzeit sind dafür entbehrlich.
