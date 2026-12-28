# Wartender Linienbus an der Buskehre

Ergänzt die [Beschreibung der Straßenzüge](../../tools/eichkamp/README.md) um das Fahrzeug an der Endhaltestelle
S Grunewald, Schmetterlingsplatz. Es ersetzt die gelbe 12-m-Kiste. Andere Instanzen gab es nicht.

## Befund

An dieser Kehre endet nur die Ringlinie 349. M19 und 186 halten auf der anderen Seite des Bahnhofs. Die 349 fährt ein
Auftragsunternehmer mit Minibussen. Ein 12-m-Bus ist hier nicht belegt. Modelliert ist deshalb ein **Sprinter City 45**,
Baujahr 2023, weiß mit gelber Front.

| Element                                      | Beleg                                                       | Schätzung                                            |
| -------------------------------------------- | ----------------------------------------------------------- | ---------------------------------------------------- |
| Typ, Farben, Anzeige „349 S Heerstr.“        | Foto vom 17.02.2026, Linie 349 am S Grunewald               |                                                      |
| Minibus wartet in der Kehre                  | TrueDOP 2024: weißes Dach, gelbe Front, Länge 6,8 m ± 0,3 m | könnte dort noch der ältere City 35 mit 6,9 m sein   |
| 7,367 × 2,02 × 2,92 m, Radstand 4,325 m      | Produktblatt, hinterer Überhang 2,015 m aus dem Fahrbericht | Querschnitt und Rundungen nach Fotos                 |
| Doppeltür mittig rechts, 13 Sitze, Hochboden | Produktblatt, Werksfotos                                    | Sitzteilung, Stangen, Armaturen                      |
| Heck mit zwei Türen, stehenden Leuchten      | Innenfoto zeigt zwei Heckfenster, Seitenfoto die Leuchten   | Einteilung der Leuchten, Liniennummer im Heckfenster |
| Standort                                     | OSM-Weg 14370305, unverändert aus `streets.json`            | 2024 stand der Bus 7,5 m weiter nordwestlich         |

Hersteller- und Betreiberzeichen, Werbung, Wagennummer und Kennzeichen fehlen absichtlich.

## Aufbau

`minibus.ts` enthält die Geometrie, `waitingBus.ts` Material, Aufstand und Sichtbarkeit. Jedes Rad steht über
`settle` auf dem gerenderten Pflaster. Die Scheiben sitzen vertieft in der Karosserie, dahinter liegen Sitze, Stangen
und Fahrerplatz. In der Dämmerung leuchten Innenraum, Positionslichter und Anzeigen. Die Anzeigen nutzen den
vorhandenen Schilderatlas und seinen Draw Call.

## Kosten

| Entfernung   | Draw Calls | Dreiecke                |
| ------------ | ---------- | ----------------------- |
| bis 62 m     | 2          | 5.618 + 368 transparent |
| 62 bis 190 m | 1          | 2.710                   |
| darüber      | 0          | 0                       |

Dazu im Schattenpass ein Aufruf mit 36 Dreiecken. Geometrie 392 KB, keine neue Textur. Der Aufbau dauerte unter
hoher Last einmalig 40 bis 310 ms. Die Bildrate wurde nicht gemessen.

## Grafikabnahme

Kamera `chase`, Tag und Dämmerung. Größen für 1080p aus `rideCamera` gerechnet, Baumstämme berücksichtigt, Kronen nicht.

1. **22.050 m**: Heck und Türseite, 59 m entfernt, 49 Pixel hoch. Wechsel zur Nahstufe.
2. **22.075 m**: fast genau von hinten, 82 Pixel. Leuchten, Heckfenster, Reifenaufstand.
3. **22.088 m**: Schwenk auf die Fahrerseite, 126 Pixel.
4. **22.096 m**: größte vollständige Ansicht, 192 Pixel. Beste Stelle, Durchblick auf Sitze und Innenlicht.
5. **22.100 m**: Bus läuft rechts aus dem Bild.

Front und Zielanzeige sieht man nur mit frei gedrehter Kamera. Der Bus ist 4,6 m kürzer als das alte Modell und wirkt
entsprechend kleiner.

```sh
STROM_ASSETS="$HOME/.cache/strom-assets" nice -n18 npx vitest run src/eichkamp src/schmetterling --maxWorkers=1
```

## Quellen

Fotos und Luftbilder nur zur Ansicht, nichts davon ist im Projekt enthalten.

- busphoto.eu, [Wagen 8735, Linie 349, S Grunewald](https://busphoto.eu/photo/878435/?vid=953287), 17.02.2026.
- bus-bild.de, [Sprinter auf der Linie 349](https://www.bus-bild.de/bild/deutschland~staedte-a---c~berlin/189723/berliner-taxi-innung-bvg-sub-mit.html), November 2020.
- [Produktblatt Sprinter City 45](https://www.kemas.com/files/site/Produktblatt_Sprinter_City_45.pdf), Stand 06/22, und
  [Fahrbericht zur Elektroversion](https://nord-ostsee-automobile.de/wp-content/uploads/2023/05/Fahrbericht_Sprinter_City45_Electric.pdf).
- Geoportal Berlin, [TrueDOP 2024](https://gdi.berlin.de/services/wms/truedop_2024?SERVICE=WMS&REQUEST=GetCapabilities).
- BVG, [Linie 349](https://www.bvg.de/de/verbindungen/linienuebersicht/349).
- © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), ODbL 1.0, [Buskehre](https://www.openstreetmap.org/way/14370305).
