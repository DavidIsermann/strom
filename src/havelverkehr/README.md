# Eine Begegnung auf der Havelchaussee

Die [Linie 218 der BVG](https://www.bvg.de/de/verbindungen/linienuebersicht/218) verläuft hier in Richtung Pfaueninsel. Der [Linienplan](https://www.bvg.de/dam/jcr%3A5aa55392-9623-4308-b42f-d26b530de15b/LinienverlaufBus218.pdf) weist einzelne historische Fahrten aus. Zur Einordnung des Fahrzeugs dient der [Rückblick der Arbeitsgemeinschaft Traditionsbus Berlin](https://www.traditionsbus.de/Veranstaltungen/2010/10Jahre218_frre.htm).

## Lage

Die Haltepositionen im OSM-Straßenzug markieren die Fahrbahnmitte. Der [Bahnsteig Richtung Pfaueninsel](https://www.openstreetmap.org/way/391880771) liegt im [lokalen Koordinatensystem](../havel-course/README.md) mit seinen beiden Enden bei 8.797,29 m und 8.807,83 m. Die seitlichen Abstände von der Fahrlinie des Rads sind links 7,81 und 6,64 Meter. Die Quellkoordinaten der beiden Punkte aus dem Geofabrik-Ausschnitt Berlin sind im Test festgehalten. Geodaten © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright).

## Fahrzeug und Halteposition

Der [Büssing DE](../traditionsbus/README.md) richtet sich nach der Fahrbahn unter seinen beiden Achsen. Aus dem geschätzten Radstand von 5,8 m folgt die Neigung. Die Mitte zwischen den Achsen steht beim Halt bei 8.803 m. Die Vordertür öffnet 4,45 m weiter südlich und liegt mit ihrer vollen Breite am Bahnsteig. Die [Unterstände und Masten](../ausflugslinie/README.md) verwenden die Lage aus dem Berliner Laserscan. Auf der Havelchaussee verläuft der Pflanzstreifen zwischen Mast und Wald.

Die Seitenkamera schwenkt für den Gegenverkehr hinter das Rad. Wenn die reduzierte Bewegung eingeschaltet ist, muss auch die unveränderte Seitenposition frei bleiben. Der Test spielt die Begegnung in fünf Geschwindigkeiten samt der entgegenkommenden Fahrräder durch und berücksichtigt die Außenspiegel.

## Inszenierung

Für die Begegnung wird pro Runde ein Fahrzeug aktiviert, wenn das Fahrrad die 8.500-m-Marke erreicht. Als Verkehrssimulation dient die Fahrtzeit der App. Fahrzeiten, Haltedauer und Beschleunigung sind modelliert. Es gibt keine Fahrplanabfrage. Das Fahrzeug folgt der Gegenfahrbahn und kann in der Ebene mit höchstens 8,15 m/s anrollen. Es verzögert mit einem halben Kosinus, hält 7,6 Sekunden und beschleunigt wieder. Bildrate und Trittfrequenz ändern die Geschwindigkeit des Busses nicht. Erneute Starts mitten im Abschnitt erhalten einen geschätzten Zeitversatz. Bei einer Wiederholung ab einem anderen Punkt kann der Bus daher etwas früher oder später ankommen.

Der Test `src/havelverkehr/line218.test.ts` prüft die Lage am Steig, die Richtung, die Fahrbahnränder, den Radstand, die Bewegung der Türen, die Zeitsteuerung und die Freigabe. Echte Kameraprüfungen im Abschnitt mit `COURSES=havel FROM=8500 UNTIL=8930 MARKS="8710 8740 8760 8770 8780 8790 8795 8800 8803 8806" SIGHT=1 STEP=.1 QUALITY=high npm run test:rides`. Die Position der tatsächlichen Begegnung hängt vom gefahrenen Tempo ab.
