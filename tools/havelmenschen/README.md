# Prüfung auf der Berliner Runde

Die Modultests unter `src/havelmenschen` brauchen nur das Repository.
Die zusätzlichen Prüfungen hier sind für den integrierten Berlin-Stand mit
den Nachbarmodulen und den lokalen Berliner Daten gedacht. Aus dem Projektordner
mit Node 22+ und den installierten Projektabhängigkeiten ausführen.

```sh
export BERLIN_DATA="$HOME/.cache/strom-review/berlin-data"
export STROM_ASSETS="$HOME/.cache/strom-assets"
nice -n18 node tools/havelmenschen/audit.mjs
nice -n18 node tools/havelmenschen/export.mjs "$BERLIN_DATA"
nice -n18 "$BERLIN_DATA/env/bin/python" tools/havelmenschen/obstacles.py "$BERLIN_DATA"
nice -n18 node tools/havelmenschen/review.mjs 4302_1_5_38 1965_4_3_31 22063_2_4_37
```

Die Stage-Verzeichnisse lassen sich für einen Vergleich vor der Integration
mit `EICHKAMP_DIR`, `HAVELBRUECKEN_DIR`, `AVUS_DIR`, `GLEISBOGEN_DIR`,
`SCHMETTERLING_DIR` und für Bilder mit `WALDGRUND_DIR` angeben.
Jeder Pfad bezeichnet den Ordner mit der jeweiligen `index.ts`.
Die Spielimplementierung selbst hat keine solchen Abhängigkeiten.

## Dreiecke und Sichtkosten

`audit.mjs` baut die Landschaft zweimal mit dem echten Kurs auf, einmal ohne
optionale Pakete und einmal mit DGM1, LoD2 und den Porträtgeometrien aus
`STROM_ASSETS`. Es liest `lights.json`, `lights-fallback.json` und
`havelbruecken-lamps.json` aus `BERLIN_DATA`. Der Test bricht bei ungewolltem
Fallback oder unterschiedlichen horizontalen Pfaden ab. Bei der reinen
Geometrieprüfung ersetzen leere Texturen die Wald- und Blattatlanten
sowie die Porträtbilder. Chrome verwendet die echten Texturen.

- `tools/clearance/passages` schneidet die statischen Dreiecke einschließlich
  der Parkbuchten mit 1,10 m breiten Korridoren von 11,6 cm bis 2,08 m Höhe.
  Je Abschnitt kommen an beiden Enden 32 cm hinzu. Der Untergrund, die belegten
  Sitze und die Stützflächen werden gesondert behandelt. Die sechs Kfz-Spuren
  von Eichkamp werden im Meterraster mit den Wegpunkten verglichen.
- Strahlen prüfen an den Wegpunkten die Höhe des Bodens, der Wege und der
  darüberliegenden Gehwegplatten. `VERBOSE=1` meldet Abweichungen ab 2,9 cm.
  Die Toleranz beträgt 6 cm. Bei starkem Quergefälle kann die Schuhspitze
  zusätzlich von der geplanten Stehhöhe abweichen.
- Für Vegetation prüft das Skript die tiefen Eckpunkte naher Waldinstanzen
  einschließlich Stammkrümmung und maximaler Windamplitude. Das ist eine
  Stichprobe der Meshoberfläche. Masten werden entlang der ganzen Linie geprüft.
- Pro Kursstützpunkt wird die Stage bei 8 m/s aktualisiert. Gemeldet werden
  die Maxima der aktiven Meshes, Dreiecke und Schattenwerfer vor Kameraschnitt
  für diese Fahrt. Das misst keine Bildrate auf dem M1.

## Kartenabgleich und Übergabe

`export.mjs` schreibt nur horizontale Positionen in `havelmenschen-paths.json`
und Kräutersperren in `havelmenschen-ground.json` im angegebenen Verzeichnis.
`obstacles.py` verwendet Python mit Osmium und Shapely 2. Es liest außerdem
`berlin-west.osm.pbf` und `havelstadt-footprints.json`. Es prüft die Polylinien
gegen Zäune, Mauern, Tore, Baumstandorte und Hausumrisse, auch wenn sie in der
Szene fehlen. Mindestabstände sind 82 cm für Barrieren, 1,15 m für Bäume
und Hecken, 2,15 m für Gebäude und 1,40 m zwischen unabhängigen Gruppen.
Quelle der Kartendaten ist OpenStreetMap (© OpenStreetMap-Mitwirkende, ODbL 1.0).
Die Rohdaten und Ausgaben bleiben im lokalen Cache.

## Sichtprüfung

`review.mjs` bündelt die Testszene mit Vite im Speicher und bedient alle
Anfragen direkt in einem einzelnen Headless-Chrome. Es öffnet keinen Server.
Standardmäßig werden dieselben Ansichten in beiden Geländemodellen aufgenommen.
`MODES=dgm` oder `MODES=base` beschränkt die Auswahl. Bilder stehen unter
`~/.cache/strom-review/havelmenschen/`. Die Testszene zeigt Laufwege und lokale
Ausstattung ohne Radverkehr, Wasserspiegel und das zentrale Straßenlicht.

Das Format einer Aufnahme ist `Gruppe_Sekunden_Rückstand_Bildwinkel_Seite_Licht`,
etwa `390.86_5_4_36_0_sunset` für die Bank. Nur die Gruppennummer ist nötig.
Die Kamera steht 1,57 m über der Fahrspur, der seitliche Versatz ist in Metern
nach rechts positiv. Lichtwerte sind `day`, `sunset` und `dusk`.
