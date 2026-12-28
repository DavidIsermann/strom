# Rheinhafen Krefeld

`createPort({ route, basins, westBank }, ground)` aus [index.ts](./index.ts) liefert synchron `root`, `update(x, z, timeSeconds)` und `dispose()`. Die gesamte Geografie des Fernkurses passt strukturell. `westBank` liefert die Flusskante der Kaimauer am Containerterminal. Die exportierten `exclusions` an die LoD2-Gebäudeauswahl weitergeben. Der Renderer der Hauptszene übernimmt Wasser, Gelände, Brücken, Fahrbahn und Vegetation.

- Projektion wie im [Stadtkurs](../course/README.md). `ground(x, z)` gibt bereits die lokale Simulationshöhe über dem Wasser zurück. Der Fernkurs verrechnet `waterLevelNHN(z)` beim Geländeaufbau. Schiffe und Spundwände beziehen sich direkt auf Wasser bei `y = 0`.
- Eigene Modelle der Mühle Roters + Buddenberg mit Uhrturm, der Speicher Schou und des Hochsilos, des städtischen Lagerhauses und der Hafenmeisterei. Dazu kommen zwei Containerportale, fünf Auslegerkräne, Ladehöfe, Tankfelder, Hafenbahn und fünf Liegeplätze. Auf dem Rückweg ist St. Dionysius in Mündelheim zu sehen.
- Die Anlagen sind für die Ansicht vom Rad vereinfacht. Kranstellungen, Ladung, abgestellte Fahrzeuge, Beschilderung und Schiffe sind statische Szenenausstattung. Die Zäune folgen der geglätteten Fahrlinie. Einzelne industrielle Leitungen laufen in die Werksgebäude hinein.
- Ein prozeduraler Texturatlas (2048 × 1280) und indizierte 180-m-Kacheln mit vier Entfernungsstufen. Die Sichtweiten von 122, 310, 765 und 1850 m gelten ab Kachelgrenze. Kein Download und keine separaten Materialdateien.

## Blaue Stunde

`createPort` liefert zusätzlich `setDusk(enabled)`, `lamps` und [`reflectionLights`](../riverlife/README.md#blaue-stunde). Die 5,35 m hohen Leuchten an Torinseln und Zaunpfosten gehen über `lamps` an die Straßenbeleuchtung. Alle anderen Lichtpunkte, darunter die Arbeitsleuchten am Portal, rote Markierungen an Auslegern und Schornsteinen sowie die Lichter der Lieger, teilen sich einen Zeichenaufruf.

Die Farbanteile des Streulichts auf Stahl, Backstein und Ladung werden beim Aufbau einmal über Kachelgrenzen hinweg berechnet. Sie belegen mit der Fensterhelligkeit drei Bytes je Vertex. Der Alphakanal des vorhandenen Atlas trennt Fenster und Zifferblatt von Streben, Zeigern und Mauerwerk. Die Lichtverteilung ist ein Entwurf für die Spielmodelle. Die Näherung berücksichtigt Flächennormalen und Abschirmung nach oben, ohne eine zusätzliche Schattenkarte anzulegen.

In der Verfolgerkamera auf der Großen Rheinschleife eignen sich 16.360 m für die Terminalzufahrt, 16.598 m für Hafentor und Containerportal sowie 16.725 m für den Uhrturm der Mühle Roters + Buddenberg, die Brücke und den Liegeplatz.

## Bootshaus an der Drehbrücke

[boathouse.ts](./boathouse.ts) und der Zaunknick `terminalFence` in [roadside.ts](./roadside.ts) füllen den bisher leeren Blick bei der Anfahrt auf die Drehbrücke, km 16,68–16,82. Vorn läuft der Terminalzaun in die Tiefe, dahinter liegt das schwimmende Bootshaus mit Laufsteg, Dalben, Arbeitsboot und befestigter Böschung am Westufer. Die Anzahl der Meshes bleibt gleich. Hat das Gelände kein Hafenbecken wie beim Basismodell ohne DGM1, entfallen Bootshaus und Böschung. Der Zaun bleibt.

| Belegt | Quelle |
| --- | --- |
| Lage und Grundriss des Bootshauses, ca. 25 × 9 m, Vorbau zur Brücke | DOP, LoD2, [OSM](https://www.openstreetmap.org/way/939966276) |
| Traufe 7,95 m, First 8,7 m und Attika 9 m über dem Spielwasser, hohe Dalben 9,2 und 9,3 m | DOM1 |
| Laufsteg quer zum Ufer, zwei kurze Pfähle an der Wasserkante | DOP, DOM1, [OSM](https://www.openstreetmap.org/way/956689151) |
| Weißes Trapezblech, Lichtband, Schwimmkörper, Fachwerksteg, Betonböschung über Schüttsteinen | [Aufnahmen von Oliver Ewe](https://www.oliverewe.de/krefelder-drehbruecke-2/), nur zur Orientierung |
| Verlauf des Terminalzauns, Lücke am Lkw-Tor | DOP, [OSM](https://www.openstreetmap.org/node/2547846270) |

Geschätzt sind Blechteilung, Tür, Geländer, Farben, Leuchten, Form des Bootes, Zaunhöhe und Pfahlquerschnitte. Die Uferkante im Spiel liegt höher als im DGM1. Steg und Böschung sind daran angepasst. Das Boot liegt im Luftbild vor dem Vorbau, auf den Fotos fehlt es. Es gibt keine Beschriftung am Bootshaus.

Bewusst weggelassen sind die Kranbahn aus Beton am Ostufer und das kleine Betriebsgebäude am Brückenkopf. Die Kranbahn ist belegt, liegt aber in der Verfolgeransicht hinter der Böschung oder außerhalb des Bildes. Die senkrechte Kaimauer, die dort im Spiel steht, entspricht nicht der heutigen Böschung. Das Betriebsgebäude würde das Bootshaus verdecken.

| Hafenmodul mit DGM1 | vorher | nachher |
| --- | ---: | ---: |
| Meshes ohne Lichtpunkte | 56 | 56 |
| Dreiecke gesamt | 68.125 | 70.888 |
| Attribut- und Indexpuffer | 5,12 MB | 5,32 MB |
| Aktive Kacheln, höchstens | 30 | 30 |
| Aktive Dreiecke, höchstens | 36.241 | 39.004 |
| Lichtpunkte | 165 | 167 |

Ein CPU-Tiefenpuffer mit 960 × 540 Pixeln vergleicht die Verfolgerkamera vorher und nachher mit Gelände, Gebäuden, Brücken und Hafen, ohne Vegetation. Bei 16.720 m entfallen 5,0 % der Bildfläche auf neue Teile näher als 75 m, vor allem den Zaun, und 0,4 % auf Teile dahinter. Bei 16.740 bis 16.780 m nehmen Bootshaus, Steg und Böschung 1,0 bis 1,8 % ein. Zaunfelder zählen als geschlossene Fläche. Mit keinem anderen Szenenteil gab es eine Überschneidung. Die neuen Teile am Bootshaus sind mindestens 27 m von der Fahrlinie entfernt, der Zaun über 9 m.

Für die Grafikabnahme eignen sich **16.700, 16.720, 16.740, 16.760 und 16.780 m** in der Verfolgerkamera, 16.720 und 16.760 m zusätzlich in der Seitenansicht und zur blauen Stunde. Eine Sichtprüfung im Browser und eine Messung der Bildrate stehen aus.

## Kreisverkehr Düsseldorfer Straße

[roundabout.ts](./roundabout.ts) ersetzt die leere Wiese am Übergang vom Industriegebiet zur Brückenauffahrt, km 17,36–17,72. Rechts der Fahrlinie liegt dort der Kreisverkehr mit der Floßstraße. Der erhöhte Mittelkreis steckte schon im DGM1, Fahrbahn, Bäume und Ausstattung fehlten. Das Modul entfällt auf jeder anderen Streckenführung.

| Belegt | Quelle |
| --- | --- |
| Lage, Radien 16,6 und 24,4 m, fünf Äste, Verkehrsinseln, rote Radfurten, umlaufender Radweg | DOP, [OSM](https://www.openstreetmap.org/way/747750361) |
| Östliche Fahrbahn der Düsseldorfer Straße und die Ausfahrt nach Süden | DOP, [OSM](https://www.openstreetmap.org/way/50689584), [OSM](https://www.openstreetmap.org/way/747750363) |
| Position und Höhe der 13 Straßenbäume, 38 Gehölze und fünf Bäume im Mittelkreis | DOM1 abzüglich DGM1, 2025 |
| Verwildertes Klärwerksgelände in der Senke zwischen Floßstraße und Kreisverkehr | DOP, DGM1, [OSM](https://www.openstreetmap.org/way/121015645) |

Ein Gehölz neben der Fahrspur ist 2 m niedriger als im DOM1, die Höhe eines Baums im Mittelkreis ist geschätzt. Geschätzt sind außerdem Standorte und Höhe der sieben Masten, Bordhöhe, Schilder und ihre Standorte, die Tafel mit dem Ziel Uerdingen und die Staudenpflanzung. Die Bäume beschreibt der [nächste Abschnitt](#gehölze-am-kreisverkehr).

Zwei Anpassungen folgen aus der Spielstrecke. Die Fahrlinie schneidet den westlichen Ast, dessen Verkehrsinsel deshalb fehlt. Die südliche Ausfahrt quert die Fahrspur schon bei km 17,43–17,46, um die Lkw-Fahrbahn aus [hafengleis](../hafengleis/README.md) zu erreichen. In Wirklichkeit verläuft diese Querung flacher und länger. Belag und Blockmarkierung enden an beiden Stellen am Rand der Fahrspur. Drei Bäume der westlichen Reihe stünden auf der Fahrspur und entfallen. Leitplanken sind im Luftbild nicht erkennbar und wurden nicht ergänzt.

Bis auf die Bäume nutzt alles das Hafenmaterial. Der Atlas hat dafür eine fünfte Zeile mit Asphalt, Pflaster, Stauden und Schildern und misst 2048 × 1280, rechnerisch rund 2,7 MiB mehr mit Mipmaps.

Die beiden folgenden Tabellen zeigen den Stand vor dem Austausch der Bäume.

| Hafenmodul mit DGM1 | vorher | nachher |
| --- | ---: | ---: |
| Meshes ohne Lichtpunkte | 56 | 57 |
| Dreiecke gesamt | 70.888 | 78.670 |
| Attribut- und Indexpuffer | 5,32 MB | 5,90 MB |
| Aktive Kacheln, höchstens | 30 | 30 |
| Aktive Dreiecke, höchstens | 39.004 | 43.519 |
| Aktive Dreiecke bei 17.476 m | 27.459 | 36.105 |
| davon schattenwerfend | 330 | 10.576 |

Ein CPU-Tiefenpuffer mit 960 × 540 Pixeln vergleicht die Verfolgerkamera vorher und nachher mit Gelände, Gebäuden, Brücken und Hafen. Lücken im Laub sind berücksichtigt. Vorher nahm das Hafenmodul auf diesem Stück höchstens 0,1 % der Bildfläche ein.

| Station | Hafenmodul nachher | Leeres Gelände vorher | nachher |
| --- | ---: | ---: | ---: |
| 17.430 m | 16,5 % | 23,3 % | 18,8 % |
| 17.475 m | 10,6 % | 24,2 % | 17,9 % |
| 17.520 m | 14,2 % | 24,6 % | 15,2 % |
| 17.560 m | 29,4 % | 27,4 % | 9,8 % |

Die Korridorprüfung für Körper und vier Kameras meldet mit DGM1 und mit dem Basismodell keine Treffer. Der Belag endet 2,18 m neben der Fahrlinie. Stämme und Masten halten mehr als 4,5 m Abstand. Straßen und Wege liegen mindestens 3,9 m neben den LoD2-Gebäuden.

Für die Grafikabnahme eignen sich **17.430, 17.476, 17.500, 17.540 und 17.580 m** in der Verfolgerkamera, 17.500 m zusätzlich in der Seitenansicht und 17.476 m zur blauen Stunde. Eine Sichtprüfung im Browser und eine Messung der Bildrate stehen aus.

## Gehölze am Kreisverkehr

[grove.ts](./grove.ts) zeichnet die 56 Bäume und Sträucher bei km 17,39–17,72 mit den Modellen, dem Atlas und den Shadern aus [trees](../trees/README.md). Dort ändert sich nichts. Vorher bestand jede Krone aus einem geschlossenen Kern mit bis zu 5 m breiten, nur von einer Seite sichtbaren Blattflächen. Beim Vorbeifahren sprangen sie als Deckel und Lappen ins Bild. Standorte und Höhen sind unverändert.

| Belegt | Quelle |
| --- | --- |
| Kronendurchmesser je Baum, als flächengleicher Kreis aus einer Segmentierung der Höhen | DOM1 abzüglich DGM1, 2025 |
| Schmale, aufrechte Straßenbäume mit freiem Stamm, Krone rund 0,6 × Höhe | DOM1, Schattenwurf im DOP |
| Dichtes, gemischtes Gehölz mit breiten Kronen, niedrigem Unterwuchs und einzelnen schlanken Bäumen | DOM1, DOP, [Luftbild der WZ](https://www.wz.de/nrw/krefeld/kreisverkehr-entspannt-verkehrssituation-im-krefelder-hafengebiet_aid-52149259), nur zur Orientierung |
| Lockere Krone mit sichtbaren Ästen an einem Straßenbaum der Kreuzung vor dem Umbau | [Baustellenfoto der WZ](https://www.wz.de/nrw/krefeld/krefeld-die-flossstrasse-ist-gesperrt_aid-45029007), nur zur Orientierung |

Geschätzt sind Baumart, Verzweigung und Kronenansatz. Im Bestand verschmelzen Nachbarkronen im DOM1, deshalb ist der Durchmesser dort auf 0,95 × Höhe begrenzt. Der 16 m hohe Baum bei 17.510 m hat 13 statt gemessener 16,3 m, weil die Messung Nachbarn einschließt. Geschätzt ist die Krone außerdem bei (−7909, −12760), (−7924, −12789), (−7998, −12876), (−7988, −12866), (−8026, −12861) und (−7979, −12830,5). An der Fahrspur zurückgenommen sind die Gehölze (−8019, −12829), (−8042, −12841) und (−8096, −12911).

Die Platanenform steht für Straßenbäume und breite Kronen, die Pappelform für Kronen unter der halben Höhe, die Buschform für den Unterwuchs. Bis zu 3 nahe und 16 mittlere Modelle sind gleichzeitig aktiv. Dahinter folgt eine Silhouette, die zwischen 480 und 620 m ausblendet. Alle Übergänge überlappen sich, kein Baum erscheint schlagartig. Weiter entfernt entstehen keine Zeichenaufrufe. Wie bei allen anderen Bäumen der App wirken Straßenleuchten zur blauen Stunde nicht auf das Laub.

| Hafenmodul mit DGM1 | vorher | nachher |
| --- | ---: | ---: |
| Statische Dreiecke | 78.670 | 71.547 |
| Attribut- und Indexpuffer mit Instanzen | 5,90 MB | 6,09 MB |
| Aktive Dreiecke, höchstens | 43.519 | 43.067 |
| Aktive Dreiecke bei 17.450 / 17.500 / 17.550 / 17.600 m | 36.037 / 33.117 / 30.909 / 30.669 | 40.895 / 32.811 / 32.727 / 36.915 |
| Schattenwerfende Dreiecke der Bäume, höchstens | in den Kacheln enthalten | 6.312 |
| Zusätzliche Zeichenaufrufe am Ort, höchstens | 0 | 10, dazu bis zu 3 je Schattenkarte |
| Zusätzlicher Atlas | 0 | rund 12 MiB |

Der zweite Atlas entsteht, weil [nordgruen](../nordgruen/README.md) seinen eigenen nicht herausgibt. Eine gemeinsame Textur würde die 12 MiB und die zweite Erzeugung beim Laden sparen.

Eine CPU-Projektion der Verfolgerkamera mit nachgebildeten Blattmasken und dem mittleren Modell anstelle der Silhouetten vergleicht, wie viel Himmel innerhalb des Kronenumrisses sichtbar ist. Bei 17.475 m sind es rund 21 statt 3 %, bei 17.560 m 10 statt 2 % und bei 17.620 m 8 statt 3 %. Die Projektion der alten Kronen zeigt dieselben Deckel wie die Renderings.

Die Korridorprüfung für Körper, vier Kameras und Windzuschlag meldet mit Holz und Laub keine Treffer. Für die Grafikabnahme eignen sich **17.440, 17.475, 17.500, 17.560 und 17.620 m** in der Verfolgerkamera, 17.560 m zusätzlich in der Seitenansicht und zur blauen Stunde. Eine Sichtprüfung im Browser und eine Messung der Bildrate stehen aus.

## Daten und Bildreferenzen

Die bearbeiteten Kartenkoordinaten der Anlagen, Gleise und Ufer in diesem Ordner sind **© OpenStreetMap contributors**, [ODbL 1.0](https://www.openstreetmap.org/copyright). Lokaler [BBBike-Auszug Düsseldorf](https://download.bbbike.org/osm/bbbike/Duesseldorf/) vom 19.12.2026, unter anderem [Rheinhafen](https://www.openstreetmap.org/way/98044495), [Mühle](https://www.openstreetmap.org/way/158410278), [Schou](https://www.openstreetmap.org/way/247944568), [Lagerhaus](https://www.openstreetmap.org/way/196563883), [Hafenbahn](https://www.openstreetmap.org/way/112504456) und [St. Dionysius](https://www.openstreetmap.org/way/325891025). Bei Veröffentlichung die OSM-Attribution des Kurses übernehmen und die abgeleiteten Geodaten unter ODbL zugänglich machen.

Land NRW, Geobasis NRW, [DOP](https://www.wms.nrw.de/geobasis/wms_nw_dop?service=WMS&request=GetCapabilities), [DOM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dom1_tiff/dom1_tiff/), [DGM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dgm1_tiff/dgm1_tiff/) und [LoD2](https://www.opengeodata.nrw.de/produkte/geobasis/3dg/lod2_gml/lod2_gml/), [dl-de/zero-2-0](https://www.govdata.de/dl-de/zero-2-0). Sichtprüfung der Betriebsflächen, Messung von Dach- und Geländehöhen und Abgleich mit Gebäudegrundrissen in ETRS89/UTM 32N.

Architektur und Farbgebung nach den Ansichten von Industriekultur Krefeld zur [Roggen- und Gerstenmühle](https://www.industriekultur-krefeld.org/index.php/roggen-gerstenmuehle/), zum [Speicher Schou](https://www.industriekultur-krefeld.org/index.php/getreidespeicher-der-crefelder-lagerhausgesellschaft-schou/) und zum [Lagerhaus](https://www.industriekultur-krefeld.org/index.php/lagergebaeude-rheinhafen/), dem [Hafenprospekt](https://rheinhafen-krefeld.de/wp-content/uploads/2020/05/RHK_Imageflyer2018_web_01.pdf), der [Terminalbeschreibung](https://www.hgk.de/logistics-intermodal/standort-krefeld/) und [Baukunst NRW](https://baukunst-nrw.de/index.php/objekte/1625-st-dionysius-duisburg-muendelheim). Alle Geometrien und Oberflächen sind im Modul erzeugt.

## Prüfung

`npm run typecheck` und `npx vitest run src/krefeld`. Mit `STROM_ASSETS="$HOME/.cache/strom-assets"` kommen Fahrkorridor, vier Kameras, Böschung und Sichtlinie auf dem DGM1 hinzu. Die Tests verwenden automatisch den vorhandenen Fernkurs und andernfalls einen kleinen Testabschnitt. Mit Kursstand `f38d8d4` zusätzlich im temporären Aufbau mit Gelände, LoD2 und Brücken in Headless Chrome geprüft. Ein Durchlauf in 8-m-Schritten zwischen km 13,2 und 21 ergab vor Frustum-Culling höchstens 30 aktive Hafenkacheln und rund 36.000 Dreiecke pro Ansicht. Die Messung betrifft nur das Hafenmodul und enthält keine Schattenpässe.
