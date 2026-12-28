# Nordstadt · Golzheim bis Uerdingen

[createNorthCity](../../src/nordstadt/index.ts) lädt einmalig `/nordstadt/stadt.bin` über dieselbe Origin. Die Datei enthält bereits gzip-komprimierte Daten. Als Binärdatei ohne zusätzliches HTTP-Attribut `Content-Encoding: gzip` ausliefern. Fehlt der Cache oder ist er unlesbar, lehnt die Factory das Promise ab.

```ts
const city = await createNorthCity(course, terrain.ground, [...messe, ...altorte, ...hafen])
scene.add(city.root)
city.update(camera.position.x, camera.position.z, seconds)
// Beim Kurswechsel
city.dispose()
```

`course` liefert `route`, `eastBank`, `westBank`, `basins` und `bridges` der langen Runde. Alle Positionen sind lokale Meter. Die drei Listen im Beispiel sind die jeweiligen `exclusions` der Sondermodelle. Die Kreise prüfen den auf ganze Meter gerundeten Grundrissschwerpunkt je Gebäudeteil. So bleiben Reihenhäuser neben den modellierten Marktfronten erhalten. Für lange Bauwerke mehrere Kreise angeben.

Eine zusätzliche Prüfung in X/Z hält alle Dreiecke samt Balkonen und Vordächern mindestens 3,05 m von der Fahrlinie frei, einschließlich Rundenschluss, Gegenrichtung und erhöhter Abschnitte. Sie sperrt auch Rhein, Hafenbecken und die Bereiche unter den Brückenachsen. Die Höhe jedes zugelassenen Gebäudes folgt einmalig `ground(x,z)`. Ein 6 m tief reichender Sockel schließt die meisten Böschungen ab.

## Offline-Erzeugung unter Linux

Vorausgesetzt sind npm-Abhängigkeiten, curl und die lange Strecke inklusive `tools/long-course/export.mjs` (getestet mit `rhein/fernkurs`, `f38d8d4`). Der Python-3.14-Cache des Stadtmoduls ist wiederverwendbar. Für eine neue Umgebung diese Pakete installieren.

```sh
python3 -m venv ~/.cache/nordstadt/py
~/.cache/nordstadt/py/bin/pip install lxml==6.2.1 pyproj==3.8.0 shapely==2.2.0 numpy==2.5.5 mapbox-earcut==2.1.0 embreex==4.4.0.post1
```

```sh
mkdir -p ~/.cache/nordstadt
node tools/long-course/export.mjs > ~/.cache/nordstadt/course.json
nice -n 10 taskset -c 1,2 env OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=2 ~/.cache/nordstadt/py/bin/python -B tools/nordstadt/bake.py ~/.cache/nordstadt/course.json
node tools/nordstadt/check.mjs ~/.cache/nordstadt/course.json
mkdir -p public/nordstadt
cp --reflink=auto ~/.cache/strom-assets/nordstadt/stadt.bin public/nordstadt/
```

Der Bake prüft zunächst die lokalen Kachelordner unter `~/.cache/{nordstadt,cycling-city,kaiserswerth,krefeld}`. Fehlende CityGML-Dateien lädt er einzeln nach. Die 83 Eingabekacheln benötigen rund 1 GB. Für den hier geprüften Stand wurden außerdem die optionalen Raster `~/.cache/fernrelief/photo` und `~/.cache/fernrelief/bed` des Geländemoduls genutzt. Sie liefern einen Farbrichtwert pro Dach und helfen beim Vermeiden von Türen an steilen Böschungen. Ohne diese Raster greifen feste Paletten und eine Auswahl nach Wandlänge. Der Lauf benötigte rund 562 MiB Spitzenspeicher mit gefülltem Cache. Eingaben, Zwischenstände und der fertige Cache bleiben außerhalb von Git.

## Geometrie und Laufzeit

- Die Gebäudeteile folgen den CityGML-Dachflächen und Innenhöfen. Geteilte Firstkanten erhalten keine Innenwände. Für den Licht-Bake gilt `NHN − waterLevelNHN(z)` gemäß `waterProfile`. Komplexe entfernte Dächer werden vereinfacht, kleine Nebengebäude ausgedünnt.
- Embree berechnet pro Vertex 48 Strahlen für die Umgebungsverdeckung. Weitere acht Strahlen pro Lichttexel liefern weiche Schatten für 4.374 Fassaden im Tageslicht. Bei abweichendem Sonnenstand blendet das Material diesen Anteil aus.
- Ein Lambert-Material verwendet 36 vorab berechnete Masken mit getrennten Mipmaps, prozedurale Innenräume und einen gemeinsamen Lichtatlas. Pro belegter 480-m-Kachel gibt es ein indiziertes Mesh. Bis 255 m zum nächsten Kachelrand sind Reliefs vollständig, bis 540 m kleine Nebengebäude, bis 940 m die reguläre Bebauung und bis 1.480 m die Silhouette. Schattenpässe reichen bis 105 m.
- Damit keine ganze Häuserzeile in einem Bild aufspringt, wächst jede Stufe in einem Band vor diesen Grenzen heran: Silhouette 1.540–1.480 m, reguläre Bebauung 1.080–940 m, Nebengebäude 595–540 m, Reliefs 295–255 m. Gebäude steigen aus dem Gelände, Reliefs treten entlang der Blicklinie aus Wand und Dach. [rise.ts](../../src/nordstadt/rise.ts) rechnet das im Vertex-Shader mit vier Bytes pro Vertex und einem Uniform-Wert pro Kachel, ohne `discard` und ohne Texturabfrage. Innerhalb der alten Grenzen bleibt das Bild unverändert.
- CPU-Messung am 27. Dezember 2026 mit DGM1, Gehölzen als Näherung, Verfolgerkamera, 1440 × 820 und Dunst bei Tag. Gezählt sind Pixel, die sich durch den Stufenwechsel um mehr als 10/255 ändern. Zwischen Wittlaer und Kaiserswerth (Kilometer 25 bis 29) sank der größte Wert von 499 in einem Bild auf 25 pro gefahrenem Meter, auf der ganzen Runde von 2.693 auf 82. Sonderbauten, Hecken und Brücken fehlen als Verdeckung. Das ist keine Aufnahme aus dem Browser.
- Leistungstest ohne Ausschlusskreise über alle 9.226 Positionen, vor Frustum-Culling und ohne Schattenpässe. 6.206 von 6.221 Teilen blieben erhalten. Maximal 30 Meshes und 68.344 Dreiecke waren gleichzeitig aktiv, maximal vier Schattenwerfer. Die kleinste gemessene horizontale Distanz zwischen Gebäudedreieck und Fahrlinie betrug 3,55 m. Die Datei umfasst 5.642.242 Bytes. Das sind Geometriebudgets, keine FPS-Messungen auf dem M1.

## Prüfung und Quellen

`npx vitest run --maxWorkers=1 tools/nordstadt` prüft ohne Geodaten Abstände, Ausschlüsse, Dateiformat, LOD, stetige Stufen und Freigabe. Mit `STROM_ASSETS` fährt es zusätzlich Kilometer 25 bis 29 mit der echten Datei ab und verlangt, dass jede neue Stufe unter dem Gelände beginnt. `~/.cache/nordstadt/py/bin/python -B tools/nordstadt/test_bake.py` prüft Dachfirst, Innenhof und Materialmasken. Der oben gezeigte `check.mjs` lädt zusätzlich die echte Datei und fährt alle Kamerapositionen ab.

Land NRW, Geobasis NRW, [3D-Gebäudemodell LoD2, CityGML-Einzelkacheln](https://www.opengeodata.nrw.de/produkte/geobasis/3dg/lod2_gml/), [Digitale Orthophotos](https://www.wms.nrw.de/geobasis/wms_nw_dop?service=WMS&request=GetCapabilities) und [DGM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dgm1_tiff/dgm1_tiff/), [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0). Stand des lokalen Exports 26.12.2026. Für die Streckenauswahl gelten die [Quellen und Lizenzhinweise des Fernkurses](../../src/long-course/README.md), insbesondere [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0.

Die amtlichen Daten enthalten keine Fassadenaufnahmen. Fenster, Türen, Klinker, Gauben und Ausstattung sind gestalterische Annäherungen. An steilen Hängen können Sockel sichtbar bleiben. Die eingebrannten Lichtdaten berücksichtigen die ursprünglichen Nachbargebäude vor dem Austausch durch Sondermodelle.
