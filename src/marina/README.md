# Marina Düsseldorf am Handelshafen

`createMarina(course: Circuit, ground: (x: number, z: number) => number): Stage`
ist synchron. In `urban(course)` einmal `createMarina(course, ground.ground)` in
die Stage-Liste aufnehmen. Einbindung und Kamera bleiben bei der Hauptszene.
Die Stage nutzt den vorhandenen ebenen Wasserspiegel bei `y = 0` und benötigt
weder eine eigene Wasserfläche noch Downloads.

## Lage und Grenzen

Die sieben Querstege liegen zwischen Gehry und Rheinturm. Der äußere Stegfuß
bei `x = −866,6`, `z = 1.488` ist der lokale Ursprung. Ein Meter entlang des
Hauptstegs nach Nordosten entspricht ungefähr `(+0,866, −0,5)` im x/z-System
des Kurses. Die Querstege laufen nach Nordwesten. Die achteckige Hafenmeisterei
liegt bei rund `(−806, 1.420)`. Am östlichen Ende stehen die Plattform mit
Pavillon und ein historisch gestalteter Zweimaster. Die Belegung ist ein
Entwurf mit 13 Slups, 34 Motorbooten und dem Zweimaster. Bootslängen,
Farben, Tuch, Ausrichtung und freie Plätze sind reproduzierbar.

Der [Kurs](../course/README.md) biegt früher ab als der Weg um die reale
Hafenspitze. Der [Geländebau](../../tools/terrain/README.md) verbreitert den Kai
unter der Kurve. Dadurch läuft die Fahrbahn über den kartierten zweiten Steg
und trennt die Liegeplätze in zwei Wasserflächen. Der zweite Steg liegt deshalb
23 m weiter westlich entlang der Stegachse. Die Längsstege sind geteilt und
um rund 7 bis 10 m vom südlichen Kai abgerückt. Stahlpfähle führen die
Schwimmpontons. Es gibt keine Landgangsbrücke über die Strecke. Der Abstand
der Liegeflächen zur Fahrlinie beträgt im Test mindestens 12 m.

Vor dem Aufbau prüft die Stage in einem Raster von höchstens 1 m alle
Pontons und Liegeplätze einschließlich Innenflächen. Bei einer Bodenhöhe
ab −0,65 m oder einer ungültigen Messung entfällt die betroffene Gruppe.
Das Basismodell enthält hier Land. Dann entfallen alle Gruppen ebenso wie auf
`long`. Für die vollständige Anlage sind die passenden lokalen Geländedaten
für `city` bzw. `north` und die Materialien des Geländes erforderlich.

## Sicht aus dem Sattel

Geprüft mit der regulären Fahrkamera in Chrome bei 1.440 × 810 auf Linux.
Alle Entfernungen zählen ab Burgplatz. Bäume, Laternen und der Fahrer
verdecken je nach Einstellung Teile des Beckens.

| Fahrmeter | Kamera | Beobachtung |
| --- | --- | --- |
| 1.160–1.370 | chase, cockpit | Links erscheinen zunächst Mastspitzen, Wanten und das Dach der Hafenmeisterei. |
| 1.500–1.530 | chase | Die westlichen Masten wandern vor die Gehry-Bauten. Die Kurve verdeckt noch die Rümpfe. |
| 1.545–1.560 | wide, chase, side | Rechts ist die Einfahrt mit Motorbooten, Slups und Schwimmstegen zu sehen. |
| 1.590 | side | Blick auf den weißen Zollhof, die Stege liegen außerhalb des Bilds. |
| 1.620–1.670 | cockpit, chase | Links öffnet sich die Sicht in das innere Becken bis zur Plattform und zum Zweimaster. |
| 1.710–1.750 | cockpit | Die letzten Liegeplätze wandern links aus dem Bild. |

Für die Wasserkontakte ist keine Absenkung nötig. Für eine frühere Sicht auf
Kajüten müsste die Hauptszene die Böschung bearbeiten. Bei 1.250 m liegt
die Oberkante bei etwa `(−681, 1.322)` auf `y ≈ 8,1 m`, ungefähr 1,4 m über
der günstigsten Sichtlinie der Verfolgerkamera zur Bootsmitte auf 1,5 m.
Bei 1.295 m beträgt die Differenz bei `(−718, 1.338)` etwa 1,9 m. Das sind
Stichproben des Höhenfelds. Ein flächiges Absenken würde den Charakter der
hohen Kaimauer verändern. Der beste Blick ohne Geländeänderung liegt bei
1.545 m in der weiten Ansicht und bei 1.620 m im Cockpit.

## Blaue Stunde

Bei `setDusk(true)` leuchten einzelne Kajüten, die achteckige Hafenmeisterei und der Pavillon. Niedrige warme Leuchtstreifen sitzen unter den blauen Kappen der Stromsäulen und verschwinden zusammen mit den Stegdetails. Weiße Lichtpunkte an ausgewählten Mastspitzen, darunter beide Masten des Zweimasters, folgen dem Schwell. Die Auswahl der beleuchteten Boote ist ein reproduzierbarer Entwurf. Die [Lichtkoordinaten für das Wasser](../riverlife/README.md#blaue-stunde) enthalten bereits die Drehung und Spiegelung der Marina. Bei trockengefallenem Becken bleibt der Puffer leer.

## Darstellung und Kosten

Die Geometrie entsteht aus eigenen Spanten, Aufbauten, Takelagen und
Stegelementen. Die gemeinsamen Grundformen und das Glasmaterial kommen
aus [riverlife](../riverlife/geometry.ts). Pro Gruppe werden die Geometrien
einmal zusammengeführt. Ein zweites Netz trägt weiche Kontaktschatten auf
dem Wasser. Das Material animiert Hub und Rollen am jeweiligen Liegeplatz
mit der Simulationszeit. Die Festmacher bleiben am stegseitigen Ende fixiert.
Der Hub beträgt höchstens 3,4 cm, der Rollwinkel etwa 0,46 Grad. Die
vereinfachte [Wasserspiegelung](../flusslicht/silhouettes.ts) übernimmt
die Ruhelage. Es gibt keinen zusätzlichen Schattenkartenpass.

- Drei Gruppen mit eigener Frustumprüfung. Ab 295 m zum Gruppenmittelpunkt
  bleibt die Gruppe aus, weil grobe Geländedreiecke den Kai verbreitern können.
  Ab 143 m zur Begrenzungskugel entfallen Kleinteile über den Indexbereich,
  ab 185 m auch der Kontaktschatten.
- Bei voller Detailstufe sind es zusammen 72.588 Dreiecke in sechs Aufrufen.
  In der blauen Stunde kommt ein Aufruf für bis zu 29 Lichtpunkte hinzu.
  Eine gleichzeitige Spiegelaufnahme kommt auf bis zu drei weitere Aufrufe
  und 11.598 Dreiecke. Das sind Obergrenzen der Marina allein.
  Eine Laufzeitmessung auf Apple M1 steht aus.
- `dispose()` entfernt die Gruppe, leert sie und gibt die Geometrien und
  Materialien frei. Die Spiegelgeometrien gehören wie bei anderen Schiffen
  dem Wassermodul.

## Reproduzieren

```sh
npm run typecheck
npx vitest run --maxWorkers=1 src/marina src/flusslicht/flusslicht.test.ts
MARINA_TERRAIN=1 npx vitest run --maxWorkers=1 tools/marina/terrain.test.ts
node tools/marina/views.mjs city 1230 1500 1545-wide 1560-side 1620-cockpit 1655 1710-cockpit-sunset
node tools/marina/views.mjs north 1160 1370-cockpit 1545-wide 1590-side 1640 1660-cockpit-sunset
node tools/marina/views.mjs fallback 1270 1545-wide 1655 1670-cockpit
node tools/marina/views.mjs north-fallback 1545-wide 1620-cockpit
```

Der optionale Geländetest liest `public/terrain/{rhine,north}.bin` und prüft das
gerenderte Netz samt Höheninterpolation alle 5 Fahrmeter zwischen 950 und
2.200 m. Er prüft zusätzlich die Sichtlinien vom Fahrer über die Böschung.
Die Fahrprüfung braucht lokal installiertes Chrome. Die Cache-Unterordner
von `~/.cache/strom-assets/` können unter `public/` verlinkt werden.
Das Skript bindet die Stage bei Bedarf nur im Vite-Testserver ein und
prüft die Liegeflächen gegen Fahrbahn, Landmarken und Stadtgeometrien
einschließlich der geladenen Uferfassaden. `fallback` und `north-fallback` blockieren die
Geländedatei. Die Bilder landen unter `~/.cache/rhein-marina/`.

## Quellen

- Geodaten © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright),
  [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Die bearbeiteten
  Stegkoordinaten in [layout.ts](./layout.ts) unterliegen ebenfalls der ODbL.
  Lokaler [BBBike-Auszug](https://download.bbbike.org/osm/bbbike/Duesseldorf/)
  des Kurses vom 19.12.2026. Abgeglichen wurden der
  [Hauptsteg](https://www.openstreetmap.org/way/142058416), die Querstege
  122930193, 122930194, 122930198, 122930355, 122930357, 122930356 und
  122930161, die [Hafenmeisterei](https://www.openstreetmap.org/way/418318312)
  und die [Plattform](https://www.openstreetmap.org/way/1011858477).
- Land NRW, Geobasis NRW, [digitale Orthophotos](https://www.wms.nrw.de/geobasis/wms_nw_dop?service=WMS&version=1.1.1&request=GetCapabilities),
  Layer `nw_dop_rgb`, [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0).
  Für die Sichtprüfung diente ein [Ausschnitt am Rheinturm](https://www.wms.nrw.de/geobasis/wms_nw_dop?service=WMS&version=1.1.1&request=GetMap&layers=nw_dop_rgb&styles=&srs=EPSG:4326&bbox=6.756657101865136,51.21642696629213,6.762109038737446,51.219123595505614&width=1520&height=1200&format=image/jpeg).
- Fotos und Beschreibung der Stahlpfähle bei [Marina Düsseldorf](https://www.marina-duesseldorf.de/),
  [Abendansicht und achteckiges Büro](https://www.medienhafen-dus.de/mitglieder/marina-duesseldorf)
  und [historischer Zweimaster](https://www.marina-duesseldorf.de/hafen-news).
  Diese Bilder dienten ausschließlich als Referenz. Das Modul enthält keine
  fremden Modelle, Logos, Bilddateien oder Tonspuren.
