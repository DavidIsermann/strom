# Gehölze der Nordrunde

Ausgelegt für den Kurs Golzheim–Uerdingen (`rhein/fernkurs`, Stand `f38d8d4`).
Das Modul übernimmt die lokalen Meterkoordinaten der [Stadtrunde](../course/README.md).
`ground(x, z)` liefert bereits die Höhe über dem simulierten Wasser. Eine zweite
Umrechnung aus NHN entfällt.

```ts
import * as course from '../long-course'
import { createNorthTrees } from '../nordgruen'

const trees = await createNorthTrees(course, terrain.ground, exclusions)
scene.add(trees.root)
trees.update(camera.position.x, camera.position.z, elapsedSeconds) // vor jedem Bild
trees.dispose() // beim Szenenwechsel
```

[sites.csv](./sites.csv) enthält 3.844 Standorte, darunter alle Büsche und Pappeln.
Weitere 3.840 Laubbäume ab 135 m Streckenabstand liegen optional in
`~/.cache/strom-assets/nordgruen/groves.csv`. Unter macOS und Linux dieselbe Datei
unter `/nordgruen/groves.csv` ausliefern. Beim Aufbau der Nordrunde gibt es genau
einen Ladeversuch mit 1,2 s Zeitlimit. Ohne Datei bleibt der Grundbestand verfügbar.
Die CSV-Spalten enthalten x und z in Metern, Modell und Höhe in Dezimetern.

Der Aufbau prüft die geschlossene Linie segmentgenau in der Horizontalen.
Stammfüße halten mehr als 5,5 m Abstand, in `spans` mehr als 12 m. Für Brückenachsen,
Stützen, Rhein und Hafen gelten eigene Sperrflächen. Externe `exclusions` sind
Kreise mit `{ x, z, radius }` in Metern, zu denen 3 m Abstand hinzukommen.
Standorte auf oder unter 0,48 m entfallen. Sichtfenster für Arena, Brücken,
Hafen, St. Remigius und Kaiserpfalz sind bereits in den Daten ausgespart.

Eine 192-m-Rasterung begrenzt die Abfrage auf den Kamerabereich. Nach einem Meter
Bewegung werden nur die nahen Pflanzen bis 180 m nach Distanz sortiert. Der
[Renderer](./render.ts) nutzt Geometrien, Atlas, Materialien und Wind aus
[trees](../trees/README.md). Maximal zwölf instanzierte Gruppen teilen sich einen
Atlas. Die Bäume am Krefelder Hafen nutzen denselben Atlas und geben ihn beim
Abbau an den Hauptbestand zurück. Zwölf Nahmodelle werfen Schatten, weitere 80 Plätze stehen für die
mittlere Stufe bereit. Zwischen 1.160 und
1.450 m schrumpfen ferne Bäume zum Stammfuß hin, Büsche zwischen 464 und 580 m.
Der Umriss bleibt dabei geschlossen. Dahinter können weitere Bäume stehen.

`npx vitest run src/nordgruen` prüft den Grundbestand ohne WebGL oder Geodaten-Cache.
[Datenerzeugung, Quellen und Prüfung der gesamten Runde](../../tools/nordgruen/README.md)
