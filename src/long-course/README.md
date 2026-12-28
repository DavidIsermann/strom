# Golzheim – Uerdingen

Geschlossene Indoor-Runde mit Start und Ziel auf dem Rheinweg in Düsseldorf-Golzheim, nördlich der Theodor-Heuss-Brücke. Über Nordpark, Messe und Arena geht es zur Flughafenbrücke, auf der Nordseite nach Meerbusch, dann über Langst-Kierst und Nierst auf die Landzunge im Krefelder Hafen. Nach Drehbrücke und Uerdinger Rheinbrücke zweigt die Route etwa 780 m hinter dem östlichen Brückenende vor Mündelheim nach Süden zu den Feldern ab. Zurück geht es am Deich über Serm, Bockum, Wittlaer, die Kaiserpfalz und den Fähranleger Kaiserswerth nach Lohausen. Kurz vor der A44 beginnt der gemeinsame Weg zurück nach Golzheim. Ein weiter Bogen führt flüssig über die Startlinie in die nächste Runde.

Der [Ortskern von Ehingen](https://www.openstreetmap.org/node/1919793337) liegt nördlich der B288. Er ist als Landmarke erfasst. Der Kurs folgt dem Südabzweig an der Westseite von Mündelheim zum Deich unterhalb von Serm.

## Einbau

[Die API](./index.ts) liefert Daten in der [Projektion der Stadtrunde](../course/README.md). Meter, x nach Osten, z nach Süden, y nach oben. Kein Netz- oder DOM-Zugriff. Das Modul verwendet die Bogenlängenrechnung aus [Path](../world/path.ts).

- `route` ist geschlossen, ohne Wiederholung von Punkt 0. Der letzte Abschnitt verbindet den letzten Punkt mit Punkt 0. 9.226 Punkte im Abstand von etwa 4 m, 36.903 m in 3D, ca. 65 m Anstieg, ca. −3,85 bis +3,65 %, kleinster diskreter Radius ca. 34 m. Die Länge ergibt sich aus den nachgezeichneten Wegen.
- `segments` gibt Startindizes in Fahrtrichtung an. `landmarks` enthält repräsentative Grundpunkte. Anker für Ortschaften können abseits der Strecke liegen.
- `shared` und `spans` sind von der Startlinie gemessene Intervalle in kumulativen **3D-Metern** entlang von `route`, passend zu `Path.distances`. Die beiden Intervalle von `shared` gehören zur selben Straße. `sharedAxis` ist deren offene Mittelachse von Golzheim nach Lohausen. Für den Belag einmal diese Achse verwenden. Beide Fahrlinien liegen in ihrer jeweiligen Fahrtrichtung rund `laneOffset = 1.4` m rechts davon. An Abzweig und Einmündung fächern sie auf. `shared[0]` läuft vorwärts, `shared[1]` rückwärts zur Achse.
- `eastBank[i]` und `westBank[i]` bezeichnen denselben Querschnitt von stromabwärts nach stromaufwärts. Die Ufer reichen über Uerdingen und südlich weit über Golzheim hinaus. Keines der beiden Arrays nach z sortieren. `basins` enthält ein umlaufendes, implizit geschlossenes Polygon aus Krefelder Rheinhafen und Wendebecken. Es trifft auf die Westkante des Rheins. Ufer und Hafenwasser liegen bei y = 0.
- `waterLevelNHN(z)` ist die geglättete lokale Bezugshöhe. Für zusätzliche Geländedaten gilt `y = NHN - waterLevelNHN(z)`. Im Süden sind das 27,7 m NHN wie beim Stadtkurs, an der A44 rund 26,6 m, bei Uerdingen 23,4 m. Die Kursdaten enthalten den Ausgleich bereits. Grund ist der ebene Wasserspiegel der Simulation. Die Funktion beschreibt keinen aktuellen Tagespegel. `waterProfile` enthält die Stützpaare `[-z, NHN]`. Zwischen ihnen linear interpolieren und außerhalb den jeweiligen Randwert fortschreiben.

## Brücken

`bridges[].points` verläuft von West nach Ost auf der Deckachse, `pylons` gibt die Standorte einzelner Stiele auf Deckhöhe an. Die Achsen beschreiben die Bauwerke. Die zugehörigen `spans` umfassen zusätzlich die modellierten Rampen. Der Abstand zur Achse in der Tabelle gilt über dem Wasser. Links und rechts gelten in Blickrichtung nach Osten.

| Bauwerk | Abstand der Fahrlinie | Deckmaximum | Stiele | Intervall ca. |
| --- | --- | ---: | ---: | ---: |
| Flughafenbrücke | 17,1 m links, Nordseite | 20,6 m | 2 mittig | 4.668–6.952 m |
| Drehbrücke | 4,2 m links, Nordseite | 9,9 m | 0 | 16.764–16.868 m |
| Rheinbrücke Uerdingen | 11 m rechts, Südseite | 22,8 m | 4 | 17.764–18.903 m |

An der Flughafenbrücke fährt man auf dem Deich zuerst unter dem Deck durch und dann rechts auf die Rampe. Auf dem Rückweg geht es wieder unter dem Deck hindurch. Bei x ≈ −3946 und z ≈ −5049 beträgt der vertikale Abstand zur erhöhten Fahrlinie gut 8,1 m. Hier das Gelände auf der unteren Ebene halten. Tragwerk und Belag benötigen eigene Abstände. Die Rampe auf der Westseite ersetzt die enge Wendel durch einen weiten Bogen. Der Weg an der Uerdinger Brücke ist zur Freihaltung der Stiele geringfügig nach außen gerückt. Für einen breiten Spielbelag kann dort ein seitlicher Ausleger erforderlich sein.

## Herkunft und Grenzen

**Geodaten © OpenStreetMap contributors**, [Urheberrecht und Lizenz](https://www.openstreetmap.org/copyright). Die bearbeitete Geodatensammlung in [data.ts](./data.ts) und [water.ts](./water.ts) sowie die abgeleiteten Koordinatendaten stehen unter der [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Bei Veröffentlichung die [Attributionshinweise der OSMF](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines) beachten. In der App den OSM-Hinweis sichtbar verlinken und die abgeleitete Datenbank zugänglich machen.

- [BBBike Düsseldorf](https://download.bbbike.org/osm/bbbike/Duesseldorf/), lokales OSM-PBF, Replikationszeit 19.12.2026 00:00 UTC. Verwendet wurden u. a. [Rheinweg](https://www.openstreetmap.org/way/38571754), [Lohauser Deich](https://www.openstreetmap.org/way/48116993), [Flughafenbrücke](https://www.openstreetmap.org/way/369746032), [Langst](https://www.openstreetmap.org/way/54845383), [Nierst](https://www.openstreetmap.org/way/169583831), [Hafenradweg](https://www.openstreetmap.org/way/321033658), [Drehbrücke](https://www.openstreetmap.org/way/1086458720), [Rheinbrücke Uerdingen](https://www.openstreetmap.org/way/966760806), [Feldweg](https://www.openstreetmap.org/way/604068528), [Rheinuferweg](https://www.openstreetmap.org/way/81245261) und [Leinpfad](https://www.openstreetmap.org/way/29407769).
- Ufer aus den äußeren Wegen der OSM-Relationen [13897550](https://www.openstreetmap.org/relation/13897550), [13166883](https://www.openstreetmap.org/relation/13166883) und [13166884](https://www.openstreetmap.org/relation/13166884). Gepaarte Schnitte senkrecht zur geglätteten Flussachse. [Rheinhafen](https://www.openstreetmap.org/way/98044495) und [Wendebecken](https://www.openstreetmap.org/way/4088524) sind zusammengefasst. Kleine Buchten, Buhnen, Stege und Yachthäfen sind vereinfacht.
- Land NRW, Geobasis NRW, [DGM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dgm1_tiff/dgm1_tiff/) und [DOM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dom1_tiff/dom1_tiff/), [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0). GeoTIFF-Raster 1 m, ETRS89/UTM 32N, Kacheljahre 2022 und 2025. Bodenhöhen aus dem Geländemodell, Deckprofile und Pylonpositionen aus Schnitten durch das Oberflächenmodell. Wasserstände sind entlang des Flusses angenähert und über z interpoliert.

Die Stützpunkte sind die editierbare Quelle. Für den Rundenabschluss, die Brückenrampen, die Treppenlinie aus Feldwegen westlich von Mündelheim und den Haken an der Fähre wurden Radien und Verbindungen idealisiert. Die niedrigen Übergänge an der Schwarzbachmündung und am Fähranleger werden als Teil des Uferwegs geführt. Die Glättung verwendet periodische Gaußfilter mit 16 m horizontaler und 23 m vertikaler Standardabweichung bei 2 m Abtastung. Diese Indoor-Strecke eignet sich nicht zur Navigation im Straßenverkehr.

## Prüfung und Export

`npx vitest run src/long-course` prüft alle Kanten einschließlich der Rundengrenze, beide Fahrspuren, die zwei höhenversetzten Kreuzungen, die Orientierung der Uferpaare, den Anschluss des Hafens, die vier Wasserquerungen und den Abzweig von der B288. Für die App und die Tests werden keine externen Geodaten benötigt.

Der [JSON-Export](../../tools/long-course/export.mjs) liest die Laufzeitdaten mit Vite direkt aus dem Modul. Er schreibt alle Datenexports einschließlich `waterProfile` auf die Standardausgabe. Der optionale [Höhenvergleich](../../tools/long-course/check_heights.py) benötigt Python mit NumPy, pyproj und rasterio. Ohne weitere Argumente sucht er die Geobasis-Kacheln unter `~/.cache/fernkurs/nrw`, `~/.cache/rheinkurs` und `~/.cache/strom-relief/nrw`. Alternative Kachelordner können als Positionsargumente angegeben werden.

```sh
node tools/long-course/export.mjs | python3 tools/long-course/check_heights.py
```

Der absolute Höhenunterschied zum DGM1 betrug für 8.341 Fahrpunkte außerhalb der Brückenintervalle im Median 0,07 m, im 95. Perzentil 0,52 m. Für die Deckachsen lag der Median der Abweichung vom DOM1 bei 0,08 m an der Flughafenbrücke, 0,17 m an der Drehbrücke und 0,06 m an der Rheinbrücke Uerdingen. Die Werte zeigen die Übereinstimmung mit den zur Bearbeitung verwendeten Rastern. Sie sind keine unabhängige Vermessung.
