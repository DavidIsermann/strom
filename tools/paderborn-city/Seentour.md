# Gebäude der Paderborner Seentour

Die Seentour verwendet denselben [Hausbau und dieselben Sichtweiten wie Haxterberg](README.md). [lake_city.py](lake_city.py) erzeugt aus einem gemeinsamen Vermessungslauf das NCT1-Paket und die kleineren [Grundrisse mit Dachparametern](../../src/paderborn/lake-buildings.json). Beide beziehen sich auf PB 1 mit Ursprung Maspernplatz und Höhe in Metern über NHN abzüglich 100 m.

[city.ts](../../src/paderborn/city.ts) lädt nur das Modell der gewählten Runde vom lokalen Server. Die bereits mit gzip komprimierte Datei gehört nach `public/paderborn/seentour.bin` und wird ohne zusätzliches HTTP-Attribut `Content-Encoding` ausgeliefert. Fehlt das Paket oder ist es unlesbar, lädt die App nur die einfacheren Häuser dieser Runde. Ein Abbruch beendet auch den Aufbau der Ersatzszene.

## Herkunft und Stand

- Land NRW, Geobasis NRW, [LoD2 in CityGML](https://www.opengeodata.nrw.de/produkte/geobasis/3dg/lod2_gml/lod2_gml/), [50 Kacheln](seentour.sha256) vom 18., 19. und 22. Februar 2026. Abgleich am 31.12.2026. [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0).
- Die [139 Eingaben von PB 1](../paderborn-course/seentour.sha256) liefern die weiteren Daten. Geobasis NRW, [DGM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dgm1_tiff/dgm1_tiff/) und [DOM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dom1_tiff/dom1_tiff/) von 2022 und 2023, [digitale Orthophotos](https://www.wms.nrw.de/geobasis/wms_nw_dop?SERVICE=WMS&REQUEST=GetCapabilities) vom 06.04. und 25.06.2024, jeweils dl-de/zero-2-0. Die 34 Luftbilder haben 1 m je Pixel. Nur ein Farbwert pro Haus geht in die Auswahl der Dachfarbe ein.
- © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), Auszug Detmold vom 27.12.2026 über Geofabrik. Die [Strecke](../../src/paderborn-course/Seentour.md), die Nebenstraßen, ergänzte Grundrisse, Geschosszahlen und Dachangaben fließen in beide Modelle ein. Die abgeleiteten Daten stehen unter [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

## Gemessen und geschätzt

- Grundriss, absolute Höhe und einzelne Dachflächen stammen aus LoD2. Die [Höhenkontrolle](amend.py) senkt 16 Teile, die mehr als 3 m über dem DOM1 liegen. Bei 16 weiteren fehlt im älteren DOM1 ein entsprechender Baukörper. Sie behalten die amtliche Höhe. Gezählt wird vor der Auswahl nach Größe und Entfernung.
- 38 ergänzte Grundrisse kommen aus OSM. Bei 25 liefert DOM1 die Höhe über DGM1, bei 13 die Geschosszahl oder ein typischer Wert wie [am Haxterberg](README.md#korrekturen-am-amtlichen-modell). Die Dachform dieser Ergänzungen ist angenähert. Alle 46 Kandidaten wurden mit dem Luftbild verglichen. Zwei Zelte und sechs unsichere Stellen bleiben frei. Am Lippesee hätte die Baumkrone über dem ungenau kartierten [Holzbau](https://www.openstreetmap.org/way/953506210) sonst eine Höhe von 26,8 m ergeben. Für zwei niedrige Dächer unter Bäumen und die lange Halle östlich des Schlosses gilt der Median der Oberfläche als flache Dachhöhe.
- Das eigene [Schloss](../../src/neuhaus/README.md) ersetzt die vier LoD2-Teile im Umriss der OSM-Relation 284292. Die [Tribüne](../../src/loensstadion/README.md) bleibt ebenfalls dem Ortsmodell vorbehalten. Der niedrige technische Bau unter der Franz Dirksmeyer-Brücke entfällt als Haus. DOP 476/5733 und 476/5734 zeigen den Fahrweg über dem Wehr.
- Die geglättete Linie braucht Platz. 30 Teile sind auf 5,05 m Abstand zurückgeschnitten, einer davon entfällt. Das Paket prüft zusätzlich zur Laufzeit jedes Dreieck einschließlich der Vorsprünge auf 3,05 m Abstand. Die Offline-Version hält die vereinfachten Umrisse schon bei der Erzeugung frei.
- Die 4.693 einfacheren Gebäudeteile speichern Grundrisse, Traufe und First auf 10 cm genau. Sie verwenden Flach-, Sattel-, Walm-, Pyramiden- und Pultdächer. Bei zusammengesetzten Dächern ist die Form vereinfacht. Die 6.487 Teile des Pakets in 287 Kacheln haben die detaillierten Dachflächen, das Fassadenrelief im Nahbereich und die vorberechnete Verschattung. Die Fenster, Türen, Gauben, Balkone und Gesimse sind gestaltet. Die Geschosse folgen dem Gelände und den Traufhöhen.

## Sichtvergleich

Die Fotos dienen ausschließlich dem Vergleich. Das Paket enthält weder Fotos noch daraus ausgeschnittene Texturen.

- **Reithalle und Marstall**, DOP 479–480/5732, [Foto von Tilman2007, 09.06.2022](https://commons.wikimedia.org/wiki/File:Schloss_Neuhaus,_Marstall_Paderborn_20220609_0842.jpg). Heller Putz, dunkle Walmdächer und der rot gedeckte Teil der Reithalle folgen dem Vergleich mit den OSM-Dachfarben. Die einzelnen Tore sind vereinfacht. Für den gebogenen Westteil des Marstalls zeigt LoD2 nur eine ebene Fläche. Diese Vereinfachung bleibt sichtbar.
- **Heinz Nixdorf MuseumsForum**, DOP 481/5731, [Foto von Bc4040, 18.03.2022](https://commons.wikimedia.org/wiki/File:Heinz_Nixdorf_MuseumsForum_Paderborn.jpg). Das Dach des Hauptbaus liegt laut LoD2 und DOM1 bei rund 132,3 m NHN. Vier Fensterbänder und dunkle Brüstungen nähern die hohe Glasfassade an. Die Schrift und die freistehende Stele sind nicht modelliert.
- **Stümpelsche Mühle**, DOP 482/5730, [Ansicht der Mühle](https://commons.wikimedia.org/wiki/File:Stuempelsche_Muehle_Paderborn-1.jpg) und [Wasserseite](https://commons.wikimedia.org/wiki/File:Paderborn_Stümpelsche_Mühle_asv2024-05.jpg). Die Fassade verwendet vereinfacht Klinker. Das Paket erhält die fünf Dachflächen aus LoD2, der Ersatzbau das in OSM angegebene Walmdach. Das Mühlrad ist kein Teil des Gebäudemodells.

## Messwerte vom 31.12.2026

[measure.py](measure.py) vergleicht die Firsthöhen im Modell mit der korrigierten Eingabe vor dem Hausbau. Die Werte zeigen den Verlust bei der Vereinfachung und Speicherung. Die tatsächliche Genauigkeit der Vermessung lässt sich daraus nicht ableiten. Es zählen Grundrisse ab 32 m² im Umkreis von 260 m um die Fahrlinie. Das bisherige Modell fasst Gebäudeteile zusammen, deshalb unterscheiden sich die Anzahlen.

| Modell                                                            | Grundrisse | Median der Abweichung | 95. Perzentil | 95. Perzentil bis 20 m zur Strecke |
| ----------------------------------------------------------------- | ---------: | --------------------: | ------------: | ---------------------------------: |
| Bisherige OSM-Umrisse mit überwiegend aus DOM1 abgeleiteten Höhen |      2.720 |                0,82 m |        5,39 m |                             4,91 m |
| Vereinfachte Häuser                                               |      4.409 |                0,03 m |        0,05 m |                             0,05 m |
| Paket                                                             |      4.178 |                0,00 m |        0,01 m |                             0,01 m |

Der [Gebäudetest](../../src/paderborn/city.test.ts) ermittelt alle 20 m entlang der Runde die sichtbaren Kacheln und die Zahl der Dreiecke vor der Eingrenzung durch das Blickfeld. Die Höchstwerte im Paket sind 64 Zeichenaufrufe und 65.271 Dreiecke. Das Paket misst 5.822.899 Bytes, das vereinfachte Modell als JSON 412.600 Bytes.

```text
f71e4cc9425e0f3e723a5b8799d9163fa74dfeff445c4640916ed97c7ef4cc68  paderborn/seentour.bin
```

## Erzeugung

Wie [bei Haxterberg](README.md#erzeugung-unter-linux) zuerst die npm-Abhängigkeiten installieren. Einen eigenen Eingabeordner für die Seentour und einen leeren Arbeitsordner nehmen. Die beiden Strecken verwenden verschiedene Geländemodelle und unterschiedliche Auszüge aus denselben Kacheln.

```sh
cache="$PWD/.cache/pb1/inputs"
work="$PWD/.cache/pb1/work"
uv venv --python 3.12 "$work/py"
python="$work/py/bin/python"
uv pip install --python "$python" -r tools/paderborn-city/requirements.txt
"$python" -B tools/paderborn-course/prepare.py --seentour "$cache"
"$python" -B tools/paderborn-city/fetch.py --seentour "$cache"
node tools/paderborn-city/ground.mjs "$work/ground.bin" --seentour
"$python" -B tools/paderborn-city/lake_city.py "$cache" "$work"
cmp "$work/lake-buildings.json" src/paderborn/lake-buildings.json
"$python" -B tools/paderborn-city/measure.py --seentour "$cache" "$work" \
  src/paderborn/lake-sites.json "$work/lake-buildings.json" "$work/seentour.bin"
mkdir -p "$work/assets/paderborn"
cp "$work/seentour.bin" "$work/assets/paderborn/"
export STROM_ASSETS="$work/assets"
"$python" -B tools/paderborn-city/test_bake.py
npx vitest run src/paderborn/city.test.ts --maxWorkers=1
STROM_FALLBACK=1 npx vitest run tools/clearance/live.test.ts -t Seentour --maxWorkers=1
```

Nach einer Änderung der Fahrlinie oder des Geländes auch den Höhenexport erneuern. Nach Änderungen an Gebäuden die [Zielmasten](../../src/world/finishLine/README.md) und die [Publikumsplätze](../../src/world/finishCrowd/README.md) mit beiden Gebäudevarianten neu vermessen.

### Gegenprobe der Dachhöhen

Für den Vergleich vom 31.12.2026 wurden die ursprünglichen Dachhöhen aus dem Geländesampler, dem Sockel und dem First des ersten [Seentour-Modells](https://github.com/jwckr/strom/commit/d9c3fc38c308cda7b65f457e2d0163468f9f70a1) berechnet. Maßstab ist die höchste Dachkante im unveränderten LoD2 von Geobasis NRW. Die neue Höhe stammt aus dem höchsten Eckpunkt des Baukörpers im NCT1-Paket, ohne Fassadendetails.

Für 1.734 Gebäudeteile ab 32 m² in höchstens 260 m Entfernung zur Fahrlinie ist der Vergleich eindeutig. Der auf Meter gerundete Schwerpunkt kommt in LoD2 und NCT1 jeweils genau einmal vor. Der Schnitt des alten und des amtlichen Grundrisses deckt mindestens 80 % ihrer Vereinigungsfläche. Bei 114 dieser Teile wich der alte First um mehr als 3 m ab, im neuen Modell bei keinem. Das 95. Perzentil des absoluten Abstands sank von 3,86 m auf 0,01 m. Die Stichprobe prüft die Übertragung der Vermessung. Sie sagt nichts über die Messgenauigkeit der Quelle oder die Gestaltung der Fenster aus.
