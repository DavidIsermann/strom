# Vom Funkturm zur AVUS

[createMesseWest](./index.ts) baut die Silhouette an der Jafféstraße und die Zugänge zur Messe Süd auf der Berliner Havelrunde. Die Szene verwendet das fertige Gelände und die projektierten Abstände zur Fahrlinie. Sie fragt keine Strecken-ID ab und lädt keine eigenen Dateien nach.

```ts
import { createMesseWest, exclusions, treeExclusions } from '../messewest'

const messe = createMesseWest(course, terrain.ground)
scene.add(messe.root)
messe.setDusk?.(light === 'dusk')
messe.update(camera.position.x, camera.position.z, timeSeconds)
// Beim Streckenwechsel
messe.dispose()
```

- `exclusions` mit den übrigen Gebäudeausschlüssen an `createHavelstadt` geben. Die 14 Kreise mit 2 bis 3 m Radius liegen im Grundriss. Der Flächentest trifft im aktuellen LoD2-Ausschnitt elf Teile von Eingang Süd, CityCube, Halle 27 und Tor 27. Funkturm, Tribüne und Fußgängersteg fehlen in diesem Ausschnitt.
- `treeExclusions` nur für die Vegetation mitgeben. Die 42 Kreise schützen zwei schräge Sichtachsen auf den Turm, die Freitreppe, die Fahnen und die Zugänge. Die Eingangshalle südlich der Gleise bleibt im Stadtmodell. Bahnsteigdächer und Gleise kommen aus dem Brückenmodul. Die Stützen des verglasten Stegs stehen auf dem Mittelbahnsteig.
- `lamps` enthält neun Leuchtmittelpositionen für die gemeinsame [Beleuchtung](../world/lamplight.ts). Die drei roten Hindernisfeuer des Turms teilen sich einen tiefengeprüften Punktpuffer. `setDusk` schaltet sie zusammen mit den beleuchteten Innenräumen, Vordächern und Wegweisern um.

## Blick aus dem Sattel

Geprüft mit der Fahrlinie aus `course.json` und einer Augenhöhe von 1,67 m. Die Entfernungen zu den Gebäuden sind die kleinsten horizontalen Abstände zwischen Fahrlinie und OSM-Grundriss.

| Strecke        | Motiv und Blickrichtung                                                                                                                                             |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 19,62–20,14 km | Links der Lattenzaun, dahinter Messegleise, Lichtmasten und der gepflasterte Hof mit Fahrzeugen und Containern. Am Rand die registrierten Stiel-Eichen.             |
| 19,52–19,59 km | Fachwerk, Restaurant und Spitze des Funkturms links über den Dächern. Bei 19,54 km etwa 24° nach links, die Spitze liegt etwa 7° über dem Horizont.                 |
| 20,10–20,30 km | Tor 27 mit Pförtnerhäuschen, dann die zehn Masten und die abgesenkte Arena hinter den Fahnen.                                                                       |
| 20,39–20,41 km | Seitlicher Blick nach links auf die halbrunde Front. Bei 20,405 km liegt die Turmspitze direkt über dem Portal. Zielpunkt in Weltmetern ist etwa (1313, 33, −1247). |
| 20,59–20,77 km | Links der CityCube mit Vorfahrt, rechts der S-Bahn-Zugang. Voraus der Messedamm und die Arkade der AVUS-Tribüne, am besten kurz vor der Kurve sichtbar.             |

Der CityCube kommt bis auf 53 m an die Fahrlinie, der S-Bahn-Zugang bis auf 17 m und die Tribüne bis auf 28 m. Das ICC liegt mindestens 715 m, der AVUS-Turm 428 m entfernt. Die detaillierten Modelle konzentrieren sich auf die näheren Motive und den 146,78 m hohen Funkturm. Platzmöbel, sechs stehende Taxen an der separaten Vorfahrt, Beleuchtung und Fahnenfarben sind gestalterische Annäherungen. Ortsbezeichnungen bestehen aus eigenen geometrischen Buchstaben. Die Glasflächen simulieren Spiegelung und räumliche Tiefe im Material.

## AVUS-Tribüne vom Messedamm

[grandstand.ts](./grandstand.ts) zeigt die 2022 fertig sanierte Rückseite. Lokal läuft `u` zur Südspitze und `v` zur Messe. Höhen gelten ab Gelände an der Südspitze.

| Bauteil                                                                 | Grundlage                                                                                 |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Grundriss 240,5 × 10 m, Mittelbau bei u −36,5 bis −11,6                 | OSM-Grundriss mit Zwischenknoten, Lage im Luftbild bestätigt                              |
| 33 + 6 + 21 Joche mit 3,98 bis 4,15 m                                   | Südhälfte und Mitte in Fotos gezählt, Nordhälfte über Türnummern und OSM-Länge abgeleitet |
| 20 rote Türfelder in jedem dritten Joch, 1 bis 18 und zweimal M         | Fotos, im Norden teilweise fortgeschrieben                                                |
| Traufe 9,1 m, First 9,7 m über Gehweg                                   | OSM-Höhe 9,6 m, im Foto aus dem Jochmaß abgeleitet                                        |
| Öffnung 6,3 m, Binder rund 35° geneigt, Rückwand 3,3 m hinter der Front | aus Fotos geschätzt, etwa ± 0,3 m                                                         |
| Fensterfelder 3,4 × 2,75 m, dunkle Rahmen                               | Fotos, im Norden zwischen Tür 13 und 17 angenommen                                        |
| Neun Fallrohre, Rinne, Gesims                                           | einzeln in Fotos erkennbar, hinter Werbetafeln können weitere liegen                      |
| Messedamm mit Borden bei v 7,6 und 21,2, acht Leuchten                  | DGM1 und OSM, Fahrstreifen und 11 m Masthöhe geschätzt                                    |

Die frühere Fassung hatte einen Glaskasten in der Gebäudemitte, 25° geneigte Binder und Rasen statt Fahrbahn. Der verglaste Einbau steht real auf der Rennseite und bleibt vom Messedamm verdeckt. Die Werbetafeln an der Brüstung fehlen absichtlich. Der Gebäudename besteht aus eigenen Buchstaben, die Fahnen sind unbedruckt. Ampeln, Poller, Haltestelle, junge Straßenbäume und Parkplatz sind nicht modelliert.

Das Mesh wirft wie bisher keinen Schatten in die Shadow-Map, die nur 28 m um das Rad reicht. Stattdessen berechnet das Material `soffit` für jedes Pixel der Arkade, ob die Sonne durch Säulen, Sturz oder den offenen Südgiebel fällt. Es liest die Richtung der gemeinsamen Sonne und gilt daher für alle drei Lichtstimmungen.

Tribüne, Straße und Leuchten teilen einen Zeichenaufruf. Das sind 4.118 statt 5.072 Dreiecke und 0,33 statt 0,41 MiB. Unter 235 m ist alles aktiv, bis 405 m entfallen Ziffern, Markierung und Leuchtenköpfe, bis 590 m bleibt der Baukörper. Der kleinste Abstand zur Fahrlinie beträgt über 12 m. Die Fahrbahn endet unter der Kante der vorhandenen Kreuzungsplatte aus `havelbruecken`. Deren Gehwegstreifen läuft deshalb weiter quer über die Einmündung.

Positionen für die Bildabnahme, jeweils Cockpit und Verfolgerkamera:

|  Meter | Blickziel (Welt x, y, z) | Prüfen                                               |
| -----: | ------------------------ | ---------------------------------------------------- |
| 20.600 | 1540, 28, −1008          | Rhythmus der Türfelder neben dem CityCube            |
| 20.675 | 1518, 28, −981           | Arkadentiefe, Straße statt Rasen                     |
| 20.725 | 1520, 28, −983           | Schrägbinder, Fallrohre, Bordkanten                  |
| 20.740 | 1589, 30, −1074          | Name, Fahnen und Leuchten, auch abends               |
| 20.763 | 1513, 28, −974           | Südgiebel, Dachuntersicht, Anschluss an die Kreuzung |

## Messegleise an der Jafféstraße

Zwischen km 19,62 und 20,14 zeigte die Szene links nur Wiese, Hallenblöcke und wenige Bäume. In Wirklichkeit liegt dort das Gleis- und Freigelände der Messe. [yard.ts](./yard.ts) baut Zaun, Gleise und Hof, [planting.ts](./planting.ts) ergänzt die Bepflanzung. Hallen, Tor 27 und Servicegebäude kommen weiter aus den vorhandenen Modulen.

| Bauteil                                                         | Grundlage                                                                                                |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Zaun, km 19,57 bis 20,11                                        | Lage aus OSM, Lattenbild aus Fotos, Höhe 2 m geschätzt                                                   |
| Mauerkrone und Geländer über dem Einschnitt, km 19,66 bis 19,74 | Spundwand und Geländer in Fotos, Höhen geschätzt. Der Einschnitt steht im DGM1                           |
| Fünf Schottergleise                                             | Achsen aus OSM. Im tiefen Einschnitt entfallen sie, weil die Mauer sie verdeckt                          |
| Gepflasterter Hof                                               | Umriss aus dem TrueDOP digitalisiert, Höhe aus dem DGM1, bei km 19,82 bis 20,02 1 bis 1,7 m über dem Weg |
| Elf Lichtmasten 14,2 m                                          | Lage aus OSM, Höhe aus der Schattenlänge im TrueDOP, ± 2 m. Form und Ausrichtung der Köpfe geschätzt     |
| Vier Mastleuchten 7,9 m                                         | Lage aus OSM, Höhe geschätzt                                                                             |
| 18 Fahrzeuge, Container und Mulden                              | Lage, Länge, Richtung und Farbe aus dem TrueDOP. Momentaufnahme vom Sommer 2025, Typ und Höhe geschätzt  |
| Straßeneichen                                                   | Baumbestand Berlin mit Höhe und Stammumfang, gepflanzt 1998                                              |
| Gebüsch und Jungbäume am Hang                                   | Flächen aus TrueDOP und OSM, Höhen aus dem Umweltatlas 2020. Mindestens 1,5 m angenommen                 |
| Jungbäume rechts hinter dem Gehwegzaun, km 19,60 bis 20,165     | Umweltatlas 2020, Klasse 5 bis 10 m. Einzelstandorte, Art und Höhe zwischen 4,8 und 7,5 m angenommen     |

Nicht modelliert sind Rillenschienen im Hof, die Gleise im Einschnitt, Messezüge, Schriftzüge und Marken. Die rechte Baumreihe bei 2,7 m neben der Fahrlinie entfällt, weil die Fahrbahn im Spiel dort breiter ist.

Die Bäume erscheinen erst, wenn `plantJaffe` in [havel.ts](../world/havel.ts) vor `streetTrees` läuft. Dann entstehen auch die Baumscheiben, und alles bleibt in den vorhandenen Waldstapeln:

```ts
import { createMesseWest, plantJaffe } from '../messewest'

const planned = await plan(course, sections, ground, trees, signal)
const forest = streetTrees(plantJaffe(planned, ground, trees), paving, road)
```

Zaun, Gleise und Hof belegen einen Zeichenaufruf mit 4.736 Dreiecken auf dem DGM1. Auf der ganzen Geraden bleibt die volle Stufe aktiv, es blendet nichts um. Das nächste Bauteil steht 22,9 m neben der Fahrlinie und damit außer Reichweite der Fahrbahn. Weil die Shadow-Map nur 28 m um das Rad reicht, wirft das Mesh keinen Schatten. Mastköpfe leuchten über `setDusk`, sie beleuchten den Boden nicht und fehlen deshalb in `lamps`. Links kommen 32 Bäume und 280 Büsche dazu, rechts 33 Jungbäume. Kein vorhandener Baum entfällt. Sie konkurrieren um die festen Plätze der nahen und mittleren Baumstufen.

Die Vegetationskarte zeigt rechts der Fahrlinie zwischen km 19,73 und 19,91 fast geschlossenen Bewuchs. `bank` in `jaffe.json` ist eine lockere Auswahl daraus mit mindestens 11 m Abstand, damit Gleise und Häuser sichtbar bleiben. Der Generator begrenzt die Höhe so, dass die Krone zwischen den Zaun aus [verge.ts](../gleisbogen/verge.ts) und das nächste Gleisprofil passt. Die Bäume ersetzen 16 Attrappen aus bis zu 5,6 m breiten Laubkarten. Im Waldmodul steigt der Hauptpass zwischen km 19,50 und 20,25 dadurch im Mittel von 33.700 auf 42.800 Dreiecke, der Spitzenwert von 59.800 auf 60.200. Höchstens ein Zeichenaufruf kommt an einzelnen Stellen dazu, das Maximum bleibt bei 14.

Der Hof liegt 13 cm über dem feinsten Gelände. Die vergröberten Geländestufen stoßen an wenigen Stellen hindurch, je nach Station an 5 bis 92 von 2.450 Proben. Die nächste liegt 94 m vom Rad entfernt, mehr als 0,2 m sind es nur jenseits von 200 m.

Positionen für die Bildabnahme, jeweils Cockpit und Verfolgerkamera bei Tag, Sonnenuntergang und Dämmerung:

|  Meter | Prüfen                                                    |
| -----: | --------------------------------------------------------- |
| 19.651 | Zaun, Beginn der Mauerkrone, Masten voraus                |
| 19.720 | Geländer über dem Einschnitt, Gleise                      |
| 19.792 | Übergang vom Schotter zum Hof, Fahrzeuge                  |
| 19.860 | Hofkante über dem Weg, Eichen vor dem Zaun                |
| 19.937 | Container, Gebüsch am Hang, leuchtende Mastköpfe am Abend |
| 20.064 | Zaunende und Anschluss an Tor 27                          |

`jaffe.json` entsteht aus [yard.py](../../tools/messewest/yard.py). `--check` vergleicht sie mit dem Datenbestand, ohne zu schreiben. Die [Tests](../../tools/messewest/yard.test.ts) prüfen Basismodell und DGM1.

```sh
DATA="$HOME/.cache/strom-review/berlin-data"
"$DATA/env/bin/python" tools/messewest/yard.py "$DATA" "$HOME/.cache/strom-review/grunewald" --check
npx vitest run tools/messewest/yard.test.ts --maxWorkers=1
```

## Koordinaten und Prüfung

Die lokalen Meter folgen `x = (lon − 13.25) × 67900`, `z = (52.49 − lat) × 111270` und `y = Höhe in m NHN − 29.38`. Das [Prüfskript](../../tools/messewest/survey.py) transformiert die DGM1-Zellmitten mit pyproj von EPSG:25833 nach EPSG:4326 und `always_xy=True`. Die 2000 × 2000 großen Numpy-Kacheln beginnen im Südwesten, Proben liegen in beiden Achsen 0,5 m über der ganzzahligen UTM-Koordinate. Das Modell nimmt Höhen an Eingängen ab, da die Geländeinterpolation unter großen Hallen von deren Vorplätzen abweichen kann.

Acht statische Meshes teilen ein Material und verwenden je Standort einen Indexpuffer mit bis zu drei Detailstufen. Zusammen mit den Hindernisfeuern belegen die Puffer rund 2,85 MiB. Bei der Prüfung in Meterschritten über die ganze Runde waren höchstens 30.718 der 34.932 Dreiecke vor der Sichtfeldprüfung aktiv. Die Obergrenze beträgt elf zusätzliche Zeichenaufrufe einschließlich eines Schattenpasses und Dämmerungslicht. Auf der Anfahrt bei 19,54 km waren es in Chrome drei bei Tag und vier bei Dämmerung, noch ohne die Messegleise. Diese fügen einen hinzu.

Die [Modultests](../../tools/messewest/ensemble.test.ts) enthalten einen kurzen eigenständigen Testkurs. Sie prüfen Geometrie, Sichtstrahlen, beidseitig 5,5 m freie Fahrt, Durchlass unter dem Steg, Detailstufen, Speicherbudget und Freigabe. Für die vollständige Kontrolle dienen derselbe Test mit der exportierten Strecke und der Abgleich der Ausschlüsse gegen alle LoD2-Grundrisse.

```sh
npm run typecheck
npx vitest run tools/messewest --maxWorkers=1
AVUS_DGM="$HOME/.cache/strom-assets/havel-terrain/grunewald-v1.bin" \
  npx vitest run tools/messewest/grandstand.test.ts --maxWorkers=1

DATA="$HOME/.cache/strom-review/berlin-data"
HAVEL_COURSE="$DATA/course.json" npx vitest run tools/messewest/ensemble.test.ts
node --experimental-strip-types tools/messewest/export.mjs "$DATA"
"$DATA/env/bin/python" tools/messewest/survey.py "$DATA"
```

[export.mjs](../../tools/messewest/export.mjs) erzeugt aus [sites.ts](./sites.ts) nur `messewest-exclusions.json` und `messewest-tree-exclusions.json` im angegebenen Verzeichnis. Die Vermessung benötigt numpy, osmium, pyproj, Shapely 2, `berlin-west.osm.pbf`, `course.json`, `havelstadt-footprints.json` und `dgm/DGM1_*.npy` aus dem gemeinsamen Berlin-Datenbestand. Sie gibt Grundmaße, Streckenabstände, Fahnenstandorte und Geländehöhen aus und prüft die getroffenen Gebäude-IDs. Geometrie, LOD und Materialien entstehen aus den TypeScript-Quellen.

## Herkunft

- Geodaten © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), Auszug [Geofabrik Berlin](https://download.geofabrik.de/europe/germany/berlin.html). Abgeleitete Koordinatendaten unter [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). OSM-Attribution in der App sichtbar verlinken. Grundrisse nach [Funkturm](https://www.openstreetmap.org/way/30926247), [Südportal](https://www.openstreetmap.org/way/26547325), [CityCube](https://www.openstreetmap.org/way/196694606), [Halle 27](https://www.openstreetmap.org/way/680746621), [Tor 27](https://www.openstreetmap.org/way/681909464), [AVUS-Tribüne](https://www.openstreetmap.org/way/7645926), [Fußgängersteg](https://www.openstreetmap.org/way/363618854), [Vorfahrt](https://www.openstreetmap.org/way/301964815) und Fahnenmasten [11271847029](https://www.openstreetmap.org/node/11271847029) bis [11271847038](https://www.openstreetmap.org/node/11271847038).
- Geoportal Berlin, Senatsverwaltung für Stadtentwicklung, Bauen und Wohnen. [Geländemodell DGM1](https://gdi.berlin.de/data/dgm1/atom) und [3D-Gebäudemodelle LoD2](https://gdi.berlin.de/data/a_lod2/atom) unter [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0).
- Bauliche Orientierung anhand der [Berliner Turmbeschreibung](https://www.berlin.de/sehenswuerdigkeiten/3560616-3558930-funkturm.html) und [Maße von Restaurant, Plattform und Antenne](https://de.wikipedia.org/wiki/Berliner_Funkturm#Beschreibung), [Messe Süd](https://www.messe-berlin.de/de/locations/expocenter-city/eventlocations), [CityCube](https://www.messe-berlin.de/de/locations/citycube-berlin), [hub27](https://www.gkk-berlin.de/projekte/projekt/hub27), [AVUS-Tribüne](https://www.christophjaniesch.de/avus-tribuene/) sowie [Bahnhof Messe Süd](https://de.wikipedia.org/wiki/Bahnhof_Berlin_Messe_S%C3%BCd). Fotos dienten ausschließlich als Referenz. Alle Modelle, Schriftzüge und Materialien sind selbst erstellt, ohne übernommene Logos oder Bildtexturen.
- Rückseite der Tribüne nach den Fotos des [Architekturbüros Janiesch](https://www.christophjaniesch.de/avus-tribuene/) und auf Wikimedia Commons [Luftbild Juni 2022](https://commons.wikimedia.org/wiki/File:Avus_Trib%C3%BCne_Juni_2022.jpg), [Blick zum CityCube](https://commons.wikimedia.org/wiki/File:Avus_Trib%C3%BCne_The_Cube_Messe_Juni_2022.jpg) und [Abendbild Januar 2025](https://commons.wikimedia.org/wiki/File:AVUS-Trib%C3%BCne_with_Gr%C3%BCne_Woche_banner_2025-01-18_02.jpg). Die Bilder wurden nur betrachtet und ausgemessen, nicht übernommen.
- Messegleise nach OSM: [Zaun](https://www.openstreetmap.org/way/31695823), Gleise [290886108](https://www.openstreetmap.org/way/290886108), [7736012](https://www.openstreetmap.org/way/7736012), [7736014](https://www.openstreetmap.org/way/7736014), [290886118](https://www.openstreetmap.org/way/290886118) und [779331862](https://www.openstreetmap.org/way/779331862). Die Mastknoten stehen in [yard.py](../../tools/messewest/yard.py).
- Geoportal Berlin: [TrueDOP Sommer 2025](https://gdi.berlin.de/services/wms/truedop_2025_sommer), Baumbestand Berlin und Vegetationshöhen 2020 des Umweltatlas, [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0). Ausgewertet, keine Bildkacheln übernommen.
- Fotos der Messegleise auf Wikimedia Commons, nur betrachtet: [Jafféstraße](https://commons.wikimedia.org/wiki/File:WestendJaff%C3%A9stra%C3%9Fe.jpg) und [Jafféstraße 1](https://commons.wikimedia.org/wiki/File:WestendJaff%C3%A9stra%C3%9Fe-1.jpg) (2010, CC BY-SA 3.0), [Messeanschluss 2024](https://commons.wikimedia.org/wiki/File:L04_908_Messe_Berlin,_Anschluss.jpg) und [InnoTrans 2018](<https://commons.wikimedia.org/wiki/File:Innotrans_2018,_Berlin_(P1070463).jpg>) (CC BY-SA 4.0), InnoTrans 2012 [8018505015](<https://commons.wikimedia.org/wiki/File:InnoTrans_2012_(8018505015).jpg>) und [8018509218](<https://commons.wikimedia.org/wiki/File:InnoTrans_2012_(8018509218).jpg>) (CC BY-SA 2.0).
