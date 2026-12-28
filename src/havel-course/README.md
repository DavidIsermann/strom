# Berlin · Grunewaldrunde

**22,13 km und 153 Höhenmeter** ab dem Westausgang von S Grunewald. Auf der Eichkampstraße geht es nach Südwesten, dann auf dem Königsweg und dem Kronprinzessinnenweg („Krone“) am Wald entlang. Die Runde biegt auf die Havelchaussee ein, führt hinunter zur Großen Steinlanke und über die Lieper Bucht zum Grunewaldturm. Nach Schildhorn und Rupenhorn geht es unter der Stößenseebrücke hindurch und über die Angerburger Allee wieder bergauf. Die Rückfahrt folgt der Schirwindter Allee, der südlichen Nebenfahrbahn der Heerstraße und den Radwegen an Jafféstraße und Messedamm. Über Messe Süd und die Eichkampstraße schließt sich der Kreis. Die AVUS bleibt neben der Strecke.

Die Strecke ist für die Indoor-Simulation gestaltet. Kurven, Fahrbahnbreiten und Brückenhöhen sind angenähert. Für die Navigation im Straßenverkehr ist sie ungeeignet.

## Einbau

[Das Modul](./index.ts) lädt keine externen Dateien. `project(lat, lon, y = 0)` nimmt WGS84-Koordinaten und eine bereits lokale Höhe entgegen. Alle Maße sind Meter. Es gilt `x = (lon − 13.25) × 67900` nach Osten, `z = (52.49 − lat) × 111270` nach Süden und `y = NHN − 29.38` nach oben. `waterLevelNHN(z)` liefert überall 29,38 m, den gemeinsamen Modellbezug an der Lieper Bucht.

- `route` ist die Fahrlinie mit 6.147 Punkten im Abstand von 3,59 bis 3,61 m. [Path](../world/path.ts) verbindet den letzten Punkt wieder mit dem ersten. Länge in 3D 22.130,42 m, kleinster diskreter Radius rund 22,6 m. Die Steigungen der Kanten liegen zwischen −7,06 % und +6,44 %.
- `segments` enthält Namen und Startindizes ab 0. Alle `from`- und `to`-Werte beziehen sich auf die kumulierten **3D-Meter** der fertigen Fahrlinie. `sections` deckt die ganze Runde lückenlos ab. Der Rechtsversatz ist in `route` enthalten. Zur Straßenmitte in Fahrtrichtung nach links versetzen.
- `landmarks` enthält Anker am Boden bzw. auf dem Wasser. Der Grunewaldturm steht etwa 89 m links der Fahrlinie. `westBank[i]` und `eastBank[i]` sind gepaarte Havelquerschnitte von Nord nach Süd. `basins` enthält die offenen Punktlisten für Stößensee und die Bucht östlich von Schildhorn. Zum Zeichnen jeweils den Ring schließen. Die Ufer sind für die Übersicht vereinfacht. Inseln wie Lindwerder fehlen als Aussparungen. Für das Gelände gelten die detaillierten Wassermasken des Geländemoduls.

| `kind`     | Abschnitt                         | Meter ab Start | Fahrlinie rechts der Achse | Belag links / rechts der Fahrlinie |
| ---------- | --------------------------------- | -------------: | -------------------------: | ---------------------------------: |
| `urban`    | Eichkampstraße                    |          0–382 |                     0,75 m |                      3,00 / 1,50 m |
| `krone`    | Königsweg und Krone               |      382–6.653 |                     0,75 m |                      3,15 / 1,65 m |
| `chaussee` | Havelchaussee                     |   6.653–16.133 |                     2,05 m |                      5,80 / 1,70 m |
| `urban`    | Angerburger Allee bis S Grunewald |  16.133–22.130 |                     0,75 m |                      3,00 / 1,50 m |

An der Havelchaussee wechselt der Versatz mit einer kubischen Übergangsfunktion über jeweils etwa 25 m vor und nach der Grenze. Die Breiten sind Modellmaße. Einige reale Radwege im Stadtteil sind deutlich schmaler.

## Profil und Bauwerke

Der Abschnitt **Willi** beginnt bei km 10,102 an der Lieper Bucht auf 32,35 m NHN. Bis zur Marke **Grunewaldturm** bei km 11,290 steigt die Fahrbahn um 47,6 m auf knapp 80 m NHN. Das ergibt auf 1.188 m rund 4,0 % im Mittel und gut 6 % in der steilsten Passage. Die Kuppe liegt wenige Meter hinter der Marke. Das Profil folgt der Straße. Die Höhe des Turmstandorts und Höhenangaben zum Gipfel sind eigene Größen.

`bridges` enthält die Achsen der drei befahrenen Spieldecks in Fahrtrichtung, jeweils 0,75 m links der Fahrlinie und mit leerem `pylons`-Array. `spans` schließt jeweils zwei zusätzliche Fahrpunkte an beiden Enden ein. So bleibt das Gelände bis zu den Widerlagern auf der unteren Ebene. Bei `underpasses` liegt die Fahrbahn unten.

| Bauwerk           | Intervall in m | Ebene der Runde                    | Fahrhöhe etwa in m NHN |
| ----------------- | -------------: | ---------------------------------- | ---------------------: |
| Stößenseebrücke   |  15.560–15.589 | Havelchaussee unter der Heerstraße |                   32,7 |
| Heerstraßenbrücke |  19.211–19.293 | über den Gleisen                   |                   61,1 |
| Jafféstraße       |  20.536–20.575 | über dem Fußweg                    |                   57,2 |
| Messedamm         |  20.777–20.842 | über den Gleisen parallel zur AVUS |                   53,5 |

## Erzeugung und Prüfung

1. [Die Wegliste](../../tools/havel-course/itinerary.py) führt 74 OSM-Wege in Fahrtrichtung auf. Ein Minus dreht die Knotenreihenfolge um. Der [Generator](../../tools/havel-course/generate.py) prüft Wegklasse, Oberfläche, Zugangs- und Einbahnangaben und verbindet die Wege an gemeinsamen Knoten. Die ursprüngliche Schleife umfasst 486 verschiedene Knoten. Die Segmentmarken beziehen sich auf diese Knoten.
2. An sechs engen Abbiegungen ersetzen tangential anschließende Kreisbögen mit 26 bis 30 m Radius die kleinteiligen Abzweige. Nach Abtastung im Meterabstand folgt eine periodische Gaußglättung mit σ = 10 m. Die Kurve an der Jafféstraße rückt lokal bis zu 5,2 m nach Osten, damit die modellierte Fahrbahn die benachbarte Waschanlage freilässt. Danach folgen Rechtsversatz und erneute Abtastung.
3. Das Berliner DGM1 liegt in ETRS89 / UTM 33N. Für die Höhenabfrage wird die Transformation EPSG:25833 → EPSG:4326 mit `always_xy=True` rückwärts angewandt. Die 2.000 × 2.000 Rasterwerte je Kachel liegen auf Meterzellmitten, Zeile 0 im Süden, Spalte 0 im Westen. Bilineare Interpolation berücksichtigt den Versatz von 0,5 m und benachbarte Kacheln.
4. Über Gleisen und Fußweg wird zwischen den Medianhöhen der Zufahrten 10 m vor und 12 m hinter den OSM-Deckgrenzen interpoliert. Die ausgerundete Kehre zur Angerburger Allee schneidet eine Böschung. Dort verbinden 90 m Interpolation die beiden Zufahrten. Ein periodischer Median über neun Werte und ein Gaußfilter mit σ = 24 m glätten das Höhenprofil einschließlich der Startlinie.
5. [data.ts](./data.ts) speichert 2.049 Koeffiziententripel eines periodischen kubischen B-Splines in Zentimetern für x und z und Millimetern für y. Das Modul wertet drei Punkte pro Intervall aus. Die eingetragenen Indizes werden erst danach durch `Path.distances` in Meter umgerechnet.

Die [Vitest-Prüfungen](./index.test.ts) benötigen keine Rohdaten. Sie prüfen unter anderem 19 Kontrollpunkte der ursprünglichen Achsen samt DGM-Höhen, Fahrtrichtung, Rechtsversatz, die Rundengrenze, das Profil am Willi und die Brücken. Eine simulierte Fahrt mit 200 W und 82 kg Gesamtmasse nutzt die Fahrphysik der App.

```sh
npx vitest run src/havel-course
cache="$HOME/.cache/strom-review/berlin-data"
mkdir -p "$cache"
node tools/havel-course/export.mjs > "$cache/course.new.json"
```

Der [JSON-Export](../../tools/havel-course/export.mjs) liest das TypeScript-Modul über Vite und gibt die tatsächlichen Laufzeitdaten aus. Nach Prüfung die neue Datei im Cache in `course.json` umbenennen. Die anderen Module lesen dadurch nur vollständige Exporte.

Für die Neuerzeugung unter Linux oder Mac die Eingangsdaten einmal mit dem zentralen [Berlin-Werkzeug](../../tools/berlin/prepare.py) außerhalb des Repositories bereitstellen. Es benötigt die Osmium-Kommandozeile. Die Python-Werkzeuge enthalten Abhängigkeitsversionen für `uv run` und laufen auch direkt mit der vorbereiteten Python-3.12-Umgebung im Cache.

```sh
cache="$HOME/.cache/strom-review/berlin-data"
uv run --python 3.12 tools/berlin/prepare.py "$cache"
uv run --python 3.12 tools/havel-course/generate.py --cache "$cache" --check
node tools/havel-course/export.mjs | uv run --python 3.12 tools/havel-course/validate.py --cache "$cache"
```

Ohne `--check` schreibt der Generator die Quelldaten neu. Die [Geometrieprüfung](../../tools/havel-course/validate.py) vergleicht den exportierten Kurs mit den Eingängen. Mit `--footprints "$cache/havelstadt-footprints.json"` prüft sie zusätzlich die lokalen LoD2-Grundrisse. Bei geändertem OSM-Stand die Knoten, Fahrtrichtungen und Kontrollpunkte neu prüfen.

Bei der Prüfung am 27.12.2026 lagen 95 % der Fahrpunkte höchstens 2,25 m von den OSM-Achsen entfernt. Der größte Abstand von 18,24 m liegt in der Kehre zur Angerburger Allee. Die geschlossene Linie hat keine Selbstkreuzung. Der kleinste Abstand zu Autobahnachsen einschließlich der Zu- und Abfahrten betrug 15,01 m, zu den 9.721 geprüften Gebäudegrundrissen 5,82 m. Außerhalb der drei `spans` betrug die absolute Höhenabweichung bei 6.092 Punkten im Median 0,029 m, im 95. Perzentil 0,139 m und in der Kehre maximal 1,49 m. Der Vergleich mit den Eingangsdaten misst die Auswirkungen der Bearbeitung. Eine unabhängige Vermessung liegt nicht vor.

## Herkunft und Lizenz

**Geodaten © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright)**. Die bearbeitete Geodatensammlung in der Wegliste, den generierten Quelldaten und den Kontrollpunkten sowie die daraus exportierten Geodaten stehen unter der [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Bei Veröffentlichung die Quellenangabe in der App verlinken, die bearbeitete Datenbank zugänglich machen und die [Attributionshinweise der OSMF](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines) beachten.

- [Geofabrik Berlin](https://download.geofabrik.de/europe/germany/berlin.html), Abruf am 27.12.2026, Replikationszeit 26.12.2026 um 21:21:21 UTC. Ausschnitt `berlin-west.osm.pbf` mit Begrenzung `13.145,52.395,13.33,52.543`. Unter anderem [Königsweg](https://www.openstreetmap.org/way/4420987), [Krone](https://www.openstreetmap.org/way/50830991), [Havelchaussee am Willi](https://www.openstreetmap.org/way/682466008), [Radweg Jafféstraße](https://www.openstreetmap.org/way/1082401433), [Havel](https://www.openstreetmap.org/way/190604560), [Lieper Bucht](https://www.openstreetmap.org/way/157043658) und [Stößensee](https://www.openstreetmap.org/way/20447324). Auswahl, Projektion, Versatz, Glättung, Höhenzuordnung und Ufervereinfachung am 27.12.2026.
- Geoportal Berlin, Senatsverwaltung für Stadtentwicklung, Bauen und Wohnen, [ATKIS® DGM mit 1 m Rasterweite](https://gdi.berlin.de/view/dgm1), [Download und Metadaten](https://gdi.berlin.de/data/dgm1/atom), [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0). Abruf der XYZ-Kacheln am 27.12.2026. Eingangsdaten und Prüfsummen verwaltet das zentrale Berlin-Werkzeug.
- [Komoot](https://www.komoot.com/de-de/highlight/370870) und [quaeldich](https://www.quaeldich.de/paesse/willi/) dienten als Anregung zur Streckenwahl. Verlauf und Profil wurden ausschließlich aus OSM und DGM1 aufgebaut. Es wurden keine fremden oder privaten Fahrspuren übernommen.
