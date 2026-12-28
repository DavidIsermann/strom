# Ufer an der Hafeneinfahrt

`createHafenmund(course, ground): Stage` legt für die Rheinrunde und die Löricker Runde eine Uferkante auf zwei
nackte Ufer an der Düsseldorfer Hafeneinfahrt: Kies und flache Steine rund um die Mole der
Lausward (rechts bei km 1,433) samt Sandstrand und Buhne westlich davon und eine Steinböschung am Kopf der Speditionstraße (links unter
dem Hochhaus). Auf anderen Kursen und ohne das vermessene Gelände bleibt die Gruppe leer.

```ts
import { createHafenmund } from '../hafenmund'

stages.push(createHafenmund(course, ground.ground)) // nach createHafenferne
```

## Befund

[build.py](../../tools/terrain/build.py) hob die Lausward früher als Kaimauer auf mindestens
3,85 m. Seit dem Geländepaket vom 27.12.2026 folgt sie dem DGM1: Strand und Molenspitze liegen auf
1,15 bis 1,25 m, die Hafenseite steigt hinter den Steinen steil an. Zwei Dinge bleiben:

1. An der Wasserlinie fällt das Höhenfeld auf 1 bis 2 m Breite von 0,1 auf −2 m. Das
   [Geländenetz](../terrain/mesh.ts) löst in der Entfernung nur 4 bis 16 m auf. Seine Wasserlinie
   liegt deshalb im Mittel bis zu 4 m zu weit an Land und wandert beim Fahren um 1 bis 12 m.
2. Das DGM1 hat an der Kante schon 1,1 bis 1,3 m, das Gelände der App noch 0,1 m.

Das Luftbild entscheidet, wo Steine liegen:

| Abschnitt | Luftbild | Bau |
| --- | --- | --- |
| Strand, x = −1420 bis −1230 | Sand bis ans Wasser | schmaler Saum in Sandfarbe, unten feucht |
| Rheinufer, x = −1200 bis −1125 | lose Schüttsteine am Wasser, dahinter Sand | schmaler Kiessaum, Oberkante meist unter 1,2 m |
| Buhne, x = −1110 bis −1062 | Sand auf beiden Seiten, Steinrücken bis z = 1199 | Saum in Sandfarbe, eigene Form der Buhne |
| Rheinufer, x = −1050 bis −905 | Wasser über flachem Grund, Steine erst 5 bis 15 m landeinwärts | Kiessaum wie bisher |
| Molenspitze, x > −905 | heller Steindamm auf Höhe des Wasserspiegels | flache Steine über die ganze Breite |
| Hafenseite bis x = −1200 | helle Steine, 1 bis 5 m vor und 2,5 bis 6 m hinter der Kante, dann Bewuchs | flache Steine bis 1,2 m, dann Bewuchs |
| Speditionstraße | Steine, Berme, Mauer bis 9 m | Steinböschung wie bisher |

Zwischen den Abschnitten geht die Farbe auf 12 bis 30 m über (`SAND` in `survey.py`).
Westlich von x = −1210 beginnt auf der Hafenseite die echte Kaimauer. Dort endet das Netz.

## Buhne

Im DGM1 und DOM1 von 2022 ist die Buhne nicht zu sehen: Der Rhein stand 1,2 m über der Wasserebene der
Szene und überspülte sie. Das Luftbild vom 07.04.2025 zeigt Niedrigwasser. Aus demselben Bildflug
stammt das bildbasierte Oberflächenmodell bDOM50. [groyne.py](../../tools/hafenmund/groyne.py)
liest daraus Form und Höhe:

| Messung | Wert |
| --- | --- |
| Achse | von (−1086,5, 1247) nach (−1081, 1197), Kopf in Richtung Norden |
| Kamm über der Wasserebene | −0,05 bis 0,21 m, am Kopf ab z = 1206 abfallend |
| Breite im Luftbild | 6 bis 13 m bei einem Wasserstand von −1,6 m |
| Bake am Kopf | (−1080,8, 1209,2), Betonplatte 1,2 m, Spitze 6,7 m (DOM1) |
| Kontrolle bDOM50 gegen DGM1 auf ebenem Boden | Median +0,02 m, 18.041 Zellen |

Die Buhne ist in der Szene also fast überspült: ein flacher Steinrücken von 35 m Länge, der nur
wenige Dezimeter aus dem Wasser ragt. So ist sie auch gebaut, ohne Überhöhung. Einzelne Blöcke
stehen bis zu 0,14 m über dem gemittelten Kamm.

`groyne.csv` enthält einen Wert je Meter. `density` in [groyne.ts](./groyne.ts) legt fest, wie viele
davon das Netz nutzt: `along: 3, across: 2` ergibt 272 Dreiecke, dazu 20 für die Bake. Mit `1, 1` wären
es 1.600. Die Strecke kommt der Buhne nie näher als 266 m. Eine nahe Detailstufe wäre deshalb
nie zu sehen, eine Umschaltung entfällt.

## Aufbau

`shape` prüft jedes Ufer einzeln am Gelände und wählt die Form:

- `shelf`: flaches Ufer mit sechs Reihen: Fuß bei −1,1 m, Wasserlinie bei 0 m, nasser Saum,
  Steine oder Kies, Naht unter dem Boden. Die Kieskante schwingt um bis zu 0,45 m, ihr Muster ist
  2,4-mal feiner als das der Steine. Die Steine füllen die Kante bis auf die Höhe des DGM1 auf.
- `wall`: Steinböschung mit zehn Reihen an einer hohen Kante. Sie gilt für die Speditionstraße und
  mit einem alten Geländepaket auch für die Lausward.
- `null`: Das Gelände passt nicht, dieses Ufer entfällt. Das andere bleibt.

330 Querschnitte folgen der Geländekante, alle 3 m, am fernen Strand alle 6 m, westlich von
x = −1228 alle 12 m. Die 309 Stationen des niedrigen Kais sind unverändert. Der Weststrand schließt ohne Lücke an
und entfällt samt Buhne, wenn das Gelände für die Lausward nur `wall` zulässt.

- Ein Netz, ein Zeichenaufruf, 4.460 Dreiecke (vorher 3.958), statisch, keine Schatten, keine
  Downloads. Mit altem Gelände sind es 5.526. Das Steinmuster (256²) entsteht im Speicher.
- Das Material ist ein `MeshLambertMaterial` ohne eigenen Shadercode.
- `polygonOffset` zieht die Fläche um 1 m bei 100 m, 4 m bei 200 m und 9 m bei 300 m zur
  Kamera. So weit ragen die groben Geländedreiecke heraus. Der Wert gilt für die nahe Ebene
  der Szene von 0,12 m. Bei einer Änderung `polygonOffsetUnits` im gleichen Verhältnis anpassen.

## Prüfen

```sh
export STROM_ASSETS="$HOME/.cache/strom-assets" OPENBLAS_NUM_THREADS=1
nice -n 18 npx vitest run --maxWorkers=1 --silent=false src/hafenmund tools/hafenmund
nice -n 18 ~/.cache/rheinkurs/.venv/bin/python -B tools/hafenmund/survey.py --check
nice -n 18 uv run tools/hafenmund/groyne.py --check # lädt einmalig 11 MB nach ~/.cache
```

Der vitest-Lauf besteht mit altem und neuem Geländepaket, `survey.py --check` nur mit dem neuen.

[sight.test.ts](../../tools/hafenmund/sight.test.ts) rechnet das echte LOD-Netz samt Übergang mit
einem Tiefenpuffer auf der CPU nach (800 × 450). Sichtbare Bildpunkte der nackten Kante in der
Verfolgerkamera auf dem neuen Gelände, ohne → mit Netz. An der Lausward zählt das Gelände unter 0,6 m,
an der Speditionstraße unter 3,7 m:

| Kilometer | 1,255 | 1,330 | 1,405 | 1,433 | 1,475 | 1,510 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Lausward | 148 → 0 | 323 → 4 | 861 → 4 | 857 → 2 | 309 → 0 | 0 → 0 |
| Speditionstraße | 4 → 1 | 80 → 2 | 202 → 6 | 230 → 0 | 351 → 0 | 517 → 0 |

`wide` und `cockpit` liegen ebenfalls bei höchstens sechs Bildpunkten. Der nächste Streifen von 0,6 bis 1,2 m enthält den Übergang zur Böschung. Dort bleiben bis zu 159 Geländepixel sichtbar. Ein eigener Test begrenzt sie auf ein Drittel des unbedeckten Streifens und höchstens 175 Pixel bei 800 × 450. Der Test zählt weder Bäume noch
Gebäude und lässt an beiden Enden den Auslauf über vier Stationen aus (12 m, am Weststrand 47 m). Abstand zu Booten und Stegen der Marina mindestens
149 m, zur Fahrrinne 84 m, zur Strecke 88 m. Keine Sichtlinie von km 1,16 bis 1,74 zu einer Bootsmitte
trifft das Netz.

### Sicht auf die Buhne

[groyne.test.ts](../../tools/hafenmund/groyne.test.ts) misst mit dem Gelände beider Stadtrunden bei 1920 × 1080 und vier
Abtastungen je Bildpunkt. [scene.test.ts](../../tools/hafenmund/scene.test.ts) zeichnet die vollständige Szene davor, Laub
zählt als undurchsichtig. Beide Runden liefern dieselben Maße:

| Kilometer | Kamera | Steinrücken, Breite × Höhe | Bake | frei von Bäumen (Rheinrunde / Löricker Runde) |
| --- | --- | ---: | ---: | ---: |
| 0,900 | Verfolger | 63 × 1,1 px | 7 px | 100 % / 100 % |
| 1,127 | Verfolger | | | 0 % / 7 % |
| 1,255 | Verfolger | 84 × 1,7 px | 15 px | 100 % / 100 % |
| 1,330 | Cockpit | 87 × 1,4 px | 14 px | 60 % / 53 % (Verfolger) |
| 1,405 | Verfolger | 146 × 2,1 px | 25 px | 100 % / 100 % |
| 1,430 | Verfolger | 167 × 2,2 px | 28 px | 100 % / 100 % |

Die Linie ist überall geschlossen. Mit nur einer Abtastung je Bildpunkt und kleinem Bild zerfällt sie
jenseits von 400 m zeitweise. Für die Grafikabnahme eignen sich **km 1,405 und 1,430**, für die Ferne
km 1,255 und für den Weststrand km 1,375 bis 1,425. Danach dreht die Strecke ab.

Die Sonne steht hinter der Buhne, seitlich versetzt. Mittlerer Lichteinfall auf ihre Oberseite und Winkel
zwischen Blick und Sonne bei km 1,405:

| Licht | Sonnenhöhe | Einfall | Winkel |
| --- | ---: | ---: | ---: |
| Tag | 31° | 0,45 | 42° |
| Dämmerung | 15° | 0,25 | 60° |
| Sonnenuntergang | 7° | 0,14 | 66° |

Material und Übergang zum Sand am besten bei Tag prüfen, Silhouette und Bake bei Sonnenuntergang.

`survey.py` ohne Schalter schreibt `banks.csv` neu, `--profiles` gibt die Querschnitte aus. Die
Datei enthält je Station in Dezimetern: X, Z, Abstand der Wasserlinie, Steinbreite landeinwärts
(0 = Kies oder Sand), DGM1-Höhe am Rand, Platz landeinwärts, Sandanteil in Zehnteln. Nach jedem Neubau von `rhine.bin` neu erzeugen.

## Grenzen

- Das DGM1 zeigt auf Wasser den Wasserspiegel der Befliegung (1,1 bis 1,2 m). Die Höhe der
  Molenspitze ist deshalb eine Annahme. Der Fuß der Steine unter diesem Spiegel ist geschätzt: 1 m
  weiter draußen als der helle Saum im Luftbild.
- Zwischen x = −1050 und −905 zeigt das Luftbild Wasser, wo das Gelände 1,15 m hoch ist. Der
  Kiessaum folgt dort dem Gelände.
- Sand und Steine sind nach dem Luftbild von Hand abgegrenzt (`MOLE` und `SAND` in `survey.py`).
- Der echte Strand liegt tiefer als das Gelände der App, das dort den Wasserspiegel von 2022 trägt. Die Nulllinie
  von 2025 verläuft westlich von x = −1228 1 bis 10 m, neben der Buhne 8 bis 11 m weiter landeinwärts.
  Das lässt sich nur im Gelände beheben. Die Wurzel der Buhne steigt deshalb als schmales
  Steinband über den Strand des Modells, statt bündig im Sand zu liegen.
- Wie weit die Buhne aus dem Wasser ragt, hängt am Wasserstand der Szene (27,7 m ü. NHN). Das bDOM50 glättet
  Kanten auf etwa einen Meter. Der `polygonOffset` zeigt auf 340 m auch Steine bis 0,3 m unter Wasser.
- Farbe der Bake: Das Luftbild zeigt nur einen rötlichen Schimmer am Fuß. Rot, Durchmesser (0,34 auf 0,18 m)
  und das fehlende Toppzeichen sind Annahmen. Ihre Spitze stammt aus einer einzelnen DOM1-Zelle.
- Drei weitere Buhnen liegen im Luftbild weiter westlich, mit den Köpfen nahe (−1256, 1088), (−1365, 998) und
  (−1463, 893). Sie fehlen im Modell. Die nächste ist knapp 500 m von der Strecke entfernt.
- Westlich von x = −1420 und an der Kaimauer Am Handelshafen außerhalb der Wände von
  `am-strom` gibt es keinen Saum.
- Die Farben des Saums sind an das Geländematerial angenähert. Das eingebackene Licht des Geländes
  gilt für das Netz nicht.
- Im [Rhein](../flusslicht/README.md#hafeneinfahrt) spiegelt sich das Netz samt Buhne und Bake nur bis 900 m Abstand zu
  seiner Hüllkugel und ohne Steinmuster. Weiter weg zeigt der Spiegel dort nur die vereinfachte Uferlinie und den Deich.
- Die flache Form wurde unter Linux im Produktionsrenderer bei Tag und Dämmerung an 17 Punkten
  zwischen 1.060 und 1.630 m geprüft. Weststrand und Buhne sind bisher nur auf der CPU geprüft.

## Frühere Prüfung unter Linux

Gilt für das hohe Deckwerk auf dem alten Gelände. Bei 1.255, 1.330 und 1.433 m verschwanden in
1.600 × 900 Pixeln die dreieckigen Flächen am vorderen Ufer. Weiter westlich blieben einzelne Zacken.
Bei 1.433 m stieg die Zahl der Zeichenaufrufe von 130 auf 131.

## Quellen

Geobasis NRW, [Datenlizenz Deutschland – Zero – Version 2.0](https://www.govdata.de/dl-de/zero-2-0):
DGM1 und DOM1 von 2022, Kacheln 342–343/5675–5676, sowie DOP aus dem WMS `nw_dop_rgb` mit 1 m je
Pixel. Für Buhne und Strand das bDOM50 vom 07.04.2025, Kachel 343/5676, und Ausschnitte des DOP mit
10 cm. Zur Ansicht dienten zwei weitere Ausschnitte mit 8 und 12,5 cm. Die Geländekante stammt aus `rhine.bin`,
[Quellen und Verfahren](../../tools/terrain/README.md), mit Hafenumrissen
© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. `banks.csv` steht deshalb
ebenfalls unter der [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Keine Bilddaten im
Repository.
