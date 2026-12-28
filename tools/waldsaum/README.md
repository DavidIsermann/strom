# Waldsaum erzeugen und prüfen

Die [Stage](../../src/waldsaum/README.md) benötigt nur den eingecheckten TypeScript-Datensatz. Für die Neuberechnung den Berlin-Cache aus dem [gemeinsamen Import](../berlin/prepare.py) mit `berlin-west.osm.pbf` und dem lokalen Export `course.json` der Havelrunde verwenden. Die Python-Abhängigkeiten sind in [generate.py](generate.py) festgehalten. Ein reproduzierbarer Aufruf nach dem Einrichten der Python-Umgebung ist

```sh
B="$HOME/.cache/strom-review/berlin-data"
OPENBLAS_NUM_THREADS=1 nice -n18 "$B/env/bin/python" tools/waldsaum/generate.py "$B"
git diff -- src/waldsaum/sites.ts
```

Der Generator liest den OSM-Auszug sequentiell und behält nur die ausgewählten IDs. Für neue Datenstände die IDs, Wegeverknüpfungen und Seiten prüfen. Er ersetzt ausschließlich [sites.ts](../../src/waldsaum/sites.ts). Die Reihenfolge in `ARMS` gibt die Fortsetzung geteilter OSM-Wege an. Bei mehrfach kreuzenden Wegen bestimmt der ungefähre Kursmeter die Kreuzung, das Vorzeichen der Breite den Ast. `NODES` enthält kartierte Einzelobjekte und ggf. ihre versetzten Aufstellorte. `DRESSING` stellt einzelne Details anhand der genannten Wege dar. Die Geodaten stehen unter ODbL 1.0, siehe [Quellen](../../src/waldsaum/README.md#quellen).

## Tests

```sh
npm run typecheck
npx vitest run src/waldsaum --maxWorkers=1
STROM_ASSETS="$HOME/.cache/strom-assets" npx vitest run tools/waldsaum --maxWorkers=1 --disable-console-intercept
node tools/waldsaum/verify.mjs
FOREST_DIR=src/grunewald HDR=1 node tools/waldsaum/review.mjs 1840_42 2688_34 8279_31 9924_-43 13035_32 15227_45
BASE=1 FOREST_DIR=src/grunewald node tools/waldsaum/review.mjs 15228_55 8281_30 1840_42_0_sunset
```

Vitest arbeitet ohne Berlin-Cache. [verify.mjs](verify.mjs) und die [Bildprobe](review.mjs) verwenden den realen Kurs als `new Path(data.route)` und das Geländemodul. `TERRAIN_DIR` und `FOREST_DIR` akzeptieren auch absolute Pfade auf die jeweiligen Quellverzeichnisse in parallelen Worktrees. `COURSE` überschreibt den Standardpfad zu `course.json`. Die Geländeprüfung liest zusätzlich `~/.cache/strom-assets/havel-terrain/grunewald-v1.bin`, wahlweise über `TERRAIN_ASSET`.

Die Geometrieprüfung schneidet sämtliche Details mit dem dreidimensionalen Korridor von ±3,60 m quer zur Fahrspur und −1 bis +4,5 m über Fahrbahnhöhe. Sie prüft beide Geländevarianten, Dreiecksorientierung, Asphaltüberstände, Weganfänge, die Diagonalen im Weginneren und Wasserkontakt. Die Zahlen beziehen sich ausschließlich auf Waldsaum bei 6.147 Kurspunkten. Die 16:9-Kamera mit 65° vertikalem Öffnungswinkel sieht im Mittel 0,96 und höchstens 6 zusätzliche Meshes mit maximal 8.388 Dreiecken. Dazu kommen vor dem Sichttest der Schattenkamera bis zu 2 Meshes mit 3.622 Dreiecken. Die Geometriepuffer belegen rund 3,31 MiB. Eine Bildrate für die gesamte Szene oder den Mac wurde hier nicht gemessen.

Chrome rendert über Playwright mit lokal beantworteten Anfragen. Ein Argument bezeichnet jeweils `Meter_Schwenk_Neigung_Licht_Sichtfeld`. Winkel werden in Grad angegeben, rechts und oben jeweils positiv. `BASE=1` erzwingt das Basismodell, `HDR=1` aktiviert die lokalen Himmelspanoramen. Ohne `FOREST_DIR` entfällt der Wald. Die neutrale Fahrbahn dient der Kontrolle von Höhe und Breite. Wasser, Gebäude, Gräser und die übrige Anwendung sind ausgeblendet. PNGs landen ausschließlich unter `~/.cache/strom-review/waldsaum/{dgm,base}`. Die Probe kontrolliert auch Shaderfehler und die Freigabe der zwei Texturen.

## Einmündung Straße am Schildhorn

[schildhorn.py](schildhorn.py) lädt Borde, Poller und Schilder der Berliner Straßenbefahrung und schreibt [schildhornSurvey.ts](../../src/waldsaum/schildhornSurvey.ts). Die Gehwege sind mit Koordinaten aus dem Luftbild eingetragen. Es wird kein Bild gespeichert.

```sh
"$B/env/bin/python" tools/waldsaum/schildhorn.py "$B"
```

[schildhorn.test.ts](schildhorn.test.ts) prüft beide Geländevarianten ohne Browser oder GPU: ±3,60 m Korridor, freie Fahrbahn, Belag über dem Gelände (mindestens 3,6 cm, am abgesenkten Gehwegrand 1,2 cm), Abstand zu Stämmen, Leuchten und den vorhandenen Fußgängern. Der Sichtvergleich zeichnet Gelände, Stämme, Sträucher, junge Kronen und den Radler in einen Tiefenpuffer mit 480 × 270 Punkten. Die Kameras stammen aus `rideCamera`. Sichtbare Fläche in Pixeln, hochgerechnet auf 1920 × 1080:

| Meter und Ansicht | vorher |  jetzt | davon Fahrbahn | Gehweg |  Bord | Poller | Schilder, Markierung |
| ----------------- | -----: | -----: | -------------: | -----: | ----: | -----: | -------------------: |
| 13.505 Verfolger  |  3.600 | 58.368 |          6.400 | 29.808 | 3.616 | 16.704 |                1.840 |
| 13.525 Verfolger  |  6.528 | 50.656 |          7.280 | 33.424 | 4.720 |    400 |                4.832 |
| 13.540 Verfolger  | 11.632 | 77.536 |         17.568 | 36.608 | 5.840 |    624 |               16.896 |
| 13.550 Verfolger  | 20.496 | 70.880 |         50.112 | 13.024 | 5.680 |    752 |                1.312 |
| 13.558 Verfolger  | 33.184 | 74.928 |         51.056 | 17.120 | 2.752 |  1.312 |                2.688 |

Farn, Gras, Laubkronen großer Bäume, Licht und Kontrast sind darin nicht enthalten. Die Zahlen belegen Sichtbarkeit, keine Bildwirkung.
