# Stadtbahn auf der Oberkasseler Brücke

[Modell](tram.ts), [Zielanzeigen](tramSigns.ts) und [Betrieb](tramService.ts) ersetzen die schematische Bahn in [traffic.ts](traffic.ts). Brücke, Gleise, Fahrdraht, Material und Lichtkarte sind unverändert. Der Absatz zur Stadtbahn in der [README](README.md) beschreibt noch den alten Stand.

## Was man beim Fahren sieht

Gemessen am 27.12.2026 auf der Rheinrunde mit allen Stadtmodulen und lokalen Geodaten. Ein Tiefenpuffer auf der CPU (1920 × 1080, Verfolgerkamera) zählte die unverdeckten Bildpunkte. Baumkronen galten dabei als geschlossene Flächen. Es wurde kein Bild gerendert. Je Zeile zählt die günstigste von zehn Zugpositionen im Abstand von 60 m.

| Streckenmeter | Blick | alt, Südgleis | neu nach Osten | neu nach Westen |
| ---: | --- | ---: | ---: | ---: |
| 4100 | Oberkassel, durch die Bäume | 2.265 | 7.113 | 3.550 |
| 4125 | Oberkassel, kurz vor der Brücke | 8.965 | 14.607 | 997 |
| 8200 | Altstadtseite, rund 480 m | 552 | 1.082 | 1.148 |
| 8400 | Altstadtseite, rund 280 m | 1.247 | 2.493 | 2.889 |
| 8500 | Altstadtseite, rund 180 m | 2.303 | 4.471 | 5.967 |
| 8580 | Altstadtseite, rund 100 m | 3.392 | 6.130 | 12.023 |
| 8610 | Altstadtseite, rund 70 m | 156 | 200 | 11.969 |

Die Zahlen der neuen Bahn gelten für zwei Wagen, die alte hatte einen. Bei 8580 m stieg die Zahl der sichtbaren Farbkanten von 972 auf 4.153. Das ist ein Maß für erkennbare Gliederung, kein Ersatz für die Grafikabnahme.

- Der beste Ort ist die Altstadtseite von 8100 bis 8610 m, bei 30 km/h rund eine Minute. Von Oberkassel aus bleiben etwa 100 m Strecke. Direkt an und unter der Brücke verdeckt die Fahrbahnplatte alles.
- Von der Rheinkniebrücke aus (über 1,3 km) wäre ein Wagen rund 100 Bildpunkte groß. Dort bleibt die Bahn ausgeblendet.
- Der Blick geht von unten nach oben. Fahrwerk und Kupplung liegen meist hinter Schrammbord und Geländer, Fenster, Dach und Stromabnehmer sind frei. Die Zielschrift ist beim Fahren nicht lesbar.

## Betrieb

Bisher fuhr alle 103 s ein Wagen, immer auf dem Südgleis und damit von der Altstadtseite aus auf dem abgewandten. Der Abstand bleibt gleich. Die Züge wechseln jetzt zwischen den Richtungen, es ist nie mehr als einer auf der Brücke. Drei Linien im 10-Minuten-Takt ergeben in beiden Richtungen zusammen alle 100 s einen Zug.

- Reihenfolge: U77, U75, U76, jeweils erst nach Osten, dann nach Westen. U75 und U76 fahren mit zwei Wagen, U77 mit einem.
- Die Sichtweite steigt von 660 auf 950 m zur Brückenmitte. Zuvor verschwand die Bahn auf freier Sicht.
- Am Widerlager wächst jeder Wagen in gut zwei Sekunden aus der Brückenkante, statt mit 28 m Länge aufzuspringen. Er ist währenddessen in Längsrichtung gestaucht. Am Westende ist das von 4100 bis 4125 m teilweise zu sehen, am Ostende stehen Bäume davor.

## Belegt und geschätzt

| Angabe | Stand |
| --- | --- |
| 28,00 × 2,65 × 3,36 m, Fußboden 1,00 m, Drehzapfen 10,00 m, Achsstand 2,10 m | belegt, [Stadtbahnwagen B](https://de.wikipedia.org/wiki/Stadtbahnwagen_Typ_B) |
| B80D noch auf U70 und U75 bis U79, daneben 59 HF6; U74 seit Januar 2024 eingestellt; Takt | belegt, [Stadtbahn Düsseldorf](https://de.wikipedia.org/wiki/Stadtbahn_D%C3%BCsseldorf) |
| Linien auf der Brücke und Endpunkte | belegt, OSM-Relationen [U75](https://www.openstreetmap.org/relation/2424190), [U76](https://www.openstreetmap.org/relation/2425324), [U77](https://www.openstreetmap.org/relation/2325258) und Gegenrichtungen, © OpenStreetMap-Mitwirkende |
| Zwei gekuppelte B80D auf dieser Brücke, Scherenstromabnehmer | belegt durch ein [Foto mit U74](https://www.bahnbilder.de/1200/die-duewag-b80d-duesseldorfer-rheinbahn-1233520.jpg), also vor 2024 |
| Türen, Fenster, Farbflächen, Front, Dachaufbauten | nach [Wagen 4234](https://commons.wikimedia.org/wiki/File:Wagen_4234.JPG) und [4258](https://commons.wikimedia.org/wiki/File:Rheinbahm4258Belsenplatz.jpg) von Auge geschätzt |
| Raddurchmesser 74 cm, Dachleitungen, Innenraum, 45 km/h | geschätzt |
| Heutige Zuglängen je Linie, U77 mit einem Wagen | Annahme, keine Quelle gefunden |

Fotos dienten nur zur Orientierung. Betreiberzeichen, Wappen, Wagennummer und Werbung fehlen absichtlich. Die nur im Berufsverkehr fahrende U70 ist weggelassen.

## Abstände und Kosten

- Fahrdrahtunterkante 5,38 m über der Achse, rund 2 cm über der Schleifleiste. Schienenkopf und Radaufstand stimmen auf 1 bis 2 cm überein.
- Zum nächsten festen Bauteil neben dem Wagenkasten bleiben 17 cm (Schrammbord). Radweg und Kamera liegen mindestens 12,2 m unter der Schiene.
- Eine Instanzgruppe, ein Material, ein Drawcall und wie bisher einer im Schattendurchlauf. Zwischen 660 und 950 m kommt der eine Drawcall neu hinzu.

| Dreiecke je Wagen | alt | neu |
| --- | ---: | ---: |
| ab 340 m | 1.304 | 1.220 |
| 170 bis 340 m, mit Sitzen, Fahrgästen und Fahrwerk | 1.304 | 3.292 |
| unter 170 m, mit Zielschrift | 1.304 | bis 4.056 |
| Schatten | 1.304 | 12 |

Ein naher Doppelzug hat höchstens 8.112 Dreiecke. Beim Zielwechsel wird einmal pro Zug ein kleiner Indexbereich ersetzt.

## Grenzen

- Die Lichtkarte kennt kein Grün. Die Anzeige leuchtet abends gedämpft weiß, am Tag ist die Schrift gelbgrün.
- Beide Wagen eines Doppelzugs haben an der Kupplung Front- und Schlusslicht. Der Spalt ist weniger als 1,2 m breit.
- Räder drehen sich nicht, das Gelenk knickt nicht. Die Gleise sind dort nahezu gerade.

## Grafikabnahme

Rheinrunde, Verfolgerkamera. Auf der Löricker Runde ab der Altstadtseite 4.076 m addieren. Die Zeit ist der Wert, den die Stage als `timeSeconds` erhält. Der Ablauf wiederholt sich alle 616,7 s.

| Streckenmeter | Zeit | Zu sehen |
| ---: | ---: | --- |
| 4125 | 196 s | U75 nach Osten, nahes Gleis, Bäume und Gelenk |
| 8400 | 304 s | U75 nach Westen, ganze Silhouette mit Stromabnehmer |
| 8500 | 308 s | U75 nach Westen, Fenster und Dach |
| 8580 | 303 s | beste Nahansicht, auch abends |
| 8610 | 509 s | U76 nach Westen, steilster Blick von unten |

`npx vitest run src/bridges/tram.test.ts --maxWorkers=1` prüft Maße, geschlossene Außenhaut, Abstände, Ablauf, Sichtstufen, Abendlicht und Entsorgung.
