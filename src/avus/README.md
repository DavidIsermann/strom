# AVUS an Königsweg und Krone

```ts
import { createAVUS, treeExclusions as avusTrees } from '../avus'

stages.push(createAVUS(course, terrain.ground))
```

Die Stage erwartet `circuits.havel` und den Bodensampler derselben Szene. Beim Aufbau
von Grunewald und Waldgrund `...avusTrees` zu den Sperrkreisen nehmen. Die Kreise
halten Fahrbahnen und die westliche Rampe frei. Der Renderer übergibt die Zeit in
Sekunden an `update` und schaltet die Fahrzeugleuchten mit `setDusk`. Die Stage
braucht keine eigenen Downloads.

## Vom Rad aus

Die Trasse beginnt am südlichen Ende der Auerbach-Unterführung bei km 0,39 und
endet bei der Abzweigung zur Havelchaussee um km 6,64. Das Tunnelstück im Norden
gehört zu Eichkamp. Aus der Projektion auf die Havelrunde ergibt sich folgender
Abstand zwischen der Fahrlinie und der nächsten äußeren Asphaltkante der A115.

| Kilometer | Abstand im Modell | Eindruck in Fahrtrichtung                                         |
| --------: | ----------------: | ----------------------------------------------------------------- |
|      0,88 |          ca. 18 m | Drei Fahrstreifen je Richtung hinter Zaun und schmalem Gehölzsaum |
|      1,74 |          ca. 15 m | Kurze, offene Blicke auf Leitplanke und Schilderbrücke            |
|      2,15 |          ca. 35 m | Die Autobahn rückt nach links, die Ausfahrt liegt davor           |
|      4,30 |          ca. 39 m | Meist nur einzelne Lücken im Wald                                 |
|      6,40 |          ca. 33 m | Zwei Fahrstreifen je Richtung vor dem Abbiegen                    |

Das Bezirksamt beschreibt den Verlauf des [Königswegs entlang der AVUS](https://www.berlin.de/ba-charlottenburg-wilmersdorf/ueber-den-bezirk/freiflaechen/strassen/artikel.177665.php).
Der grüne Maschendraht im Norden orientiert sich an einer [Aufnahme vom Königsweg](https://commons.wikimedia.org/wiki/File:K%C3%B6nigsweg_Berlin-Grunewald.JPG).
Länge und seitlicher Abstand des Zauns sind angenähert. Für eine durchgehende
Lärmschutzwand ergaben OSM und Luftbilder hier keinen belastbaren Anhaltspunkt.
Die Ausführung zeigt niedrige Schutzplanken. Die sieben Schilderbrücken haben
vereinfachte Tafeln. Die Deckung der Baumkronen dient als Näherung für den
Unterwuchs an beiden Seiten.

Am [Hüttenweg](https://www.openstreetmap.org/way/1059851414), am Forstweg und am
[Fischerhüttenweg](https://www.berlin.de/forsten/walderlebnis/ausflugstipps/suedwesten/keerans-range-und-havelblick-882730.php)
bleiben kurze Durchblicke zum Brückenbauwerk. Waldsaum liefert jeweils das
erste Wegstück. Am Fischerhüttenweg lässt das DGM1 einen durchgehenden Tunnel
zu. Bei den anderen Öffnungen endet die Auskleidung im Schatten vor dem Anstieg
des gemeinsamen Geländes. Im gröberen Basismodell verdeckt die Böschung die
Portale weitgehend. Auch die Seitenwege am Hüttenweg fallen dort steiler aus.

## Großer Stern am Hüttenweg

Zwischen km 2,67 und 2,77 öffnet sich der Wald. Königsweg, Hüttenweg,
Kronprinzessinnenweg und Teltower Weg treffen sich neben der Ausfahrt der A115 auf
einem hellen Platz aus Betonplatten und Asphalt mit rund 1.000 m². Die Stage baut
Platz, Rampenmündung, Haltlinien, Parkbucht, Laterne, zwei Schilder an der Rampe
und das Trafohaus. Die [Bestandsdaten](stern-survey.ts) sind von der
[Geometrie](stern.ts) getrennt. Fahrspur und Höhenprofil bleiben unverändert.

| Merkmal                                  | Grundlage                                                                                                                                                                                                                                             |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Betonplatten, Parkplätze, Laterne, Trafo | OSM, unter anderem [Platz](https://www.openstreetmap.org/node/27089520), [Fahrbahn](https://www.openstreetmap.org/way/4420986), [Laterne](https://www.openstreetmap.org/node/8648371996) und [Trafo](https://www.openstreetmap.org/node/10863053805)  |
| Bordkanten, Markierungen, Parkreihe      | TrueDOP20 Sommer 2025, gegengeprüft am [Frühjahrsflug 2025](https://gdi.berlin.de/services/wms/dop_2025_fruehjahr?request=GetCapabilities&service=WMS). Lage, Richtung und Länge der sechs Wagen stammen vom Frühjahrsflug                            |
| Öffnung und Höhen der Einbauten          | Laserscan der Landesvermessung, Kachel 380/5814. Der Himmel ist bei 2682–2712 m von 28 m links bis 14 m rechts frei. Laterne 7,28 m, Schilder 3,78 und 3,55 m, Trafodach 2,68 m                                                                       |
| Geschätzt                                | Plattenmaß 5 × 3,6 m, Typen und Ausstattung der sechs Fahrzeuge, Farben von zwei Pkw (im Luftbild weiß, hier silbern und blau), STOP als Schildinhalt (aus den Haltlinien abgeleitet), Fassade des Trafohauses, Leuchtenkopf, Ränder unter Baumkronen |

Freie Ecken des Aufmaßes werden zu kurzen Bögen. Daran schließt eine 0,6 bis 2 m
breite Böschung aus Sand und Erde an, die unter dem Gelände ausläuft. Im DGM1
sinkt ihre mittlere Neigung dadurch von etwa 21 auf etwa 10 Grad. Geteilte Ecken und
Anschlüsse an die Fahrspur bleiben an ihrem Platz. Der Schatten unter den Wagen
liegt als Eckenfarbe in den Flächen des Platzes. Jeder Reifen steht auf der
gezeichneten Fläche, die Räder federn Verwindungen der Parkbucht aus. Der erste
Wagen nutzt die feinste Stufe von `car()`, die übrigen die mittlere mit Fugen,
Griffen, Zierleiste oder Seitenfenstern. Glas und Gummi haben eine eigene Rauheit.
Jede Fläche erhält an allen vier Ecken dieselbe Materialnummer. Andernfalls
interpoliert der Shader zwischen Lack und Gummi durch die Kennungen für
Scheinwerfer und Rücklichter und erzeugt bei Dämmerung helle Streifen unter
den geparkten Fahrzeugen. Prüfpunkte in der blauen Stunde sind 2.671 und 2.688 m.

Der Platz und die parkenden Fahrzeuge sind zwei zusätzliche Zeichenaufrufe mit
zusammen rund 6.400 Dreiecken (Platz 3.800, Fahrzeuge 2.588). Sie erscheinen ab 210 und 170 m Entfernung. Im
Umkreis von 45 m werfen die Fahrzeuge Schatten. Schilder, Laterne und Trafohaus liegen im
vorhandenen Straßenstück. Die AVUS erreicht damit höchstens zehn Aufrufe, das ist die Grenze
im Rundentest. Die Sperrkreise für den Bewuchs stehen in `treeExclusions`.

Für die Grafikabnahme eignen sich 2655, 2672, 2688 und 2700 m sowie bei 2694 m
der Blick nach links, jeweils am Tag und in der Dämmerung. Im gröberen
Basismodell liegt der Platz großenteils unter der Böschung, die Fahrzeuge
entfallen dort. Laut OSM liegen bei 2676–2711 m auch auf der Fahrlinie
Betonplatten. Im Spiel bleibt sie asphaltiert.

## Profil und Laufzeit

Die gemeinsame Längsachse der OSM-Richtungsfahrbahnen verläuft nach Südwesten,
die positive Querachse zum Radweg. Alle 18 m speichert die Tabelle den Versatz
der Mitte und die Höhe in Zentimetern. Das DGM1 bildet an Unterführungen teils
die untere Straße ab. Der Generator überbrückt diese Stellen durch Interpolation
zwischen den intakten Zufahrten. Die Stage setzt das Profil alle 6 m auf das
aktive Gelände und begrenzt die Steigung auf 3,9 Prozent. Die erste Fuge zum
Auerbachtunnel hat eine Scheitelhöhe von 20,165 m über dem Projektpegel.

Straßenstücke von 216 m fassen Asphalt, Planken, Einbauten und Böschungen zusammen.
Zaun und Gebüsch begrenzen den gezeichneten Bereich entlang der Längsachse.
Zwei Instanzgruppen verwenden die mittlere Stufe von [Pkw und Transporter der Fähre](../ferry/README.md#fahrzeuge). Der Verkehr ist
reproduzierbar simuliert und fährt auf den je zwei durchgehenden Spuren.
Scheinwerfer und Rückleuchten leuchten abends im Material. Es gibt keine
zusätzlichen Lichtquellen. Nur die parkenden Fahrzeuge am Großen Stern werfen
Schatten.

## Daten und Reproduktion

- [© OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), Auszug [Geofabrik Berlin](https://download.geofabrik.de/europe/germany/berlin.html), Stand 26.12.2026 21:21:21 UTC. Die aus Fahrbahnen, Rampen und Schilderbrücken abgeleitete [Tabelle](survey.ts) steht unter [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Bei Veröffentlichung die OSM-Attribution der Havelrunde und den Zugang zu den abgeleiteten Daten beibehalten.
- Geoportal Berlin, [DGM1](https://gdi.berlin.de/data/dgm1/atom) und [Vegetationshöhen 2020](https://daten.berlin.de/datensaetze/vegetationshohen-2020-umweltatlas-wms-cf995300). Die [Sommerluftbilder 2025](https://daten.berlin.de/datensaetze/digitale-farbige-trueorthophotos-sommer-2025-truedop20rgbi-wms-d714b73c) dienten der Sichtkontrolle, am Großen Stern zusammen mit dem [Laserscan](https://gdi.berlin.de/data/a_als/atom) auch der Vermessung. Berliner Geodaten unter [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0). Alle Texturen entstehen prozedural.

Der [Generator](../../tools/avus/generate.py) verwendet dieselben Python-Pakete
und Caches wie [Havelkurs](../havel-course/README.md) und
[Grunewald](../../tools/grunewald/README.md). Er liest `berlin-west.osm.pbf`
und `dgm/DGM1_*.npy` aus dem gemeinsamen Verzeichnis sowie die 1-m-WMS-Kacheln
in `~/.cache/strom-review/grunewald`. Ohne `--check` schreibt er die Tabelle neu.

```sh
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 OSMIUM_POOL_THREADS=1
cache="$HOME/.cache/strom-review/berlin-data"
nice -n18 "$cache/env/bin/python" tools/avus/generate.py --check
AVUS_DGM="$HOME/.cache/strom-assets/havel-terrain/grunewald-v1.bin" \
  nice -n18 npx vitest run src/avus tools/avus --maxWorkers=1 --silent=false
```

Der Rundentest prüft die aktiven Aufrufe vor dem Kamera-Culling, die Spurbindung
und den Abbau. Mit `AVUS_DGM` untersucht der [Geländetest](../../tools/avus/terrain.test.ts)
beide Höhenmodelle. Er prüft den freien Korridor von ±4,5 m über die ganze
Runde, die Fahrspuren in Meterabständen und 3.093 Sichtlinien vom Fahrerauge
in 1,57 m Höhe zu einem 1,40 m hohen Fahrzeug 58 m voraus. Die Sichtprüfung
erfasst Verdeckung durch das Relief. An den beiden Referenzstellen sowie im
Durchlass am Fischerhüttenweg werden zusätzlich Strahlen gegen die feste
3D-Geometrie geprüft. Bäume, Maschendraht und Sträucher sind im Spielbild
zu beurteilen. Der [Platztest](../../tools/avus/stern.test.ts) prüft Auflage,
freien Korridor und Bildanteil am Großen Stern. Mit `STERN_SKETCH=<Ordner>` schreibt er
CPU-Skizzen als PPM. Für die Bildkontrolle eignen sich insbesondere 882, 2670 und
4299 m bei Tageslicht und in der Dämmerung.
