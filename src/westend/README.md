# Westend · Garagenhof der Offizierssiedlung

Allgemeine Platzierung der Vorgärten, Datenformat und Prüfkette stehen in
[tools/westend](../../tools/westend/README.md). Diese Notiz beschreibt den einen
Ort, der nach der echten Situation ausgearbeitet ist, in [court.ts](court.ts).
Er liegt rechts der Heerstraße zwischen Station 17472 und 17494.

## Befund

- **Einfahrt am falschen Platz.** Eine frei gewählte Zufahrt bei 17471 endete nach
  6,85 m im Rasen vor einer Hausfront. Die Garagen stehen rund 9 m weiter und
  12 m tiefer. Zu ihnen führte kein Weg.
- **Eingang ohne Zugang.** Der Haustyp wird am Giebel erschlossen. In der App war
  dort nur eine glatte Wand mit aufgemaltem Fenster, obwohl dieser Giebel dem
  Fahrer zugewandt ist und schräg von vorn frei im Bild steht.
- **Flache Fronten.** Läden und Fensterbänke waren reine Textur, die Garagen
  Ziegelkästen ohne Tor. Hohe Sträucher verdeckten den Hof zusätzlich.

Der nächste Hof bei 17430 entspricht demselben Muster. Dort parkt in der App ein
Auto vor der Überfahrt, deshalb fiel die Wahl auf 17480.

## Belegt und geschätzt

| Teil                                                 | Grundlage                                                        |
| ---------------------------------------------------- | ---------------------------------------------------------------- |
| Überfahrt 17472,8–17477,0                            | Straßenbefahrung Berlin, Gehwegüberfahrten                       |
| Hausgrundrisse, Garagenpaar, Höhen der Traufen       | LoD2, dieselben Daten wie Havelstadt                             |
| Verschwenkter grauer Belag bis vor die Garagen       | TrueOrthophoto Sommer 2025                                       |
| Weg rechts neben dem Hof, heller Mauerstreifen       | TrueOrthophoto Sommer 2025                                       |
| Rötliche Ziegelsockel und Eingangswände, grüne Türen | Text des Landesdenkmalamts                                       |
| Eingang am Giebel, dünnes Flachdach auf Stützen      | Foto des Landesdenkmalamts, nur zur Orientierung betrachtet      |
| Tür- und Vordachmaße, Lage der Tür im Giebel         | Geschätzt, am Fensterraster der App ausgerichtet                 |
| Tore, Pfeiler, Pforte, Mauerhöhe, Pflasterformat     | Geschätzt                                                        |
| Zweite Überfahrt 17481,9–17486,1                     | Belegt, ausgelassen. In der App steht dort ein parkendes Auto    |
| Klappläden                                           | Bestand der App, hier nur plastisch. Am echten Haus nicht belegt |

Die Quellen widersprechen sich bei Dach und Holz. Der Text nennt dunkle Ziegel und
grüne Fenster, die Denkmaldatenbank rote Pfannen und dunkle Fenster. Dach und
Fenster bleiben unverändert.

## Aufbau

- `openCourt` ersetzt beim Laden nur die Beete und Öffnungen der Reihe 17470.
  [plots.json](plots.json) bleibt bytegleich, `plan.py --check` also gültig.
- Der Hof folgt dem übergebenen Gelände und beginnt an der tatsächlichen
  Granitkante des Gehwegs. Straße, Gehweg, Bordstein, Autos, Leuchten und Bäume
  kommen weiter aus ihren eigenen Modulen.
- Alle Teile liegen in den zwei vorhandenen Geometrien. Kein neues Material, keine
  neue Textur, kein zusätzlicher Zeichenaufruf. Große Formen bis 141 m, Beschläge
  und Läden bis 54 m. `dispose` ist unverändert.
- Abends leuchten der Einsatz der Haustür und die Lampe unter dem Vordach über
  den vorhandenen Laternenton. Es gibt keine neue Lichtquelle.
- Auf dem Ersatzgelände haben die vereinfachten Häuser andere Fensterachsen.
  `measured` lässt dort die plastischen Läden weg. Ein niedriger Ziegelkörper
  innerhalb der LoD2-Garagen ersetzt die dort fehlenden Garagen.

## Kosten und Messung

| Prüfung                                         |          DGM1 |  Ersatzgelände |
| ----------------------------------------------- | ------------: | -------------: |
| Dreiecke insgesamt, neu gegenüber vorher        |        +1.936 |         +1.078 |
| Zeichenaufrufe Hauptpass / Schatten             |         2 / 1 |          2 / 1 |
| Dreiecke bei 17440, neu / vorher                | 9.400 / 7.464 | 10.340 / 9.262 |
| Schattenpass bei 17440, neu / vorher            | 6.658 / 5.786 |  7.558 / 6.812 |
| Maximum über die ganze Runde, unverändert       |        10.656 |         12.370 |
| Größte Steigung im Hof / auf dem Weg            | 15,6 / 10,7 % |    2,3 / 0,0 % |
| Kleinster Abstand des Hofs zum Gelände darunter |        5,1 cm |         5,5 cm |

Der zusätzliche Speicher beträgt etwa 128 kB.

Sichtbarkeit aus der echten Verfolgerkamera, CPU-Rasterung der vollständigen
Szene mit 480 × 270 Punkten, Laub und Gitter anteilig durchlässig. Gezählt sind
Punkte auf Westend-Geometrie.

| Station | Eingang vorher / neu | Garagentore vorher / neu | Läden und Sockel am Giebel vorher / neu |
| ------- | -------------------: | -----------------------: | --------------------------------------: |
| 17435   |              0 / 197 |                    0 / 0 |                                  0 / 98 |
| 17445   |              0 / 175 |                   0 / 89 |                                 0 / 267 |
| 17452   |              0 / 238 |                  0 / 208 |                                 0 / 326 |
| 17458   |              0 / 452 |                  0 / 306 |                                 0 / 494 |

In 1920 × 1080 misst der Eingang bei 17458 rund 124 × 88 Pixel. Das ist eine
Zählung der Sichtbarkeit und kein Ersatz für die Grafikabnahme. Browser, GPU und
Bildrate wurden für diesen Stand nicht geprüft.

[clearance.py](../../tools/westend/clearance.py) meldet seit diesem Stand Kontakte
zu LoD2 und den Ersatzgrundrissen und endet mit Fehlercode 1. Alle Kontakte wurden
einzeln nach Lage geprüft. Sie gehören zu Eingang, Sockel, Läden, Toren und den
Mauern dazwischen. Die übrigen Klassen bleiben ohne Treffer, der kleinste Abstand
zur Fahrlinie beträgt weiter 5,319 m, für den Hof selbst über 8,3 m.

## Ausblenden der Details

Beschläge und Blüten kamen beetweise 54 m vor dem Rad ins Bild. Alle 826 Einblendungen
der Runde wurden aus der Verfolgerkamera auf der CPU gerastert, 1920 × 1080, mit DGM1,
Häusern, Straße, geparkten Autos und Stämmen als Verdeckung, ohne Baumkronen:

| Ebene                 | Wechsel | Geänderte Pixel, Median / Maximum | Über 300 | Über 1.000 |
| --------------------- | ------: | --------------------------------: | -------: | ---------: |
| Grundformen bei 141 m |     399 |                          24 / 998 |        6 |          0 |
| Details bei 54 m      |     417 |                        93 / 4.955 |      103 |         19 |

Zehn weitere Wechsel lagen außerhalb des Bildes. Die reine Projektion ohne Verdeckung
überschätzt die Sprünge stark. Die Grundformen bleiben deshalb unverändert. Der größte
Sprung bei 17427,5 sind die plastischen Läden und Beschläge am Garagenhof. Die Rasterung
kennt die aufgemalten Läden dahinter nicht und überzeichnet ihn.

Die Details lösen sich jetzt zwischen 51 und 40 m Kameraabstand auf (`thinning` in
[material.ts](material.ts)): Büschel für Büschel, Blüte für Blüte, an gebauten Teilen in
Feldern von 24 cm, fest auf der Karte. Die Reihenfolge steht im bisher freien Blaukanal
des Atlas. Kein weiterer Texturzugriff, kein Vertexattribut, kein Zeichenaufruf. Nur die
Detailebene hat ein eigenes Material mit demselben Programm. Damit lange Beete nicht am
nahen Ende springen, zählt bei der Auswahl zusätzlich ihr Radius.

- Je 17 cm Fahrt, ein Bild bei 36 km/h, ändern sich durch das Ausblenden an den zwölf
  stärksten Stellen höchstens 82 Pixel (48 Ansichten).
- In 46 gleichmäßig verteilten Ansichten bleiben 99,7 % der sichtbaren Westend-Fläche und
  93,7 % der Detailfläche stehen, an den zwölf stärksten Stellen 98,5 und 86,8 %. Die
  schwächste einzelne Ansicht behält 76 %.
- Dreiecke im Maximum: DGM1 10.568 → 10.824, Ersatzgelände 12.588 → 13.186, gezählt in
  0,5-m-Schritten.

Die Tests prüfen jeden Wechsel in allen vier Fahrkameras und das stetige Ausdünnen in der
dritten Mip-Stufe. Am Schmetterlingsplatz schalten ganze Kacheln in drei Stufen, dort trägt
jeder Zweig seinen Abstand selbst. Hier genügt ein gemeinsamer Abstand. Browser, GPU und
Bildrate wurden nicht geprüft.

| Station       | Blick, Kamera `chase`, Tag                                          |
| ------------- | ------------------------------------------------------------------- |
| 16860 → 16900 | Beete beiderseits, Blüten und Bodentriebe wachsen in Büscheln zu    |
| 16565 → 16600 | Zweitgrößter alter Sprung (16570), dichte Sträucher                 |
| 17425 → 17455 | Läden und Beschläge am Garagenhof, vorher größter Sprung bei 17427,5 |

## Stationen für die Abnahme

| Station | Blick                                                                      |
| ------- | -------------------------------------------------------------------------- |
| 17435   | Vordach und Ziegelwand erscheinen hinter dem linken Haus                   |
| 17445   | Hofbelag, Eingang und plastische Läden im Zusammenhang                     |
| 17452   | Hauptansicht, auch bei Dämmerung mit Türlicht                              |
| 17458   | Garagentore, Mauer und Eingang am größten, kurz vor dem Bildrand           |
| 17470   | Seitenblick nach rechts, Anschluss an den Gehweg und alte Lage der Zufahrt |

## Quellen

- [Straßenbefahrung Berlin](https://gdi.berlin.de/services/wfs/strassenbefahrung?SERVICE=WFS&REQUEST=GetCapabilities)
  (Ebenen Gehwegüberfahrt und Gebäudeeingang) und
  [TrueOrthophotos Sommer 2025](https://gdi.berlin.de/services/wms/truedop_2025_sommer?request=GetCapabilities&service=WMS),
  Abruf 27.12.2026. Nur Maße abgelesen, keine Bilddaten übernommen.
- LoD2, DGM1 und OpenStreetMap wie in [tools/westend](../../tools/westend/README.md).
- [Offizierssiedlung Heerstraße](https://www.berlin.de/landesdenkmalamt/denkmale/highlight-denkmale-der-alliierten/grossbritannien/charlottenburg-wilmersdorf/offizierssiedlung-heerstrasse-647977.php),
  Text und Fotos des Landesdenkmalamts, sowie der Eintrag der
  [Denkmaldatenbank](https://denkmaldatenbank.berlin.de/daobj.php?obj_dok_nr=09040504).
  Alle Geometrien sind selbst erzeugt.
