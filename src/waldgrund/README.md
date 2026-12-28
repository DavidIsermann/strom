# Waldgrund an Krone und Havelchaussee

```ts
import { createWaldgrund } from '../waldgrund'

stages.push(createWaldgrund(course, terrain.ground, exclusions))
```

Der synchrone Aufruf verwendet `circuits.havel` und den Bodensampler derselben Havelbühne.
Alle Koordinaten und Radien sind lokale Meter. Die Stage erwartet wie die Bäume pro
Bild `update(x, z, timeSeconds)` mit der Position des Fahrers. Beim Verlassen
`dispose()` aufrufen. Das Modul lädt keine Dateien und benötigt keinen Asset-Sync.

## Sperrkreise

- Die Kreise in `exclusions` gelten für die gesamte Breite einer Pflanze einschließlich
  Windreserve. Die Sperrkreise der AVUS, Brücken, Eichkamp und anderer Einbauten
  mitgeben. Bei Lampen 45 cm um jeden Mast freihalten. Die Laufwege aus
  `groundExclusions(course)` der Havelmenschen gehören ebenfalls in diese Liste.
- Die Karlsberg-Sichtachsen für hohe Bäume in der Waldplanung belassen.
  Sie reichen bis ans Bankett und entfernen sonst auch die niedrige Turmwiese.
  Die Wiese endet deutlich vor den Gebäuden und der Freitreppe.
- Waldsaum-Ausstattung, beide Treppen und die aufgeweiteten Einmündungen
  der Seitenwege berücksichtigt Waldgrund intern. Die Stammstandorte stammen
  aus [Grunewald](../grunewald/README.md). Zur Sicherheit sind auch Standorte
  reserviert, die die Waldplanung später aussortiert.
- Die linke Außenkante folgt dem [Fahrbahnprofil](../havelweg/profile.ts) samt
  Bankett und dem Übergang zwischen den Abschnitten. Rechts gilt zusätzlich ein
  Mindestabstand von 2,65 m zur Fahrlinie. Stadtabschnitte, Decks und die
  Stößensee-Unterführung samt Zufahrten bleiben frei.

## Darstellung und Kosten

Ein deterministischer Saatwert je acht Meter legt die Mittelpunkte der Gruppen
fest. Die Gruppen greifen über Abschnittsgrenzen hinweg. Helle Grasflächen,
trockene Halme, Nesseln, niedrige Blätter und einzelne Blüten wechseln mit
Farnen und kleinen Ansammlungen aus Herbstlaub und Reisig. Die Verteilung ist
gestaltet. Sie ist keine Kartierung der einzelnen Pflanzen. Fünf Höhenproben
je Standort liefern Neigung, Wasserabstand und eine Prüfung auf Geländekanten.

Die vier Instanzpuffer belegen zusammen 451.920 Byte. Der prozedurale
512²-Atlas belegt einschließlich Mipmaps etwa 1,33 MiB auf der GPU.
Die CPU gibt die Pixel nach dem Hochladen frei. Die Stage hält neben dem
räumlichen Index nur die Pflanzdaten naher Streckenabschnitte vor.
Ab 1,5 m Ortsänderung aktualisiert sie die aktiven Instanzen. Zwischen den
Aktualisierungen steuert der Vertexshader den Wind. Mit zunehmender Distanz
werden die Pflanzen kleiner und sinken in den Boden, bevor ihr Pufferplatz
frei wird. Die Reichweite variiert je Pflanze. Gräser, Farne und Laub
empfangen Baumschatten. Nur die kleinen Kontaktschatten verwenden Transparenz.

| Gruppe             | Reichweite bis | Instanzen bis | Dreiecke je Instanz |
| ------------------ | -------------: | ------------: | ------------------: |
| Gräser und Kräuter |           46 m |         6.350 |                   4 |
| Farnrosetten       |           32 m |           280 |                  42 |
| Laub und Reisig    |           15 m |           285 |                  24 |
| Bodenkontakt       |           12 m |         2.500 |                   2 |

Die vier Aufrufe umfassen selbst mit komplett gefüllten Puffern 49.000
Dreiecke. Es gibt keinen zusätzlichen Sonnen-Schattenpass.

## Prüfung

```sh
npx vitest run src/waldgrund --maxWorkers=1
WALDGRUND_ASSETS="$HOME/.cache/strom-assets" npx vitest run tools/waldgrund --maxWorkers=1 --silent=false
nice -n18 node tools/waldgrund/review.mjs 882 11184 2689_34 10730_48_-15 9795_-32_0_82
BASE=1 ECO=1 nice -n18 node tools/waldgrund/review.mjs 11184 15227_45
```

Die optionale [Geländeprüfung](../../tools/waldgrund/audit.test.ts) verwendet den
DGM1-Datensatz und das Ersatzgelände. Sie prüft die Wurzeln und die vollständigen
Pflanzenradien gegen Bankett, Kamera und Wegkanten. Die Budgetprobe fährt die Runde
in Zwei-Meter-Schritten ohne zusätzliche externe Sperrkreise ab.
Mit dem Berliner Profil aus `a68f4b1` erreichte die DGM1-Runde höchstens
34.844 aktive Dreiecke und die Ersatzrunde 34.948. Auf beiden Geländen
blieben den Pflanzen samt Windreserve mindestens 3,2 cm Abstand zum äußeren
Bankett oder Kamerakorridor und 17,8 cm zu den Kanten der Seitenwege.

Der [Bildtest](../../tools/waldgrund/review.mjs) bündelt eine isolierte Bühne
mit Vite und rendert in Headless Chrome. Die Bilder liegen außerhalb des
Repositories unter `~/.cache/strom-review/waldgrund`. `STROM_ASSETS` ändert
den Pfad zu den Havel- und Himmelsdaten. `LIGHT=sunset` oder `LIGHT=dusk`
wechselt das Licht. Eine Station ohne Zusatz nutzt die Fahrkamera.
Weitere Zahlen stehen für Seitenwinkel, Neigung und Weltzeit in Sekunden.
Optionale JSON-Dateien mit Listen von Sperrkreisen können vor den Stationen
stehen. Dateien mit der Endung `-ground.json` betreffen nur den Unterwuchs.
Die Probe misst keine Bildrate der vollständigen App auf einem M1.

Die Geodaten und ihre Quellen sind bei [Havelkurs](../havel-course/README.md),
[Waldsaum](../waldsaum/README.md) und [Grunewald](../grunewald/README.md)
dokumentiert. Kartengrundlage © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright).
