# Kaiserufer und Cecilienallee

Die Auffahrt im Referenzbild der Rheinrunde bei 6,652 km liegt **rechtsrheinisch** an der Theodor-Heuss-Brücke in Golzheim. Die Löricker Runde erreicht diesen Ort bei 10,728 km. Links liegen im Bild die Häuser der Cecilienallee. Zuvor sah man hier die allgemeinen Stadtfassaden aus dem NRW-Gebäudemodell und die Geländetextur. Der örtliche Fotomodell-Ausschnitt umfasst diese Zeile bisher nicht.

Linksrheinisch verläuft die Rheinrunde zuerst am Kaiser-Wilhelm-Ring und Luegplatz unter der Oberkasseler Brücke, dann bei etwa 5,0 bis 5,6 km am Kaiser-Friedrich-Ring in Niederkassel. Die Löricker Runde entfernt sich hier vom Deich. Beide Kurse verwenden dieselben Weltkoordinaten. Am Kaiser-Wilhelm-Ring und am Luegplatz bleiben die fotografierten Wände des vorhandenen Stadtmodells frei. Ergänzt werden dort Straße, Gehwege, Licht und Vorgärten. Die Querung des Luegplatzes bleibt ausgespart.

## Einbau unter macOS und Linux

[urban.ts](../world/urban.ts) legt das Kaiserufer direkt nach der Uferbepflanzung an. Vor der Instanzierung entfernt [plantBanks](../world/planting.ts) auf den Straßenzügen die zufälligen Bäume und ergänzt die 56 gezielt platzierten Platanen. Die übrige Verteilung bleibt gleich. Der gemeinsame Baumatlas, Wind und die Instanzgruppen werden weiterverwendet. Das gilt für die Rheinrunde und die Löricker Runde.

Die Funktion `createKaiserufer(course, ground)` ist synchron und liefert `root`, `lamps`, `setDusk(enabled)`, `update(x, z)` und `dispose()`. Die vorhandene Beleuchtung liest die Laternen direkt aus den Stages. Es gibt keine zusätzlichen Figuren, Netzabrufe oder Asset-Dateien. Der Höhenabgriff funktioniert auch mit `createFallback`. Bei fehlendem Fotomodell bleiben die Gebäude von City erhalten.

## Modell und Grenzen

- Maßgeblich sind die Gebäudekanten und Traufen in [City](../city/rhine.json). Die 46 in [fronts.ts](./fronts.ts) erfassten Straßenfronten und Gebäudeseiten setzen auf diesen Wänden auf. City erhält für die 49 zugehörigen Gebäude- und Dachanker passende Farben. Die bestehende Geometrie, die Vertex-Reihenfolge und die vorberechnete Verschattung bleiben erhalten.
- Die Anordnung der Erker, Fenster, Balkone, Markisen, Eingänge, Gärten und Möblierung ist eine gestalterische Annäherung anhand örtlicher Referenzen. Zufahrten, Abstellplätze, Baumhöhen und das mobile Eisrad sind keine Bestandsaufnahme. Die Wölbung der Fahrbahn, Gehwegkanten und Pflanzflächen folgen dem Geländesampler mit kleinen Höhenzugaben. Ein zusätzlicher Schattentexturstreifen approximiert den Kronenschatten außerhalb der nahen Schattenkamera.
- Bei neuem LoD2-Export die Ankertests wiederholen. Erweitert sich die Abdeckung von `facades` oder `twin` auf die bearbeiteten Fronten in Niederkassel oder Golzheim, dort die betroffenen Fronten und die Farbzuordnung erneut abgleichen. Die Stage hat keinen eigenen Fotomodell-Loader.
- 14 räumliche Batches teilen sich ein Lambert-Material und ein Tiefenmaterial. Je Kachel werden die Indexbereiche bei 96 und 240 m verkürzt. Ab 510 m entfällt die Kachel, unter 62 m nimmt sie am Schattenpass teil. Die zwei prozeduralen Texturen belegen zusammen rund 0,7 MB inklusive Mipmaps. Die 56 zusätzlichen Platanen nutzen die vorhandenen Instanzgruppen.

In der lokalen Probe unter Linux belegen die vollständigen Geometriepuffer 4.417.500 Byte für 88.350 Dreiecke. Der Aufbau der Stage mit dem NRW-Gitter benötigte in Node rund 0,29 Sekunden CPU-Zeit. Bei 6,652 km waren vor Sichtfeldprüfung vier Kacheln aktiv. Im gesamten Tagbild bei 1000 × 580 stiegen die Zeichenaufrufe von 133 auf 141 und die eingereichten Dreiecke von 411.965 auf 466.599. Darin sind Änderungen an Bauminstanzen und Schatten enthalten. In der Dämmerung stiegen die Zeichenaufrufe von 136 auf 144. Die Messwerte stammen aus der privaten Integration mit beiden Einbauschritten und den lokalen Assets.

## Gitter und Hecken in der Entfernung

In der Verfolgerkamera bei 1920 × 1080 sind die Gitterstäbe an der Cecilienallee meist unter 0,5 und nie ganz 2 Pixel breit (höchstens 1,97 bei 6.650 m der Rheinrunde). Am linken Ufer erreichen einzelne Stäbe 2,2 Pixel. Der frühere harte Ausschnitt entschied je Pixel nach einem einzigen Punkt. MSAA half dabei nicht, weil die Entscheidung für alle Abtastpunkte galt.

[railing.ts](./railing.ts) berechnet jetzt den exakten Flächenanteil von Stäben und Holmen über der Pixelbreite, getrennt nach beiden Richtungen und damit auch bei schrägem Blick. Mit MSAA wählt der Anteil die Abtastpunkte (`alphaToCoverage`). Ohne MSAA bleiben Stäbe ab 2 Pixeln scharf, schmalere folgen einem festen Bildschirmraster. Der Schattenpass behält den harten Ausschnitt. Das gilt für alle Gitter der Stage, also auch für Balkone und das linke Ufer.

Die Blattbüschel auf den Hecken erscheinen je Kachel 96 m vor dem Rad, an der Cecilienallee bei 6.599 m (Löricker Runde 10.675 m) 45 Stück in einem Bild. Sie lösen sich nun zwischen 55 und 88 m Kameraabstand vom Blattrand her auf und sind vor jedem Kachelwechsel verschwunden. Geometrie, Texturen, Dreiecke und Draw Calls bleiben gleich.

| Rheinrunde, 12 Bilder ab | Flimmern vorher | mit MSAA | ohne MSAA | Moiré vorher | mit MSAA | ohne MSAA |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 6.580 m | 0,51 | 0,10 | 0,26 | 0,14 | 0,03 | 0,06 |
| 6.605 m | 0,53 | 0,10 | 0,32 | 0,16 | 0,03 | 0,06 |
| 6.630 m | 0,51 | 0,10 | 0,37 | 0,16 | 0,03 | 0,06 |

[railing.test.ts](../../tools/kaiserufer/railing.test.ts) führt dafür das ausgelieferte GLSL auf der CPU aus, bei 10 m/s und 60 Hz auf Ersatzgelände. Verglichen wird mit 64 Abtastpunkten je Pixel. Flimmern ist die mittlere quadratische Änderung des Fehlers von Bild zu Bild, Moiré der mittlere Fehler über 4 × 4 Pixel, beides als Anteil der Deckung. Verdeckung, Farbkontrast und die Rundung der Deckung durch den Grafiktreiber sind nicht enthalten. Angenommen ist die Rundung auf vier Abtastpunkte. `KAISERUFER_METRICS=1` gibt die Werte aus. Eine Messung auf der GPU steht aus.

Grafikabnahme mit Kamera `chase`, 1920 × 1080, in Bewegung:

| Rheinrunde | Löricker Runde | Worauf achten |
| ---: | ---: | --- |
| 6.580–6.610 | 10.656–10.686 | Zäune im schrägen Blick ohne wandernde Muster, Hecken bei 6.599 ohne Sprung |
| 6.630–6.655 | 10.706–10.731 | Größte Stäbe der Cecilienallee klar erkennbar, Balkongitter ruhig |
| 4.490–4.510 | – | Gegenprobe am linken Ufer, breiteste Stäbe weiterhin scharf |

## Prüfen

```sh
npx tsc --noEmit
STROM_ASSETS="$HOME/.cache/strom-assets" npx vitest run --maxWorkers=1 tools/city tools/kaiserufer
SOFTWARE=1 CHROME=chrome STROM_ASSETS="$HOME/.cache/strom-assets" STATIONS='4500 4990 5300 5500 5560 5600 6600 6630 6652 6674' COURSES=city nice -n14 node tools/rides/run.mjs
SOFTWARE=1 CHROME=chrome STROM_ASSETS="$HOME/.cache/strom-assets" LIGHT=dusk STATIONS='5290 5510 6630 6652 6674' COURSES=city nice -n14 node tools/rides/run.mjs
SOFTWARE=1 CHROME=chrome STROM_ASSETS="$HOME/.cache/strom-assets" STATIONS='4490 10728 10750' COURSES=north nice -n14 node tools/rides/run.mjs
```

Der Geometrietest prüft im Abstand von 0,5 m drei Fahrhöhen und die Augenpunkte aller vier Kameras gegen die Dreiecke aller Detailstufen. Er läuft immer mit Ersatzgelände und bei gesetztem `STROM_ASSETS` zusätzlich mit den beiden NRW-Höhengittern. Die Platanen haben einen separaten konservativen Abstandstest. Die Softwarebilder dienen der Sichtprüfung und liefern keine GPU-Bildraten.

## Quellen und Nutzung

- **© OpenStreetMap contributors** für die bearbeiteten Straßenachsen und die daraus abgeleiteten Geodaten. [OpenStreetMap und Lizenz](https://www.openstreetmap.org/copyright), [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Die abgeleitete Geodatensammlung in [streets.ts](./streets.ts) und die darauf bezogenen Standortdaten unterliegen der ODbL 1.0. Bei Veröffentlichung die [Attributionshinweise des Kurses](../course/README.md) beachten. Lokaler Auszug aus [BBBike Düsseldorf](https://download.bbbike.org/osm/bbbike/Duesseldorf/), Stand 19.12.2026. Die Stützpunkte sind in das Kursraster projiziert, gerundet und reduziert. Beispiele sind [Cecilienallee](https://www.openstreetmap.org/way/8166049), [Kaiser-Friedrich-Ring](https://www.openstreetmap.org/way/154834860) und [Kaiser-Wilhelm-Ring](https://www.openstreetmap.org/way/257352354).
- Land NRW, Geobasis NRW, [3D-Gebäudemodell LoD2](https://www.opengeodata.nrw.de/produkte/geobasis/3dg/lod2_gml/), [DL-DE Zero 2.0](https://www.govdata.de/dl-de/zero-2-0). Details zu Projektion und Export in der [City-Dokumentation](../../tools/city/README.md).
- Bildreferenzen der Landeshauptstadt Düsseldorf, Vermessungs- und Katasteramt, [Düsseldorf in 3D](https://www.duesseldorf.de/vermessung/service-infos-und-fachkunden/3d-stadtmodell), [Lizenzangabe DL-DE Zero 2.0](https://www.duesseldorf.de/vermessung/3d-impressum). Zur Sichtung wurden Fotoausschnitte der Stadtmodellkacheln beider Ufer herangezogen, unter anderem 17/67998/43735, 17/67998/43736, 17/67999/43736 und 17/67994/43739. Die neuen Modelle enthalten keine übernommenen Bilddaten.
- Stadt Düsseldorf zur [Gestaltung des Oberkasseler Rheinufers](https://www.duesseldorf.de/stadtrecht/6/61/61-101-2), zur [Gasbeleuchtung](https://www.duesseldorf.de/fileadmin/Amt63/denkmalschutz/Gasleuchten/200926_Denkmalliste-Gasbeleuchtung_Anhang-5_Beschreibung-Bewertung-Gebiete.pdf#page=160) und zum [Rheinpark](https://www2.duesseldorf.de/fileadmin/Amt68/gartenamt/pdf/parks/68_Br_PPW_Rheinpark_web_bf.pdf).
