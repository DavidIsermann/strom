# Lohauser Deich auf der Großen Rheinschleife

[createLohausen](./index.ts) liefert synchron eine `Stage` mit einer Straßenleuchte am Elbinger Weg und Aussparungen für die Wiesensäume. Die Lichtpunkte übernimmt die vorhandene Lampensteuerung. Auf den beiden kurzen Runden bleibt die Gruppe leer. Alle Modelle und Texturen entstehen lokal.

## Einbau

Nach `createCountryDetails` und vor `createVerge` in [country](../world/country.ts) einhängen. Beim bestehenden Aufruf von `createVerge` die zusätzlichen Aussparungen übergeben, damit die Gräser an Einmündungen und Treppenabsatz enden.

```ts
import { createLohausen } from '../lohausen'

const lohausen = createLohausen(course, ground)
stages.push(lohausen)
stages.push(
  createVerge(geography, ground, [
    ...exclusions,
    ...details.vergeExclusions,
    ...lohausen.vergeExclusions,
  ]),
)
```

Der übergebene Höhenwert ist bereits relativ zum lokalen Rheinpegel. Auf beiden Geländen folgen Pfosten, Treppenstufen, Hufe und Wegquerschnitte dem jeweiligen Höhenfeld. Die Fahrphysik und der Kurs bleiben unverändert.

## Lage und Bestand

Stationen sind Meter auf der fertigen 3D-Linie von [long](../long-course/index.ts). Der Abgleich erfolgte mit dem [Kurs-Export](../../tools/long-course/export.mjs) und der lokalen Projektion `x = (lon − 6,77) × 69 700`, `z = (51,23 − lat) × 111 250`. Auf der Rückfahrt liegt der Rhein rechts. Der gemeinsame Abschnitt beginnt bei 31.431 m bzw. endet auf der Hinfahrt bei 4.644 m. Die beiden Fahrlinien liegen dort 2,8 m auseinander. Ortsfeste Objekte werden einmal erzeugt. Landseitige Abzweige am gemeinsamen Weg sind auf die Hinfahrt bezogen.

| Rückfahrt      | Hinfahrt     | Orientierung und Ergänzungen                                                                                                                                            |
| -------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 29,00–29,47 km |              | Südlich Kaiserswerth bei 51,2946° N, 6,7293° E. Zwei schmale [Ackerränder](./ground.ts), drei Pappeln und eine Feldzufahrt                                              |
| 29,88–30,38 km |              | Bank, Gartenhecken und [Treppenabgang](./access.ts) mit Schieberinne zum Elbinger Weg, Wendeplatz und Leuchte                                                           |
| 30,4–31,1 km   |              | [Bergerhof](./pasture.ts) mit Koppelbändern, Tor, niedrigem Unterstand und Anhänger. Graben mit zwei offenen Abschnitten und einer kleinen Schafgruppe nahe dem Lotzweg |
| 31,28–31,58 km | bis 4,64 km  | Zählstelle, Knoten 47 und kurze Gras- und Gehölzgruppen an der Flughafenbrücke. Die eigentliche Brückenstrecke beginnt bei 4.668 m                                      |
| 32,05 km       | 4,03 km      | [Dükeranlage](./dueker.ts) am Lohauser Deich 100 mit zwei Betriebsbauten, rundem Schacht, Stahltragwerk, Toren und Zufahrten                                            |
| 32,36–33,31 km | 3,71–2,77 km | Abgänge in die Aue, Bankstandorte, Tor, kleines Betriebshäuschen und Schifffahrtstafeln bei Rheinkilometer 751 und 750. Die Schrift zeigt zum Wasser                    |

Die vorhandenen Anschlüsse bei 29.555, 29.582, 29.989, 30.380 und 31.046 m sowie Zäune und Bänke bleiben bei [Landwege](../landwege). [Nordstadt](../nordstadt) enthält unter anderem die Häuser am Elbinger Weg, den Hof Leuchtenberg und Lohauser Deich 45. Die Anlage bei Hausnummer 100 fehlt im geprüften Export. Der Neubestand wurde gegen die ausgelieferten Gebäudehüllen und [Nordgrün](../nordgruen) geprüft. Gebäude, die im Offline-Modus mit dem Stadtexport entfallen, werden hier nicht zusätzlich modelliert. [Kaiserswerth](../kaiserswerth), [Messe und Anflug](../messe), Ufersteine, Schifffahrt und die Brücke behalten ihre eigenen Modelle.

## Quellen und gestalterische Grenzen

Geodaten © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), Auszug [BBBike Düsseldorf](https://download.bbbike.org/osm/bbbike/Duesseldorf/) aus dem lokalen Kursbestand vom 19.12.2026. Abgeleitete Standortdaten in diesem Ordner unter [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Die OSM-Nennung in der App beibehalten und Standortdaten mit den Kursdaten zugänglich machen. In den Weg- und Banklisten stehen die OSM-IDs der Vorlagen.

- Die beiden [landseitigen](https://www.openstreetmap.org/way/979712111) und [rheinseitigen](https://www.openstreetmap.org/way/816757281) Feldflächen liefern die Richtung der Schläge. [Treppe mit 16 Stufen](https://www.openstreetmap.org/way/5104684) und [Wendeplatz](https://www.openstreetmap.org/node/34914534) liegen am [Elbinger Weg](https://www.openstreetmap.org/way/5104683).
- [Reitanlage Bergerhof](https://www.reitanlage-bergerhof.de/), [Hofareal](https://www.openstreetmap.org/way/142742098), [Wirtschaftsweg](https://www.openstreetmap.org/way/430854869), [Lotzweg](https://www.openstreetmap.org/way/34323856) und [Leuchtenberg](https://www.openstreetmap.org/way/92838132). Die Grabenabschnitte [landseits](https://www.openstreetmap.org/way/673320568) und [am Rhein](https://www.openstreetmap.org/way/673320570) haben ein trockenes, mit Seggen bestandenes Profil. Unter dem Weg verläuft ein [Rohr](https://www.openstreetmap.org/way/673320571).
- [Zählstelle ohne Anzeige](https://www.openstreetmap.org/node/10902621057), [nördlicher](https://www.openstreetmap.org/node/7726507652) und [südlicher Wegweiser](https://www.openstreetmap.org/node/35962205). Die Farbgebung folgt dem öffentlichen [Foto des Wegweisers an der Flughafenbrücke](https://commons.wikimedia.org/wiki/File:Lohausen_-_Radwegweiser_Lohauser_Deich%2C_Flughafenbr%C3%BCcke_N.jpg). Die Beschriftungen sind gekürzt und dienen der Kulisse.
- [Stadt Düsseldorf zum Rheindüker](https://www.duesseldorf.de/aktuelles/news/detailansicht/newsdetail/alter-rheindueker-wird-saniert-1), [Schacht](https://www.openstreetmap.org/way/360745286), [Betriebsgebäude](https://www.openstreetmap.org/way/941890150), [Umzäunung](https://www.openstreetmap.org/way/941890149) und [kleiner Bau am Deich](https://www.openstreetmap.org/way/444281511). Die Gestaltung von Klinker, Türen, Winden und Geländern ist angenähert.
- [Blick in die Aue](https://commons.wikimedia.org/wiki/File:D%C3%BCsseldorf%2C_Lohausen%2C_Rheinaue%2C_2020-05_CN-04.jpg), [Gegenblick](https://commons.wikimedia.org/wiki/File:D%C3%BCsseldorf%2C_Lohausen%2C_Rheinaue%2C_2020-05_CN-03.jpg) und [Blick vom Deich](https://commons.wikimedia.org/wiki/File:Lohauser_Deich_90%2C_90b_%28D%C3%BCsseldorf%29%2C_2019_%2806%29.jpg) als Referenzen für Baumgruppen und offene Wiesen. Die [Stadt zur Pappelreihe](https://www.duesseldorf.de/medienportal/pressedienst-einzelansicht/pld/auf-dem-lohauser-deich-muessen-neun-baume-gefaellt-werden) beschreibt Veränderungen im Bestand. Die Standorte und Baumarten sind eine Auswahl.
- [Rheinkilometer 751](https://www.openstreetmap.org/node/1222216234), [750](https://www.openstreetmap.org/node/1222216436), Hektometertafeln 13236845333 bis 13236845340 und [Form der Rheinkilometrierung](https://www.deutsche-leuchtfeuer.de/binnen/rhein/rheinkilometer/rheinkilometer.html).

Land NRW, Geobasis NRW, [DGM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dgm1_tiff/), [DOM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dom1_tiff/), [LoD2](https://www.opengeodata.nrw.de/produkte/geobasis/3dg/lod2_gml/) und [Digitale Orthophotos](https://www.wms.nrw.de/geobasis/wms_nw_dop?service=WMS&request=GetCapabilities) unter [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0). Gelände aus dem lokalen Fernrelief-Export, Höhe der Baumkronen und des Stahlbaus stichprobenartig aus DOM1 minus DGM1. Die Luftbilder und Fotos dienen der Sichtprüfung. Keine Fototexturen oder Geodatenabfragen zur Laufzeit.

Die folgenden Ausschnitte des WMS-Layers `nw_dop_rgb` in EPSG:25832 erlauben den Abgleich. Koordinaten in Metern, jeweils West, Süd, Ost, Nord.

| Ort               | Ausschnitt                       |
| ----------------- | -------------------------------- |
| Elbinger Weg      | 341120, 5683810, 341230, 5683910 |
| Grüner Unterstand | 340860, 5683402, 341000, 5683542 |
| Weide am Lotzweg  | 340665, 5683242, 340805, 5683382 |
| Düker             | 340310, 5682320, 340410, 5682390 |
| Betriebshäuschen  | 340737, 5681382, 340877, 5681522 |

Die Kulturarten und die ruhende Schafgruppe stellen einen möglichen Sommerzustand dar. Die offene Mulde liegt als modellierter Bewuchs mit dunkler Sohle auf dem Höhenfeld. Gelände und Gewässer werden nicht eingeschnitten. Für die Kamera und die geglätteten Böschungen sind einzelne Standorte versetzt, insbesondere Unterstand, Wegweiser und Betriebshäuschen.

## Rendering und Prüfung

Die festen Teile verwenden [Kaiserswerths Geometriebaukasten](../kaiserswerth/fabric.ts) und die [Landwege-Materialien](../landwege/surfaces.ts) in 175-m-Abschnitten. Die feinste Ausstattung reicht 48 m, die mittlere 124 m, die Silhouette 395 m, die Wege 154 m. Der Radius des jeweiligen Abschnitts kommt hinzu. Die Blattgruppen verwenden die Wind- und Distanzshader von [Ackerbogen](../ackerbogen/material.ts) in 450-m-Abschnitten. Halme blenden bis 92 m, Acker und Schafe bis 194 m, Kronen bis 492 m aus. Es gibt keine Einzelobjekte pro Blatt, Tier oder Zaunpfosten.

Unter Linux ergab der DGM1-Durchlauf über die ganze Runde bei 16:9 im Cockpit durchschnittlich 1,17 zusätzliche Zeichenaufrufe und 2.021 Dreiecke, maximal 11 Aufrufe und 25.010 Dreiecke. Die belegten Attribut- und Indexbereiche umfassen 5,22 MiB. Das sind die Werte nach Sichtvolumenprüfung für den Hauptpass ohne Schattenpass, Spiegelungen oder Texturen. Die Ausgabe des Bildwerkzeugs zählt dagegen die gesamte Szene.

```sh
export STROM_ASSETS="$HOME/.cache/strom-assets"
nice -n 12 npm run typecheck
nice -n 12 npx vitest run src/lohausen tools/lohausen --maxWorkers=1
nice -n 12 node tools/lohausen/review.mjs 29132 31014 31572 32012 2996 4015
CAMERA=side nice -n 12 node tools/lohausen/review.mjs 31018 31419 4024
YAW=1.15 nice -n 12 node tools/lohausen/review.mjs 30287 30436 32036
OFFLINE=1 LIGHT=sunset CAMERA=wide nice -n 12 node tools/lohausen/review.mjs 31014 31511 32012
```

Der [Szenentest](../../tools/lohausen/scene.test.ts) verwendet den vollständigen Dreieckssatz und die bestehenden Prüfungen für Rad, Kameras, Wind und Fotomodus. Zusätzlich bleiben je Fahrlinie 3,25 m nach beiden Seiten für alle festen Objekte und Pflanzen frei. Nur flache Wege und Kontaktschatten dürfen bis an den Asphalt reichen. Der Test prüft auch bestehende Landwege und einzelne Sichtstrahlen zu den Pylonen und zum anfliegenden Flugzeug. Mit `STROM_ASSETS` vergleicht er die Geometrie in der Draufsicht mit den 6.206 freigegebenen Gebäudeteilen und 7.660 Pflanzpunkten. Ohne diesen Pfad entfällt der DGM1-Test.

Die [Bildprüfung](../../tools/lohausen/review.mjs) lädt den echten Renderer und bindet die Stage bei Bedarf in einem Vite-Build im Speicher ein. Sie prüft, welches Gelände und ob die Stadtdaten geladen wurden. Die Aufnahmen liegen unter `~/.cache/strom-review/lohausen/{full,offline}`. `YAW` aktiviert die Fotokamera mit dem Winkel in Radiant. `SECONDS_WORLD` legt die Weltzeit für den Anflug fest, standardmäßig 49 s. Nach dem zentralen Einbau lässt sich auch der vollständige Freiraumtest direkt ausführen.

```sh
STROM_FALLBACK=1 nice -n 12 npx vitest run tools/clearance/live.test.ts -t 'Große Rheinschleife' --maxWorkers=1
```
