# Schilf an der Berliner Havel

[createSchilf](../../src/schilf/index.ts) baut synchron eine `Stage` im
untransformierten Berliner Koordinatensystem. Einmal beim Weltaufbau mit
`circuits.havel` und dem fertigen Bodensampler aufrufen, z. B. nach Havelwind.

```ts
import { createSchilf } from '../schilf'

stages.push(createSchilf(course, ground))
```

- `update(x, z, timeSeconds)` erhält Fahrerposition und absolute Simulationszeit.
  Die Stage unterstützt Sprünge, Pausen und den Rücksprung zum Start.
- `setDusk(enabled)` wechselt die Blattfärbung auch im Stand. Die Materialien
  empfangen das Umgebungslicht und die Schatten der Welt.
- `dispose()` entfernt die Gruppe, leert den lokalen Cache und gibt Geometrien,
  Materialien und den prozeduralen Atlas frei. Keine weiteren Laufzeitdateien,
  Anfragen, Pakete, Wasseränderungen oder zusätzlichen Stege und Boote.

## Lage und Gestaltung

Die [2.135 Pflanzflächen](../../src/schilf/banks.json) enthalten je
`[x, z, Radius, Typ]` in Dezimetern, von Süden nach Norden sortiert.
Es gelten `x = (lon - 13.25) * 67900`, `z = (52.49 - lat) * 111270` und
`y = NHN - 29.38` in Metern. Die Stationierung folgt der dreidimensionalen
Strecke. [survey.py](./survey.py) rechnet bei der Projektion zwischen
horizontaler Bogenlänge und Fahrmetern um. Es wählt Ufer zwischen 8.100 und
10.150 m sowie 13.400 und 15.832 m innerhalb des Abschnitts 7.600–15.880 m.

| Typ | Flächen | Ausprägung |
| --- | ---: | --- |
| 0 | 231 | Einzelne Schilf- und Rohrkolbenhorste an geschützten Uferkanten |
| 1 | 288 | Dichtere Gruppen an vier kartierten Röhrichten |
| 2 | 1.426 | Niedrige Gräser, Seggen, vereinzelte Blüten im Unterwuchs |
| 3 | 139 | Weidengebüsch mit niedrigerem Krautsaum |
| 4 | 51 | Kleine Gruppen gekerbter Schwimmblätter im Flachwasser |

Die vier Röhrichte sind die OSM-Wege [220388458](https://www.openstreetmap.org/way/220388458),
[220388464](https://www.openstreetmap.org/way/220388464),
[570245809](https://www.openstreetmap.org/way/570245809) und
[570245810](https://www.openstreetmap.org/way/570245810).
Uferlinien und Inseln kommen aus der [Gewässerauswahl von Havelwind](../havelwind/generate.py).
Wuchsdichte, einzelne Arten und ihre Verteilung sind gestalterische Annahmen.
Die freien Strandflächen an der Großen Steinlanke, der Radfahrerwiese und
der Lieper Bucht bleiben erhalten. Am Stößensee liegen kleine Bestände vor
allem in Lücken zwischen den Anlagen.

Der Generator reserviert die Straßenbreite samt Bankett, kartierte Wege,
Zufahrten, Parkplätze, Stege, Liegeplätze, Fahrspuren mit Wenderadien,
die Fährrampe, LoD2-Grundrisse mit Puffer, Baumstämme und Sträucher.
Er nutzt [havelSites](../../src/world/havelSites.ts) beider Gelände für
Brücken, Karlsberg, Wege, Lampen und Personen. Die Pflanzkreise umfassen
auch die ausgelenkten Spitzen. Die 14 [Blickachsen](../havelwind/sightlines.py)
bleiben beidseitig auf 2,25 m frei von hohem Bewuchs. Auf Höhe des
Fährstegs bei 9.795 m bleiben Lücken zwischen den Horsten und der Blick
zu den Booten. Am Schildhorn begrenzt die Kuppe die Sicht. Die Einmündung
im Abschnitt 13.544–13.567 m spart auch den neuen Gehweg aus. Der erneute
Abgleich mit beiden Geländen schließt dort vier niedrige Pflanzflächen aus.

### Blick unter der Stößenseebrücke bei 15.545 m

Das [Fischereiamt](https://www.openstreetmap.org/way/96305690) hat im
Havelstadt-Modell `DEBE04YY500005ou` bereits einen bis auf y = −4,12 m
reichenden Sockel. Die Südwestecke liegt bei x = −2.362,26 und z = −2.202,84 m.
Das [eigene Modell mit Hof](../../src/schilf/README.md) ersetzt die
allgemeine LoD2-Fassade und hält sich an diesen Grundriss.
Im DGM und im Sommerluftbild ist südlich der Fassade ein schmaler Einschnitt
zu erkennen. Die [niedrige Kaimauer](../../src/schilf/quay.ts) folgt seiner
Gegenseite und knickt zum Land ab. Der Abstand zur Fassadenebene beträgt
mindestens 5,27 m. Der Bereich unmittelbar vor dem Haus bleibt offen.

Klinkerfarbe, Abdecksteine und Profil sind angenähert. Die Oberkante folgt
dem Landniveau mit Begrenzung auf etwa 1,35–1,62 m über Wasser. Der Fuß ist
in beiden Geländen eingegraben. Bei ungeeigneten Land- oder Wasserproben
entfällt die Mauer. Das Gelände und die Gebäude werden dabei nie versetzt.

## Darstellung und Last

Für jede Pflanze prüft [growth.ts](../../src/schilf/growth.ts) die Mitte
und vier Bodenproben am Fuß. Auf steilen oder stark geknickten Dreiecken
entfällt sie. Schilf steht bei −0,61 bis +0,29 m, Landpflanzen ab +0,09 m.
Schwimmblätter benötigen mindestens 19 cm Wassertiefe und liegen knapp über
dem Spiegel. Die Wurzeln folgen der Hangneigung und reichen 20,5 cm in den
Boden. Der Vergleich mit den gröberen Dreiecken bei 1, 2, 4 und 8 m
Gitterabstand verkürzt bei Höhenkonflikten die Sichtweite.

Zwei gebogene Fächer je Horst nutzen einen eigenen 512²-Atlas mit Mipmaps,
vormultiplizierten Farbrändern und Alpha-to-Coverage. Ohne MSAA greift ein
fester Ausschnitt. Die Pflanzen schreiben Tiefe. Blattfalten, abgedunkelte
Ansätze und innere Triebe geben Eigenschattierung ohne weiteren Schattenpass.
Die Spitzen bewegen sich im Wind, die Füße bleiben fest. Nur in der Nähe
werden Instanzen erzeugt. Die Puffer ändern sich nach zwei Metern Bewegung,
die Licht- und Windparameter mit jedem Aufruf.

| Gelände | Wurzel- und Blattproben im gerenderten Gelände | Höchste Dreieckszahl | Bei Fahrmeter | Aufrufe maximal |
| --- | ---: | ---: | ---: | ---: |
| DGM1 | 43.114 | 19.851 | 9.778 | 3 |
| Basis | 37.875 | 19.320 | 9.780 | 3 |

Die Messung erfasst alle 2,1 m der ganzen Runde alle aktiven Geometrien vor
dem Kamera-Culling. Sie zählt auch die sichtbaren Teile der Kaimauer und
des Fischereiamts in der Untergruppe mit. Der Test begrenzt die Spitzen auf
drei Aufrufe und weniger als 25.000 Dreiecke. Zu den Sperrflächen verbleiben
mindestens 34 cm. Die kleinste Distanz zur Straße beträgt 5,74 m nach
Abzug von 6,63 m für Fahrspurversatz,
halbe Fahrbahn und Bankett. In den 42 geprüften Ansichten je Gelände lag der
größte Höhenverlust unter dem Pflanzenansatz bei 14 cm. Die Messung umfasst
den Übergang zwischen den Geländestufen. Das sind Geometrieprüfungen, die
Bildrate auf dem M1 bleibt separat zu messen.

## Prüfen und neu erzeugen

Die vier Modultests laufen ohne Geodatenpaket. Für die beiden zusätzlichen
Geländetests braucht es das [Geländepaket](../havel-terrain/README.md).
`SCHILF_SURVEY` exportiert optional die aktuellen Sperrflächen aus beiden Läufen.
Für die Reproduktion unter Linux kommen der Berliner Kurs-Export `course.json`,
`berlin-west.osm.pbf`, [havelstadt-footprints.json](../havelstadt/README.md)
und die vorbereitete Python-Umgebung hinzu. Bei Änderungen der Welt zuerst
beide Tests laufen lassen, dann den Generator ohne `--check` ausführen und
alle Prüfungen wiederholen. Die JSON-Datei gehört zum Modul, der Export bleibt
außerhalb des Repositories.

```sh
export STROM_ASSETS="$HOME/.cache/strom-assets"
export CACHE="$HOME/.cache/strom-review/berlin-data"
export STROM_REPORT="$HOME/.cache/strom-review/schilf"
mkdir -p "$STROM_REPORT"
export SCHILF_SURVEY="$STROM_REPORT/scene.json"
nice -n 12 npm run typecheck
nice -n 12 npx vitest run --maxWorkers=1 src/schilf tools/schilf --silent=false
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 OSMIUM_POOL_THREADS=1 PYTHONDONTWRITEBYTECODE=1
nice -n 15 "$CACHE/env/bin/python" tools/schilf/survey.py "$CACHE" "$SCHILF_SURVEY" --check
```

Sichtkontrolle mit eingebauter Stage in einer lokalen Kopie der Berliner Welt.
Für den zweiten Durchgang in dieser Kopie in `havel-terrain/prepare.ts`
vor `fitRoad` das Basisfeld über `fallback(route)` wählen.

```sh
export SOFTWARE=1 CHROME=chrome COURSES=havel WIDTH=1088 HEIGHT=640 DPR=1
STROM_REPORT="$STROM_REPORT/final" STATIONS="9795 15545 15255 13460 14410 8349" nice -n 16 node tools/rides/run.mjs
STROM_REPORT="$STROM_REPORT/abend" LIGHT=dusk STATIONS="9795 15545 15360" nice -n 16 node tools/rides/run.mjs
```

## Quellen und Lizenz

- © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright),
  [Geofabrik Berlin](https://download.geofabrik.de/europe/germany/berlin.html),
  Stand 26.12.2026. Die bearbeiteten Geodaten einschließlich `banks.json`
  stehen unter [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
  Die verlinkte OSM-Attribution in der App beibehalten.
- Geoportal Berlin, Senatsverwaltung für Stadtentwicklung, Bauen und Wohnen,
  [ATKIS DGM1](https://daten.berlin.de/datensaetze/atkis-dgm-digitales-gelandemodell-fa02f9e1),
  [TrueOrthophotos Sommer 2025, DOP20RGBI](https://daten.berlin.de/datensaetze/digitale-farbige-trueorthophotos-sommer-2025-truedop20rgbi-wms-d714b73c)
  und [3D-Gebäudemodelle LoD2](https://daten.berlin.de/datensaetze/3d-gebaudemodelle-im-level-of-detail-2-lod-2-3c7c49af),
  [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0).
  Das Luftbild diente ausschließlich zur räumlichen Orientierung.
- Orts- und Vegetationsreferenzen der [Berliner Forsten am Havelhöhenweg](https://www.berlin.de/forsten/_assets/walderlebnis/waldspaziergang-havelhoehenweg/naturschutz.pdf),
  des [Röhrichtschutzprogramms](https://www.berlin.de/sen/uvk/natur-und-gruen/naturschutz/biotopschutz/roehrichtschutzprogramm/),
  der [Berliner Biotoptypen](https://www.berlin.de/sen/uvk/_assets/natur-gruen/naturschutz/biotopschutz/biotoptypen-beschreibung_2023.pdf)
  und des [Fischereiamts](https://www.berlin.de/fischereiamt/fischereiaufsicht/geschichte/).
  Die Pflanzen, der Atlas und das Mauerwerk sind im Code gestaltet.
