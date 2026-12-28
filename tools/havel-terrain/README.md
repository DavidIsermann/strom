# Berliner Geländepaket v1

Unter Linux liegen die Eingaben und Ergebnisse außerhalb des Repositories. Das
[Geländemodul](../../src/havel-terrain/README.md) läuft auch ohne diese Dateien.
Die App stellt beim Fahren keine Anfragen an das Geoportal oder an OSM.

## Quellen und Nutzung

- Die Senatsverwaltung für Stadtentwicklung, Bauen und Wohnen Berlin stellt das
  [ATKIS DGM mit 1 m Rasterweite](https://daten.berlin.de/datensaetze/atkis-dgm-digitales-gelandemodell-fa02f9e1)
  und die [TrueOrthophotos Sommer 2025, DOP20RGBI](https://daten.berlin.de/datensaetze/digitale-farbige-trueorthophotos-sommer-2025-truedop20rgbi-wms-d714b73c)
  unter der [Datenlizenz Deutschland – Zero – Version 2.0](https://www.govdata.de/dl-de/zero-2-0)
  bereit. Der [WMS](https://gdi.berlin.de/services/wms/truedop_2025_sommer?request=GetCapabilities&service=WMS)
  liefert für dieses Modul den RGB-Layer `truedop_2025_sommer_rgb` in 2 m Auflösung.
- Gewässer, Wald, Grünflächen, Bebauungsflächen und Gleisachsen stammen aus dem
  [Berliner Geofabrik-Auszug](https://download.geofabrik.de/europe/germany/berlin.html),
  Stand 26.12.2026. © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright).
  Die abgeleiteten OSM-Daten einschließlich der vereinfachten Konturen stehen unter
  [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Bei Weitergabe
  Quellenhinweis und Lizenz der Geodaten beibehalten.
- Das Relief ist für die interaktive Darstellung bearbeitet. Kleine Becken
  unter 700 m² bleiben im DGM erhalten. Für die größeren modellierten Seen gilt
  der gemeinsame Wasserspiegel, auch wenn ihre tatsächliche Höhe abweicht.
  Am äußersten Rand wird der letzte verfügbare DGM-Wert fortgeführt.

## Reproduktion unter Linux

Vorausgesetzt werden Python 3.12, die Pakete aus [requirements.txt](./requirements.txt),
curl und die zentral vorbereiteten Berliner Eingaben. Im gemeinsamen Cache
existiert bereits eine Python-Umgebung. Für einen eigenen Cache eine separate
Umgebung einrichten. Die Eingaben sind der OSM-Ausschnitt `berlin-west.osm.pbf`,
42 DGM1-Kacheln als `dgm/DGM1_<xxx>_<yyyy>.npy` aus der zentralen Berlin-Aufbereitung
und der öffentliche Streckenexport `course.json` mit `route`, `sections` und `spans`.
Der Generator benötigt von der Strecke lediglich `route` mit x/z in lokalen Metern.

```sh
export CACHE="$HOME/.cache/strom-review/berlin-data"
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 GDAL_NUM_THREADS=1
PYTHON="$CACHE/env/bin/python"
nice -n 12 "$PYTHON" tools/havel-terrain/dop.py
CHECKSUMS="$PWD/tools/havel-terrain/dop.sha256"
(cd "$HOME/.cache/strom-review/havel-terrain/dop" && sha256sum --check "$CHECKSUMS")
nice -n 12 "$PYTHON" tools/havel-terrain/build.py
```

`dop.py` ruft zwölf Bilder von je 2000 × 2000 Pixeln nacheinander ab und hält
sie unter `~/.cache/strom-review/havel-terrain/dop/` für weitere Läufe vor.
Ein veränderter WMS-Stand kann eine neue Farbkarte erzeugen. Das Skript
`build.py` unterstützt `--cache`, `--course`, `--dop`, `--out` und
`--only source|height|colour`. Ohne Einschränkung schreibt es drei Ergebnisse.

| Datei | Inhalt |
| --- | --- |
| [contours.ts](../../src/havel-terrain/contours.ts) | Einzige erzeugte Quelldatei mit Hügeln, lokalen Stützpunkten, Ufern, Einschnitten und Landklassen |
| `havel-terrain/grunewald-v1.bin` | 12.404.252 Byte, Höhenfeld mit Uferprofil |
| `havel-terrain/sommer-v1.webp` | 1.076.952 Byte, Bodenfarben und Waldanteil, 1920 × 2240 Pixel |

Die beiden Paketdateien liegen unter `~/.cache/strom-assets/`. Der zentrale
Import auf dem Mac legt sie unter denselben relativen Pfaden in `public` ab.
Die Binärdatei unverändert ausliefern, die Anwendung verarbeitet gzip selbst.
Beim Versionswechsel Dateinamen, zentrale Prüfliste und Loader gemeinsam anpassen.

```text
74a1ff5660d01ed1df9c766ec947862531121ebfa212d47680cfdbae86de7635  havel-terrain/grunewald-v1.bin
623a934b38e568ee5e823b53ad59f835a5a97a23fab9d529a69acff5ce2162f6  havel-terrain/sommer-v1.webp
```

### Projektion und Dateiformat

Die DGM-Werte beginnen im Südwesten bei ganzzahligen UTM-Koordinaten plus
0,5 m je Achse. `pyproj.Transformer` verbindet EPSG:25833 mit WGS84
und verwendet stets die Reihenfolge Länge, Breite. Für die lückenlose
Abtastung wird die inverse Transformation auf dem Eckraster der 128-m-Kacheln
ausgewertet und dazwischen bilinear interpoliert. Vom NHN-Wert werden 29,38 m
abgezogen. Die exakten Abstände zur OSM-Uferlinie bestimmen das Vorzeichen
und den Übergang zum künstlichen Gewässerboden. Die endgültige Anpassung
an die Straße erfolgt im Worker.

Im gzip-Strom folgt auf `HVL1` je ein Byte Gitterweite für 96 × 112 Kacheln in
Zeilenfolge von Nordwest nach Südost. Jede Kachel enthält einschließlich Rand
`(128 / Gitterweite + 1)²` Höhen in Zentimetern, insgesamt 19.271.616 Werte.
Die Differenzkodierung startet pro Kachel bei null. Alle niedrigen Bytes der
16-Bit-Zigzag-Codes stehen vor allen hohen Bytes. Die Dekompression schreibt
direkt in den endgültigen Höhenpuffer.

## Prüfen

```sh
"$PYTHON" tools/havel-terrain/test_geography.py
npm run typecheck
npm test -- --maxWorkers=1 src/havel-terrain
export HAVEL_COURSE="$CACHE/course.json"
export STROM_ASSETS="$HOME/.cache/strom-assets"
npm test -- --maxWorkers=1 --reporter=verbose --silent=false tools/havel-terrain
node tools/havel-terrain/verify.mjs
```

Der optionale Rundentest benötigt `HAVEL_COURSE`. Er prüft alle 33 cm
13 Punkte quer über den Asphalt, Gleisachsen, Gewässer und Landmarken.
Alle 450 m baut er das sichtbare Netz neu auf und prüft je Meter acht
Punkte gegen dessen tatsächlich verwendete Dreiecke samt Höhenüberblendung.
Die Chrome-Probe baut mit Vite im Speicher und prüft beide Versionen
an sechs Ansichten einschließlich Shader und Freigabe. Mit `HAVEL_CAPTURE`
als absolutem Verzeichnis außerhalb des Repositories speichert sie lokale
Kontrollbilder des isolierten Bodens. Die Probe unter Linux misst keine M1-Bildrate.
