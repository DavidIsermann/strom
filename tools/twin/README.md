# Düsseldorfer Uferfassaden

Optionale Geometrie aus dem öffentlichen Layer „Gebäude LoD2 texturiert“ des
[Digitalen Zwillings](https://www.duesseldorf.de/vermessung/service-infos-und-fachkunden/3d-stadtmodell).
Die [Stadt bestätigt DL-DE Zero 2.0](https://www.duesseldorf.de/vermessung/3d-impressum)
für 3D-Stadtmodell und Luftbilder. Das Stadtplanwerk und weitere Layer bleiben außen vor.

Die Hauptszene verwendet eine lokal erzeugte Datei unter `public/twin/ufer.bin`.
Dafür eignet sich der bisherige Export `~/.cache/strom-assets/twin/ufer.bin`
oder der optionale Promenadenexport `~/.cache/strom-assets/facades/ufer.bin`.
Die Fassadendetails funktionieren mit beiden Varianten. Die optionale Funktion
`exclude?: (x: number, z: number) => boolean` in den City-Optionen pro Zeile
vor der Geometrieerzeugung prüfen, mit `if (options.exclude?.(row[0], row[1])) continue`.
Die beiden Werte sind die ganzzahligen Bezugspunkte aus `rhine.json`.

```ts
import { loadTwin } from './twin'

const twin = await loadTwin('/twin/').catch(() => null)
const city = createCity({ ...course, exclude: twin?.covers })
if (twin) scene.add(twin.root)
// Pro Bild
twin?.update(x, z)
// Bei Abbau
twin?.dispose()
```

Der Ausschluss wird erst nach erfolgreichem Laden wirksam. Fehlt die Datei,
bleibt die reguläre Stadt vollständig. Kein Zugriff auf Geodienste im Spiel.

## Quelle und Auswahl

Die öffentliche [Kartenkonfiguration](https://duesseldorf.virtualcitymap.de/public/app.config.json)
verweist auf das [Basismodul](https://duesseldorf.virtualcitymap.de/public/configs/f88ce374-edd8-4515-933d-098981f0e370.json).
Dort ist [Gebäude LoD2 texturiert](https://duesseldorf.virtualcitymap.de/public/datasource-data/31cdc36b-6110-42c5-98c3-150940c98b7a/tileset.json)
als eigener 3D-Tiles-Layer veröffentlicht. Datenstand im Cache vom 26.12.2026,
Tileset-Version `307309404745`. Der Export verarbeitet 19 GLB-Blätter mit
zusammen 42.631.528 Bytes. Weder der allgemeine 3D-Mesh-Layer noch die
separaten Layer für Brücken, Stadtmobiliar, Bäume oder Gelände werden eingelesen.
Die Lizenz ist [Datenlizenz Deutschland – Zero – Version 2.0](https://www.govdata.de/dl-de/zero-2-0).
Freiwilliger Hinweis für die App ist „Gebäude und Luftbilder aus Düsseldorf in 3D,
Landeshauptstadt Düsseldorf, Vermessungs- und Katasteramt, bearbeitet, DL-DE Zero 2.0“.

Der Offline-Export folgt den Bounding Regions der Tiles entlang zweier händisch
gewählter Linien. Die Korridorbreite dient nur der Vorauswahl. Ein Gebäude bleibt
vollständig, auch wenn es den Rand schneidet. Die GLB-Positionen werden aus dem
lokalen Y-up-Raum ins Z-up-System der 3D Tiles gedreht, mit den verschachtelten
Translationen in ECEF umgerechnet und über EPSG:4979 in Szenenmeter überführt.
Hier enthält die Höhenkomponente bereits die städtischen Höhen. Der Abgleich
mit Bodenhöhe und Dachhöhe der Gebäude ergibt für diese Daten direkt
`x=(lon−6.77)·69700`, `y=h−27.7`, `z=(51.23−lat)·111250`. Kein zusätzlicher
Geoidversatz. Diese Annahme gilt nur für die geprüfte Ausgabe.

Der Export gruppiert die Dreiecke anhand der Feature-Nummer. Er gleicht die
Horizontalprojektion gegen die Dachpolygone aus `src/city/rhine.json` ab.
Ein Teil benötigt mehr als 70 % Überdeckung. Alle zugeordneten Teile zusammen
müssen mindestens 63 % des städtischen Umrisses abdecken. Größere Teilkonflikte
bleiben bei City. Kleinere Abweichungen zwischen den beiden amtlichen Umrissen,
besonders Dachüberstände an Innenhöfen, bleiben möglich. Der große Komplex
nördlich von Mannesmannufer 2 fehlt in dieser City-Ausgabe und wird separat
ergänzt. Schlossturm, St. Lambertus und beide Routenvarianten bleiben frei.
Adressen, IDs, geplante Fahrwege und sonstige Sachattribute landen nicht im Paket.

## Export wiederholen

Benötigt werden Python 3.13, curl, Node ab 22.6 mit Type Stripping sowie die
Quellen von City und Kurs. Getestet mit `rhein/stadtbild` auf `1ca89b5` und
`rhein/rheinkurs` auf `dd0eb45`. Im integrierten Projekt genügt das vorhandene
`src`. Für einen separaten Worktree lassen sich die beiden Eingaben so bereitstellen.

```sh
work=$(mktemp -d "$HOME/.cache/twin.XXXXXXXX")
git archive 1ca89b5 src/city/rhine.json | tar -xf - -C "$work"
git archive dd0eb45 src/course/data.ts | tar -xf - -C "$work"
python3.13 -m venv "$work/py"
"$work/py/bin/pip" install -r tools/twin/requirements.txt
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
nice -n 8 taskset -c 1,2 "$work/py/bin/python" tools/twin/bake.py --src "$work/src"
"$work/py/bin/python" -m unittest discover -s tools/twin
npx vitest run --maxWorkers=1 tools/twin
```

Der erste Lauf liest nur fehlende Dateien mit einer Pause von 1,25 s vor
jedem einzelnen Abruf. Bei abweichender Versionsnummer bricht er ab.
`--offline` verbietet Downloads. `--cache` setzt den Rohdatenordner
(Standard `~/.cache/cycling-city/twin`), `--output` die Zieldatei.
Nach Änderungen der City-Bezugspunkte neu exportieren. Nur die fertige
`ufer.bin` wird zwischen den Maschinen übertragen.

## Burgplatz und Promenade

Für den Abschnitt ab der Freitreppe bis rund 500 m weiter südlich erzeugt
`loadTwin()` beim Laden zusätzliches Relief. Dazu werden 105 Wandabschnitte
an beiden Endpunkten (Toleranz je 8 cm in X und Z) und an der Ausrichtung
der Normalen erkannt. Das funktioniert unabhängig von der Reihenfolge der
Gebäude und der Anordnung der Bilder im Atlas. Ein abweichender Umriss
behält an der betreffenden Stelle das ursprüngliche Stadtmodell.

Die Achsen und Höhen in `src/twin/burgplatz.ts` und `src/twin/promenade.ts`
orientieren sich an den Wand- und Dachflächen sowie den städtischen Fotos.
Für die ehemalige Kunstgewerbeschule am Burgplatz 1 diente auch diese
[Straßenansicht](https://commons.wikimedia.org/wiki/File%3ABurgplatz_1%2C_Fassade_am_Burgplatz_und_Rathausufer%2C_D%C3%BCsseldorf-Altstadt.jpg)
zum visuellen Abgleich. Bilddaten im Paket stammen ausschließlich aus dem
Zwilling. Die beiden Fronten mit zehn und sechs Fensterachsen und die schmale
Eckachse erhalten eigene Bogenlaibungen, Gesimse, Konsolen und ein Schiefergeschoss.
Weitere Häuser folgen den Segmenten der runden Ecken, Erkern und Giebeln.
Auf den Dachschrägen bis 8 m neben erkannten Fronten liegt eine dünne
Ziegelschicht. Sie übernimmt Neigung und Fotokoordinaten der Originaldreiecke.
Laibungstiefen, Farben, Ladenfronten, Markisen und Innenräume sind angenähert.
Die Fenster spiegeln einen vereinfachten Horizont abhängig vom Blickwinkel.

`src/twin/relief.ts` projiziert die UVs einer vertikalen Wand auf die neuen
Mauerflächen. Sie verwenden denselben Atlas wie der Zwilling. Die Gläser
erhalten eigene Sprossen und Lichtvariationen. Die alten Fensterbilder würden
hier sonst als doppelte Kontur erscheinen. Die Basisgeometrie bleibt erhalten.
Ab 340 m geht das Relief über Alpha-to-Coverage des MSAA-Renderers bis 400 m
in das ursprüngliche Foto über. Ab 415 m Abstand zur jeweiligen Gruppe entfällt
ihr Drawcall. Die zusätzlichen 15 m berücksichtigen den Kameraabstand zum Rad.

### Optionaler Export mit höherer Fotoauflösung

Mit vorhandenem Rohdaten-Cache und integriertem `src` im Projektverzeichnis ausführen.

```sh
"$work/py/bin/python" tools/twin/bake.py --offline --promenade
STROM_TWIN_TEST="$HOME/.cache/strom-assets/facades/ufer.bin" npx vitest run --maxWorkers=1 tools/twin
STROM_TWIN_TEST="$HOME/.cache/strom-assets/twin/ufer.bin" npx vitest run --maxWorkers=1 tools/twin
```

Der Schalter schreibt separat nach `~/.cache/strom-assets/facades/ufer.bin`.
Es genügt, für die Auslieferung diese Datei als `/twin/ufer.bin` bereitzustellen.
Alternativ liest `loadTwin('/facades/')` direkt aus einem entsprechend
bereitgestellten Verzeichnis. Es gibt keinen zweiten Download zur Laufzeit.
Ohne den neuen Export bleibt der bisherige Pfad mit dem alten Atlas gültig.

Der Export priorisiert die beim Anfahren sichtbaren Seitenwände und Dachschrägen.
Alle schon voll aufgelösten Rheinfronten und die priorisierten Seitenwände
müssen in Originalgröße in den 4096²-Atlas passen, sonst bricht der Export ab.
Die Seitenfront von Burgplatz 1 belegt jetzt etwa 276 × 165 statt 110 × 66
Bildpunkte, die Rheinfront unverändert rund 405 × 159. Der Export vergrößert
keine Quellbilder. Schwächer gewichtete Flächen haben in der Referenzausgabe
rund 12 % weniger Pixel je Achse. Beide Varianten haben dieselben Anker,
Dreieckspositionen und Orientierungen. Der Promenadenexport hat 6.142.760 Bytes.

## Laufzeit und Grenzen

Ein WebP-Atlas mit 4096² Pixeln nutzt die Auflösung der städtischen Bilder
bevorzugt für die zum Rhein zeigenden Fassaden. Die Verarbeitung hebt tiefe
Schatten lokal an, mindert Rauschen und füllt vier Randpixel je UV-Insel.
Verdeckungen, einzelne Gerüste, bereits fotografierte Schatten und Unschärfen
in den Erdgeschossen bleiben außerhalb der rekonstruierten Abschnitte sichtbar.
Zusätzliche Sockel reichen bis y=2, damit
kleine Unterschiede zum Gelände keine offenen Unterkanten erzeugen.

Die ursprüngliche Referenzausgabe umfasst 204 Gebäude, 276 exakt bezeichnete City-Teile,
27.558 Dreiecke, sechs Meshes mit gemeinsamem Material und 6.245.878 Bytes.
Bei RGBA8 einschließlich Mipmaps und 28 Bytes pro Vertex sind es rechnerisch
91.793.356 GPU-Bytes für die Nutzdaten. Die Gruppe blendet Teilgebiete ab
1.500 m Abstand aus, Schatten sind auf 125 m begrenzt. Für den Hauptdurchlauf
fallen für das Basismodell höchstens sechs Drawcalls an, hinzu kommen ggf. Schattenpässe.

Das Relief ergänzt 40.740 Dreiecke in bis zu vier Gruppen mit einem gemeinsamen
Material. Vertex- und Indexdaten belegen zusätzlich 3.770.096 Bytes. Der gesamte
Zwilling liegt damit bei rechnerisch 95.563.452 GPU-Bytes für die Nutzdaten.
Bei Überschreitung des Limits von 100.000.000 Bytes entfällt das Relief.
Treiberkosten und temporäre CPU-Daten sind in dieser Rechnung nicht enthalten.

Das lokale Format TWN1 ist Little Endian. Auf die vier Magic-Bytes folgen
als uint32 drei Zähler für Anker, Meshes und WebP-Bytes sowie die Vertexzahlen
aller Meshes. Es folgen die X/Z-Anker (int16-Paare), dann je Mesh die
XYZ-Positionen (float32) und UV-Koordinaten (normierte uint16), zuletzt das WebP.
Die Dreiecke sind unindiziert, die Normalen werden einmalig beim Laden erzeugt.
