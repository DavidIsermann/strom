# Düsseldorfer Rheinufer

Die Kulisse basiert auf dem [3D-Gebäudemodell NW LoD2 von Geobasis NRW](https://data.gov.de/suche/daten/3d-gebaudemodell-nw-lod28b9df), [CityGML-Einzelkacheln](https://www.opengeodata.nrw.de/produkte/geobasis/3dg/lod2_gml/), Abruf am 26.12.2026. Es gilt die [Datenlizenz Deutschland – Zero – Version 2.0](https://www.govdata.de/dl-de/zero-2-0), siehe auch [Nutzungsbedingungen von Geobasis NRW](https://www.bezreg-koeln.nrw.de/system/files/media/document/file/lizenzbedingungen_geobasis_nrw.pdf). Freiwilliger Quellenhinweis für die App ist „Gebäudekulisse nach Geobasis NRW, 3D-Gebäudemodell LoD2, bearbeitet, dl-de/zero-2-0“.

## Einbindung

`createCity({ route, eastBank, westBank, landmarks })` aus `src/city/index.ts` einmal aufrufen, `root` in die Szene einhängen und `update(x, z)` mit der Position der Kamera oder des Rades je Frame aufrufen. `dispose()` entfernt die Gruppe und gibt ihre GPU-Ressourcen frei. Es gibt keine Laufzeitabfragen an Geodienste und keine Importe aus dem Streckenmodul.

Das Modul nutzt den WebGLRenderer von Three.js 0.188, die Lichtquellen und den Nebel der Szene. Shader-Erweiterungen ergänzen das Lambert-Material vor der Lichtberechnung. Jede 620-m-Kachel hat ein gemeinsames indiziertes Mesh. Bis 1.500 m zum nächstgelegenen Kachelrand bleibt es sichtbar. Der Indexbereich für Fassadenreliefs endet bei 480 m, Schatten werden nur für Kacheln bis 125 m aktiviert.

## Export wiederholen

Der Export ist ein separater Offline-Schritt. Für den App-Build genügen die drei eingecheckten JSON-Dateien unter `src/city`. Die 22 Kacheln benötigen rund 600 MB Cacheplatz. Für den Export auf Linux wurden curl, Python 3.14, Node mit Type Stripping (ab 22.6) und die installierten Projektabhängigkeiten einschließlich Three.js 0.188 verwendet. Die folgenden Befehle begrenzen die Last unter Linux auf zwei Kerne.

```sh
python3 -m venv ~/.cache/cycling-city/py
~/.cache/cycling-city/py/bin/pip install lxml==6.2.1 pyproj==3.8.0 shapely==2.2.0 numpy==2.5.5 embreex==4.4.0.post1
nice -n 8 taskset -c 1,2 env OPENBLAS_NUM_THREADS=1 ~/.cache/cycling-city/py/bin/python tools/city/extract.py
nice -n 8 taskset -c 1,2 env OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=2 ~/.cache/cycling-city/py/bin/python tools/city/bake.py
npx vitest run --maxWorkers=1 tools/city
```

Als erstes Argument akzeptiert `extract.py` einen anderen Downloadordner. Bereits geladene Kacheln werden wiederverwendet. Eine neuere amtliche Ausgabe kann die Geometrie ändern. Rohdaten, Adressen, Gebäude-IDs und gerenderte Bilder gehören nicht ins Repository.

Der Export projiziert ETRS89 / UTM 32N nach WGS84 und dann in das lokale Meterkoordinatensystem des Kurses. Er übernimmt die Dachflächen und ihre Höhe über dem Gebäudegrund, einschließlich Firsten und Innenhöfen. Die Auswahl folgt den aus den Grundrissen abgelesenen Straßenfronten. Kleine Nebengebäude entfallen, hohe Bauten bleiben weiter landeinwärts erhalten. Komplexe entfernte Dächer werden vereinfacht. Die sieben separat modellierten Landmarkengruppen werden durch Name, Adresse oder Gebäudefunktion ausgespart.

Eine JSON-Zeile entspricht einem Gebäudeteil. Die ersten fünf Zahlen sind X und Z des Bezugspunkts in ganzen Metern, Fassadentyp, stabiler Farbwert und Traufhöhe in Dezimetern. Das negative Vorzeichen markiert geneigte Dächer. Dann folgen Ringe aus Punktanzahl und lokalen X/Z-Abständen in Dezimetern, bei geneigten Dächern mit zusätzlicher Höhe über der Traufe. Negative Ringlängen kennzeichnen Innenhöfe. Gegenläufige Kanten benachbarter Dachflächen erzeugen keine Innenwände.

## Licht und Fassaden

Nach jedem Export und jeder Änderung der erzeugten Geometrie auch `bake.py` ausführen. `mesh.mjs` übergibt die tatsächlichen Dreiecke pro Gebäudeteil direkt an den Python-Prozess. Embree prüft pro Vertex 96 kosinusgewichtete Strahlen gegen die gesamte Stadt. `occlusion.json` speichert die lokale Sichtbarkeit in sechs Bit je Vertex als druckbares Zeichen. Die Reihenfolge folgt den Gebäudeteilen und ihren Vertices. Das Verfahren nutzt einen gemeinsamen 6-m-Sockel und bleibt unabhängig von der gewählten Runde.

Die 335 detaillierten Fassaden mit direkter Sonne nutzen zusätzlich einen gemeinsamen einkanaligen Lichtatlas. Für die Sonne aus Richtung `(-0.8, 0.6, 0.6)` werden vier Abtastpunkte je Meter in beiden Achsen und zwölf Strahlen je Punkt ausgewertet. Das Ergebnis in `fronts.json` ist lauflängencodiert. Bei abweichendem Sonnenstand blendet der Shader diesen Anteil aus. Erker, Balkone, Dachgauben und Markisen tragen zu den Schatten bei. Die Fenster simulieren Innenräume per Strahl-Schnitt mit einem Quader und spiegeln einen prozeduralen Horizont.

In der lokalen Prüfung beider Kursvarianten von `rhein/rheinkurs` (dd0eb45) blieben maximal 26 Stadt-Meshes und 124.671 Dreiecke gleichzeitig aktiv. Die Zahlen gelten vor dem Frustum-Culling und ohne zusätzliche Schattenpässe. Das Geländemodell diente zur Prüfung der Hafenbecken. Vier über Wasser liegende Teile wurden im Export entfernt. Weder Gelände noch Kurs werden zum Erzeugen der Gebäudedaten benötigt.

## Grenzen

Die amtlichen Daten liefern keine Fenster- oder Fassadenaufnahme. Farben, Materialien, Fenster, Erker und Ladendetails sind gestalterische Annäherungen. Das Modul interpoliert den Gebäudesockel aus den Höhen der übergebenen Orte, mit 6 m als Grundwert. Teile im Fluss oder innerhalb von 6 m der Strecke und der Uferkante werden unterdrückt. Die Prüfung in der Horizontalen lässt auch unter Brücken Platz. Das betrifft insbesondere das Apollo-Theater. Die Sonderbauten und die Gestaltung von Boden, Wasser und Straßen bleiben der Hauptszene überlassen.
