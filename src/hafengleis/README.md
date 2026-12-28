# Krefeld · Bataverstraße und Hafenbahn

[createHarbourEdge](./index.ts) ergänzt die Große Rheinschleife um die Übergänge vom Radweg zu den Höfen, Hallen und Gleisen. In [country](../world/country.ts) direkt nach `createPort(geography, ground)` einfügen.

```ts
import { createHarbourEdge } from '../hafengleis'

// In country(course, signal) mit dem Höhenabgriff der aktiven Geländestufe
stages.push(createHarbourEdge(course, ground))
```

Die synchrone [Stage](../world/renderer.ts) liefert `root`, `update(x, z, timeSeconds)`, `dispose()` und bei `course.id === 'long'` auch `lamps`. [Die zentrale Lichtsteuerung](../world/lamplight.ts) übernimmt 42 Straßenlaternen und zehn Arbeitsleuchten. Das gemeinsame Material empfängt Straßenlicht, Scheinwerfer und Schatten. Das Modul braucht keine weiteren Dateien, Lichter oder Aufrufe für die Dämmerung.

## Auswahl aus der Fahrperspektive

| Meter auf `long` | Im Vorbeifahren |
| --- | --- |
| 13.763–14.940 | Bataverstraße neben dem Radweg, abgesenkte Borde und betonierte Einfahrten in den Lücken der bestehenden Zäune. Beginn hinter den letzten Pfosten und Wegen von [landwege](../landwege/layout.ts). |
| 14.940–15.340 | Zwei Doppelrampen an den Stirnseiten der Hallen. Rolltore, Gummischürzen, Überladebleche, Anfahrschutz, Arbeitsleuchten, Servicetreppen, Schaltschränke und Lkw-Anmeldung. |
| 15.434–16.202 | Offene Abrollbehälter an den Betriebsflächen, abgestellte Sattelzüge in der Parkbucht am Ufer. Die Fahrbahn verjüngt sich vor dem Terminal. |
| 16.227–16.719 | Zwei Gleisenden mit Prellböcken, Schotterbett und Schwellen vor den vorhandenen Güterwagen, eingelassene Schienen an der Zufahrt und markierte Aufstellfläche neben dem Containerterminal. |
| 16.670–16.770 | [Östlicher Kopf der Drehbrücke](#östlicher-kopf-der-drehbrücke) mit Fahrbahn, Altgleis, Gehweg, Zaun, Schranken und Signalgebern. |
| 16.902–17.177 | Zwei weitere Prellböcke am westlichen Brückenkopf, davon einer auf dem Bestandsgleis. Schienenbogen an der Hafenstraße und Andreaskreuze. |
| 17.177–17.460 | Düsseldorfer Straße links der Fahrlinie, Werkstattanbauten und Verladehöfe. |
| 17.460–17.963 | Floßstraße und B 288 bis zum westlichen Widerlager der Rheinbrücke Uerdingen. Die Brücke, ihre Geländer und die Fahrzeuge bleiben bei [nordbruecken](../nordbruecken/README.md). |

[Hafen](../krefeld/README.md), [Stadtgebäude](../nordstadt/index.ts) und [Radweg](../world/pathSurface.ts) behalten ihre Modelle. Die Einfahrten richten sich nach den tatsächlichen Öffnungen im [Spielzaun](../krefeld/roadside.ts). Die vier Prellböcke und die kurzen Gleisstücke ergänzen die [vorhandene Hafenbahn](../krefeld/freight.ts). Rangierlok, Güterwagen, Containerstapel, Kräne, Hafentore und Zäune bleiben dort. Die acht Sattelzüge, fünf abgekuppelten Auflieger und zehn Abrollbehälter stehen still. Die sechs Werkstattanbauten und die beiden Rampen haben geschlossene Rückseiten, so dass sie auch ohne die optionalen Stadthallen funktionieren.

## Östlicher Kopf der Drehbrücke

[bridgehead.ts](./bridgehead.ts) schließt die Lücke zwischen Containerterminal und Brücke. Bei 16.720 bis 16.760 m lag beiderseits des Radwegs die unbearbeitete Geländetextur in einem hellen Grauton. Rechts kamen zwei Betonplatten hinzu, die es vor Ort nicht gibt. Sie sind durch Asphalt ersetzt.

| Belegt | Quelle |
| --- | --- |
| Hentrichstraße, südlicher Bord, Einmündung Am Hafenkopf mit unterbrochener Linie, Flickstellen, Asphalt bis an den Terminalzaun | DOP |
| Aufgegebenes Anschlussgleis im Asphalt | DOP, [OSM](https://www.openstreetmap.org/way/1158937044) |
| Gehweg mit Zaun links, helleres Pflaster am Widerlager, zwei Leuchten mit Ausleger | DOP |
| Zwei hochgestellte rot-weiße Schranken, helle Peitschenleuchten | [Aufnahme von CN, 2011, CC BY-SA 3.0 de](https://commons.wikimedia.org/wiki/File:Krefeld,_Hafendrehbr%C3%BCcke,_2011-08_CN-01.jpg), Ostkopf im Hintergrund |
| Einspurige Brücke mit wechselnder Fahrtrichtung | [OSM](https://www.openstreetmap.org/way/5780472) |
| Steinpfeiler mit flacher Pyramide | dieselbe Aufnahme, am Westkopf |

Geschätzt sind Höhen und Querschnitte von Zaun, Schranken und Leuchten, die Bauform der Signalgeber (Vorbild ist der Westkopf auf den [Aufnahmen von Oliver Ewe](https://www.oliverewe.de/krefelder-drehbruecke-2/)), Haltlinie, Übergangskonstruktion, Schachtdeckel, Abläufe und der Bewuchs. Die Signalgeber zeigen dauerhaft Grün und leuchten abends nicht selbst. Die Fotos dienten nur zur Orientierung.

Die Fahrlinie wechselt hier vom Radweg auf die Straße und endet auf dem nördlichen Gehweg der Brücke. Deshalb liegt Asphalt auf beiden Seiten. Der südliche Bord ist auf den letzten zehn Metern an die schmalere Brückenfahrbahn herangezogen, die rechte Schranke und der rechte Pfeiler stehen weiter außen als vor Ort. Das Gleis endet am Radweg. Es ist stillgelegt, daher gibt es keine Andreaskreuze.

Weggelassen sind das Betriebsgebäude und die hohen Bäume nördlich der Zufahrt, weil sie das [Bootshaus](../krefeld/README.md#bootshaus-an-der-drehbrücke) verdecken würden. An der Hangkante steht stattdessen ein offenes Rohrgeländer, eine Ergänzung ohne Beleg. Das Backsteinhaus links stammt aus den LoD2-Daten.

| Verfolgerkamera, Anteil am Bild | 16.720 | 16.740 | 16.760 |
| --- | ---: | ---: | ---: |
| Unbearbeitetes Gelände vorher | 19,1 % | 22,0 % | 19,2 % |
| Unbearbeitetes Gelände nachher | 0,5 % | 1,9 % | 6,1 % |
| Neue Teile vor dem sichtbaren Bootshaus | 13 % | 15 % | 2 % |

Die ersten beiden Zeilen stammen aus einem CPU-Tiefenpuffer mit 480 × 270 Pixeln und Gelände, Stadt, Brücken und Hafen, ohne Bäume. Die dritte misst der Test mit einem Strahlenraster.

Der Ort nutzt zwei vorhandene Kacheln und das vorhandene Material, also keinen zusätzlichen Zeichenaufruf. Er bringt netto 4.676 Dreiecke und 0,35 MB. Bei 16.720 bis 16.760 m steigen die aktiven Dreiecke des Moduls um 4.676 auf höchstens 13.832, bei unverändert sechs bis sieben Kacheln. Dünne Zaunstäbe und Gräser enden 86 m vor der Kachel, Markierungen und Zaunpfosten bei 183 m, der Rest bei 342 m. Mit den Nachbarmodellen von Hafen und Brücke bleiben mindestens 17 cm Abstand.

Für die Grafikabnahme eignen sich **16.700, 16.720, 16.740 und 16.760 m** in der Verfolgerkamera, 16.740 m zusätzlich in der Weitansicht und zur blauen Stunde. Eine Sichtprüfung im Browser und eine Messung der Bildrate stehen aus.

Offene Anschlüsse, die ersten drei in anderen Modulen:

- Links hinter dem Zaun stehen laut DOM1 Gehölze von 4 bis 6 m Höhe (um x −7380, z −12736). Sie gehören zu [nordgruen](../nordgruen/README.md).
- Der Terminalzaun in [roadside.ts](../krefeld/roadside.ts) quert bei 16.700 m das Altgleis, und der Zaun links endet dort. Der neue Zaun setzt in gleicher Flucht mit eigener Bauart an.
- Die Schutzplanken in [nordbruecken](../nordbruecken/README.md) sind verzinkt, vor Ort graubraun.
- Der westliche Brückenkopf ab 16.870 m, wieder in diesem Modul, hat noch keine Schranken und Signalgeber, obwohl sie dort am besten belegt sind.

## Karten und Bildreferenzen

Die bearbeiteten Kartenkoordinaten sind © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), aus dem lokalen [BBBike-Auszug Düsseldorf](https://download.bbbike.org/osm/bbbike/Duesseldorf/) vom 19.12.2026. Bei Veröffentlichung die OSM-Attribution des Kurses übernehmen und die abgeleiteten Geodaten unter ODbL zugänglich machen.

- [Bataverstraße](https://www.openstreetmap.org/way/403885868), [Fortsetzung am Ufer](https://www.openstreetmap.org/way/184042941), [Radweg](https://www.openstreetmap.org/way/321033658), [Zufahrt im Süden](https://www.openstreetmap.org/way/1460834668), [An der Römerschanze](https://www.openstreetmap.org/way/5780476), [Werkseinfahrt](https://www.openstreetmap.org/way/174629825), [Lkw-Parkplatz](https://www.openstreetmap.org/way/957105527), [Recyclinghof](https://www.openstreetmap.org/way/957105511), [Parkstreifen](https://www.openstreetmap.org/way/1018748602) und [Beleuchtung](https://www.openstreetmap.org/node/3435474055).
- [Hentrichstraße](https://www.openstreetmap.org/way/5780473), [Terminalgleis](https://www.openstreetmap.org/way/196964361), [Parallelgleis](https://www.openstreetmap.org/way/261314457), [Zuführung](https://www.openstreetmap.org/way/196964339), [westliches Stumpfgleis](https://www.openstreetmap.org/way/196964337), vier Gleisabschlüsse [Ost 1](https://www.openstreetmap.org/node/2072590248), [Ost 2](https://www.openstreetmap.org/node/2072590252), [West 1](https://www.openstreetmap.org/node/1330831274) und [West 2](https://www.openstreetmap.org/node/2072590247).
- [Hafenstraße](https://www.openstreetmap.org/way/50689441), [Gleis im Bogen](https://www.openstreetmap.org/way/108072114), [Abzweig der Hafenbahn](https://www.openstreetmap.org/way/261314462), [Düsseldorfer Straße](https://www.openstreetmap.org/way/970053999) und [Anschluss Richtung Deich](https://www.openstreetmap.org/way/747750363).
- [Floßstraße](https://www.openstreetmap.org/way/50734255), [Auffahrt](https://www.openstreetmap.org/way/118321456), [Berliner Straße](https://www.openstreetmap.org/way/137793327) und [westlicher Brückenanschluss](https://www.openstreetmap.org/way/236187915).

Die [Orthofotos](https://www.wms.nrw.de/geobasis/wms_nw_dop?service=WMS&request=GetCapabilities) von Land NRW, Geobasis NRW, dienten zum Abgleich von Hofgrenzen, Abstellflächen, Belagswechseln und Gleisverläufen in ETRS89/UTM 32N. [DGM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dgm1_tiff/dgm1_tiff/) und [LoD2](https://www.opengeodata.nrw.de/produkte/geobasis/3dg/lod2_gml/lod2_gml/) über die bestehenden Spielmodelle, [dl-de/zero-2-0](https://www.govdata.de/dl-de/zero-2-0).

Auf dem [Standortfoto der HGK](https://www.hgk.de/logistics-intermodal/standort-krefeld/) sind die weißen Stellplatzmarkierungen, die Betonflächen und der blaue Auflieger die wichtigsten Vorlagen. Für das Verhältnis zwischen Gleisen und Umschlagfläche diente die [Aufnahme von Paul Zimmer](https://www.bahnbilder.de/bild/Deutschland~Werksbahnen~Sonstige/1135116/vollert-rangierfahrzeug-eigentuemer-unbekannt--rheinhafen-krefeld.html), für die Abendstimmung die [Drehbrücke von Oliver Ewe](https://www.oliverewe.de/krefelder-drehbruecke-2/). Alle Texturen und Modelle entstehen im Modul.

## Darstellung und Grenzen

Die Stationswerte folgen der geglätteten Spielstrecke. Höhen kommen über `ground(x, z)` aus dem aktiven Gelände. An den Einfahrten bleibt der vorhandene Steinstreifen des Radwegs durchgehend. Die verkürzten Gleise enden vor der Fahrspur. Mehrere reale Kreuzungen und Weichen liegen in der Simulation auf derselben Kurve. Die Positionen einzelner Tore, Leuchten, Fahrzeuge und Schilder sind gestalterische Annäherungen. Ohne Stadtmodelle stehen die Anbauten einzeln.

An der Ausfahrt verengt sich die Straße vor der letzten Halle. Der [Kreisverkehr](https://www.openstreetmap.org/way/747750361) und die Verzweigungen der Auffahrt sind im Spiel zu einer durchgehenden Nebenfahrbahn zusammengefasst. Sie folgt der Steigung der Radstrecke, wo das Basismodell keine Aufschüttung enthält. Über dem Bahneinschnitt und der unteren Straße bleibt die Unterführung offen. Am Brückenanfang sind Achse, Tangente und Höhe des Fahrbahnbelags an das bestehende Bauwerk angeglichen.

[Betonplatten, Fahrbahn und Bordsteine](./paving.ts) haben Zwischenpunkte für das Gelände. Die Vertexfarben dunkeln Wandsockel und Standflächen der Lkw ab. Ein [Canvas-Atlas](./surfaces.ts) mit 16 Feldern enthält u. a. Asphalt, Spuren, Fugen, Schotter, Wellblech, Rolltore, Planen und Räder. 1536 × 1536 RGBA mit Mipmaps belegen rechnerisch rund 12 MiB. Kein Nachladen im Spiel.

Jede [144-m-Kachel](./geometry.ts) nutzt ein indiziertes Mesh. Drei Stufen teilen sich den Geometriepuffer. Der Abstand zur Grundrissbox bestimmt den sichtbaren Indexbereich bis 86, 183 und 342 m. Schattenwurf endet bei 98 m.

## Messung

In Vier-Meter-Schritten von 13.500 bis 18.100 m ergaben DGM1 und Basismodell dieselben Spitzenwerte. Die Zahlen beziehen sich ausschließlich auf die neue Stage vor der Sichtfeldprüfung.

| Größe | Wert |
| --- | ---: |
| Kacheln insgesamt | 30 |
| Dreiecke insgesamt | 112.168 |
| Attribut- und Indexpuffer | 4.852.211 Byte |
| Maximal aktive Kacheln im Hauptdurchgang | 8 |
| Maximal aktive Dreiecke im Hauptdurchgang | 29.930 |
| Gleichzeitig schattenwerfende Kacheln | bis 4 |

Ein einzelner Aufbaulauf unter Linux benötigte 363 ms Prozess-CPU-Zeit mit DGM1 und 216 ms mit Basismodell, während andere Arbeiten liefen. Die Messung unter Node schließt die Erzeugung des Canvas-Atlas und den GPU-Upload aus. Die Aufnahmen in Chrome mit SwiftShader dienen der Sichtprüfung. Sie erlauben keine Aussage zur Bildrate auf dem Zielgerät.

Die Korridorprüfung meldete mit beiden Geländemodellen keine Treffer. Zusätzlich wurden in einer flachen Referenzszene die Dreiecke mit mindestens einem Eckpunkt über 24 cm Höhe auf die Grundebene projiziert. Es gab keine Überschneidung mit den 146 untersuchten LoD2-Grundrissen entlang der Strecke. Beim Abgleich mit den Hafenmodellen lagen die nächsten Punkte am vorgesehenen Anschluss des Prellbocks an das vorhandene Gleis bei 16.902 m.

Im Hafen blieben die erhöhten Objekte bei einem gesonderten Kartenabgleich mindestens 1,6 m von den untersuchten Fuß-, Rad-, Feld-, Wohn- und Betriebswegen entfernt. Dazu zählen die [Zufahrt am Lager](https://www.openstreetmap.org/way/98043859), die [Verbindung bei den Parkflächen](https://www.openstreetmap.org/way/903041306), der [Weg entlang der Düsseldorfer Straße](https://www.openstreetmap.org/way/70008237) und die [letzte Werkseinfahrt](https://www.openstreetmap.org/way/131301452). Ab der Brückenrampe bei 17.750 m weicht die geglättete Fahrlinie von den Originalwegen ab. Dort überlagern sich einzelne Kartenlinien in der Draufsicht. Für die Freigabe auf der Rampe gilt der tatsächlich modellierte Spielkorridor.

## Reproduktion

```sh
npm run typecheck
npx vitest run src/hafengleis --maxWorkers=1
STROM_ASSETS="$HOME/.cache/strom-assets" STROM_FALLBACK=1 \
  npx vitest run tools/hafengleis --maxWorkers=1 --reporter=verbose
```

Mit `STROM_ASSETS` prüfen die [Tests am Brückenkopf](./bridgehead.test.ts) zusätzlich lückenlosen Belag, Fahrkorridor, vier Kameras und freie Kamera, die Sicht auf das Bootshaus und den Abstand zu Hafen und Brücke auf dem DGM1.

Die [Geometrietests](./index.test.ts) prüfen u. a. einen vier Meter breiten freien Streifen, Dreiecke und LOD. Die [optionale Messung](../../tools/hafengleis/live.test.ts) verwendet die [Korridorprüfung](../../tools/clearance/inspection.ts) für Körper und alle vier Kameras mit ±18 cm um den Blickpunkt. `STROM_ASSETS` aktiviert DGM1, `STROM_FALLBACK=1` das Basismodell.

Nach Einbindung in einer privaten App-Kopie lassen sich die Fahrbilder z. B. so erzeugen. Für Dämmerung `LIGHT=dusk` setzen.

```sh
CHROME=chrome SOFTWARE=1 STROM_ASSETS="$HOME/.cache/strom-assets" \
  WIDTH=1080 HEIGHT=616 DPR=1 COURSES=long LIGHT=day \
  STATIONS='14975 15018 15112 15285 15663 16215 16465 17077 17210 17516 17927' \
  nice -n15 node tools/rides/run.mjs
```
