# Havelwind

`createHavelwind(course: Circuit, ground: (x: number, z: number) => number)` aus
`src/havelwind` baut synchron eine `Stage`. In der Berliner Szene einmal mit dem
Bodensampler von Havelboden in die Stage-Liste aufnehmen. Das Modul braucht keine
zusätzlichen Assets, Sperrkreise oder Abhängigkeiten. Die Stage erwartet einen
untransformierten Platz in der Szene. Alle Meterangaben beziehen sich auf das
gemeinsame System der Havelrunde.

- `x = (lon - 13.25) * 67900`, `z = (52.49 - lat) * 111270`, `y = NHN - 29.38`.
  Den Wasserspiegel bei `y = 0` und die Spiegelung liefert Flusslicht.
- `update(x, z, timeSeconds)` erhält die Fahrerposition und absolute Simulationszeit.
  Nach Pause, Neustart oder Sprung genügt ein Aufruf. Bei der Erzeugung liegt der
  Beobachter am ersten Fahrpunkt.
- `setDusk(true)` aktiviert warme Fenster, Mast-, Positions- und Stegleuchten auch
  bei pausierter Fahrt. `water.setLights(stages)` liest die dauerhaft wiederverwendete
  `reflectionLights`-Liste mit je sechs Float32-Werten für Weltposition und lineares
  RGB. Freie Plätze enthalten Nullen. Die Geometrien nutzen das Schiffsattribut
  `glazing`, das auch die Silhouetten für das Wasser kennzeichnet.
- `dispose()` entfernt die Stage und gibt ihre Geometrien, Materialien und die
  prozedurale Schaumtextur frei. Die Spiegelgeometrien verwaltet Flusslicht.

## Revier und Modelle

Zehn der elf Gruppen enthalten ausgewählte kartierte Stege und entworfene
Liegeplätze mit abgedeckten Jollen, Segelyachten oder Motorbooten. In
[layout.ts](./layout.ts) steht pro Stegabschnitt erst die Achse, dann die Belegung
auf jeder Seite in Achsrichtung. `j`, `s` und `m` bezeichnen die Bootstypen, `-`
eine freie Box. Die Länge der Zeichenkette teilt den Abschnitt in gleiche Fächer.
Ein leerer String lässt die ganze Seite frei. Der Generator prüft die Boxen gegen
das Wasserpolygon, Nachbarstege, andere Boxen und die Fahrspuren. Beim Laden
entfallen trockene Liegeplätze und vollständig trockene Anleger. Die landseitigen
Stegenden dürfen ins Ufer hineinreichen. Die Lieger bleiben an ihren Festmachern
in Ruhelage.

Zwei 34-m-Ausflugsschiffe mit Panoramasalon, Sonnendeck und Kielwasser fahren
bei der Großen Steinlanke und zwischen Schildhorn und Rupenhorn. Drei
Jollenkreuzer unter Segeln und zwei Einer mit bewegten Skulls fahren auf eigenen
Spuren. Alle sieben Umläufe bestehen aus zwei Geraden und tangentialen Halbkreisen.
Der blaue, offene Fährkahn pendelt abseits davon zwischen den Stegen von
Lindwerder. Nach je 32 Sekunden Liegezeit fährt er in entgegengesetzter Richtung
ab. Er beschleunigt und bremst jeweils zwölf Sekunden. Die echte Fähre verkehrt
auf Abruf. Modellmaße, Fahrzeiten, Belegung und die Stellung der Segel sind
gestalterische Annahmen. Es gibt keine Wind- oder Verkehrsprognose.

Der [Generator](../../tools/havelwind/generate.py) prüft die gesamte überstrichene
Fläche einschließlich der Kurven gegen die OSM-Gewässer mit Inseln und gegen
die übrigen Fahrspuren. Die Modellradien werden zusätzlich mit den tatsächlichen
Vertexpositionen getestet. Für die Kielwelle bleiben ringsum 85 m Wasser frei,
die nächste OSM-Uferkante beider Fahrgastschiffspuren ist über 139 m entfernt.
Mit `--water` prüft der Generator zusätzlich beide Geländemasken im Meterraster.
Die Laufzeitprüfung tastet die Fahrspuren einmal mit dem übergebenen Bodensampler
ab. Eine blockierte Spur entfällt vollständig. Das Verfahren setzt die geprüften
Geländevarianten voraus. Bei Änderungen an Ufern, Modellen oder Spuren die
Masken und Prüfungen wiederholen.

## Am Bootshaus

Am Ostufer des Stößensees liegt der einzige Hafen, der von der Havelchaussee aus
über eine längere Strecke frei zu sehen ist. Für diese Gruppe ersetzt
[bootshaus.ts](./bootshaus.ts) die Belegung aus `layout.ts` durch die Vermessung in
[stoessensee.ts](./stoessensee.ts): 13 Stegabschnitte mit grauem Gitterrost, Pfählen
und beleuchteten Versorgungssäulen, 52 Ausleger, 84 Boote und zwei schwimmende
Häuser. `layout.ts` bleibt als Ergebnis des Generators unverändert.

| Belegt                                                                                                                    | Geschätzt                                                              |
| ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Lage und Länge der Stege und Ausleger, Lage, Länge, Richtung, Art und Farbton der Boote (Luftbilder 2024 und Sommer 2025) | Bootsbreite, an die Box angepasst, Aufbauten, Masthöhe, Leinen, Fender |
| Grundriss und Dachhöhe der Häuser, 3,0 m und 3,9 m, Stegdeck etwa 0,8 m (DOM1)                                            | Fassade und Farbe des grauen Bootshauses, Fensterteilung, Pfahlabstand |
| Weißes Haus mit großen, dunkel gerahmten Fenstern (Foto von 2017, heutiger Zustand offen)                                 | Welche Fenster und Säulen abends leuchten                              |

Abweichungen zugunsten der übrigen Szene:

- Das graue Bootshaus liegt 3,7 m weiter im See und 2,2 m weiter südlich, weil der
  Uferbewuchs aus `schilf` seinen Platz einnimmt. Der Zugang führt über den ersten
  Steg statt über zwei Stege vom Ufer.
- Drei Boote und zwei Ausleger entfallen, zwei Ausleger sind gekürzt. Einzelne Boote
  sind bis zu einen Meter verschoben.
- Die Stege reichen zwei Meter in die Böschung. Uferkante, Landliegeplätze und
  Slipanlage fehlen, dort stehen Schilf und Wiese.
- Die blaue Tonnenhalle weiter nördlich fehlt. Höchstens etwa 1.200 von 2 Mio.
  Bildpunkten wären von ihr zu sehen, und das nur an einer Stelle.

Die Gruppe hat 24.408 Dreiecke statt 14.512, davon sind weniger als 42 % auch in der
Ferne aktiv. Sie bleibt bei einem Aufruf plus Spiegelung und nutzt dieselben
Entfernungsgrenzen wie die anderen. Die Schattenkamera reicht nicht bis hierher.
Dunkle Unterseiten, Traufen und Sockel sind deshalb in den Farben angelegt.

Sichtbare Bildpunkte in Tausend bei 1920 × 1080, vorher → nachher. Gerechnet auf der
CPU gegen DGM1, Wald, Häuser, Waldsaum und Laternen. Jede Blattkarte lässt die Hälfte
durch. Schilf, Wiese, Verkehr und der Fahrer selbst sind nicht enthalten. Die Werte
sind Stichproben im Raster von 8 Pixeln. In der Seitenansicht ist der Hafen an diesen
Stellen nicht im Bild.

| Fahrmeter | Verfolger | Weit    | Cockpit | Zu sehen                                       |
| --------- | --------- | ------- | ------- | ---------------------------------------------- |
| 15.160    | 20 → 22   | 25 → 33 | 25 → 27 | Erster freier Blick, graues Bootshaus vorn     |
| 15.180    | 12 → 11   | 22 → 35 | 29 → 40 | Bootshaus im Cockpit mit rund 23.000 Punkten   |
| 15.240    | 16 → 19   | 34 → 35 | 29 → 40 | Stege und Boote quer von oben                  |
| 15.330    | 21 → 25   | 31 → 35 | 20 → 24 | Weißes Haus erscheint                          |
| 15.350    | 20 → 12   | 33 → 30 | 23 → 36 | Weißes Haus im Cockpit mit rund 31.000 Punkten |

Die sichtbare Fläche wächst über alle Ansichten um etwa 17 %, beim Verfolger bleibt sie
gleich. Der Gewinn liegt vor allem in den beiden Häusern, den schmalen Stegen und der
echten Belegung. Diese fünf Stellen eignen sich für die Abnahme bei Tag und Abend. Das
Aussehen ist bisher nur numerisch geprüft, nicht im Browser.

Andere Orte wurden mit demselben Verfahren verworfen. Das Restaurantschiff Alte Liebe
ist nur bei 14.390–14.432 m zu höchstens 36 % sichtbar und dabei über 130 m entfernt.
Rupenhorn öffnet sich nur kurz, die DLRG-Station an der Lieper Bucht nur an einer
Stelle. Schildhorn, Lindwerder und der Fähranleger liegen fast ganz hinter Bäumen.

[bootshaus.test.ts](./bootshaus.test.ts) prüft Abstände zwischen allen Teilen, zu
Schilf, Nachbarhäfen, Fahrspuren, Baumstämmen, Häusern, Fahrer und allen vier Kameras,
dazu Maße, Kosten, trockenes Gelände und Beleuchtung. Mit `STROM_ASSETS` kommen echtes
Gelände und Sichtlinien aus [sight.ts](./sight.ts) hinzu.

## Blick vom Rad

Geprüft mit der exportierten Havelrunde, Havelboden, Grunewald, Himmel und
Flusslicht in Chrome bei 960 × 540, ohne Straßenbau, Häuser oder Fahrer. Der
[Sichtlinientest](../../tools/havelwind/sightlines.py) berücksichtigt zusätzlich
die LoD2-Grundrisse samt Dachhöhe. Seine 14 Zielpunkte dienen als kleine
Sichtfenster für den Wald. Die endgültige Kamera und zusätzliche Straßenobjekte
können Teile der Ansicht verdecken.

| Fahrmeter     | Ansicht                                                                              |
| ------------- | ------------------------------------------------------------------------------------ |
| 8.349 / 8.495 | Ausflugsschiff / Segler zwischen den Bäumen, jeweils bei 0 s mit DGM1.               |
| 9.795         | Bei 82 s und 32° links sieht man die Überfahrt und die Vereinsstege der Insel.       |
| 13.460        | Über der Kuppe bei Schildhorn bleiben vor allem Mastspitzen.                         |
| 14.410–14.805 | Bei Rupenhorn öffnen sich mehrere Blicke auf die Stege, auch ohne DGM1.              |
| 15.135–15.350 | Der Hafen Am Bootshaus, siehe oben. Bei 15.255 m abends etwa 27° nach links schauen. |

In der Basisvariante verdeckt die höhere Böschung bei 8.349 und 15.300 m mehr
vom Wasser als mit DGM1. Die Wasserwege bleiben frei.

Jede Steggruppe braucht einen Aufruf. Unterhalb von 96 m Abstand zur
Begrenzungskugel kommen Beschläge, Leinen, Wanten und einzelne Scheiben per
Indexbereich hinzu. Bei 183 m endet die Gruppe. Schiffe wechseln den Indexbereich
bei 355 m, kleinere Boote bei 185 m. Die Vollrundenprüfung nimmt alle zwei
Fahrmeter plus einen Meter Puffer an, dass jedes Boot gleichzeitig am jeweils
nächstmöglichen Punkt steht. Beide Geländevarianten bleiben bei höchstens **elf
Aufrufen** inklusive der zusätzlichen Silhouetten, Kielwelle und beider Lichtbatches,
noch vor dem Kamera-Culling. Das gilt für Havelwind allein. Die Bildrate der
gesamten App ist separat zu messen.

## Reproduzieren

Die Modultests laufen ohne lokale Rohdaten. Nur die Sichtprüfung am Bootshaus
braucht `STROM_ASSETS` und entfällt sonst. Für den Geodatenabgleich
den Berliner Cache mit `course.json`, `berlin-west.osm.pbf`, DGM1-Kacheln und
`havelstadt-footprints.json` verwenden. Die Python-Skripte enthalten Versionsangaben
für `uv run` und laufen direkt mit der vorbereiteten Umgebung. Ohne `--check`
schreibt der Generator die kompakten Quelldaten neu.

```sh
npm run typecheck
npx vitest run --maxWorkers=1 src/havelwind
export BERLIN_DATA="$HOME/.cache/strom-review/berlin-data"
export HAVELWIND_WATER="$BERLIN_DATA"
python="$BERLIN_DATA/env/bin/python"
"$python" tools/havelwind/generate.py "$BERLIN_DATA/berlin-west.osm.pbf" --check --water "$HAVELWIND_WATER"
"$python" tools/havelwind/sightlines.py "$BERLIN_DATA"
npx vitest run --maxWorkers=1 tools/havelwind/course.test.ts
```

Für eine unabhängige Neuerzeugung der Masken nach Einbau von Havelboden
`HAVELWIND_WATER` auf ein frisches Verzeichnis außerhalb des Repositories setzen
und `node tools/havelwind/masks.mjs "$HAVELWIND_WATER"` ausführen. Die Maske
enthält für x von −7.168 bis −1.025 und z von −3.584 bis 7.167 ein Bit pro
Meterpunkt, niederwertigstes Bit zuerst. Ein gesetztes Bit bedeutet
`ground(x, z) <= 0`. Der Ausgangspfad der Assets ist `~/.cache/strom-assets`,
überschreibbar per `STROM_ASSETS`.

Die [WebGL-Probe](../../tools/havelwind/views.mjs) bündelt die Testszene im
Speicher und bedient Chrome lokal über Playwright. Bilder landen ausschließlich
in `~/.cache/strom-review/havelwind`. Ohne die beiden Modulpfade rendert sie
die Boote auf freiem Wasser. `FALLBACK=1` simuliert fehlende Geländeassets.
Numerische Ansichten verwenden Fahrmeter, Lichtmodus, Sekunden und optional
einen Linksschwenk in Grad.

```sh
nice -n18 node tools/havelwind/views.mjs salon salon-dusk sail ferry-day-84 skiff club-dusk
export HAVEL_TERRAIN=src/havel-terrain HAVEL_FOREST=src/grunewald
nice -n18 node tools/havelwind/views.mjs 8349 8495 9795-day-82-32 14410 15255-dusk-0-27 15300
FALLBACK=1 nice -n18 node tools/havelwind/views.mjs 8349 14410 15300
```

## Quellen und Lizenz

- Geodaten © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright),
  [Geofabrik Berlin](https://download.geofabrik.de/europe/germany/berlin.html),
  Stand 26.12.2026. Die bearbeiteten Geodaten stehen unter
  [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Die verlinkte
  OSM-Attribution der App beibehalten. Die Liste der Wege und Gewässer ist im
  Generator enthalten, darunter [Schildhorn](https://www.openstreetmap.org/way/96311611),
  [Lindwerder](https://www.openstreetmap.org/way/746137571) und der
  [Stößensee](https://www.openstreetmap.org/way/20447324).
- Sichtprüfung mit Geoportal Berlin, [ATKIS® DGM1](https://gdi.berlin.de/data/dgm1/atom),
  [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0).
  Transformation von ETRS89 / UTM 33N nach WGS84 mit fester x/y-Reihenfolge,
  Abfrage in Gegenrichtung und bilineare Interpolation an den Meterzellmitten.
- Stege, Boote und Häuser Am Bootshaus nach Geoportal Berlin,
  [TrueDOP 2024](https://gdi.berlin.de/services/wms/truedop_2024) und
  [TrueDOP Sommer 2025](https://gdi.berlin.de/services/wms/truedop_2025_sommer), sowie
  [DOM1](https://gdi.berlin.de/data/dom/atom/0.atom), Datenlizenz Deutschland – Zero 2.0.
  Abgeglichen mit den OSM-Wegen 27150515 bis 27150518, 46907677, 96305688 und
  [990464060](https://www.openstreetmap.org/way/990464060). Zwei Fotos auf Wikimedia
  Commons dienten nur zur Orientierung: „Stößensee from Stößenseebrücke 2024-03-08 04“
  und „Stoessensee B-Westend 07-2017 img3“.
- Zur Alten Liebe: [Betreiber](https://www.alte-liebe-berlin.de) und
  [Schiffsgeschichte](https://www.elbdampfer-hamburg.de/ehemalige-hadag-schiffe/godeffroy-1912/).
- Als Referenz dienten die [Havelland auf der Unterhavel](https://berliner-dampfer.de/?page_id=4164),
  der [Fährkahn bei Lindwerder](https://industriekultur.berlin/ort/insel-lindwerder/),
  die [Beschreibung der Überfahrt](https://www.berlin.de/tourismus/dampferfahrten/faehren/1830382-1824660-faehre-zur-havelinsel-lindwerder.html),
  die [Wassersportgemeinschaft am Großen Fenster](https://www.wag-berlin.de/Verein/Verein_Uebersicht.php)
  und die [Spandauer Jollensegler](https://www.dsv.org/nachrichten/dsv/2023/12/100-jahre-verein-spandauer-jollensegler/).
  Alle Formen entstehen im Code mit eigenen Spanten, Aufbauten und Takelagen
  sowie Hilfsfunktionen aus Marina und Riverlife. Keine fremden Modelle oder Fotos
  sind Teil der Szene.
