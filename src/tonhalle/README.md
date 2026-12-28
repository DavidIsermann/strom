# Vom Robert-Lehr-Ufer zum Burgplatz

`createTonhallenufer(course: Circuit, ground: (x: number, z: number) => number)` liefert eine `Stage` mit `people: Pedestrian[]`. Die gemeinsame Rückfahrt von `city` und `north` wird über die **Reststrecke bis zum Burgplatz** verankert. Auf `long` bleibt die Stage leer.

## Einbau in urban

Den Aufruf von `createPeople` einmalig um die Personendaten ergänzen. Damit bleiben Porträts, Kleidung, Animation, Kontaktschatten der Personen und das Sichtbarkeitslimit von 60 Personen beim vorhandenen [Fußgängersystem](../promenade-people/index.ts).

```ts
import { createTonhallenufer } from '../tonhalle'

// Nach dem Aufbau der Rheinwerft, mit demselben Bodensampler wie createRoad
const ufer = createTonhallenufer(course, ground.ground)
stages.push(ufer)
stages.push(createPeople([...quay.people, ...ufer.people], faces))
```

Die 96 Einträge umfassen Sitzende, Wartende, Spaziergänger und Laufende. Paare haben um 94 cm parallel verschobene Wege, damit `groupSpeeds` die Begleitung erkennt. Bei sitzenden Personen bezeichnet `y` den Boden unter dem Sitz. Das bestehende Rig setzt die Hüfte darüber.

## Stationen und Fahrprobe

Die Stationen sind in Metern vor Rundenende angegeben. Für den Kilometerzähler gilt `course.length - Reststrecke` bei 9.149,90 m für `city` und 13.226,07 m für `north`. Die Kamera steht bei den Proben meist einige Meter vor dem Motiv. Die Richtungsangaben gelten in Fahrtrichtung.

| Reststrecke | Motiv | Geprüfte Fahrbilder |
| --- | --- | --- |
| 1.294–1.130 | Übergang vom Rheinpark, Plattenweg hinter den Sträuchern, Sitzplätze und Leitern rechts | 1.264 und 1.241 im Cockpit |
| 1.137 | Robert-Lehr-Ufer, Steiger 1 mit blau-weißer Fahne, überdachter Wartezone und 13 m langem Steg | 1.154 seitlich und im Cockpit |
| 958 | Rheinterrasse, Steiger 8 mit 17 m langem Steg und vertäutem Hotelschiff | 1.071 Verfolger, 1.013 weit, 977 Cockpit, 976 seitlich |
| 995–619 | Gestufte Mauer mit Klinkerabschluss hinter den Platanen, Aussparung für den Rundbau, Treppe bei 883, Radbügel bei 838 | 977 und 895 im Cockpit, 909 Verfolger |
| 678 | Links vor der Tonhalle das Büdchen am Rhein mit Hausnummer 27, abgestellten Rädern, Ausgaben, Tafel, Besuchern und Stehtisch | 699, 691 und 686 im Cockpit, 694 Verfolger, 688 weit |
| 660–600 | Links hinter der Vorfläche die Pflasterrampe, die Klinkermauer am Joseph-Beuys-Ufer und die Tonhallenpassage, dazu die Stirnmauer des Promenadendecks | noch ohne Fahrbild, siehe unten |
| 584–576 | Steintreppe an der oberen Promenade, rechts Anschluss der neuen Steinkante an die bestehende Rheinwerft | 616 und 565 im Cockpit |
| 505–459 | Blaue Rampen und Rail links unter der Oberkasseler Brücke, vorhandener Pfeiler rechts | 514 Verfolger, 507 und 479 im Cockpit |
| 437–360 | Stadtstrand rechts mit Schirmen, Liegestühlen, Tischen und Pflanzkübeln | 448 und 378 im Cockpit, 418 seitlich |
| 351 und 201 | Doppeldalben und schwimmende Arbeitsplattformen außerhalb des vorhandenen Geländers | 341 im Cockpit, 225 Verfolger |
| 297–134 | Mauertüren, abgestellte Räder und Sitzgruppen am Schlossufer. Der letzte Laufweg endet vor den vorhandenen Altstadtgruppen | 289, 262 und 167 im Cockpit |

Das Büdchen steht im Spiel auf einem Podest zwischen zwei Platanen. Der [öffentliche Lagepunkt](https://www.visitduesseldorf.de/attraktionen/fortuna-buedchen-772f5a7600) am Joseph-Beuys-Ufer 27 projiziert sich auf etwa 679 m Reststrecke und 48,5 m links der Spiellinie. Damit der kleine Bau aus der Fahrperspektive sichtbar ist, liegt sein Vorplatz bei 677,6 m und 8,77 m links, rund 40 m näher und auf der unteren Ebene. Auch Stege und Strandmöbel sind an die vereinfachte Uferlinie angepasst. Das 83 m lange Schiff ist eine eigene Interpretation eines Flusskreuzfahrtschiffs. Fahnen, Schiff und Landstromkästen sind statisch.

Die neue Uferkante folgt der separat erfassten Wasserlinie. Sie endet am ersten Profil der Rheinwerft bei rund 576,08 m. Ab dort bleiben Belag, Mauer, Geländer und Rettungsringe der Rheinwerft erhalten. Die flache Steinverkleidung am Mauerfuß folgt nur dem freiliegenden DGM-Hang. Beim Ersatzgelände entfällt sie. Die beiden südlichen Liegeplätze haben keinen Zugang durch das geschlossene Geländer. Die vorhandenen Anleger der Altstadt, Poller, Brücken, Tonhalle, Stadtgebäude, Fahrbahn und Kameras bleiben unverändert.

## Tonhallenpassage und Rampe

Zwischen dem Ende der Klinkermauer bei 619 m und der Steintreppe bei 584 m lag vor der Tonhalle nur eine kahle Böschung. Außerdem begann das obere Promenadendeck bei 576 m als offene Schale, durch die man auf seine Rückwand sah. [Das Modul](./passage.ts) ergänzt diesen einen Ort in Weltkoordinaten (x Ost, z Süd).

| Bauteil | Belegt | Geschätzt oder angepasst |
| --- | --- | --- |
| Rampe zum Joseph-Beuys-Ufer | Lage und Pflaster aus OSM 50826681, Höhen 5,4 bis 7,5 m aus DGM1, Asphaltstreifen und Pfosten im Luftbild | Pfostenmaße, 7 cm über dem Geländemodell |
| Untere Stützmauer mit Betonplatten und Geländer | OSM 708291751, Platten und Geländer auf Fotos | Steinoberfläche, Geländerteilung |
| Klinkermauer | OSM 904199194 und 904199201, Straße bei 8,0 m aus DGM1, Klinker auf Foto | Brüstung bis 8,99 m |
| Passage mit Gittertor und Namensschild | Tor in OSM bei z −268, Mulde im DGM1 bei z −269, Aufbau und warmes Licht auf Foto | Öffnung 3,04 × 2,1 m, nach 0,85 m perspektivisch verkürzt |
| Treppe, zweimal sechs Stufen | OSM 904199196 und 1087562463, Höhendifferenz aus DGM1 | Breiten, Handläufe |
| Drei Straßenlaternen | Standorte aus OSM | Höhe 8,4 m und Form |
| Längsmarkierungen der Vorfläche | Luftbild | Breite |
| Stirnmauer am Promenadendeck | kein reales Bauteil | schließt die Kante des vorhandenen vereinfachten Decks in dessen Formen |

Das 1-m-Raster verschleift die senkrechten Mauern zu Böschungen. Beide Fluchten stehen deshalb 1 bis 3 m weiter westlich als in OSM, damit das Gelände nicht vor dem Stein liegt. Parkende Autos, die zweiarmigen Parkplatzmasten und die Straßenplatanen aus OSM bei x 102 bis 107 fehlen bewusst. Autos würden die Mauern verdecken, die Masten stünden in den vorhandenen Baumkronen, und Bäume gehören zu [trees](../trees/). Das Kunstwerk an der Tonhalle ist nicht nachgebildet.

### Punkte für die Grafikabnahme

| Reststrecke | `city` | `north` | Prüfen |
| --- | ---: | ---: | --- |
| 650 Cockpit | 8.500 | 12.576 | Mauerkante unter der Tonhalle, erstes Erkennen des Schilds |
| 630 Cockpit | 8.520 | 12.596 | Treppe, Tor und Rampe, Gelände am Mauerfuß |
| 620 Cockpit, Abend | 8.530 | 12.606 | Licht in der Passage, Laternen |
| 615 Verfolger | 8.535 | 12.611 | Tor zwischen den Platanen |
| 600 Cockpit | 8.550 | 12.626 | Stirnmauer, Anschluss an Treppe und Deck |

### Gemessene Wirkung und Aufwand

Ein CPU-Tiefenpuffer mit 384 × 216 Punkten hat die komplette Szene verglichen, ohne Bilder zu erzeugen. Das ersetzt keine Sichtprüfung von Farbe, Licht und Kantenflimmern.

- Zwischen 650 und 600 m belegt der Ort im Cockpit mit Bäumen 1,8 bis 3,1 % des Bilds, bei 700 m noch 0,1 %. Zum Vergleich: Die Tonhalle selbst kommt zwischen 650 und 616 m ohne Bäume auf 2,1 bis 2,9 %.
- Das Tor ist bei 1080p aus 650 m etwa 12 × 20 Pixel groß, aus 610 m 37 × 37. Einzelne Stämme verdecken es kurz, zum Beispiel bei 640 m im Cockpit. Ab etwa 600 m liegt es hinter dem Deck. In der Seitenkamera ist nichts davon zu sehen.
- Das gröbere Ferngelände ragt aus 640 m und näher höchstens 3 cm über die Rampe, bei 650 bis 665 m bis 13 cm und bei 700 m bis 32 cm, jeweils am südlichen Mauerfuß.
- Der Ort kostet 3.566 Dreiecke und 0,33 MB, einen zusätzlichen Aufruf unter 120 m Entfernung und einen weiteren für Schatten unter 39 m. Eine Bildrate wurde nicht gemessen.
- Der Abstand zur Fahrlinie beträgt mindestens 11,4 m. [Die Tests](./passage.test.ts) prüfen Gefälle, Stufen, Sichtlinie zum Schild, geschlossenes Deck, Bäume, Stadt, Tonhalle, Brücke, Leuchtmaske und Freigabe.

`setDusk` schaltet die Leuchtmaske um. Die Laternen laufen über das vorhandene `lamps`. Ihre Köpfe liegen über der Grenze für Lichtkegel auf dem Radweg. Sie beleuchten nur ihre eigene Ebene.

## Reproduktion

Vom Projektstamm aus nach `npm ci` ausführen. Für lokale Daten kann `STROM_ASSETS` auf das vorhandene Verzeichnis mit `terrain/rhine.bin`, `terrain/north.bin` und den übrigen Stadtdateien zeigen.

```sh
npm run typecheck
STROM_ASSETS="$HOME/.cache/strom-assets" npm test -- src/tonhalle --maxWorkers=1 --silent=false
STROM_ASSETS="$HOME/.cache/strom-assets" ROUTE=city OUT=city node tools/tonhalle/ride.mjs 1160 1071-chase 976-side 887 699 691 688-wide
STROM_ASSETS="$HOME/.cache/strom-assets" ROUTE=north OUT=north node tools/tonhalle/ride.mjs 1154-side 1013-wide 977 691 616 507 448 378 341 289 262 225-chase 167
FALLBACK=1 ROUTE=city OUT=city-basis node tools/tonhalle/ride.mjs 1241 1154 1030 694-chase 690 517 450 344 280 164
FALLBACK=1 ROUTE=north OUT=north-basis node tools/tonhalle/ride.mjs 1154 981 895 691 600-chase 512 455 418-side 338 193
```

[Die Fahrprobe](../../tools/tonhalle/ride.mjs) bündelt den echten Renderer mit Vite im Speicher und rendert in lokalem Chrome über Playwright. Vor der Integration ergänzt sie die Aufrufe nur im Prüf-Bundle. `BASE=1` unterdrückt diese Ergänzung. `WIDTH` setzt die Bildbreite, `691-cockpit-sunset` wählt Abendlicht. Bilder landen ausschließlich unter `~/.cache/tonhalle/<OUT>/`. Die Ausgabe nennt das tatsächlich geladene Gelände sowie Aufrufe und Dreiecke der gesamten Szene. Mit explizitem Datenpfad bricht die Probe bei unerwartetem Ersatzgelände ab. `FALLBACK=1` sperrt alle optionalen Dateien.

## Abstände und Renderaufwand

- [Die Tests](./index.test.ts) prüfen alle Dreiecke einschließlich ausgeblendeter Details gegen durchgehende Prismen entlang aller Streckensegmente. Frei bleiben 3,26 m links und 2,90 m rechts bei −1 bis +6 m relativ zur Fahrlinie. Das umfasst auch die Gegenverkehrslinie bei 1,36 m links. Dazu kommen der Fahrerkorridor von ±85 cm und alle vier Kamerabahnen mit ±18 cm Reserve zwischen höchstens zwei Meter entfernten Abtastpunkten.
- Die Fußwege werden als Streckenzüge gegen die Fahrlinie, andere Gruppen, die neuen Objekte sowie die instanzierten Bänke, Lampen und Poller der Straße geprüft. Für Bewegung gelten ±32 cm Platz, für Sitzende und Stehende ±25 cm. Höhenstrahlen an den Wegpunkten und Plätzen prüfen Boden bzw. Sitzfläche mit 21 mm Toleranz. Diese Prüfung erfasst keine einzelnen animierten Gliedmaßen oder windbewegte Blätter.
- Die gemessenen Mindestabstände in der Horizontalen betragen 3,38 m zur Fahrlinie und 0,936 m zwischen Personenwegen oder Plätzen. Die größte Abweichung zur Boden- oder Sitzhöhe betrug 8,5 mm.
- Die Schifffahrt behält beidseits ihrer beiden Fahrlinien je 16 m Spielraum. Die Einzelgeometrien liegen mit ihren Begrenzungsboxen mehr als 50 m von den vorhandenen Anlegerpunkten entfernt.
- Elf indizierte Geometrien teilen ein Material mit selbst erzeugtem 1.024²-Atlas und einer 64²-Leuchtmaske. Die Detailstufen wechseln bei 48 und 105 m Abstand zum jeweiligen Begrenzungsrechteck. Die Sichtweiten reichen von 120 bis 488 m. Bis 39 m werfen die Objekte Schatten. Ein gemeinsames transparentes Mesh zeichnet die Bodenschatten im Nahbereich bis 72 m.
- Die Messung im Meterabstand über beide vollständigen Kurse zählt die sichtbaren Indexbereiche vor der Kameraauswahl einschließlich eines zusätzlichen Durchlaufs für jeden aktiven Schattenwerfer. Die Stage erreicht maximal 12 Aufrufe und 46.521 Dreiecke. Voll ausgebaut belegt sie mit DGM1 57.816 Dreiecke und 5,53 MB Attribut- und Indexdaten, mit Ersatzgelände 55.532 Dreiecke und 5,31 MB. Das gemeinsame Fußgängersystem und die übrige Stadt sind separat. Die Linux-Fahrprobe mit Software-Rendering erlaubt keine FPS-Aussage für den M1.

## Öffentliche Vorlagen

Die Fotos dienten als Sicht- und Lagevergleich. Alle Schriften, grafischen Elemente, Texturen und Modelle der Stage entstehen lokal aus Code. Es werden keine fremden Grafiken oder Markenlogos geladen.

- [Außenansicht des Fortuna-Büdchens von Alice Wiegand](https://commons.wikimedia.org/wiki/File:AW_Fortuna-B%C3%BCdchen_D%C3%BCsseldorf_02.jpg) und [Stadtführer Düsseldorf, S. 23](https://www.visitduesseldorf.de/_Resources/Persistent/17fc293fa97b76116444069861c3c36cbf8d5a38/Stadtf%C3%BChrer%20Englisch.pdf#page=23) für Proportionen, rot-weiße Markisen, Fahnen, Kisten und Treffpunkt am Ufer.
- [Uferansicht von Frank Vincentz](https://commons.wikimedia.org/wiki/File:D%C3%BCsseldorf_-_Robert-Lehr-Ufer_%2B_Tonhallen-Ufer_%2B_Oberkasseler_Br%C3%BCcke_01_ies.jpg) für die beiden Ebenen und die Sichtachse zur Brücke. [Kurs, Projektion und Lizenzen](../course/README.md) mit Geodaten © OpenStreetMap-Mitwirkende.
- [Steiger 1 am Robert-Lehr-Ufer](https://mapcarta.com/de/W985239539), [KD-Lageplan](https://www.k-d.com/wp-content/uploads/2024/10/KD_Map_Anlegestellen_DUS_2019__3_.pdf) und [Übersicht der Liegeplätze](https://www.seereisedienst.de/kreuzfahrthaefen/flusskreuzfahrten-ab-duesseldorf/) für Anordnung und Nummerierung an der Rheinterrasse.
- [Scylla, Düsseldorf Old Town 1 und 2](https://www.scylla.com/dockings) sowie [Ansicht vom Fluss](https://www.scylla.com/media/pages/dockings/c7cbfab4bb-1796130041/duesseldorf-2254x.jpg) für Dalbenpaare, verglaste Schiffsdecks und helle Einfassungen der Mauertüren.
- [Stadt Düsseldorf zur Skateranlage am Tonhallenufer](https://www.duesseldorf.de/aktuelles/news/detailansicht/newsdetail/skateranlage-am-tonhallenufer-kann-wieder-genutzt-werden-1) und [Ansicht unter der Brücke](https://fotogoals.com/spot/skate-park-under-the-oberkassel-bridge/) für Rampen, Deckgeländer und Farbe der Fahrflächen.
- [Stadtstrand an der Oberkasseler Brücke](https://www.visitduesseldorf.de/attraktionen/stadtstrand-an-der-oberkasseler-bruecke-ca6cb33a57) für Lage, helle Sonnenschirme und Liegestühle.
- Für die Passage: OSM-Auszug, © OpenStreetMap-Mitwirkende, ODbL. DGM1 und [Luftbild über den WMS von Geobasis NRW](https://www.wms.nrw.de/geobasis/wms_nw_dop), nur zum Messen und nicht im Projekt gespeichert.
- [Tonhallenpassage von Sebastian Wallroth](https://commons.wikimedia.org/wiki/File:Tonhallenpassage_D%C3%BCsseldorf_2026.jpg), [Parkplatz am Ufer](https://commons.wikimedia.org/wiki/File:Dusseldorf_car_park_(10659379785).jpg) und [Tonhalle von der Straße](https://commons.wikimedia.org/wiki/File:Tonhalle_D%C3%BCsseldorf_-_panoramio.jpg) für Klinker, Torteilung, Betonplatten und Geländer. Texturen und Schrift entstehen im Code.
