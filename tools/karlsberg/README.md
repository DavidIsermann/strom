# Vermessung und Vorschau des Karlsbergs

Der [Laufzeitbaustein](../../src/karlsberg/README.md) funktioniert unter macOS und Linux mit dem eingecheckten Textdatensatz. Die folgenden Schritte dienen der erneuten Vermessung und der lokalen Sichtprüfung.

## Vermessung

Im vorbereiteten Berlin-Cache werden `berlin-west.osm.pbf`, `dgm/DGM1_376_5814.npy` und Python 3.12 mit osmium, pyproj, NumPy und Shapely erwartet. Für die Vorschau kommen SciPy und die öffentliche Spielstrecke `course.json` hinzu.

```sh
B="$HOME/.cache/strom-review/berlin-data"
"$B/env/bin/python" tools/karlsberg/survey.py "$B" | diff -u src/karlsberg/site.ts -
"$B/env/bin/python" tools/karlsberg/survey.py "$B" --exclusions
```

Der Generator liest den Schaftmittelpunkt, kontrolliert ihn am Kegelhelm und bestimmt die Richtung der Freitreppe aus der vermessenen Stufenkante. Er prüft die Maße von Sockel und Gaststätte und überträgt die Leuchten und Kettenpfosten ins lokale Baukoordinatensystem. Die Sichtfenster sind von Hand an den Zufahrten entlang gelegt. `--exclusions` gibt sie zum Abgleich für die Umgebung als JSON aus.

WGS84 wird mit `x = (lon - 13.25) * 67900` und `z = (52.49 - lat) * 111270` in Spielmeter umgerechnet. Die DGM-Kachel hat 2.000 × 2.000 Werte in aufsteigender Nordrichtung. Der erste Zellmittelpunkt liegt 0,5 m östlich und nördlich des Ursprungs. Für die Höhenabfrage wird der gesuchte Punkt mit der inversen Transformation des EPSG:25833 → 4326-Transformers in die Kachel gelegt. Der Generator prüft die vier benachbarten Zellmittelpunkte in WGS84 und interpoliert die Höhe bilinear. `always_xy=True` legt die Achsenfolge fest.

## Tests und Bilder

```sh
npm run typecheck
npm test -- src/karlsberg --maxWorkers=1
nice -n 18 taskset -c 2,3 node tools/karlsberg/preview.mjs climb side front blue far
```

Der letzte Aufruf ist für Linux ausgelegt. Auf dem Mac kann der Präfix `nice -n 18 taskset -c 2,3` entfallen. `PYTHON` kann auf eine andere vorbereitete Python-Umgebung zeigen. Ohne Bildnamen werden alle Ansichten erzeugt. Vite bündelt den Prüfeinstieg im Speicher. Playwright zeichnet mit installiertem Chrome ohne lokalen Server. Das Skript liest optional die vorhandenen HDR-Himmel aus `public/materials` oder `STROM_MATERIALS` und schreibt ausschließlich nach `~/.cache/strom-review/karlsberg/`.

Die Vorschau legt einen neutral eingefärbten DGM-Ausschnitt unter das Modell. Die Fahrpositionen stammen aus der Spielstrecke, die Kamera ist gezielt auf das Motiv gerichtet. `climb` zeigt die Anfahrt mit leichtem Linksblick, `middle` und `far` die reduzierte Geometrie mit Teleobjektiv. `gate`, `cafe`, `garden`, `top` und `havel` sind freie Prüfpositionen. Die übrigen Stages einschließlich Wald und Straßenbelag bleiben ausgeblendet.

Die Prüfung meldet den minimalen Abstand aller Modellpunkte zu den benachbarten Streckenabschnitten. Zusätzlich begrenzt ein Kreis um sämtliche Dreiecke den Abstand aller Flächen zur vollständigen Fahrbahn einschließlich der 5,8 m breiten linken Seite. Der Modultest prüft beide Durchblicke der Aussichtshalle, Höhe und Ausrichtung, Leuchten, GPU-Budget, Wiedererscheinen und Freigabe der Texturen.
