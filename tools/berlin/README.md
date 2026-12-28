# Gemeinsame Geodaten für die Havelrunde

Die Vorverarbeitung läuft unter Linux. Der Browser auf dem Mac braucht die hier beschriebenen Rohdaten nicht. Er greift während der Fahrt weder auf Kartenserver noch auf ein privates Tourenkonto zu.

## Quellen

- [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), Daten unter [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), [Berliner Auszug von Geofabrik](https://download.geofabrik.de/europe/germany/berlin.html) vom 26.12.2026 um 21:21 UTC. Der Ausschnitt `berlin-west.osm.pbf` umfasst 13,145° bis 13,33° Ost und 52,395° bis 52,543° Nord. Innerhalb des Rechtecks werden Wege und zugehörige Flächen durch `osmium extract -s smart` vervollständigt.
- [Geoportal Berlin · ATKIS DGM1](https://gdi.berlin.de/geonetwork/srv/api/records/fa02f9e1-a0df-3be1-b0aa-bc624c0c7ff5), Senatsverwaltung für Stadtentwicklung, Bauen und Wohnen. XYZ-Raster aus dem [Download-Dienst](https://gdi.berlin.de/data/dgm1/atom/0.atom), Jahrgang 2025, [DL-DE-Zero 2.0](https://www.govdata.de/dl-de/zero-2-0).
- [Geoportal Berlin · LoD2](https://daten.berlin.de/datensaetze/3d-gebaudemodelle-im-level-of-detail-2-lod-2-3c7c49af) ist eine eigene Quelle für Häuser und Dächer. Die Geländehöhen beschreiben den Boden unter Brücken und Gebäuden.

## Download und Prüfung

Aus dem Projektverzeichnis unter Linux mit Python 3.12, NumPy und osmium-tool 1.19.0. Der Projektcache liegt außerhalb des Worktrees. Für eine neue Umgebung lassen sich die im Skript vermerkten Python-Pakete auch über `uv run --script tools/berlin/prepare.py "$cache"` installieren.

```sh
cache="$HOME/.cache/strom-review/berlin-data"
"$cache/env/bin/python" tools/berlin/prepare.py "$cache"
"$cache/env/bin/python" tools/berlin/prepare.py "$cache" --verify --jobs 1
```

Der erste Aufruf lädt nur fehlende Quelldateien. Er vergleicht den Geofabrik-Auszug und alle 42 Höhenkacheln mit [inputs.sha256](inputs.sha256) und liest die Koordinaten im Original ein. Rund 1,5 GiB werden für die Eingabedateien, das Teilgebiet und die unkomprimierten Höhenfelder benötigt. Der zweite Aufruf arbeitet offline und vergleicht zusätzlich jeden Höhenwert der vorbereiteten Kacheln mit den Originalen. Die Reihenfolge und Lage der Zellmittelpunkte werden mitgeprüft.

Ältere Extrakte können vom Anbieter entfernt und Kacheln aktualisiert werden. Für denselben Stand in diesem Fall die gesicherten Ursprungsdateien verwenden. Bei einer Neubearbeitung die Quellen, die Prüfsummen und sämtliche davon abhängigen Strecken-, Karten- und Geländedaten zusammen erneuern. Rohdaten, Renderbilder, private GPS-Tracks und erzeugte Binärmodelle gehören nicht in Git.

## Koordinaten

Alle Berlin-Module haben einen eigenen Ursprung, unabhängig von den Rhein-Kursen. DGM-Kacheln verwenden ETRS89 / UTM 33N (EPSG:25833). Mit `pyproj.Transformer.from_crs(25833,4326,always_xy=True)` zuerst in Längengrad und Breitengrad umrechnen. Im Spiel liegen Osten auf der positiven x-Achse, Süden auf der positiven z-Achse und die Höhe über der simulierten Wasserfläche auf y.

```text
x = (lon - 13.25) * 67900
z = (52.49 - lat) * 111270
y = NHN - 29.38
```

Der Wasserspiegel von 29,38 m ist die gerundete Modellreferenz aus dem Höhenraster bei der Lieper Bucht. Er enthält keine aktuellen Pegeldaten. Die Höhe der Fahrbahn wird separat geglättet und über den Brücken ergänzt. Die Karte und das Höhenprofil zeigen denselben simulierten Kurs wie die Fahrphysik. Die Wegeauswahl ist für eine virtuelle Fahrt ausgelegt.

Die Kachel `dgm/DGM1_378_5814.npy` enthält 2.000 × 2.000 Float32-Höhen in Metern über NHN. Die Zelle `[0,0]` liegt bei Rechtswert 378000,5 und Hochwert 5814000,5. Die Zeilen laufen von Süd nach Nord, die Spalten von West nach Ost. Der lokale Wasserstand wird erst nach der Höhenabfrage abgezogen. So können Generatoren denselben Cache per `np.load(path, mmap_mode="r")` teilen.
