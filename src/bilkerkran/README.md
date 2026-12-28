# Bilker Hafenkran

Der Drehkran von 1894 am Parlamentsufer, für `city` und `north`. Auf `long` und `havel` oder ohne modelliertes Ufer bleibt die Stage leer.

```ts
stages.push(createBilkerKran(course, ground.ground))
```

## Lage

|                    | Fahrt-Meter | rechts der Fahrlinie |
| ------------------ | ----------: | -------------------: |
| Echte Drehachse    |     1.302,8 |                1,3 m |
| Drehachse im Spiel |     1.302,8 |                7,9 m |

**Die echte Lage ist belegt.** Die vereinfachte Fahrlinie läuft durch den realen Betonsockel. Der Kran rückt deshalb 6,6 m quer Richtung Rhein auf den Rasen zwischen Radweg und Uferweg. Meterposition und Richtung des Auslegers (36,7° nördlich von Ost, also den Fahrern entgegen) bleiben echt.

- Sockel mit 2,8 m Radius, 5,1 bis 10,7 m rechts der Fahrlinie. Der Uferweg beginnt mit DGM1 bei rund 10,8 m und bleibt frei.
- Kein Bauteil näher als 4,7 m an der Fahrlinie. Neben dem Radweg bleibt ein Streifen für Spaziergänger bis 4,6 m, über die volle Höhe geprüft.
- Über den Uferweg ragt nur der Ausleger, mehr als 4 m über dem Weg. Der Haken hängt über 6 m hoch.
- `locate` in [site.ts](./site.ts) liefert Mittelpunkt und Höhe. Die Höhe folgt `banks` aus [parlamentsufer](../parlamentsufer/README.md) und dem Bodensampler.
- Am Sockel folgt die äußere Kante des unteren Wegs auch im Ersatzgelände der auf DGM1 gemessenen Breite von gut 13,1 m. Zu den Seiten gleicht sie sich über jeweils 33 m wieder an den Verlauf des einfacheren Geländes an. Der Weg folgt der Böschung ein Stück nach unten, damit der Blick auf das Wasser offen bleibt.

## Einbau und Sicht

Kran und Ufer verwenden in [urban.ts](../world/urban.ts) dieselben Querschnitte. So müssen die Geländehöhen an dieser Stelle nur einmal abgefragt werden. Die kurzen Spazierwege enden vor dem Sockel und beginnen erst wieder dahinter. Die Platane bei 1.248 m bleibt als Vordergrund im Bild. Die Baumreihe am vereinfachten Ufer lässt die Spitze des Auslegers bei 1.285 m frei.

## Aufbau und Kosten

Zwei Geometrien mit einem gemeinsamen Material. [model.ts](./model.ts) enthält Tragwerk, Führerhaus, Tank und Hakenflasche (sichtbar bis 900 m) sowie Rollenkranz, Geländer, Laufsteg, Verbände, Seilrolle und Traglastschild (vollständig bis 170 m, Teil für Teil bis 222 m).

- Rund 6.100 Dreiecke, 0,5 MB Puffer, eine erzeugte Textur mit 128². Keine Downloads.
- Höchstens zwei Zeichenaufrufe, dazu zwei im Schattendurchlauf, solange der Kran die Schattenkarte berührt.
- Aufbau rund 0,15 bis 0,25 s unter Linux, überwiegend für `banks`.

Nieten, Bretter, abgeblätterte Farbe, Rostfahnen und Sprossen entstehen im [Material](./material.ts) in echten Metern und blenden unter Pixelgröße aus. Abends reagiert es über `roadLight` auf Laternen und Radlicht. Eigenes Licht hat der Kran nicht.

## Übergänge mit der Entfernung

Beide Schaltpunkte liegen dort, wo sie nichts im Bild ändern. Gemessen auf der CPU mit DGM1, Ufer, Bauten und nahen Bäumen, `chase` bei 1080p und der echten Schattenkarte (±28 m, 2.048²). Blattwerk ist dabei nur angenähert, ferne Baumsilhouetten fehlen.

**Schatten, Freigabe bei 96 m.** Der Kran erreicht die Schattenkarte tagsüber ab 92,4 m, in der Dämmerung ab 56,6 m und bei Abendsonne ab 49,5 m. Danach wächst der Schatten vom Rand der Karte her ins Bild. Die frühere Freigabe bei 44 m schaltete ihn in einem Bild ein:

| Licht      | Sprung bei 1.260 m, Pixel über 10 % | jetzt je Meter Fahrt an dieser Stelle |
| ---------- | ----------------------------------: | ------------------------------------: |
| Tag        |                               5.414 |                              rund 400 |
| Abendsonne |                               3.859 |                  höchstens rund 1.000 |
| Dämmerung  |                               2.518 |                              rund 200 |

**Beschläge, 178 bis 222 m vor der Kamera.** Jedes der 144 Teile erscheint im Vertex-Shader bei einer eigenen Entfernung, ohne `discard` und ohne Texturabfrage. Bei der früheren Grenze von 170 m (1.133 m) änderten sich 83 Pixel in einem Bild um mehr als 15 %, durch die Fahrbewegung allein keiner.

Dafür kommen beim Anfahren ein Zeichenaufruf zwischen 230 und 170 m und bis zu zwei Schattenaufrufe zwischen rund 96 und 44 m hinzu, nach der Vorbeifahrt entsprechend. Die Höchstzahl je Bild bleibt gleich. Die Bildrate wurde nicht gemessen.

## Belegt und geschätzt

Belegt:

- Standort: [OSM-Punkt 1554810208](https://www.openstreetmap.org/node/1554810208), © OpenStreetMap contributors, ODbL.
- Baujahr, mattsilbernes Gestänge, blaues Führerhaus aus Holz: [Stadt Düsseldorf](https://www.duesseldorf.de/stadtgruen/park/rheinpark-bilk).
- Richtung und Grundriss: Orthofoto von Geobasis NRW (WMS `nw_dop_rgb`, Bildflug 07.04.2025). Der Kran ist darauf vorhanden. Einen neueren Beleg gibt es hier nicht.
- Höhen: DOM1 minus DGM1, Kachel 343/5676 von 2022. Auslegerspitze rund 12 m, Bock rund 10 m, Führerhaus rund 4,5 m, Tank 5 bis 6 m. Geobasis NRW, DL-DE Zero 2.0.
- Aufbau, Rollen, Fachwerk, Schild „TRAGKR. 30000 KG“: [Fotos auf Commons](https://commons.wikimedia.org/wiki/Category:Hafenkran_am_Parlamentsufer) von 2012 bis 2019, nur zur Ansicht.

Geschätzt: Profilstärken, Nietabstände, Fenstermaße, Seilführung und Verteilung der Schäden. Lage der Drehachse und Reichweite auf etwa 0,5 m genau. Graffiti und Aufkleber fehlen absichtlich, stattdessen gibt es blasse Übermalungen im unteren Holz. Die Tür auf der Rheinseite und das Pflaster rund um den Sockel fehlen.

## Prüfen

```sh
export STROM_ASSETS="$HOME/.cache/strom-assets"
nice -n 18 npx vitest run src/bilkerkran --maxWorkers=1
```

Geprüft werden Fahrraum, alle vier Kameras, beide Gehstreifen, Sockel im Boden, Sicht über das Gelände, Windung und Normalen, Budget, Übergänge mit der Entfernung und Freigabe. Baumkronen und das grobe Gelände-LOD sind nicht im Test.

| Station         | Kamera         | Sichtkontrolle                                                         |
| --------------- | -------------- | ---------------------------------------------------------------------- |
| 1.075 bis 1.135 | chase          | Geländer und Verbände kommen einzeln, hinter der Platane               |
| 1.200           | wide           | Fernwirkung, Verdeckung durch die Platane bei 1.248 m                  |
| 1.210 bis 1.262 | chase          | Schatten wächst stetig, Tag ab 1.216 m, Abendsonne 1.254 bis 1.262 m   |
| 1.255           | chase          | Ganzer Kran frei im Bild, rund 420 von 1.080 Pixeln hoch               |
| 1.280           | chase, cockpit | Verglaste Front mit Kreuzstreben und Schild, Ausleger über dem Uferweg |
| 1.296           | side           | Blaues Holz, Fenster, Nieten am Tank, Rollenkranz, Sockel im Rasen     |
| 1.300           | side           | Größte Nähe, Flimmern der Nieten und Bretter in Bewegung               |

1.255 und 1.296 m zusätzlich in der Dämmerung ansehen.
