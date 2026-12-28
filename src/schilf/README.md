# Fischereiamt am Stößensee

Das lange Haus am Wasser hinter der Stößenseebrücke (km 15,50–15,59) ist das
Fischereiamt Berlin, Havelchaussee 149/151, OSM-Weg
[96305690](https://www.openstreetmap.org/way/96305690), LoD2 `DEBE04YY500005ou`.
Das LoD2-Modell kennt nur Umriss, Traufe und First und bekam die allgemeine helle
Putzfassade. Tatsächlich ist es ein Bau von 1987 mit Klinkersockel, dunkler
Holzschalung, Ziegeldach und einem über 14 m langen Fensterband im Dach.

[fischereiamt.ts](./fischereiamt.ts) baut Haus, Hof und Straßenrand,
[fabric.ts](./fabric.ts) das Material, [kit.ts](./kit.ts) die Geometrie,
[site.ts](./site.ts) das Bezugssystem und die Gebäudemaske. `createSchilf` bindet
alles ein, die Schnittstelle der Stage bleibt gleich. Der übrige Ufersaum steht in
[tools/schilf](../../tools/schilf/README.md).

Lokale Meter: `u` ab der Südwestecke entlang der Südfassade nach Osten, `v` zur
Brücke, `y = NHN − 29,38`.

## Belegt und geschätzt

| Bauteil     | Belegt                                                                                                                                                                 | Geschätzt                                                                           |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Haus        | Umriss 25,2 × 16,5 m (LoD2), First 12,6 m, Dachneigung und flacher Mittelteil (DOM1, etwa ±0,2 m)                                                                      | Wandstärken, Traufdetails                                                           |
| Südfassade  | Klinker, Holzschalung von 3,7 bis zur Traufe, Fensterband `u` 4,6–19,1 m, vier Fenster bis `u` 10,8 m, helle Tür, zwei Dachfenster, Klimagerät (Foto, zurückgerechnet) | Drei weitere Fenster, genaue Teilung des Bands: acht Doppelfenster                  |
| Giebel      | Umriss, Bootsliegeplatz unter dem Westgiebel (Luftbild 2024)                                                                                                           | Fenster, Eingang im Osten, Größe des Bootstors                                      |
| Hof         | Granitpflaster, Zufahrt, drei Stellplätze, Mauer und Hublift am Einschnitt (Luftbild 2024)                                                                             | Ostkante 2–3 m zurückgenommen, weil grobe Geländestufen sie sonst verdecken         |
| Straßenrand | Stahlgeländer, grüner Gitterzaun, drei Fahnenmasten, einzelner Wagen (Foto)                                                                                            | Lage etwa ±1,5 m, Tiefe der Masten, Fahrzeugtypen, Wagen 1,3 m nach Norden versetzt |

Die Kamera des Fotos ist aus fünf Gebäudepunkten mit höchstens 5,3 von 1.920 Pixeln
Abweichung bestimmt. Fahnen, Schilder und Kennzeichen fehlen absichtlich. Die
Laterne aus dem Foto fehlt, weil an ihrer Stelle schon eine Leuchte aus
`havelbruecken` steht. Fischbecken nördlich des Hauses und der Wasserstand im
Einschnitt sind vom Rad nicht zu sehen und deshalb nicht gebaut.

## Kosten und Abstände

- Ein zusätzlicher Zeichenaufruf mit 1.446 Dreiecken, bis 135 m Abstand zum Haus
  5.288 mit Geländer, Zaun, Wagen und Beschlägen. Die Sichtweite von 1.010 m
  entspricht dem ersetzten LoD2-Haus. Schatten wirft das Mesh nur unter 45 m
  Abstand, dann mit einem weiteren Aufruf im Schattenpass. Keine Texturen.
- [Havelstadt](../havelstadt/index.ts) nimmt die eine Maske aus `site.ts` in seine
  Ausschlüsse auf, auch für die vereinfachten Grundrisse ohne Geodatenpaket.
- Kleinster Abstand zur Fahrlinie 6,72 m, das äußere Bankett endet bei 6,63 m.
  Zu allen vier Kameras bleiben 4,40 m, zu Stämmen und Leuchten 0,38 m.
- Das Pflaster folgt dem Gelände und liegt höchstens 0,20 m darüber. In groben
  Geländestufen taucht es bis 0,03 m ein, am Böschungsfuß auch etwas mehr.

Sichtbare Bildpunkte in Tausend bei 1.920 × 1.080, gerechnet auf der CPU gegen
Gelände, Brücke, Wald, Häuser und Leuchten. Fahrer, Verkehr und Schilf fehlen darin.
Der Wert für 15.559 stammt von einem Zwischenstand mit etwas breiterem Hof.

| Fahrmeter | Verfolger | Weit | Cockpit | Zu sehen                                   |
| --------- | --------: | ---: | ------: | ------------------------------------------ |
| 15.505    |        29 |   21 |      19 | Haus unter dem Bogen, davor das Geländer   |
| 15.550    |        98 |   75 |      78 | Südfassade mit Fensterband, Wagen, Masten  |
| 15.559    |       126 |  115 |     129 | Größte Ansicht, alle Ebenen hintereinander |
| 15.568    |        90 |  118 |     111 | Dach und beginnender Ostgiebel             |
| 15.590    |        12 |   77 |      75 | Hof, Zufahrt und Ostgiebel                 |

Diese fünf Stellen eignen sich für die Abnahme, 15.550 und 15.559 auch abends.

## Prüfen

```sh
STROM_ASSETS="$HOME/.cache/strom-assets" nice -n 18 \
  npx vitest run --maxWorkers=1 src/schilf/fischereiamt.test.ts
```

Ohne `STROM_ASSETS` entfällt nur die Prüfung mit echtem Gelände, Wald und Brücke.
`SIGHT=/pfad/datei` schreibt die sichtbaren Bildpunkte je Ansicht. Farbe, Muster und
Abendwirkung sind nicht im Browser geprüft. Das Shaderprogramm wurde mit
`glslangValidator` übersetzt.

## Quellen

- Land Berlin, [TrueDOP 2024](https://gdi.berlin.de/services/wms/truedop_2024),
  [TrueDOP Sommer 2025](https://gdi.berlin.de/services/wms/truedop_2025_sommer),
  [DOM1](https://gdi.berlin.de/data/dom/atom/0.atom),
  [DGM1](https://gdi.berlin.de/data/dgm1/atom) und
  [LoD2](https://gdi.berlin.de/data/a_lod2/atom/0.atom),
  [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0).
- © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), ODbL 1.0:
  Umriss, Zufahrt 1365589970 und Gehweg 1590413823.
- Foto in Fahrtrichtung vom April 2019, CC0:
  [Stößenseebrücke from Havelchausee 05](https://commons.wikimedia.org/wiki/File:St%C3%B6%C3%9Fenseebr%C3%BCcke_from_Havelchausee_05.jpg).
  Nur zum Messen und zur Anschauung, kein Bildmaterial ist Teil der App.
- [Geschichte des Fischereiamts](https://www.berlin.de/fischereiamt/fischereiaufsicht/geschichte/)
  zum Neubau von 1987. Die Wagen nutzen das Modell aus `brueckenverkehr`.
