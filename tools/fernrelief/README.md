# Relief für Golzheim – Uerdingen

## Einbau

```ts
import { createLongTerrain } from './fernrelief'

const terrain = await createLongTerrain({ route })
scene.add(terrain.root)
const y = terrain.ground(x, z)
terrain.update(camera.position.x, camera.position.z, seconds) // pro Frame
terrain.dispose() // beim Kurswechsel
```

Den Inhalt von `~/.cache/strom-assets/fernrelief/` unter Linux nach
`public/fernrelief/` kopieren. Alle 73 Dateien bleiben außerhalb von Git.
Die vier Höhenpakete `0.bin` bis `3.bin` enthalten jeweils einen gzip-Strom.
Unverändert ausliefern, ohne zusätzliches `Content-Encoding: gzip`.
Die Hauptszene stellt Licht, Nebel, Wasser bei y = 0 und die Aufbauten.

Stand `rhein/fernkurs` bei `f38d8d4`. Der Build übernimmt die geschlossene
3D-Fahrlinie, Rampengrenzen, Ufer, Hafenpolygone und `waterLevelNHN(z)`.
Die horizontale Projektion entspricht dem [Stadtkurs](../../src/course/README.md).
`ground` liefert schon beim ersten Aufruf die niedrigere Ebene, auch unter der
A44. Im Wasser ist der Grund negativ. Außerhalb von x = −10240 bis 2048 und
z = −16384 bis 0 liefert die Funktion 0. Die Schulter liegt meist 12 cm unter
dem Belag. An der Verzweigung bei Lohausen erhält die tiefere Spur Vorrang.

## Aufbau und Grenzen

- Der Web Worker entpackt vier Streifen, berechnet die LOD-Grenzen und übergibt die
  Puffer ohne Kopie. Rund 15,6 MB inklusive Horizont und Detailkarte werden zum
  Start geladen. Ein fehlendes Grundpaket führt zu einer abgelehnten Promise.
- 128-m-Kacheln verwenden 1-m-Stützpunkte im Weg- und Uferbereich und 4 m
  im Hintergrund. Benachbarte Dreiecke teilen die Kantenentscheidungen.
  Zusätzliche Teilungen schützen Belag und Randstreifen. Die CPU verteilt
  den Netzwechsel auf mehrere Frames, die GPU blendet neue Punkte ein.
  1024-m-Gruppen teilen sich die Puffer. Ab rund 3 km entfällt die Geometrie.
- Das Horizontbild enthält das gesamte Gebiet mit 8 m pro Texel. 67 WebP-Kacheln
  für den Nahbereich mit 1 m pro Texel und 16 m Überstand laden ab 660 m nach.
  Ab 800 m werden sie freigegeben. Bei Ausfall bleibt die Übersicht sichtbar.
  Die Höhen bleiben unabhängig von den Texturen und der Kamera.
- Luftbildfarben, Bewuchs, Landnutzung, Uferabstand und die Sichtbarkeit des
  lokalen Horizonts bestimmen die Bodenfarbe. Der Alphakanal enthält
  Material und Feldrichtung. Saatreihen und Fahrgassen folgen näherungsweise
  der langen Parzellenachse. Fruchtarten und Bearbeitungszustand sind
  gestalterisch angenähert. Böschungen und Kaimauern passen sich an die
  geglätteten Kursufer an. Das Unterwasserprofil ist modelliert.

## Offline-Erzeugung und Tests

Unter Linux verwenden alle Schritte denselben Quellcache. Benötigt werden
`~/.cache/rheinkurs/tiles.txt` (DGM1-Dateiindex), `~/.cache/fernkurs/local.pbf`
und die vier Material-JPEGs aus dem [Materialmanifest](../../scripts/materials.json).
`fetch.py` liest vorhandene TIFFs zuerst aus `fernkurs/nrw`, `rheinkurs`,
`strom-relief/nrw`, `kaiserswerth` und `rhein-messe` unter `~/.cache`.
Ergänzungen und Zwischenstände liegen nur unter `~/.cache/fernrelief/`.
Bei separaten Worktrees kann `COURSE` auf die externe Kopie von
`src/long-course` mit benachbartem `src/world/path.ts` zeigen.

```sh
export COURSE=src/long-course
export FERNRELIEF_CACHE="$HOME/.cache/strom-assets/fernrelief"
export PYTHONDONTWRITEBYTECODE=1
export T="$HOME/.cache/fernrelief"
uv venv --python 3.12 "$T/py"
export PY="$T/py/bin/python"
uv pip install --python "$PY" -r tools/fernrelief/requirements.txt
"$PY" tools/fernrelief/fetch.py --jobs 2
nice -n 8 "$PY" tools/fernrelief/prepare.py
nice -n 8 "$PY" tools/fernrelief/build.py --course "$COURSE"
nice -n 8 "$PY" tools/fernrelief/paint.py --materials "$HOME/.cache/strom-relief/materials"
npx vitest run --maxWorkers=1 src/fernrelief tools/fernrelief
```

Nach Kursänderungen reichen `build.py` und `paint.py`. Beide akzeptieren
`--output PFAD`. Die Tests unter `src` laufen ohne Assets. Mit
`FERNRELIEF_CACHE` prüft der Integrationstest zusätzlich die reale Runde in
Meterschritten bis ±2,4 m, beide Gewässer, Netzgeometrie bis 500 m voraus,
Speicherfreigabe und Datenmenge.

## Quellen

- Land NRW, Geobasis NRW, [DGM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dgm1_tiff/dgm1_tiff/)
  2022 und 2025, 234 GeoTIFFs in ETRS89/UTM 32N. [Digitale Orthophotos](https://www.wms.nrw.de/geobasis/wms_nw_dop?service=WMS&request=GetCapabilities)
  über `nw_dop_rgb`, 63 Ausschnitte mit 1 m pro Pixel, Abruf 26.12.2026.
  [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0).
- Geodaten © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright),
  [BBBike Düsseldorf](https://download.bbbike.org/osm/bbbike/Duesseldorf/),
  Replikationsstand 19.12.2026 wie im Kursmodul. Die abgeleiteten OSM-Daten
  stehen unter [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
  Den sichtbaren OSM-Hinweis und die Datenbereitstellung des Kursmoduls übernehmen.
- [Poly Haven, CC0](https://polyhaven.com/license). Gepackte Helligkeitskanäle
  aus `grass_ground`, `clean_asphalt`, `rock_wall_02` und `concrete_pavement`.
