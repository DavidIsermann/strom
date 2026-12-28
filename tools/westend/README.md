# Westend · Vorgärten der Havelrunde

[createWestend](../../src/westend/index.ts) liefert synchron eine `Stage`. In
[Havel](../../src/world/havel.ts) direkt nach Eichkamp einhängen und denselben
Bodensampler wie für die Häuser übergeben.

```ts
import { createWestend } from '../westend'

stages.push(createWestend(course, ground))
```

`course` ist `circuits.havel`, `ground(x, z)` gibt die Höhe im gemeinsamen Berliner
Koordinatensystem zurück. Der Renderer bekommt `root`, `update(x, z, timeSeconds)`,
`setDusk(enabled)` und `dispose()`. Die Bepflanzung steht fest. Bei Dämmerung
leuchten einzelne Torlaternen ohne zusätzliche Lichtquellen. Für die App reichen
die Dateien in [src/westend](../../src/westend). Keine neuen Downloads,
Ausschlusskreise, Häuser, Straßen oder Gehwege.

## Platzierung und Gestaltung

Die Stationen sind dreidimensionale Kursmeter ab dem Havelstart. [plan.py](plan.py)
wählt auf den Abschnitten 16050–19120 und 21020–21920 zusammenhängende Fronten
zwischen den Einmündungen. 118 Reihen enthalten 299 bepflanzbare Abschnitte und
126 Öffnungen. Am Hang stehen abschnittsweise gestufte Stützwände mit seitlichen
Wangen, Auslässen und überhängendem Efeu. In den offenen Wohnanlagen bleiben
niedrige Beete, Sitzplätze und Lücken. An der Heerstraße wechseln Klinker,
Werkstein, verputzte Pfeiler, Gitter, geschnittene Hecken und längere Zuwege.
Die Reihenhausgärten am Rand von Eichkamp haben engere Pforten, Holzstaketen,
Blühsträucher und kurze Wege.

- [survey.mjs](survey.mjs) dekodiert die Fassaden des ausgelieferten Havelstadt-Modells.
  Die unteren beiden Wandpunkte, Markierung 64 für die Tür und 128 für den
  verlängerten Sockel, die UV-Teilung und der gleiche Seed wie in Havelstadt
  liefern Achse und Höhe des Eingangs. LoD2 beschreibt die Gebäudehülle. Die
  Tür, Grundstücksaufteilung, Gartenanlage und Zufahrt sind gestalterische
  Annahmen. Im vereinfachten Häusermodell können Türen fehlen oder versetzt sein.
- Der Weg läuft von der hinteren Gehwegkante über eine 49 cm tiefe horizontale
  Schwelle bis unter die vordere Hausstufe. Für jede Ecke wird die tatsächliche
  Teilung des Eichkamp-Bordsteins auf höchstens 3,45 m nachgebildet. Beide Enden
  werden zur Laufzeit auf dem übergebenen Gelände ausgewertet. Das vermeidet
  Versätze an Böschungen. Dahinter gleichen Granitstufen und bei größeren
  Aufgängen ein Handlauf das Relief aus. Die Einfahrten sind 2,93 m breit und
  6,85 m tief. Zu steile oder verbaute Verbindungen bleiben als Durchlass frei.
  Bei hohen Sockeln auf dem Ersatzgelände kann weiterhin eine Hausstufe ohne
  eigenen Zugang zu sehen sein.
- [plots.json](../../src/westend/plots.json) speichert eine Zeile pro Front
  `[s, Typ, Seite, x0, z0, x1, z1, Beete, Öffnungen]`. Seite +1 ist rechts.
  Mit Ausnahme von Station, Typ und Seite gelten Zentimeter. Lokales u folgt
  der Front, v zeigt zum Haus. Beete enthalten Anfang, Ende und nutzbare Tiefe.
  Öffnungen enthalten Mitte, Breite, Tiefe, linke und rechte Vorplatzlänge,
  Sockelhöhe (0 Einfahrt, −100 Durchlass) und seitlichen Beetversatz. Bei
  ausgebauten Zugängen folgen je zwei x/z-Paare pro Bordsegment.
- Alle Oberflächen entstehen deterministisch im Modul. Zwei statische Geometrien
  nutzen ein gemeinsames Material mit zwölf Texturschichten à 192 × 192 Pixel.
  Alpha-Ausschnitte gelten auch für die Schatten. Ab 2 m Bewegung setzt
  `update` die Indexbereiche für Grundformen bis etwa 141 m und Details bis
  etwa 54 m neu. Nur die Grundformen werfen Schatten.

## Herkunft und Weitergabe

- © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright),
  [Geofabrik Berlin](https://download.geofabrik.de/europe/germany/berlin.html),
  Stand 26.12.2026 21:21 UTC. Genutzt werden der öffentliche Kurs, Straßenflächen,
  Abzweige, Zugänge sowie Fuß- und Radwege aus dem Berliner Ausschnitt.
  Die abgeleitete Standortdatenbank [plots.json](../../src/westend/plots.json)
  steht unter [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
  Bei Veröffentlichung die OSM-Attribution sichtbar verlinken und die
  abgeleitete Datenbank zugänglich machen.
- Land Berlin, Senatsverwaltung für Stadtentwicklung, Bauen und Wohnen,
  [3D-Gebäudemodelle LoD2](https://daten.berlin.de/datensaetze/3d-gebaudemodelle-im-level-of-detail-2-lod-2-3c7c49af)
  und [ATKIS DGM1](https://gdi.berlin.de/geonetwork/srv/api/records/fa02f9e1-a0df-3be1-b0aa-bc624c0c7ff5).
  [Baumbestand Berlin](https://daten.berlin.de/datensaetze/baumbestand-berlin-wfs-48ad3a23)
  der Senatsverwaltung für Mobilität, Verkehr, Klimaschutz und Umwelt über den
  Grunewald-Bestand. Berliner Geodaten unter
  [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0).
  Weitere Eingangsdaten und Aufbereitung bei [Berlin](../berlin/README.md),
  [Eichkamp](../eichkamp/README.md), [Havelstadt](../havelstadt/README.md)
  und [Grunewald](../grunewald/README.md).
- Ortsbezüge für die Gestaltung liefern [Landhaus und Garten Am Rupenhorn 25](https://denkmaltag.berlin.de/denkmal/?id=6721),
  die gestaffelte Bebauung und Bepflanzung der [Offizierssiedlung Heerstraße](https://www.berlin.de/landesdenkmalamt/denkmale/highlight-denkmale-der-alliierten/grossbritannien/charlottenburg-wilmersdorf/offizierssiedlung-heerstrasse-647977.php)
  sowie die Treppenwangen der [Villa Heerstraße 82](https://denkmaldatenbank.berlin.de/daobj.php?obj_dok_nr=09096199).
  Für die kleineren Gärten und Klinkerdetails dienten die Beschreibungen der
  [Siedlung Eichkamp](https://www.berlin.de/ba-charlottenburg-wilmersdorf/ueber-den-bezirk/ortsteile/artikel.1347589.php)
  und eines [Reihenendhauses in Eichkamp](https://lkkarchitekten.de/projekte/reihenendhaus-in-der-siedlung-eichkamp/)
  als Orientierung. Sämtliche Geometrien und Texturen sind selbst erzeugt.

## Erzeugung und Prüfung

Aus dem Repository-Stamm. Die vier Vitest-Fälle und der Typecheck brauchen
keine externen Geodaten. Für die Vollprüfung unter Linux werden der vorbereitete
Berlin-Cache mit `course.json`, `berlin-west.osm.pbf`, `havelstadt-footprints.json`
und der Python-Umgebung mit NumPy, Shapely 2 und pyosmium sowie die App-Pakete
`havelstadt/stadt.bin` und `havel-terrain/grunewald-v1.bin` benötigt.

```sh
nice -n 12 npm run test -- src/westend --maxWorkers=1
nice -n 12 npm run typecheck

cache="$HOME/.cache/strom-review/berlin-data"
out="$HOME/.cache/strom-review/westend"
mkdir -p "$out"
export STROM_ASSETS="$HOME/.cache/strom-assets"
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 OSMIUM_POOL_THREADS=1 PYTHONDONTWRITEBYTECODE=1
nice -n 12 node tools/westend/export.mjs > "$out/survey.json"
nice -n 12 "$cache/env/bin/python" tools/westend/plan.py "$cache" "$out/survey.json" --check
nice -n 12 node tools/westend/audit.mjs "$out"
nice -n 12 "$cache/env/bin/python" tools/westend/clearance.py "$cache" "$out"
```

Ohne `--check` schreibt der Planer die Standorttabelle neu. Bei Änderungen
an den Gelände-, Haus-, Straßen- oder Bewegungsdaten alle vier Schritte
wiederholen. Nur die kompakte Tabelle gehört ins Repository. Der Export enthält
die gemeinsame Freihaltung beider Geländevarianten aus `havelSites`, Grunewald,
Eichkamp und Havelmenschen. [audit.mjs](audit.mjs) erzeugt daraus für die
Prüfung lokale Positionspuffer. Es kontrolliert die Türanker, die interpolierten
Granitränder, die Neigungen der Einfahrten und die Budgets in 1-m-Schritten
über die ganze Runde. Für jeden vorhandenen Baum bis 18 m seitlich in den
beiden Abschnitten wird zusätzlich der unterste Ring der nahen Grunewald-Instanz
mit 14 Punkten gegen den Bodensampler geprüft.

[clearance.py](clearance.py) prüft in der Draufsicht die konvexe Hülle jedes
Vierecks einschließlich Blattmasken und senkrechter Flächen. Der Test umfasst
den Korridor ±4,4 m, LoD2- und Ersatzgrundrisse, OSM-Querungen, reservierte
Stamm- und Strauchflächen, Autospuren, Parkplätze, Straßenmöbel sowie 1,20 m
Abstand zu Lampen und den Wegen von Menschen und Hunden. Die Belagprüfung lässt
an der Anschlusskante 3,5 cm für das 5-cm-Raster der Beläge zu. Die separate
Bordprüfung verlangt an beiden Ecken weniger als 15 mm seitlichen und 5 mm
vertikalen Abstand. Baumkronen dürfen über Gärten ragen. Der Test beschreibt
keine dreidimensionale Kollision mit jedem bewegten Blatt.

### Messung auf Basis von `76ef98c`

| Prüfung                                         |         DGM1 | Ersatzgelände |
| ----------------------------------------------- | -----------: | ------------: |
| Gartenzugänge / Zufahrten / freie Durchlässe    | 69 / 13 / 44 |  76 / 28 / 22 |
| Größte Höhenabweichung an den Gehweganschlüssen |      1,11 mm |       1,38 mm |
| Minimalabstand zur Fahrlinie                    |      5,319 m |       5,319 m |
| Bäume mit vollständig eingebettetem Stammfuß    |  640 von 640 |   640 von 640 |
| Sichtbare Aufrufe / zusätzlicher Schattenaufruf |        2 / 1 |         2 / 1 |
| Dreiecke im Hauptpass, maximal                  |       10.656 |        12.370 |
| Dreiecke inklusive Schatten, maximal            |       19.010 |        21.594 |

Gezählt werden die freigegebenen Indexbereiche des Moduls vor der Kameraprüfung.
Die Messung ist keine Bildratenmessung auf einem M1. Bei s ≈ 21062 steht im
Ausgangsbestand ein Baum bei x = 1312, z = −729,5 im asphaltierten Randstreifen
etwa 4,12 m rechts der Fahrlinie. Dort bleibt der Bestand unberührt.

Sichtfahrt erst mit eingebundener Stage, unter Linux in einer temporären Kopie.
Für die Dämmerung zusätzlich `LIGHT=dusk` setzen. Die Seitenansichten zur
Kontrolle von Toren, Auslässen und Treppen entstanden nur in der Testkopie
mit versetzter Kamera. Auf dem Ersatzgelände wurde dort für die Vorbereitung
direkt `fallback(route)` vor `fitRoad` und `refine` verwendet.

```sh
SOFTWARE=1 CHROME=chrome COURSES=havel WIDTH=1088 HEIGHT=640 DPR=1 \
  STROM_REPORT="$out/ride" STATIONS="16330 16480 16900 17311 17708 17900 18327 18593 21054 21419 21580 21840" \
  nice -n 16 node tools/rides/run.mjs
```
