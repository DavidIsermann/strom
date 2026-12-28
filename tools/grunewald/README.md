# Pflanzplan für die Havelrunde

Die Fahrt selbst benötigt nur die eingecheckte Standorttabelle. Der Generator läuft separat unter Linux. Seine Rohdaten und alle Prüfbilder bleiben im lokalen Cache.

## Quelldaten

- [© OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), [Geofabrik Berlin](https://download.geofabrik.de/europe/germany/berlin.html), Stand 26.12.2026 21:21:21 UTC. Gebäude, Wasser, Verkehr, Freiflächen und der daraus entwickelte öffentliche Kurs fließen in die Auswahl ein. Die abgeleitete Standortdatenbank [stands.csv](../../src/grunewald/stands.csv) steht unter [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Bei Veröffentlichung die OSM-Attribution sichtbar verlinken und die abgeleiteten Daten zugänglich machen.
- Berliner Forsten, [Forstbetriebskarte 2014](https://daten.berlin.de/datensaetze/alters-und-bestandesstruktur-der-walder-forstbetriebskarte-2014-umweltatlas-wfs-f15f6603), Schicht c_hauptbaumarten. Baumarten, Mischungsanteile, Höhe und Brusthöhendurchmesser für Hauptbestand und Unterstand.
- Senatsverwaltung für Stadtentwicklung, Bauen und Wohnen Berlin, [Vegetationshöhen 2020](https://daten.berlin.de/datensaetze/vegetationshohen-2020-umweltatlas-wms-cf995300), WMS c_vegetationshoehe_2020_raster in Höhenklassen, und [3D-Gebäudemodelle LoD2](https://daten.berlin.de/datensaetze/3d-gebaudemodelle-im-level-of-detail-2-lod-2-3c7c49af), Grundrisse aus Havelstadt.
- Senatsverwaltung für Mobilität, Verkehr, Klimaschutz und Umwelt Berlin, [Baumbestand Berlin](https://daten.berlin.de/datensaetze/baumbestand-berlin-wfs-48ad3a23), Straßen- und Anlagenbäume.
- Alle genannten Berliner Geodaten unter [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0). Abruf der Geoportal-Auszüge am 27.12.2026. Fotos der [Havelchaussee in der Gazette](https://www.gazette-berlin.de/artikel/1455-sperrung-der-havelchaussee.html) dienten als Orientierung für die abgewitterten Farbfelder. Sämtliche Texturen entstehen prozedural.

## Erzeugen

Python 3.12 mit numpy, scipy, pyproj, shapely ab 2.1, osmium, pillow und curl. Getestet mit numpy 2.5.5, scipy 1.18.1, pyproj 3.8.0, shapely 2.2.0, osmium 4.4.0 und pillow 13.0.0. Im Verzeichnis ~/.cache/strom-review/berlin-data liegen die drei gemeinsamen Eingaben.

- berlin-west.osm.pbf ist der Ausschnitt 13.145,52.395,13.33,52.543 aus berlin.osm.pbf mit vollständigen Wegen.
- course.json enthält route mit x, y, z sowie sections der Havelrunde.
- havelstadt-footprints.json enthält die LoD2-Teile mit ring und holes als offene Listen lokaler [x,z]-Paare. Gebäudepuffer 2,85 m zusätzlich zur OSM-Maske.

Die Berliner Dienste aktualisieren einzelne Schichten. Für identische Ergebnisse dieselben Eingaben und denselben WMS- und WFS-Cache verwenden. Bei Änderungen der Rohdaten alle Schritte erneut ausführen.

```sh
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 OSMIUM_POOL_THREADS=1
cache="$HOME/.cache/strom-review/berlin-data"
python="$cache/env/bin/python"
nice -n 15 "$python" tools/grunewald/sources.py
nice -n 15 "$python" tools/grunewald/survey.py
nice -n 15 "$python" tools/grunewald/plan.py
```

[sources.py](sources.py) speichert die Antworten im eigenen Verzeichnis ~/.cache/strom-review/grunewald. [survey.py](survey.py) liest die 1-m-Karten von Norden nach Süden und rechnet die Pixelmitten mit EPSG:25833 → EPSG:4326, always_xy=True, in lokale Meter um. Im geglätteten Höhenbild werden lokale Maxima gesucht. Ein reproduzierbares Rauschfeld trennt benachbarte Kronen in gleich hohen Klassen. Das Skript bereitet auch die OSM-Ausschlüsse vor.

[plan.py](plan.py) bevorzugt Katasterstandorte und anschließend hohe Kronen. Auf der Havelchaussee können registrierte Bäume um maximal 2,6 m seitlich nach außen rücken, damit der reale Rhythmus der Allee trotz versetzter Fahrlinie erhalten bleibt. Fehlende Höhen werden aus dem Stammumfang geschätzt. Erst danach greifen die Flächenpuffer. Der Generator lichtet den Wald in der Ferne aus und erhält einige schmale Durchblicke zur Havel und drei Blickachsen zum Grunewaldturm. Der Unterstand unter geschlossenen Kronen lässt sich im Luftbild nicht direkt erkennen. Dort werden Gruppen aus Jungbäumen und Sträuchern entsprechend der Forstflächen ergänzt.

Jede CSV-Zeile nennt den Ursprung x,z eines 64-m-Quadrats und die durch Leerzeichen getrennten Bäume. Pro Baum geben zwei zweistellige Hexwerte die positiven x- und z-Abstände in Viertelmetern an. Es folgen ein Typ (K Kiefer, B Birke, L Laubbaum, A starker Laubbaum der Havelchaussee, S Strauch), eine Ziffer zur Basis 36 für die Höhe in Metern (bei S in Dezimetern) und eine für den Durchmesser in 2-cm-Schritten. Die zeitlich unterschiedlichen Datenstände und vier Wuchsformen stellen den Charakter des Bestands dar. Individuelle Baumart, Stammmitte und heutige Höhe können abweichen.

## Prüfung und Bildprobe

```sh
nice -n 15 "$python" tools/grunewald/plan.py --check
GRUNEWALD_ROUTE="$cache/course.json" nice -n 15 npx vitest run src/grunewald --maxWorkers=1 --silent=false
nice -n 15 node tools/grunewald/review.mjs 3720 7390 10730_-20_20 12150 9820_0_0_sunset
```

Der Rundentest braucht den exportierten Kurs, keine Terrainpakete. Er prüft alle fünf Meter die aktiven Instanzen mit einer konstanten Bodenhöhe von 5 m und ohne weitere Sperrkreise. Jede schattenwerfende Instanz zählt doppelt. Die mitgelieferten Offline-Tests ohne GRUNEWALD_ROUTE prüfen die Baumformen, einen synthetischen dichten Mischbestand, Sichtfenster, Abschnittswechsel und die Abbruchlogik.

Für eine Kontrolle der Fahrbahnränder mit dem integrierten Geländemodul und dem lokalen Gelände-Paket zusätzlich ausführen.

```sh
GRUNEWALD_ROUTE="$cache/course.json" TERRAIN_DIR=src/havel-terrain nice -n 15 npx vitest run tools/grunewald --maxWorkers=1 --silent=false
```

[Die Prüfung der Fahrbahnränder](road-audit.test.ts) verwendet beide Geländevarianten und die Breitenübergänge des Berliner Straßenprofils. An jedem zweiten Kurspunkt werden die nahen und mittleren Instanzen bis 17 m Abstand erfasst. Der Test projiziert die unteren Stützpunkte beider Detailstufen bis etwa 3,1 m über Asphalt auf die Originalstrecke, einschließlich statischer Biegung und mit einer Reserve für die horizontale Windbewegung. So lassen sich etwa überhängende Strauchspitzen finden, die bei einem reinen Stammtest durchgehen. Die Stichprobe prüft keine vollständigen Dreiecksschnitte.

Die Bildprobe verwendet Headless Chrome mit SwiftShader und dem regulären Himmel auf einem flachen Testfeld. Die vereinfachte Fahrbahn zeigt die Seitenabstände. Die optionalen Argumente nach der Station in Metern sind Schwenk nach rechts, Neigung nach oben, Lichtmodus, vertikales Sichtfeld und Weltzeit, jeweils durch Unterstriche getrennt. Winkel sind in Grad. Mit dem integrierten Berliner Geländemodul kann zusätzlich das echte Relief geprüft werden.

```sh
TERRAIN_DIR=src/havel-terrain RUN=relief WIDTH=890 nice -n 15 node tools/grunewald/review.mjs 12150 10730_-20_20
TERRAIN_DIR=src/havel-terrain BASE=1 RUN=basis nice -n 15 node tools/grunewald/review.mjs 7390
TERRAIN_DIR=src/havel-terrain KARLSBERG_DIR=src/karlsberg RUN=turm nice -n 15 node tools/grunewald/review.mjs 11165_-23_6_day_49 11222_-42_9_day_49 11308_-90_12_day_52 11337_-106_14_day_52
```

Dafür liest die Probe die beiden Dateien aus ~/.cache/strom-assets/havel-terrain, bei BASE=1 verwendet sie das integrierte Ersatzgelände. Mit KARLSBERG_DIR kommen der Turm und seine Sperrkreise hinzu. Für den Test läuft die Vorbereitung im Browser ohne Worker. Bilddateien liegen unter ~/.cache/strom-review/grunewald im Unterordner RUN (standardmäßig review) und gehören nicht in Git. Die Werte forestDraws und forestTris betreffen nur den Wald. Die Gesamtwerte enthalten auch die Teststraße, den Himmel und das Gelände.
