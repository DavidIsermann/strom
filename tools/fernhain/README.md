# Fernhain für die Berliner Havelrunde

[createFernhain](../../src/fernhain/index.ts) liefert synchron eine `Stage`. In der Berliner Welt nach dem Gelände und den Gebäuden einmal einfügen.

```ts
import { createFernhain } from '../fernhain'

stages.push(createFernhain(course, ground))
```

Der Aufrufer übergibt `circuits.havel` und `terrain.ground`. Die Welt ruft vor jedem Bild `update(x, z, timeSeconds)` mit der Fahrerposition auf, beim Lichtwechsel `setDusk(enabled)` und beim Verlassen `dispose()`. Die Zeit ist für die statische Kulisse ohne Bedeutung. Bei einem Sprung reicht der erste Aufruf. Es gibt keine zusätzlichen Sperrkreise, externen Dateien, Netzwerkzugriffe oder App-Abhängigkeiten. Unter macOS und Linux genügen die Quelldateien. Den Aufruf in der Berliner Welt fügt die Projektleitung ein.

## Auswahl und Grenzen

- Der gemeinsame Boden liefert das vorhandene Relief bis rund 4 km. Fernhain benötigt dafür kein zweites Geländemodell zur Laufzeit. Die lokalen Meter verwenden `x = (lon − 13,25) × 67900`, `z = (52,49 − lat) × 111270` und `y = NHN − 29,38`. Die Entfernungen längs der geschlossenen Runde enthalten die Höhenänderung.
- [groves.py](groves.py) verwendet die Maxima der 1-m-Vegetationskarte vor der Ausdünnung durch Grunewald. Pro belegter Zelle gewinnt ein hohes Maximum nahe der Zellmitte. Zellen sind je nach Entfernung zur Runde 19 bis 43 m breit. Von 639.332 Maxima ab 10 m Höhe bleiben nach Gruppierung und Maskierung 65.247 Kandidaten. Die Dichte bestimmt die Breite der Gruppe. Den Nadelbaumanteil schätzt die Hauptbaumart des Oberstands. Außerhalb der Forstflächen gelten Laubkronen als Näherung.
- Die OSM- und LoD2-Masken und Sichtfenster von Grunewald, seine belegten Baumstandorte und [die Reservierungen der Szene](masks.mjs) bleiben ausgespart. Für die straßennahen Lampen genügt bei der Maskenermittlung eine Hilfshöhe. Sie liegen innerhalb des ohnehin freien Korridors. Die übrigen Höhen kommen aus DGM1 bzw. dem aktiven Bodensampler. Unter Wasser, bei ungültigen Werten und bis 24 cm über Pegel entfallen die Gruppen.
- [build.py](build.py) prüft in Schritten von 48 Kursmetern rundum 480 Richtungen aus 2,9 m über der Fahrbahn. Ein 8-m-Raster aus DGM1 und die näheren Dachflächen bestimmen den verdeckten Höhenwinkel. In fünf Tiefenbereichen zählen vor allem herausragende Kronen, Blickrichtung und Häufigkeit der Sichtbarkeit. Für die Gebäude kommt eine vorsichtige Abschattung durch die ausgewählten Gehölze hinzu. Das ist eine Stichprobe. Sichtbarkeit im einzelnen Bild entscheidet der Tiefentest der Szene.
- [groves.csv](../../src/fernhain/groves.csv) enthält 17.200 Gruppen. Je Zeile stehen der Ursprung eines 256-m-Quadrats und die durch Leerzeichen getrennten Einträge. Vier zweistellige Hexwerte geben X- und Z-Versatz, Höhe und Breite in Metern an. Die letzte Ziffer enthält die Bits für Nadelbaum (1), dichten Wuchs (2) und inneren Bereich (4). Sie bezeichnet eine Gruppe, keinen Einzelbaum.
- Der äußere Bestand hält mit der gesamten drehbaren Breite mindestens 180 m Abstand zur Strecke. Die 2.649 Gruppen im inneren Bereich erscheinen ausschließlich aus der Ferne, etwa über Buchten oder längs der AVUS. Sie wachsen abhängig vom Standort zwischen frühestens 495 und spätestens 823 m Blickweite vom Fuß aus auf ihre volle Größe. Selbst ihre volle Breite lässt beidseitig 18 m zur Fahrlinie frei. Die nahen und mittleren Bäume sowie die Ufer bleiben unverändert.
- Pro Gruppe stehen zwei Dreiecke an festen Weltkoordinaten, zur Kamera um die Hochachse gedreht. Sechzehn prozedurale Kronenprofile im 512²-Atlas speichern Flächenneigung, Helligkeit und Deckung mit Mipmaps. Die Neigung steuert das Licht der Sonne und der Himmelshemisphäre. Höhe, Formen, Unterwuchs und Laubfarben sind angenähert. Innerhalb einer Gruppe fehlt die Parallaxe der einzelnen Äste. Die Gruppen untereinander bewegen sich perspektivisch unabhängig.
- Im gemeinsamen Nebel schrumpfen die Gruppen ab frühestens 2.710 m wieder zum Fuß hin. Bei 3.250 m sind sie verschwunden. Ihr Umriss bleibt in beiden Übergängen geschlossen, denn eine gleichmäßige Teildeckung setzen manche Grafikkarten als festes Punktraster um. Die Entfernungen stehen als Konstanten in [groves.ts](../../src/fernhain/groves.ts). Der Instanzpuffer wechselt erst nach 64 m und enthält Reserve für die gesamte Blockdiagonale ab Mittelpunkt, Aktualisierung und Kameraversatz. Die Dächer blenden zwischen 2.920 und 3.600 m aus. Beide Materialien nutzen Alpha-to-Coverage. Die Stage erzeugt weder Echtzeitschatten noch einen separaten Spiegelpass.
- [extract.py](extract.py) liest die 46 bereits vorhandenen CityGML-Kacheln über den 600-m-Streifen von Havelstadt hinaus. Das entfernte Stadtprofil ist deshalb ein Ausschnitt. Die Auswahl prüft die vereinfachten, auf Meter gerundeten Außenringe gegen die bestehenden Gebäude, den Funkturm und andere Fernkörper. [roofs.json](../../src/fernhain/roofs.json) speichert Sockelhöhe über Pegel, First und untere Dachkante über Sockel in Dezimetern, danach X/Z-Paare in Metern. Die 310 Körper haben Fassaden mit gefiltertem Fensterraster und in der Dämmerung einzelne warme Fenster. Geneigte Dächer konvexer Vierecke bekommen einen vereinfachten First. Komplexe Dächer und Innenhöfe werden oben geschlossen. Die Sockel reichen bis unter den aktiven Boden.

## Quellen und Weitergabe

- © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), [Geofabrik Berlin](https://download.geofabrik.de/europe/germany/berlin.html), Stand 26.12.2026 um 21:21:21 UTC. Der öffentliche [Kurs](../../src/havel-course/README.md) und die Ausschlüsse für Wasser, Verkehrswege, Gebäude und Freiflächen bestimmen die Auswahl. Die abgeleiteten Tabellen `groves.csv` und `roofs.json` stehen unter der [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Bei Veröffentlichung die OSM-Attribution in der App sichtbar verlinken und die bearbeiteten Daten zugänglich machen.
- Senatsverwaltung für Stadtentwicklung, Bauen und Wohnen Berlin, [Vegetationshöhen 2020](https://daten.berlin.de/datensaetze/vegetationshohen-2020-umweltatlas-wms-cf995300), [ATKIS DGM1](https://daten.berlin.de/datensaetze/atkis-dgm-digitales-gelandemodell-fa02f9e1) und [3D-Gebäudemodelle LoD2](https://daten.berlin.de/datensaetze/3d-gebaudemodelle-im-level-of-detail-2-lod-2-3c7c49af) aus dem [ATOM-Katalog vom 26.03.2026](https://gdi.berlin.de/data/a_lod2/atom/0.atom). Berliner Forsten, [Forstbetriebskarte 2014](https://daten.berlin.de/datensaetze/alters-und-bestandesstruktur-der-walder-forstbetriebskarte-2014-umweltatlas-wfs-f15f6603). In den bestehenden Baumstandorten ist auch der [Baumbestand Berlin](https://daten.berlin.de/datensaetze/baumbestand-berlin-wfs-48ad3a23) der Senatsverwaltung für Mobilität, Verkehr, Klimaschutz und Umwelt enthalten. Berliner Geodaten unter [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0). Gemeinsamer Abrufstand 27.12.2026.
- Die Arbeit nutzt ausschließlich öffentliche Geodaten und selbst erzeugte Geometrie und Oberflächen. Originalkacheln und Prüfbilder verbleiben im lokalen Cache.

## Reproduktion unter Linux

Vorausgesetzt sind die Projektpakete und die Python-Umgebung aus [Havelterrain](../havel-terrain/README.md) mit den Paketen von [Grunewald](../grunewald/README.md) sowie lxml 6.2.1 aus [Havelstadt](../havelstadt/README.md). Eingaben sind der öffentliche [Kurs-Export](../havel-course/export.mjs), die DGM1-Kacheln, `havelstadt-footprints.json`, die 46 LoD2-ZIPs sowie der Cache von `tools/grunewald/sources.py` und `tools/grunewald/survey.py` mit `protected.wkb`, 31 NPZ-Dateien und der Forstbetriebskarte. Das Werkzeug speichert Zwischenergebnisse in `~/.cache/strom-review/fernhain`.

```sh
export D="$HOME/.cache/strom-review/berlin-data"
export PYTHONPATH="$D/lod2/deps"
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 OSMIUM_POOL_THREADS=1
export STROM_ASSETS="$HOME/.cache/strom-assets"
manifest="$PWD/tools/havelstadt/lod2.sha256"
(cd "$D/lod2" && sha256sum --check "$manifest")
nice -n 15 "$D/env/bin/python" -B tools/fernhain/extract.py
nice -n 15 "$D/env/bin/python" -B tools/fernhain/groves.py
nice -n 15 "$D/env/bin/python" -B tools/fernhain/build.py --check
nice -n 15 "$D/env/bin/python" -B tools/fernhain/verify.py
nice -n 15 npm run typecheck
nice -n 15 npx vitest run --maxWorkers=1 --silent=false tools/fernhain
```

`build.py` ohne `--check` schreibt beide Tabellen neu. Nach einer Änderung der Runde oder der Rohdaten alle Schritte erneut ausführen und die Sperrflächen kontrollieren.

## Geometrie und Bildprobe

[verify.py](verify.py) prüft alle Fernkörper auf Überschneidung mit 9.721 LoD2- und 326 Lite-Grundrissen. Kleinster Abstand zur Fahrlinie 611,56 m. Die 310 Fernkörper haben auch mindestens 65,25 m Abstand zum Rand der 2.143 Reservierungskreise aus `havelSites`. Die 14 [Havelwind-Sichtlinien](../havelwind/sightlines.py) und der Blick zum Grunewaldturm bei km 11,165 bleiben in der Draufsicht frei. Der kleinste Abstand der neuen Standorte zu vorhandenen Grunewald-Baumzentren beträgt 4,01 m. Die Tests erfassen hier nur die zusätzliche Geometrie.

[Der Rundentest](fernhain.test.ts) erfasst alle 3 m die eingereichten Dreiecke vor der Sichtfeldprüfung. Er prüft auch Sprünge, den Rundenschluss, die Freihaltung, die Speichergrenze und das Freigeben der Ressourcen. Die Tests mit beiden Geländevarianten laufen bei gesetztem `STROM_ASSETS`.

| Gelände                | Aktive Standorte der gesamten Runde | Aufrufe | Median Dreiecke | Spitze |
| ---------------------- | ----------------------------------: | ------: | --------------: | -----: |
| DGM1                   |                              17.191 |       2 |          21.134 | 26.770 |
| Basis                  |                              17.198 |       2 |          21.150 | 26.770 |
| Alle Standorte trocken |                              17.200 |       2 |          21.150 | 26.774 |

Die beiden Texttabellen umfassen 203.220 Byte, einzeln mit `gzip -cn` komprimiert zusammen 86.679 Byte. Geometrie und Atlas belegen zusammen höchstens 1,87 MB auf der GPU. Mit Kopien der Geometrie, Blockdaten und dem vorübergehenden Pixelpuffer ergeben sich 3,59 MB. Quelltext, Tabellen als Text bzw. JavaScript-Objekte, Treiber und kurzlebige Hilfsobjekte sind nicht eingerechnet. Der Atlas gibt die CPU-Pixel nach dem Hochladen frei. Die Messung liefert keine Bildrate auf dem M1.

Für den Vergleich eine lokale Kopie des Projekts bei `76ef98c` verwenden. Im zweiten Durchgang in der Kopie ausschließlich die Stage wie oben einbinden. Unter Linux wurden beide Durchgänge mit denselben Assetpaketen, im selben Renderer und mit denselben Fahrmetern ausgeführt.

```sh
export R="$HOME/.cache/strom-review/fernhain"
export SOFTWARE=1 CHROME=chrome COURSES=havel WIDTH=1088 HEIGHT=640 DPR=1
export STATIONS="880 4300 9790 10085 11165 13620 15480 17900 19180 19520 19880 20180 20500 20770"
STROM_REPORT="$R/before" nice -n 16 node tools/rides/run.mjs
# Stage in der Kopie einfügen
STROM_REPORT="$R/after" nice -n 16 node tools/rides/run.mjs
nice -n 15 "$D/env/bin/python" tools/fernhain/compare.py "$R/before" "$R/after"
```

### Vergleich der Tageslichtbilder

[compare.py](compare.py) prüft Aufnahmeparameter, Stationsreihenfolge und Renderer und zählt in den Bildzeilen 200 bis 319 die Pixel mit mindestens 16 Stufen Differenz in einem RGB-Kanal. Die Spaltenzahl beschreibt, wie weit sich diese Änderungen über die 1.088 Pixel Bildbreite verteilen. „Hellblau ersetzt“ zählt die vorher hellblauen Pixel, die im Grünkanal um mindestens 16 Stufen dunkler wurden. Das ist ein Näherungswert für geschlossene Lücken. Auch eine helle Fassade kann die Farbschwelle erfüllen.

| Kursmeter | Geänderte Pixel | Betroffene Spalten | Hellblau ersetzt | Zusätzliche Dreiecke |
| --------: | --------------: | -----------------: | ---------------: | -------------------: |
|       880 |           2.086 |                315 |            1.354 |               24.828 |
|     4.300 |           2.808 |                402 |            1.700 |               22.098 |
|     9.790 |           8.122 |                650 |            4.877 |               23.884 |
|    10.085 |             801 |                165 |              233 |               25.062 |
|    11.165 |               0 |                  0 |                0 |               26.304 |
|    13.620 |           2.670 |                301 |            1.586 |               20.252 |
|    15.480 |           1.858 |                155 |              966 |               18.738 |
|    17.900 |             414 |                 97 |              100 |               22.048 |
|    19.180 |           1.796 |                204 |              738 |               19.030 |
|    19.520 |           2.005 |                155 |            1.044 |               17.656 |
|    19.880 |           1.177 |                217 |              680 |               17.854 |
|    20.180 |           1.152 |                188 |              692 |               17.794 |
|    20.500 |           2.372 |                255 |            1.275 |               17.630 |
|    20.770 |          12.450 |                768 |            7.695 |               16.468 |

Beide Läufe mit Chrome 159 und SwiftShader meldeten keine fehlenden Pakete, Fehler oder auffälligen Bilder. Bei jeder Station kamen zwei Zeichenaufrufe hinzu. In allen 14 Vergleichen bleibt der Vordergrund ab Bildzeile 340 unter der Differenzschwelle. Das Kontrollbild am Grunewaldturm ist bytegleich.

An der Lieper Bucht sieht man Gehölzgruppen und einzelne Dächer am Gegenhang. Die Wasserfläche bleibt offen. An der Heerstraße bei 17.900 m ist der Gewinn klein, weil die Straßenbäume und Häuser die Sicht bereits weitgehend schließen. An der Jafféstraße ergänzen die Gruppen die Sicht hinter der Bebauung und am Ende der Straße. Die offenen Bahneinschnitte und die Flächen direkt vor den Messehallen bleiben bestehen. Die Bilder prüfen einzelne Blickrichtungen. Die Prüfung der Pufferwechsel im Rundentest ergänzt sie, kann aber keine kontinuierliche Sichtkontrolle auf dem Zielgerät ersetzen.

### Basisgelände in der Dämmerung

Die zusätzliche Probe mit `CAMERA=cockpit` (65° vertikal), `LIGHT=dusk` und `STATIONS="880 4300 9790 17900 19520 20500 20770"` nutzt dieselbe lokale Integration. Hier zeigt `STROM_ASSETS` auf eine Kopie ohne `havel-terrain` und `havelstadt`. Alle sieben Ansichten wurden gerendert. Der Testrunner meldet in diesem Fall erwartungsgemäß die fehlenden Dateien `grunewald-v1.bin`, `sommer-v1.webp` und `stadt.bin` sowie eine zusammengefasste HTTP-404-Meldung und beendet sich mit Status 1. Es gab keine weiteren Fehler oder auffälligen Bilder.

In der Weitwinkelansicht bei 9.790 m bleiben die Lichter am Gegenufer zwischen den Stämmen sichtbar. Bei 19.520 m ist die freie Fläche vor der fernen Stadtkante in der Basisversion deutlich größer. Die fehlenden Nahgebäude des optionalen Stadtpakets werden bewusst nicht nachgebaut.
