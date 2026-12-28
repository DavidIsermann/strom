# Wittlaerer Leinpfad

Auf der Großen Rheinschleife teilt die 759 ihren Standort bei Streckenmeter 24 526 mit
der Startauswahl, dem Kameraschwenk und dem Meilenstein. Über „Rheinkilometer 759“
beginnt die Fahrt 28 Meter davor. Das Kameraverhalten respektiert reduzierte Bewegung.
Die Ziffern sind selbst gezeichnet. Die Konstruktion in Wittlaer orientiert sich an einer
[Aufnahme vom Leinpfad](https://www.komoot.com/de-de/tour/164949925).
Die Tafeln sind 4,50 m breit und 2,00 m hoch. Die ungefähr einen Meter hohen
Zahlen beziehen sich auf die Flussachse. Siehe [Die Kilometrierung des Rheins](https://kreis-ahrweiler.de/kvar/VT/hjb2010/hjb2010.43.pdf).

Die Abfolge entspricht den amtlichen Stationsnummern. Die Längspositionen sind vom
Fluss auf die simulierte Strecke projiziert. Seitenabstände, Tafeln und Fundamente
sind nachgebildet. Der genaue Standort einer montierten Tafel lässt sich aus
einem Punkt auf der Flussachse allein nicht bestimmen. Es ist keine Navigationskarte.

## Blaue Stunde und Kameraschwenk

`createRiverSigns(course, ground)` bietet `setDusk(enabled: boolean)` an. Die
Beschriftung der 759 ist für den Schwenk bei 24 526 m etwas schmaler gesetzt.
Das gilt bei jeder Lichtstimmung. Standort, Tafelformat und Kamerapfad sind
unverändert. Der Projektionstest verwendet die Spielkamera bei 920 × 535.
Große Ausschnitte der Tafel können bei schmaleren Bildformaten außerhalb
des Bildes liegen.

Bis 24 m vor oder hinter einer Tafel bestimmt `update` aus der Radposition
die lokale Fahrtrichtung, Steigung und Höhe der vorhandenen Frontleuchte.
Ein schräger, schwacher Rand des Lichtkegels trifft bei der Anfahrt den
unteren Teil der Tafel. Blickrichtung, Einfallswinkel, Entfernung und
Albedo begrenzen die Rückstrahlung. Der Effekt endet spätestens bei 17 m
Vorlauf und fällt beim Passieren weg. Beim Schwenk selbst bleiben
Umgebungslicht, Verschmutzung und Schatten sichtbar. Die Glanzwirkung ist
eine Näherung ohne gemessene Materialdaten. Rahmen und Rückseite sind
ausgenommen. Es gibt keine zusätzlichen Lichter, Texturen oder Zeichenaufrufe.

Mit `npx vitest run src/rheinzeichen` lassen sich Projektion, Lichtwechsel
und Annäherung prüfen. Geeignete Bildpositionen für [Testfahrten](../../tools/rides/README.md)
sind `STATIONS="24517 24521 24525 24526"` mit `COURSES=long LIGHT=dusk CAMERA=chase`.

## Stationsnummern

| Rhein-km | Quelle auf der Flussachse | Streckenmeter |
| --- | --- | ---: |
| 760 | [665054762](https://www.openstreetmap.org/node/665054762) | 23645 |
| 759 | [1770342961](https://www.openstreetmap.org/node/1770342961) | 24526 |
| 758 | [1770342958](https://www.openstreetmap.org/node/1770342958) | 25553 |
| 757 | [1770342955](https://www.openstreetmap.org/node/1770342955) | 26674 |
| 756 | [1351738280](https://www.openstreetmap.org/node/1351738280) | 27755 |

Daten © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright)
unter ODbL 1.0, siehe auch [Nordrunde](../long-course/README.md).
