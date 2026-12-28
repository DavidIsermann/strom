# Uferferne der Großen Rheinschleife

[createUferferne](../../src/uferferne/index.ts) liefert synchron eine `Stage` für
`circuits.long`. [country.ts](../../src/world/country.ts) ergänzt sie direkt
nach den Bäumen im Nahbereich. Das bestehende Gelände liefert die Fußpunkte,
auch beim Start ohne NRW-Paket.

```ts
import { createUferferne } from '../uferferne'

stages.push(createUferferne(course, ground))
```

Der Aufrufer hängt `root` in die Szene, übergibt je Bild die Fahrerposition an
`update(x, z, timeSeconds)` und ruft beim Kurswechsel `dispose()` auf. Sonnenlicht,
Himmelslicht und Nebel kommen direkt aus der Szene. Der Lichtwechsel braucht
keinen eigenen Aufruf. Es gibt keine zusätzlichen Downloads, UI-Elemente,
Gebäude, Schatten- oder Spiegelpässe.

## Was bei 759 fehlt

Bei 24.520 m schwenkt die Kamera zum Schild. Rechts läuft der Blick über
den Rheinbogen wieder auf die Wittlaerer Seite. Viele Kronen dort sind mehr
als 1.450 m entfernt. [Nordgrün](../../src/nordgruen/render.ts) blendet bei
1.160 bis 1.450 m aus. Die Silhouetten der [Nordstadt](../../src/nordstadt/index.ts)
enden bei 1.480 m zum Kachelrand. Im [Gelände](../../src/fernrelief/mesh.ts)
werden bis 3.040 m Kachelmitten berücksichtigt. Vor Kaiserswerth liegt die
nächste bewachsene Uferkante in einzelnen Richtungen sogar knapp 4 km entfernt.

- 5.017 Gruppen im Bereich von Nordgrün erscheinen gestaffelt ab 1.170 m
  und sind spätestens bei 1.313 m ausgewachsen. Die übrigen Gruppen erreichen
  ab 420 m ihre volle Höhe. Ihr Abstand zur Fahrtkamera liegt darüber.
- Die normale Reichweite liegt bei 2.920 m. Für 5.460 Gruppen entlang
  langer Sichtachsen reicht die Darstellung bis 4.170 m. Die Kamera endet
  bei 4.250 m. Vor dem Geländerand verlängert der Shader den Fuß unterhalb
  der Krone bis knapp unter den Pegel. Position und Kronenhöhe bleiben fest.
  Die letzten 352 bis 510 m sind ein gleitender Auslauf.
- [Auenlicht](../../src/uferferne/material.ts) verwendet den prozeduralen
  [Kronenatlas](../../src/fernhain/atlas.ts) aus Berlin. Die schmalen Formen
  bilden hier Pappeln und Baumreihen ab. Der Reliefkanal steuert die
  Helligkeit und den warmen Gegenlichtsaum. Für den Szenennebel gehen
  Blicktiefe und horizontale Entfernung im Verhältnis 46 zu 54 ein.
  Die optische Tiefe sinkt ab 820 m gleitend um bis zu 10,5 Prozent,
  damit die mittlere Reihe vor dem hinteren Saum lesbar bleibt.
- Eine Gruppe dreht sich um ihren festen Fußpunkt. Die Staffelung zwischen
  Gruppen bleibt beim Fahren erhalten. Die Einzelkronen innerhalb einer
  Gruppe haben keine eigene Parallaxe. Höhe, Dichte und Wuchsform sind
  Näherungen. Auf langen geraden Flussabschnitten bleibt Wasser zum Horizont
  sichtbar, wenn im Kamerabereich kein bewachsener Uferabschnitt liegt.

## Datenweg

[Die Erfassung](survey.py) liest die 52 vollständigen DOM1/DGM1-Kachelpaare
von Nordgrün. Sie übernimmt dessen Messung der 1-m-Höhenmaxima, prüft das
Luftbild und sperrt OSM-Gewässer, Wege, Gleise, OSM- und LoD2-Grundrisse.
Außerhalb der DOM-Kacheln zählen nur kartierte Waldflächen und Baumreihen
mit bestätigtem Grünanteil. Ihre Höhen sind aus dem 35. bis 78. Perzentil
der entsprechenden gemessenen Bestände abgeleitet. Von den 12.800
ausgewählten Gruppen liegen 11.671 auf Höhenmaxima und 1.129 auf diesen
zusätzlichen OSM- und Luftbildstandorten.

[Die Auswahl](build.py) übernimmt den [Kurs, die Kamera und Reservierungen](course.mjs)
sowie die [Sichtfenster von Nordgrün](../nordgruen/plan.py). Das Verfahren
sperrt den Rhein, die Hafenbecken und die Sicht auf Arena, Brücken und
St. Remigius mit der halben Breite jeder drehbaren Gruppe als zusätzlichem
Puffer. Pro belegter Zelle gewinnt eine hohe Krone nahe der Zellmitte.
Alle 40 Kursmeter prüfen 15 Zwischenpunkte auf einem 8-m-Wasserraster,
ob der Blick zum Standort über Wasser geht. Fünf Tiefenbereiche und
512 Winkelbereiche gewichten den Höhenwinkel und die Blickrichtung.
Für die große Reichweite müssen mindestens sieben Zwischenpunkte im Wasser
liegen und die Blickachse nach vorn weisen. Die Prüfung ist eine Stichprobe.
Die Verdeckung im einzelnen Bild entscheidet der Tiefentest.

[Die eingebettete Tabelle](../../src/uferferne/banks.csv) enthält pro Zeile
den X/Z-Ursprung eines 256-m-Quadrats und die Gruppen in lokalen Kursmetern.
Je zwei Hexziffern stehen für X- und Z-Versatz, Höhe und Breite. Das letzte
Halbbyte markiert schlanke Form (1), dichten Wuchs (2), Überschneidung mit
Nordgrün (4) und lange Sicht (8). Höhen sind auf 29 m begrenzt. Die Breite
von bis zu 53 m gilt für ganze Gruppen. Fußpunkte unter 50 cm über Pegel
oder mit ungültiger Höhe entfallen zur Laufzeit.

## Reproduktion unter Linux

Benötigt werden die npm-Pakete, die [Python-Pakete von Nordgrün](../nordgruen/requirements.txt),
der öffentliche Kurs und dieselben lokalen Quellcaches wie für
[Nordgrün](../nordgruen/README.md) und [Fernrelief](../fernrelief/README.md).
Dazu zählen `~/.cache/fernkurs/local.pbf`, die amtlichen Kacheln samt
Dateiindizes, LoD2, DOP sowie die Raster `~/.cache/fernrelief/photo` und
`~/.cache/fernrelief/bed`. Die Skripte lesen diese Eingaben nur lokal.
Zwischendaten liegen unter `~/.cache/strom-review/uferferne`.
Ohne `--check` schreibt der zweite Schritt die Tabelle neu.

```sh
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 OSMIUM_POOL_THREADS=1 RAYON_NUM_THREADS=2
export STROM_ASSETS="$HOME/.cache/strom-assets"
py="$HOME/.cache/rheinkurs/.venv/bin/python"
taskset -c 1,2 nice -n 16 "$py" -B tools/uferferne/survey.py
taskset -c 1,2 nice -n 16 "$py" -B tools/uferferne/build.py --check
taskset -c 1,2 nice -n 16 npm run typecheck
taskset -c 1,2 nice -n 16 npx vitest run --maxWorkers=1 --silent=false tools/uferferne
```

## Prüfung der Szene

Die [Tests](uferferne.test.ts) prüfen die gesamte drehbare Breite gegen
die geschlossene Fahrlinie, das Wasser und die ausgewählten Blickachsen.
Das ist zusätzlich zur Szenenprüfung nötig, da die eigentlichen Standorte
erst im Vertexshader auf das Einheitsrechteck angewendet werden.
Bei allen 9.226 Kurspunkten ergibt sich für Basisgelände und DGM1 dasselbe
Budget. Die Instanzliste wechselt nach 48 m Bewegung mit 20 m zusätzlicher
Kamerareserve. Der Shader blendet anhand der tatsächlichen Kameraposition.

| Messgröße                                                       |                Ergebnis |
| --------------------------------------------------------------- | ----------------------: |
| Mindestabstand der ganzen Gruppe zur Strecke                    |                 85,01 m |
| Kleinster Abstand zum modellierten Gewässer                     |                  2,07 m |
| Mindestabstand zu den getesteten Sichtlinien und Brückenachsen  |                 13,23 m |
| Größte horizontale Kameraauslenkung in der Stichprobe           |                  7,44 m |
| Zusätzliche Zeichenaufrufe je Bild                              |                       1 |
| Dreiecke im Median und in der Spitze                            |       10.226 und 14.688 |
| Geometrie und Atlas inklusive Mipmaps auf der GPU, ohne Treiber |          1.551.762 Byte |
| CSV roh und mit gzip                                            | 136.169 und 59.352 Byte |

Die CPU-Pixel des 512²-Atlas werden nach dem ersten Upload freigegeben.
Unter Linux liefen beide integrierten Freiraumtests mit Kamera und Rückblick.
Die Zahlen beschreiben Geometrie und Speicher. Eine M1-Bildrate wurde
nicht gemessen.

Für die Vergleichsfahrt auf Basis von `e1400b1` zuerst ohne Einbindung
rendern. In einer temporären Kopie nur die Stage ergänzen, den Lauf mit
`label=after` wiederholen und die Bilder mit [compare.py](compare.py)
vergleichen. Je Lauf nur eine Chrome-Instanz verwenden.

```sh
export COURSES=long SOFTWARE=1 CHROME=chrome WIDTH=1152 HEIGHT=656 DPR=1
report="$HOME/.cache/strom-review/uferferne"
label=before
STATIONS="24520 24525 24200 25100 25820 28200 30300 1872 4200 5250 7880 9420 11200 17800 21500 33410" \
  STROM_REPORT="$report/$label" taskset -c 1,2 nice -n 16 env -u DISPLAY node tools/rides/run.mjs
STATIONS="24520 24200 25820 28200 30300 9420 11200" LIGHT=dusk \
  STROM_REPORT="$report/$label-dusk" taskset -c 1,2 nice -n 16 env -u DISPLAY node tools/rides/run.mjs
# Nach beiden Durchgängen
"$py" tools/uferferne/compare.py "$report/before" "$report/after"
"$py" tools/uferferne/compare.py "$report/before-dusk" "$report/after-dusk"
STROM_FALLBACK=1 taskset -c 1,2 nice -n 16 npx vitest run --maxWorkers=1 \
  tools/clearance/live.test.ts -t 'Große Rheinschleife'
```

## Bildvergleich

Für 16 Tages- und sieben Dämmerungsansichten bei 1.152 × 656 Pixeln
zählen Bildpunkte mit mindestens zwölf Stufen Differenz in einem RGB-Kanal
zwischen 17 und 54 Prozent der Bildhöhe. Unterhalb dieses Bereichs lag
die Differenz überall unter der Messschwelle. Die Tabelle gibt je
Lichtstimmung die Zahl dieser Pixel und die Zahl der betroffenen
Bildspalten an. Sie misst den Umfang der Änderung, die Bewertung der
Silhouetten erfolgte zusätzlich im direkten Bildvergleich.

| Kursmeter | Tag · Pixel / Spalten | Dämmerung · Pixel / Spalten | Zusätzliche Dreiecke |
| --------: | --------------------: | --------------------------: | -------------------: |
|     9.420 |           3.736 / 672 |                 3.589 / 614 |               13.452 |
|    11.200 |           1.276 / 374 |                 1.305 / 387 |               12.820 |
|    24.200 |           2.875 / 470 |                 2.987 / 471 |                9.048 |
|    24.520 |           1.650 / 204 |                 1.634 / 204 |                9.474 |
|    25.820 |           2.538 / 564 |                 2.757 / 578 |               11.086 |
|    28.200 |           1.958 / 375 |                 2.151 / 413 |               12.870 |
|    30.300 |           3.723 / 693 |                 3.504 / 696 |               12.776 |

Am Schild schließen sich die hellen Streifen rechts vom Leinpfad.
Bei 24.200 m staffeln sich die hohen Bäume der Landzunge vor dem blasseren
Bestand dahinter. Bei 25.820 und 28.200 m blieb im ersten Versuch mit
2.920 m Reichweite eine deutliche Lücke. Die Erweiterung auf ausgewählten
Sichtachsen bringt den nächsten Flussbogen in beiden Lichtstimmungen ins Bild.
Die Arena bleibt bei 1.872 und 33.410 m sichtbar. An der Flughafenbrücke
bei 4.200, 5.250 und 30.300 m und der Uerdinger Brücke bei 17.800 m bleiben
die Pylone frei. In der Dämmerung tritt die kleine Dachkontur rechts vom
Schild weniger deutlich vor dem jetzt bewachsenen Hintergrund hervor.

Für den Fallback liefen fünf weitere Dämmerungsansichten bei 9.420, 24.200,
24.520, 25.820 und 28.200 m ohne die Datenpakete für Fernrelief, Nordgrün
und Nordstadt. Die Ufer blieben sichtbar. Der Fahrtbericht meldete dabei
die drei absichtlich fehlenden Dateien mit HTTP 404.

## Quellen und Weitergabe

- Land NRW, Geobasis NRW, [DOM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dom1_tiff/dom1_tiff/),
  [DGM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dgm1_tiff/dgm1_tiff/)
  von 2022 und 2025, [Digitale Orthophotos](https://www.wms.nrw.de/geobasis/wms_nw_dop?service=WMS&request=GetCapabilities)
  und [LoD2](https://www.opengeodata.nrw.de/produkte/geobasis/3dg/lod2_gml/),
  [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0).
- Geodaten © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright),
  [BBBike Düsseldorf](https://download.bbbike.org/osm/bbbike/Duesseldorf/),
  Replikationszeit 19.12.2026 um 00:00 UTC wie im [Kursmodul](../../src/long-course/README.md).
  Die abgeleitete Standorttabelle steht unter [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
  Bei Veröffentlichung die OSM-Attribution in der App sichtbar verlinken
  und die abgeleiteten Daten zugänglich machen.
