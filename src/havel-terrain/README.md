# Havel und Grunewald

Das Modul liefert das Gelände der Berliner Runde inklusive einer lokalen Basisversion.
Es erzeugt ausschließlich den Boden. Die Welt zeichnet Wasser, Straße, Brücken,
Vegetation und Bebauung separat.

```ts
import { createHavelTerrain } from '../havel-terrain'

const terrain = await createHavelTerrain(course, sections, signal)
stages.push(terrain)
const y = terrain.ground(x, z)
```

Der erste Parameter ist ein `Circuit`. Der zweite ist ein schreibgeschütztes Array
mit `{ from: number, to: number, kind: 'krone' | 'chaussee' | 'urban' }`.
Die Grenzen sind Meter auf der geschlossenen Runde. Der optionale dritte Parameter
ist ein `AbortSignal`. Ein Abbruch beendet den Höhen-Worker und die Bildanforderung.
Bei einem Streckenwechsel nach dem Laden ruft die Welt `terrain.dispose()` auf.

## Raum und Höhen

Berlin verwendet lokale Meter mit Osten als +X und Süden als +Z.

```text
x = (lon - 13.25) × 67900
z = (52.49 - lat) × 111270
y = Höhe in Metern NHN - 29.38
```

Die Havel liegt bei Y = 0. Die Bodenabfrage verwendet die feinsten verfügbaren Dreiecke
mit alternierender Diagonale, unabhängig von Kamera, Tageszeit und Sichtweite.
Wasser hat einen nichtpositiven Bodenwert, der die Wasserfläche freilegt. Die Tiefe
ist künstlich und eignet sich nicht für die Navigation. Außerhalb des Modellbereichs
von X −7168 bis 5120 und Z −5120 bis 9216 liefert die Abfrage 0.

Die Fahrbahnprofile beziehen sich auf die gefahrene Linie. Positive Werte liegen rechts.

| Bereich | Linke Kante | Rechte Kante |
| --- | ---: | ---: |
| Krone | −3,15 m | +1,65 m |
| Havelchaussee | −5,80 m | +1,70 m |
| Stadt | −3,00 m | +1,50 m |

Der Worker interpoliert die Breiten über jeweils 25 m vor und nach jedem Übergang,
auch am Rundenwechsel. Er setzt die Krone rund 13 cm tiefer als die Straße und lässt
die Schulter über eine von der Höhendifferenz abhängige Böschung ins Relief auslaufen.
Die in `course.geography.spans` verzeichneten Überführungen bleiben unten offen.
Unter Heerstraße und Messedamm verlaufen die beiden Gleispaare 6025 und 6109.
Das [Schotterbett](./railbed.ts) passt die Böschungen an die neun Gleisachsen aus der
[Brückenvermessung](../havelbruecken/survey.json) an. Bei einer fehlenden Höhendatei
ersetzen diese Einschnitte abschnittsweise bis zu acht Meter zu hohe Böschungen.
Die vier Durchlässe und ihre Zufahrten teilen sich dasselbe Höhenraster.
Unter der Jafféstraße wird der Fußweg freigehalten. Am Stößensee fährt man unten.

## Aufbau und Darstellung

- Die Höhen- und Farbdaten sind unabhängig. Bei fehlenden, unlesbaren oder zum
  Korridor unpassenden Höhen rekonstruiert der Worker die Hügel aus einem Raster
  mit 128 m Abstand und lokalen 16-m-Stützpunkten. Vereinfachte Ufer erhalten
  Inseln und Buchten. Zwölf zusätzliche lokale Raster schärfen die Ufer an der
  Großen Steinlanke, vor Lindwerder, bei Rupenhorn und am Stößensee. Die Bodenklassen der Basisversion liegen im 64-m-Raster vor.
- Das Hauptmodell liegt in 128-m-Kacheln mit 1, 2, 4 oder 8 m Gitterweite. Die
  Feinauflösung gilt entlang der Strecke und an den nahen Ufern. Die WebP-Karte
  enthält aus Sommerluftbildern und OSM abgeleitete Bodenfarben und eine Waldmaske.
  Eine gekachelte Detailkarte ergänzt Sand, Kiefernnadeln, Laub und Grasstrukturen.
  Die Geometrie enthält keine einzelnen Pflanzen.
- Für die Detailstufen teilen sich benachbarte Dreiecke dieselbe Entscheidung
  über die Unterteilung einer Kante. Der Worker sichert die Trasse zusätzlich
  gegen Verschneidungen bei groben Detailstufen. Der Shader blendet Höhe und
  Normale beim Wechsel ein. Der sichtbare Ausschnitt reicht rund 4 km weit.
- `terrain.update(x, z)` erhält die Fahrerposition. Bei normaler Fahrt baut das
  Modul nach 3,5 m das nächste Netz in mehreren Schritten im Hintergrundpuffer auf.
  Bei Sprüngen wird es direkt bereitgestellt. Sichtbereiche teilen sich die
  Geometriepuffer und ein Lambert-Material. Nach dem Upload werden die Bildquellen
  freigegeben. Bei Verlust des WebGL-Kontexts baut die App die Welt neu auf.

Eine Änderung der Streckenhöhe oder einer Breite benötigt keine neuen Rohdaten.
Verlässt die Runde den 1-m-Korridor, das Höhenpaket mit der neuen Runde erzeugen.
Bei neuen Brücken auch die Einschnitte und die Freihaltung gegenprüfen.

[Generator, Bedingungen der Datenquellen und Prüfschritte](../../tools/havel-terrain/README.md)
