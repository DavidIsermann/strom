# Zaunkontrolle

Misst in einer aufgezeichneten Fahrt durch die Jafféstraße, ob Zaun, Bewuchs und Oberleitung blinken oder sich nur durch die Kamerafahrt verschieben. Läuft ohne Grafikchip und liest die Aufnahme nur. Braucht `numpy`, `scipy` und Pillow.

```sh
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 STROM_ASSETS=~/.cache/strom-assets
ZAUN_AUFNAHME=fahrt-zaun.json ZAUN_KAMERA=/tmp/kamera.json npx vitest run tools/zaunkontrolle --maxWorkers=1
nice -n19 python3 tools/zaunkontrolle/flimmern.py /tmp/kamera.json fahrt-zaun.mjpg --ausgabe /tmp/karte
nice -n19 python3 tools/zaunkontrolle/test_flimmern.py
```

Mit 30 Stichproben dauert ein Film unter Linux gut eine Minute. `--schritt 10 --start 5` prüft 90 Stichproben in rund vier Minuten. Ohne `ZAUN_AUFNAHME` und `ZAUN_KAMERA` wird der Kameratest übersprungen.

Die Aufnahme besteht aus MJPEG mit 1600 × 900 Pixeln und einer JSON-Datei mit `route`, `fps`, `viewport` und je Bild `eye`, `aim`, `fov`, `shift` und `metres`. Die frühere Fassung für die Startansicht mit angenäherter Kamera steht in `c8a2422`.

## Verfahren

1. [kamera.test.ts](kamera.test.ts) übernimmt die echte Kamera jedes Bilds. Es ergänzt den Ort des Fahrers und die Flächen von Zaun, Bewuchs, Gleisen und Oberleitung aus dem Spielcode.
2. [flimmern.py](flimmern.py) sucht je Pixel die Entfernung und schiebt damit beide Nachbarbilder auf das mittlere.
3. **Roh** ist der Unterschied zum Vorgänger, **Rest** der Unterschied nach Abzug der Bewegung, einschließlich neu verdeckter Stellen.
4. **Blinken** und **Farbe** zählen nur, was von beiden Nachbarn in dieselbe Richtung abweicht, ab 12 von 255 Stufen. **Heller** ist der Teil des Blinkens, der aufhellt.
5. **Raster** ist ein Punktmuster mit zwei Pixeln Abstand, das am Bildschirm klebt, während sich die Szene bewegt.
6. **Licht** zählt weiträumige Unterschiede nach Abzug der Bewegung. Die Helligkeit des ganzen Bilds wird zusätzlich über alle Bilder verfolgt.

Gemessen wird der Ausschnitt x 700 bis 1600, y 100 bis 700. `--ausgabe` schreibt die Messwerte als JSON und eine Karte. Sie zeigt oben die Häufung über die Fahrt und darunter die stärksten Stellen im Bild davor, im Bild selbst, danach und mit den Treffern.

## Ausgangsbild vom 27. Dezember 2026

Verfolgeransicht aus `5f1fd87` bei Tageslicht, 900 Bilder mit 60 Bildern pro Sekunde, km 19,818 bis 19,953, 90 Stichproben. Anteil der Pixel je Fläche in Prozent:

| Fläche | Roh | Rest | Blinken | Raster |
| --- | ---: | ---: | ---: | ---: |
| Gras am Zaunfuß | 35,8 | 7,8 | 0,61 | 0,06 |
| Gestrüpp am Zaun | 29,6 | 6,3 | 0,40 | 0,02 |
| Oberleitung | 16,7 | 4,7 | 0,37 | 0,03 |
| Gebüsch an den Gleisen | 22,9 | 5,3 | 0,25 | 0,01 |
| Bäume | 19,5 | 3,4 | 0,19 | 1,26 |
| Zaun bis Bild 859 | | | 0,04 | |
| Zaun ab Bild 860, mit Maschendraht | | | 0,21 | |
| Künstliche Szene, nur Bewegung | 28,6 | 3,4 | 0,01 | |

- **Bäume blenden als Punktraster über.** Das ist die auffälligste Stelle. Im Schnitt sind 1630 Pixel je Bild betroffen, am stärksten rechts oben in Bild 535 (8,92 s, 6209 Pixel) und Bild 315 (5,25 s, 6005 Pixel). Kleinere Raster stehen fast durchgehend am Horizont um x = 725 bis 1000, y = 350.
- **Maschendraht zerfällt in schwarze Punkte.** Er kommt erst am Ende ins Bild. Das Blinken am Zaun steigt von 0,10 % in Bild 855 auf 0,35 % in Bild 895 (14,92 s). Das stärkste Feld liegt in Bild 885 (14,75 s) um x = 1075, y = 475. Das offene Geländer und die geschlossene Wand davor sind ruhig.
- **Gras und Gestrüpp** blinken an einzelnen hart ausgeschnittenen Kanten, am stärksten in Bild 205 (3,42 s) um x = 1275, y = 575.
- **Oberleitung:** höchstens 15 Pixel je Feld, etwa in Bild 125 (2,08 s). Kein deutlicher Befund.
- **Helligkeit:** Das ganze Bild ändert sich von Bild zu Bild um höchstens 0,8 Stufen und pulsiert um höchstens 0,4. Tageslicht und Belichtung blinken nicht.

## Vermutete Ursachen

Aus dem Code gelesen, nicht durch eine Gegenprobe belegt:

- Beim Wechsel der Detailstufe blendet das [Waldmaterial](../../src/grunewald/material.ts) über `alphaToCoverage` und [leafBlend](../../src/trees/coverage.ts). Mit vier Abtastpunkten setzt die Grafikkarte Zwischenwerte als Punktraster um. Das Muster hängt von der Karte ab und kann auf dem M1 anders aussehen.
- Maschendraht, Gras und Gestrüpp in [finish.ts](../../src/gleisbogen/finish.ts) werden mit `alphaTest: 0.39` hart ausgeschnitten. In kleineren Texturstufen fällt der dünne Draht stellenweise unter die Schwelle.

## Vorher und nachher vergleichen

Beide Aufnahmen brauchen dieselbe Kamera, dieselbe Bildzahl und dasselbe Licht. Dann `--start` und `--schritt` gleich lassen. Teilt man die 90 Stichproben in drei Gruppen, weichen die Anteile bei Bäumen, Gras, Gestrüpp und Gebüsch um höchstens 5 % vom Mittel ab, beim Raster um 5 %, bei Zaun und Oberleitung um rund 10 %. Erst Unterschiede deutlich darüber deuten, also etwa ab 15 und ab 30 %.

Drei Läufe mit jeweils 900 identischen Kamerapositionen trennen die beiden Eingriffe. Die Kronenänderung in `d9fbafc` senkte das gemessene Raster auf den Bäumen von 1,262 auf 0,399 %. Mit dem neuen Zaun und Bewuchs in `7a34b6d` blieb es bei 0,400 %. Das Blinken am Zaunfuß ging erst mit der zweiten Änderung von 0,609 auf 0,356 % zurück. Das Blinken an einzelnen Laubkanten blieb in allen Läufen nahezu gleich (0,190 bis 0,192 %).

Der Maschendraht ist nur in den letzten vier Stichproben zu sehen. Der Rückgang von 0,209 auf 0,048 % ist ein Hinweis. Vier Bilder reichen für keine belastbare Schwelle. Besonders Bild 885 und die laufende Sequenz davor und danach in Originalgröße prüfen.

## Grenzen der Messung

- **Maschendraht wird unterschätzt.** Sein Muster wiederholt sich, deshalb passt oft eine falsche Entfernung. Hier zusätzlich die Karte ansehen.
- Auch echte Verdeckung bleibt teilweise als Blinken stehen: Lücken im Laub, die nur ein Bild lang offen sind, und dünne Kanten in der Ferne.
- Die Oberleitung ist dünner als zwei Pixel und liegt vor Gebüsch und Gleisen. Ihre Zeile enthält auch deren Kanten.
- Bleibende Sprünge, etwa beim Wechsel einer Detailstufe, zählen nicht als Blinken. Auch ein Rasterwert von null schließt sichtbare Störungen nicht aus. Einzelne Bilder erlauben keinen Vergleich der Bewegung.
- Flächen hinter einem Baum zählen zur vorderen Fläche nur, wenn die Farbe passt. Stämme und blasses Laub in der Ferne laufen unter „Himmel, Häuser, Gelände“ oder „Straße und Ferne“.
- Nur Tageslicht, nur dieser Abschnitt, nur die rechte Bildseite und nur die Grafikkarte der Aufnahme.
