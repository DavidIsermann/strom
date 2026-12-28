# Tankstelle am Abzweig Heerstraße/Jafféstraße

Bei km 19,31 bis 19,45 der Havelrunde standen rechts bisher zwei Ziegelkästen des allgemeinen LoD2-Modells auf einer leeren Wiese. In Wirklichkeit liegt dort eine Tankstelle mit Dach, Verkaufsraum, Waschhalle, Preismast und Wasserstoffanlage. Eine Haltestelle mit Wartehalle ist rechts nicht erfasst und fehlt deshalb. Ampeln und Straßenschilder gab es in der App schon.

[createGleisbogen](../index.ts) baut das Modul ein, die Bepflanzung geht in dessen vorhandene Meshes. Die Freihaltungen in [survey.ts](./survey.ts) halten Bäume und Gräser vom Hof fern.

## Belegt und geschätzt

| Belegt | Quelle |
| --- | --- |
| Dach 22,5 × 18,8 m mit drei Fugen und rötlicher Kante, Hofkanten, Grünstreifen, rote Saugerplätze, Betonspur, Bodenlinie, Behälter, Sichtschutzzaun | TrueOrthophoto Sommer 2025 |
| Höhen von Dach 5,4–5,6 m, Verkaufsraum 3,6–3,8 m, Waschhalle 4,3–4,4 m, Mast mindestens 6 m | DOM1 2025, Hofhöhe aus DGM1 |
| Grundrisse von Verkaufsraum und Waschhalle | LoD2 |
| Zwei Einfahrten bei km 19,342–19,351 und 19,438–19,448 | Straßenbefahrung Berlin |
| Nutzung der drei Bauten | OSM |

| Betongefasste Schachtdeckel, kleine Schächte, Stellplatz- und Leitlinien, Betonfläche unter dem Dach bis 0,65 m neben die Kante, Füllplatz mit Bord westlich des Dachs, Flachbau am Verkaufsraum, Stöße der Dachrandbleche im Abstand von etwa 2,2 m | TrueOrthophoto Sommer 2025 |
| Braune Wandtafeln über Ziegelsockel, einzelnes Fenster im geschlossenen Wandteil, Stützen zwischen Verkaufsraum und Dach, breite Sortentafeln, Schläuche, zweitürmige weiße Wasserstoffsäule, rote Hinweisschilder an den Dachstützen, weißer Kompaktwagen beim Tanken | Fotos vom 26.02.2017 |

Die Fotos zeigen den Stand von 2017, ob alles noch so aussieht, ist offen. Die Höhe des Flachbaus (2,9 m) folgt aus seiner Schattenlänge im Vergleich zum Dach. Dass die Wasserstoffsäule am ladenseitigen Ende der westlichen Insel steht, ist aus den Blickrichtungen der Fotos abgeleitet und nicht eingemessen.

Geschätzt sind Säulen, Zapfsäulen, Rahmen über den Inseln, Fensterteilung, Tore und Seitentür, die Masthöhe von 7 m, die Behälterhöhe von 2,7 m sowie Autos und Pflanzen. Die Preise sind erfunden.

Bewusste Abweichungen:

- Der Gehweg der App ist breiter als der echte und deckt den ersten Meter des Hofs ab. Der Grünstreifen ist deshalb schmaler, der Preismast steht 0,8 m weiter südlich.
- Zwei Werbetafeln, Speicherkäfig und Anhänger der Wasserstoffanlage und Bäume, die auf der Fahrspur stünden, fehlen.
- Es gibt keine Marken, Logos oder Produktnamen, nur ein neutrales Zapfsäulenzeichen.
- Ein Schachtdeckel bei x 706,7 läge unter dem breiteren Gehweg der App und fehlt, der kleine Schacht daneben liegt 0,6 m weiter südlich. Solarmodule auf dem Dach sind vom Sattel aus nicht zu sehen und fehlen ebenfalls.
- Von den drei roten Saugerplätzen sind die hinteren 1,5 m gekürzt, sie lägen sonst in der Böschung.
- Sortentafeln tragen einen Strich und die Wasserstoffsäule ein blaues Feld statt Schrift. Ölflecken und Reifenspuren sind Muster im Shader ohne konkretes Vorbild.
- Wand- und Dachflächen umschließen die Ziegelkästen, die im allgemeinen Stadtmodell weiter vorhanden sind.

## Quellen

- Geoportal Berlin, [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0): TrueOrthophoto Sommer 2025 (`truedop_2025_sommer`), DOM1 und DGM1 (Kachel 380_5818), LoD2, [Straßenbefahrung](https://gdi.berlin.de/services/wfs/strassenbefahrung).
- © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), ODbL: Wege [333314874](https://www.openstreetmap.org/way/333314874), [333314875](https://www.openstreetmap.org/way/333314875) und [333314876](https://www.openstreetmap.org/way/333314876), Knoten [3404338422](https://www.openstreetmap.org/node/3404338422).
- Wikimedia Commons, „TOTAL Wasserstoff-Tankstelle 700 bar Berlin Heerstrasse a“ bis „d“, 26.02.2017, CC BY-SA 4.0. Nur angesehen, nichts daraus übernommen.

## Kosten

Ein Mesh mit eigenem Material ohne Textur, also ein Zeichenaufruf und einer im Schattendurchlauf wie vor der Verfeinerung. Es belegt 442 kB (vorher 402 kB) und ist von km 19,12 bis 19,655 sichtbar. Der Index hat drei Bereiche:

| Bereich | Dreiecke | vorher |
| --- | ---: | ---: |
| nah, bis 45 m Abstand zur Hüllkugel | 6.694 | 6.434 |
| nah, aber mehr als 70 m vom Preismast entfernt: ohne Ziffern | 6.094 | 6.434 |
| fern, bis 210 m: ohne Kleinteile, weißer Wagen in einfacherer Stufe | 4.942 | 5.258 |

Platz schaffen der entfallene Asphalt unter der Betonfläche und die nie sichtbaren Rückseiten zum Verkaufsraum. Der weiße Wagen kommt aus [coachwork.ts](../../ferry/coachwork.ts) und nutzt nah dessen höchste Stufe mit 594 statt bisher 378 Dreiecken.

Der ganze Gleisbogen erreicht bei km 19,445 höchstens 19.364 Dreiecke im Basisgelände und 19.160 im DGM (vorher 19.704 und 19.500), die Grenze liegt bei 20.000.

Abends leuchten Dachunterseite, Schaufenster und Mast über den Shader, ohne weitere Lichtquelle. Glas und Lack nehmen je nach Blickwinkel Himmels- oder Bodenfarbe an. Das ändert nur die Grundfarbe, die Szenenbeleuchtung gilt weiter.

## Prüfung

```sh
STROM_ASSETS="$HOME/.cache/strom-assets" nice -n 18 npx vitest run tools/gleisbogen src/gleisbogen --maxWorkers=1
```

[Der Test](../../../tools/gleisbogen/tankstelle.test.ts) läuft auf Basisgelände und DGM1:

- Ein Korridor von 4,8 m beidseits der Fahrlinie bleibt frei. Aufgehende Teile beginnen bei 5,39 m, das Vordach der Seitentür in 3,4 m Höhe bei 5,20 m. Es ragt wie schon beim LoD2-Modell knapp über den Gehweg.
- Die vier Fahrkameras bleiben mindestens 5,04 m von allen Eckpunkten entfernt, Masten und Schilder 1,56 m.
- Der Asphalt liegt überall mindestens 1 cm über dem Gelände. Die steilste Stelle hat 26 % an einem 12 cm hohen Buckel des DGM1 neben der Waschhalle.
- Im Bild der Verfolgerkamera (Software-Raster ohne Vegetation, DGM1) sinkt der leere Boden bei km 19,35 von 9,3 auf 2,3 % und bei km 19,375 von 8,8 auf 3,4 %. Die Tankstelle füllt dort 13,1 bzw. 10,7 %, die Ziegelkästen sind nicht mehr zu sehen.

[detail.test.ts](./detail.test.ts) prüft zusätzlich die Bodenhaftung auf beiden Geländen: Alle Reifen berühren den Beton (höchstens 4 mm Luft, höchstens 25 mm eingesunken), der Beton liegt mindestens 8 cm über dem Gelände, Deckel und Linien liegen 8 bis 59 mm über dem Belag und hinter dem Grünstreifen.

Browser, GPU, Bildrate, Schattenkanten und Abendlicht sind nicht geprüft.

## Stellen für die Grafikabnahme

| Meter | Worauf achten |
| ---: | --- |
| 19330 | Preismast, Wasserstoffbehälter und Dach dahinter, Lesbarkeit der Ziffern |
| 19350 | Hauptansicht mit Zapfsäulen, Verkaufsraum, Einfahrt und Spitze des Grünstreifens |
| 19375 | Dachkante über dem Hof, Schatten auf dem Asphalt |
| 19400 | Waschhalle, Sichtschutzzaun und Sträucher am Gehweg |
| 19430 | zweite Einfahrt, Betonspur und Bewuchs vor der Bahn |

19350 und 19375 bitte auch abends ansehen.
