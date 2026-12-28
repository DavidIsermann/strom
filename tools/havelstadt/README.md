# Havelstadt · Westend, Grunewald und Eichkamp

[createHavelstadt](../../src/havelstadt/index.ts) liefert eine `Promise<Stage>` mit
`root`, `update(x, z, timeSeconds)`, `setDusk(enabled)` und `dispose()`.

```ts
import { createHavelstadt } from '../havelstadt'

const city = await createHavelstadt(
  course,
  sections,
  terrain.ground,
  [...karlsberg.exclusions, ...messewest.exclusions, ...havelbruecken.exclusions],
  signal,
)
stages.push(city)
```

Der erste Parameter ist ein `Circuit`. Die Abschnitte verwenden
`readonly { from: number; to: number; kind: 'krone' | 'chaussee' | 'urban' }[]`
mit Metern auf der geschlossenen Runde. Jeder Ausschlusskreis
`{ x: number; z: number; radius: number }` entfernt einen Gebäudeteil, wenn er
dessen projizierte Dreiecke berührt. Das umfasst auch Vordächer und Balkone.
Liegt der Kreis frei in einem Innenhof, bleibt die Bebauung ringsum erhalten.
Für Gebäude nur die Kreise der Ersatzmodelle übergeben. Die größeren Sichtfenster
für Bäume gehören zum Waldmodul.

## Auslieferung

Die Projektleitung übernimmt das Verzeichnis `havelstadt` in die Freigabeliste des
Asset-Imports und ignoriert `public/havelstadt/` in Git. Der Eintrag für das
Anlagenverzeichnis lautet

```text
4f7d7a74bce609cfcefca4afa9072f2bf4e500b3f2f538ca015f35e6932f1603  havelstadt/stadt.bin
```

Quelle unter Linux ist `~/.cache/strom-assets/havelstadt/stadt.bin` (3.975.242 Bytes).
Den bereits gzip-komprimierten Inhalt als Binärdatei ohne zusätzliches
`Content-Encoding: gzip` ausliefern. Beim Kursstart lädt das Modul einmal
`/havelstadt/stadt.bin` von derselben Origin. Fehlt die Datei oder ist sie
beschädigt, kommen 326 vereinfachte, straßennahe Grundrisse mit flachen Dächern
aus [lite.json](../../src/havelstadt/lite.json) zum Einsatz. Pro Zeile stehen dort
Gebäudehöhe in Dezimetern, Farbvariante und die X/Z-Paare in Dezimetern.
Beide Varianten verwenden dieselben Freihaltungen und unterstützen den Abbruch
mit `AbortSignal`.

## Geometrie und Licht

- Die Transformation verläuft von ETRS89 / UTM 33N (EPSG:25833) nach WGS84
  mit `always_xy=True`. Lokal gelten `x = (lon - 13.25) * 67900`,
  `z = (52.49 - lat) * 111270` und `y = NHN - 29.38` in Metern.
- Aus 46 Kacheln stammen 9.721 Grundrisse bis 600 m Abstand. Die Auswahl hält
  Anbauten bei ihrem Haupthaus und dünnt niedrige Nebenbauten mit zunehmender
  Entfernung aus. 6.311 Teile gelangen vor Ausschlüssen ins Paket.
  Der Generator trianguliert die amtlichen Dachflächen samt Innenringen.
  Bei mehr als zehn Dachflächen und über 230 m Abstand vereinfacht er das Dach.
  Einzelne kleine Garagen, Park- und Technikbauten weisen im Modell über 20 m
  Höhe auf. Bei Gebäudefunktionen 2460, 2463 und 2523 unter 200 m² mit über 6 m
  Höhe begrenzt er deshalb die Traufe auf 2,74 m ab Schwelle und den Dachanstieg
  auf 1,50 m. Die Grundrissdatei enthält weiterhin die originalen Höhen.
- DGM1 bestimmt die Lage der nahen Eingänge. Auf Hängen verschiebt sich das
  Fensterraster relativ zur Traufe. Zusammenhängende Dachflächen behalten ihre
  absoluten Höhen. Die Gebäude reichen sechs Meter unter die Schwelle.
  `ground` verlängert den Sockel bei lokalen Einschnitten nach unten.
- Das Format NCT1 und die grundlegenden Masken, Dächer, Gauben und
  Lichtberechnungen stammen aus [Nordstadt](../nordstadt/README.md).
  Für Berlin enthalten die Positionen bereits die lokalen Höhen. Das höchste
  Bit der Materialkennung markiert die unteren Wandpunkte.
  Ein Lambert-Material kombiniert 36 Masken mit getrennten Mipmaps, prozedurale
  Innenräume, Umgebungsverdeckung und einen Tageslichtatlas mit 2.416
  Schattenflächen. Bei tief stehender Sonne und in der Dämmerung leuchten
  ausgewählte Wohnungen warm. Die Auswahl bleibt über die Fahrt konstant.
- Je belegter 224-m-Kachel genügt ein indiziertes Mesh. Bis 115 m zum
  Kachelrand sind plastische Details aktiv, bis 285 m kleine Nebenbauten,
  bis 580 m normale Häuser und bis 1.010 m die Silhouette. Echtzeitschatten
  reichen bis 78 m zum Kachelrand. Der Lichtatlas enthält den ursprünglichen
  Gebäudebestand vor den Ausschlüssen.
- Die X/Z-Prüfung umfasst den Rundenschluss, zwei Fahrbahnübergänge mit
  jeweils 25 m Vor- und Nachlauf an der Havelchaussee und die Fotoansicht.
  Zur Achse bleiben mindestens 3,8 m frei, im breiten Abschnitt 6,15 m.

## Erzeugung und Prüfung unter Linux

Vorausgesetzt sind curl, Node mit den Projektabhängigkeiten und Python 3.12
mit den [Python-Paketen](requirements.txt). Der gemeinsame Cache
`~/.cache/strom-review/berlin-data` enthält `course.json` aus
`node tools/havel-course/export.mjs` sowie die DGM1-Kacheln
`dgm/DGM1_<xxx>_<yyyy>.npy`. Die Orthofotos aus dem Terrain-Generator
liegen unter `~/.cache/strom-review/havel-terrain/dop`. Fehlen sie, verwendet
der Generator feste Dachpaletten. Für das geprüfte Paket wurden alle Eingaben
einschließlich der Orthofotos verwendet.

```sh
cache="$HOME/.cache/strom-review/berlin-data"
mkdir -p "$cache/lod2"
python="$cache/env/bin/python"
UV_CONCURRENT_DOWNLOADS=2 nice -n 15 taskset -c 1,3 uv pip install \
  --python "$python" --target "$cache/lod2/deps" --no-deps \
  mapbox-earcut==2.1.0 lxml==6.2.1 embreex==4.4.0.post1
export PYTHONPATH="$cache/lod2/deps"
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
nice -n 15 taskset -c 1,3 "$python" -B tools/havelstadt/build.py
manifest="$PWD/tools/havelstadt/lod2.sha256"
(cd "$cache/lod2" && sha256sum --check "$manifest")
nice -n 15 taskset -c 1,3 "$python" -B tools/havelstadt/lite.py
nice -n 15 taskset -c 1,3 "$python" -B tools/havelstadt/test_build.py
nice -n 15 taskset -c 1,3 "$python" -B tools/havelstadt/verify.py
nice -n 15 taskset -c 1,3 node tools/havelstadt/check.mjs \
  "$cache"/{messewest,karlsberg,havelbruecken}-exclusions.json
npx vitest run --maxWorkers=1 tools/havelstadt
```

[survey.py](survey.py) liest die Dateiliste, lädt höchstens zwei ZIP-Dateien
gleichzeitig und verwendet den Cache `lod2/` erneut. Ein separater Aufruf
genügt, wenn andere Module nur `havelstadt-footprints.json` brauchen.
Die Datei enthält ein Array mit je einem Objekt pro Gebäudeteil in der Form
`{ id, x, z, y, top, ring, holes }`. X/Z ist die Mitte der Boundingbox.
Die Ringe bestehen aus offenen X/Z-Paarlisten ohne wiederholten Endpunkt.
Für die Bepflanzung bis 1,4 m zusätzlichen Abstand für Relief vorsehen.

[verify.py](verify.py) prüft unabhängig vom TypeScript-Code jedes der 215.871
gepackten Dreiecke gegen die unvereinfachte Runde. Kleinster gemessener Abstand
am 27.12.2026 war 5,256 m. [check.mjs](check.mjs) hat mit den oben angegebenen
Kreisen 11, 3 und 4 Teile entfernt. Auf 6.147 Kamerapositionen waren vor
Frustum-Culling maximal 58 Meshes mit 54.997 Dreiecken aktiv, im 16:9-Cockpit
höchstens 29 Meshes und 37.786 Dreiecke. Hinzu kommen maximal vier
Schattenwerfer. Das sind Geometriewerte. Die Bildrate hängt vom Gesamtaufbau ab.

## Quellen und Nutzung

- Land Berlin, Senatsverwaltung für Stadtentwicklung, Bauen und Wohnen,
  [3D-Gebäudemodelle LoD2](https://daten.berlin.de/datensaetze/3d-gebaudemodelle-im-level-of-detail-2-lod-2-3c7c49af)
  über den [ATOM-Katalog](https://gdi.berlin.de/data/a_lod2/atom/0.atom)
  vom 26.03.2026, [DGM1](https://daten.berlin.de/datensaetze/atkis-dgm-digitales-gelandemodell-fa02f9e1)
  und [TrueOrthophotos Sommer 2025](https://daten.berlin.de/datensaetze/digitale-farbige-trueorthophotos-sommer-2025-truedop20rgbi-wms-d714b73c),
  jeweils [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0).
  Aus dem RGB-Layer dient ein lokaler Farbmedian zur Wahl einer Dachpalette.
- Die Fahrstrecke bestimmt Lage und Auswahl des Ausschnitts.
  © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright),
  [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
  Die Streckendokumentation in `src/havel-course/README.md` erläutert die
  Geodaten und ihre Weitergabe.
- Das [fototexturierte Meshmodell](https://daten.berlin.de/datensaetze/3d-meshmodell-berlin)
  verweist für die Lizenz auf die [Bedingungen des Downloadportals](https://www.businesslocationcenter.de/berlin3d-downloadportal/resources/terms/terms.de.html).
  Beim Abruf am 27.12.2026 war dort nur eine Wartungsseite erreichbar.
  Es wurden keine Meshdaten oder Fototexturen daraus übernommen.
  Fenster, Türen, Balkone und Gesimse sind gestalterische Annäherungen.
  Für den Charakter der [Offizierssiedlung Heerstraße](https://www.berlin.de/landesdenkmalamt/denkmale/highlight-denkmale-der-alliierten/grossbritannien/charlottenburg-wilmersdorf/offizierssiedlung-heerstrasse-647977.php)
  dienten die Beschreibungen von Putz, rotem Sockel, dunklem Dach und grünen Holzrahmen.
