# Heerstraße, Eichkamp und Schmetterlingsplatz

Die Stage ergänzt die städtischen Abschnitte der Havelrunde um Seitenstraßen,
Gehwege, Parkbuchten, Haltestellen und den Kfz-Verkehr auf getrennten Fahrbahnen.
Die Spielspur samt Kleinpflaster und Straßenbeleuchtung bleibt bei der zentralen
Straße. Am Pappelplatz übernimmt Waldsaum den Abzweig nach rechts.

```ts
import { createEichkamp, treeExclusions } from '../eichkamp'

stages.push(createEichkamp(course, terrain.ground, forest.wells, posts))
```

`course` ist der Berliner `Circuit`. [Die Szene](../../src/world/havel.ts) reicht `treeExclusions` als
weitere Sperrkreise an die Bäume und möglichst auch an die Laternenplanung weiter.
Die Kreise gelten für Straßenmöbel und Fahrzeuge. Gebäudefreihaltungen sind
hier nicht erforderlich. Alle benötigten Daten stecken im Modul, auch auf dem Mac.

## Geometrie und Laufzeit

- Maßstab und Datum folgen dem [gemeinsamen Berliner Bezugssystem](../berlin/README.md).
  Nach Osten wächst `x = (lon - 13.25) * 67900`, nach Süden
  `z = (52.49 - lat) * 111270`. Die Stage verwendet die lokalen Höhen von
  Fahrspur und Boden über dem Bezug von 29,38 m NHN.
- Stadtbeginn ab km 16,158 nach dem Breitenübergang, danach bis 382 m hinter
  dem Rundenwechsel. Die drei Brückendecks samt jeweils 15 m Zufahrt haben Vorrang.
  Die seitliche AVUS-Unterführung bei km 22,055 hat eine eigene obere Fahrbahn.
  Unter der AVUS steigt das DGM in den Durchlass. Nur der sichtbare Eingang
  der Bahnhofszufahrt ist ausgearbeitet. Der zweite Durchlass an der
  Auerbachstraße bei km 0,380 folgt der OSM-Achse 531719484 unter beiden
  Fahrbahnen. Mit DGM bleibt der Blick bis zum anderen Ende offen. Auf dem
  gröberen Basisgelände verdeckt ein vorgezogenes Portal die Böschung.
  Die weitere A115 ab Ende dieser Überführung übernimmt das AVUS-Modul.
- Die Fahrbahnachsen stammen aus OSM. Der Generator verwendet `width` oder
  eine Näherung aus Straßenklasse und Spurzahl. Aus den vereinigten Flächen
  entstehen gerundete Einmündungen, Verkehrsinseln und 2,42 m breite Gehwege.
  Das ist ein vereinfachter Straßenquerschnitt. Die Granitkante des Spielwegs
  bei −3,83 und +2,33 m wird mit etwas Überdeckung 4 cm unter ihrer Oberkante
  angeschlossen. An den Außenrändern folgt die Geometrie dem jeweiligen Boden.
- `paving.json` speichert Ringe als fortlaufende Koordinatendifferenzen in 5 cm
  und Dreiecksindizes je Fläche. Die Stage teilt lange Kanten bis 3,45 m und
  ergänzt Stützpunkte an steilen Böschungen. Markierungen und Bordsteinkappen
  entfallen in der Ferne. Die Kacheln für Straße und Möbel sind separat sichtbar.
- `streets.json` enthält die ausgewählten OSM-Bahnsteige, die Standorte der
  Fahrstreifensignale, die Achsen für den Verkehr sowie den Platzierungsplan.
  Schilder, Ampelzustände, Fahrzeuge, Plakat und Wartehallen sind eigene
  stilisierte Modelle. Eine Haltestellenposition kann zur freien Gehwegfläche
  verschoben sein. Zwei Ampelvorschläge ohne geeignete Standfläche entfallen.
  Der Generator prüft die Stellplätze gegen Einmündungen, Haltestellen, die
  ausgesparten Bereiche bei Messe und Brücken sowie die LoD2-Grundrisse.
- 105 mögliche Parkpositionen folgen den in OSM erfassten Parkseiten.
  Zu steile Plätze bleiben frei. Die sechs Verkehrsströme auf Heerstraße,
  Jafféstraße und AVUS verwenden die Weltzeit für reproduzierbare Fahrten,
  Pausen und Rückblicke. Sie laufen auf Teilstücken in Schleifen und simulieren
  keine Verkehrssteuerung. Zu steile Spuren entfallen im groben Basismodell.
  Die Scheinwerfer, Schilder und Lichtpunkte reagieren auf `setDusk`.

## Erzeugen und prüfen

Unter Linux im gemeinsamen Cache aus [tools/berlin](../berlin/README.md) werden
`berlin-west.osm.pbf`, der Havelkurs-Export `course.json`, die 9.721 Teile in
`havelstadt-footprints.json`, `havelbruecken-trees.json` und
`messewest-tree-exclusions.json` benötigt. Die Dateien werden nur gelesen.
Verwendet wurden Python 3.12, osmium 4.4.0, NumPy 2.5.5 und Shapely 2.2.0 mit
GEOS 3.14.1. Die Reihenfolge der Triangulierung hängt von der GEOS-Version ab.

```sh
export STROM_BERLIN_CACHE="$HOME/.cache/strom-review/berlin-data"
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
nice -n 18 "$STROM_BERLIN_CACHE/env/bin/python" tools/eichkamp/generate.py "$STROM_BERLIN_CACHE" --check
nice -n 18 npm run test -- src/eichkamp --maxWorkers=1
nice -n 18 npm run typecheck
```

Ohne `--check` ersetzt der Generator ausschließlich die zwei JSON-Dateien in
`src/eichkamp`. Nach einer Änderung des Kurses die direkt an Fahrmeter gebundenen
Parkabschnitte, Kreuzungen, Standorte und Zufahrten erneut vermessen. Die
Korridorprüfung liest den TS-Export aus dem Cache mit `new Path(data.route)`.
Sie wird auf Maschinen ohne diesen Export übersprungen. Die übrigen Tests
funktionieren ohne externe Daten.

Für die Sichtprüfung bieten sich der Start, der Blick nach links in die
Auerbachstraße bei km 0,380, die Angerburger Allee bei km 16,50,
der Blick nach links auf die Hauptfahrbahn bei km 17,44, Maikäferpfad bei km 21,33
und die Buskehre rechts ab km 22,09 an. Auch bei Dämmerung prüfen.

## Quellen und Nutzung

Die beiden abgeleiteten Straßendateien stehen unter [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
Bei Weitergabe und Anzeige den Kartenhinweis
[© OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright)
beibehalten. Verwendet wurde der [Berliner Auszug von Geofabrik](https://download.geofabrik.de/europe/germany/berlin.html)
vom 26.12.2026. Grundrisse für den Abgleich stammen aus den
[3D-Gebäudemodellen LoD2 des Geoportals Berlin](https://daten.berlin.de/datensaetze/3d-gebaudemodelle-im-level-of-detail-2-lod-2-3c7c49af)
unter [DL-DE-Zero 2.0](https://www.govdata.de/dl-de/zero-2-0).
Das [Bezirksamt Charlottenburg-Wilmersdorf](https://www.berlin.de/ba-charlottenburg-wilmersdorf/ueber-den-bezirk/spazieren-und-wandern/kiezspaziergaenge/artikel.176642.php)
beschreibt die Verkehrsführung an der Heerstraße. Die Linienangaben S7 und 349
wurden mit der [BVG-Stationsübersicht](https://www.bvg.de/de/verbindungen/stationsuebersicht/s-grunewald)
abgeglichen. Alle Beschriftungen, Materialien und Zeichen werden lokal gezeichnet.

## Baumscheiben in befestigten Flächen

Die Straßenzüge und die Baumstandorte stammen aus verschiedenen Datensätzen.
Beim Laden vergleicht `streetTrees` den zugelassenen Bestand mit den
Fahrbahn- und Gehwegpolygonen einschließlich ihrer Innenringe. Büsche auf
Pflaster und Gehölze auf der Autobahn entfallen. Die übrigen Stämme behalten
ihre Positionen. Auf DGM1 und Basismodell entstehen 68 erhöhte Pflanzinseln
im asphaltierten Randbereich und 346 flachere Einfassungen im Gehweg.
Form und Bepflanzung sind gestalterische Ergänzungen.

Die Flächen nutzen die vorhandenen Straßenkacheln und das Straßenmaterial.
In der Ferne entfallen die einzelnen Grasbüschel. Der Test in
`src/eichkamp/tree-wells.test.ts` prüft u. a. den Stamm an der Eichkampstraße
bei km 21,062, den Abstand beider Rinnen und vier befahrene Straßenachsen.

## Laternen und Verkehrsinseln

Der gleiche Polygonindex erkennt 73 freigegebene Laternen auf Asphalt im Höhenmodell und 72 im Ersatzgelände. `posts` enthält nur diese Fundstellen. Die Geometrie in [kerbs.ts](../../src/eichkamp/kerbs.ts) fasst sie bei benachbarten Masten zu gepflasterten Trennstreifen zusammen. Dazu gehören die versetzten Mittelinseln gegenüber der Messe Süd. Die Formen orientieren sich an [Berliner Sommerluftbildern 2025](https://daten.berlin.de/datensaetze/digitale-farbige-trueorthophotos-sommer-2025-truedop20rgbi-wms-d714b73c), angepasst an die Breiten des Radwegs im Spiel. Die Luftbilder werden nicht ausgeliefert.

Die 36 Einfassungen mit 6.324 Vierecken liegen in den vorhandenen Kacheln. [Der Test](../../src/eichkamp/kerbs.test.ts) prüft für beide Geländevarianten die Lage der Masten in den Deckflächen und die Abstände der Randpunkte zu Parkbuchten, Fahrspur und vier Verkehrsachsen.
