# Vorplatz an der Buskehre

Ergänzung zum bestehenden [Schmetterlingsplatz](../../tools/schmetterling/README.md). Der Schwerpunkt
liegt rechts der Fahrlinie zwischen etwa −39 und +36 m um Start und Ziel (Runde 22.125,84 m). Die Stage,
ihre Schnittstelle und die `treeExclusions` sind unverändert.

- **Grünstreifen zwischen Buskehre und Waldparkplatz.** Bisher durchgehend gepflastert, jetzt eine
  bewachsene, an den Rändern abgetretene Fläche im Umriss von OSM 1036897566. Sie liegt höchstens
  20 cm über dem Pflaster von Eichkamp, der Rand steckt darunter.
- **Holztafel „Schmetterlingsplatz“** mit Schmetterling auf einem Rundholz, darunter das Parkschild.
  Daneben Zeichen 250 mit Zusatz. Zwei geweißte Steine stehen jetzt hier statt am Gehweg.
- **Gehwegkanten.** Erde und ungemähtes Gras schließen die offene Stufe zwischen Platten und Rasen
  rund um die Grasinsel und an der Ostecke bis +36 m. Die Rückseite der Wartehalle bleibt frei.

## Belegt und geschätzt

| Element                     | Beleg                                                | Schätzung                                                        |
| --------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------- |
| Lage und Form des Streifens | OSM, Frühjahrs- und Sommerluftbild 2025              | Wuchshöhe, abgetretener Rand                                     |
| Tafel, Parkschild, Steine   | Foto von 2014, zeigt Aufbau, Farben und Proportionen | Standort auf rund 2 m, Höhe 3,2 m über die Schildbreite skaliert |
| Zeichen 250 mit Zusatz      | dasselbe Foto                                        | „Bus frei“ statt des Betreibernamens                             |
| Grasinsel mit Laub          | OSM 1036897565, Luftbilder                           | Breite des Saums 0,3 bis 0,95 m                                  |

Ob die Tafel heute noch steht, ist nicht belegt. Kleingedrucktes ist nur als Linie angedeutet. Die drei
Bäume auf dem Streifen (OSM 9552527166, 9552527167, 9552527168) fehlen, weil Bäume zum Grunewald-Modul
gehören. Ihre Standorte sind frei. Der Platz trägt den Namen seit dem 13.05.1929, vorher hieß er Platz A.
Die Mahnmale am Bahnhof Grunewald liegen außerhalb und werden weder dargestellt noch angedeutet.

## Kosten

Ein zusätzliches Mesh mit 5.898 Dreiecken und 638 KB, sichtbar von −120 bis +118 m. Dort kommt ein Draw
Call hinzu, in der Nähe ein weiterer im Schattenpass. Auf dem Rest der Runde keiner. Material und Textur
sind die vorhandenen, der Rasen entsteht im bestehenden Shader. Zusammen sind höchstens 32.860 Dreiecke
der Stage aktiv, vor der Sichtfeldprüfung. Die Bildrate wurde nicht gemessen.

## Ausblenden der Gehölze

Die drei Gehölzkacheln wechseln ihren Indexbereich als Ganzes, gemessen ab Rad. Ohne Übergang sprangen
bei 1080p bis zu 21.392 Pixel Projektionsfläche und bis 105 Pixel hohe Zweige in einem Bild (Runde 130,
21.942 und 22.130 m, ohne Verdeckung durch andere Objekte). Jeder Zweig löst sich jetzt vorher blattweise
auf, spätestens 37, 101 und 183 m vor der Kamera ([leaves.ts](leaves.ts)). Dreiecke und Draw Calls bleiben
gleich, hinzu kommt ein Byte je Vertex. An elf Stationen bleiben mindestens 95 % der projizierten
Kartenfläche stehen, wenn man die Endabstände als harte Grenze rechnet. Ein Test prüft alle Wechsel aus
allen vier Fahrkameras.

## Grafikabnahme

Jeweils Tag und Dämmerung, Kamera `chase`.

1. **22.061 m** (−65): Streifen und Tafel im Überblick, Bus dahinter.
2. **22.081 m** (−45): Tafel rechts im Bild, rund 190 Pixel hoch bei 1080p. Beste Stelle.
3. **22.092 m** (−34): Schwenk zur Buskehre, Saum der Grasinsel.
4. **22.108 m** (−18): Gehwegkante an der Insel aus der Nähe.
5. **0 m**: Startblick auf die Ostecke. Der Saum endet bei +36 m.

Der Schriftzug ist aus der Fahrt kaum lesbar, die Tafel ist dort etwa 40 Pixel breit.

```sh
STROM_ASSETS="$HOME/.cache/strom-assets" nice -n18 npx vitest run src/schmetterling --maxWorkers=1
```

Die Tests prüfen beide Geländevarianten gegen das echte Pflastermesh, dazu Fahr- und Kamerastreifen, Bus,
Wartehalle, Masten, Personengruppen, Sichtweite, Leserichtung und Freigabe.

## Quellen

- © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), ODbL 1.0, Stand 26.12.2026.
  [Streifen](https://www.openstreetmap.org/way/1036897566), [Insel](https://www.openstreetmap.org/way/1036897565).
- Geoportal Berlin, [Orthophotos Frühjahr 2025](https://gdi.berlin.de/services/wms/dop_2025_fruehjahr?SERVICE=WMS&REQUEST=GetCapabilities)
  und [TrueDOP Sommer 2025](https://gdi.berlin.de/services/wms/truedop_2025_sommer?SERVICE=WMS&REQUEST=GetCapabilities), nur zur Ansicht.
- Bodo Kubrak, [Schmetterlingsplatz](<https://commons.wikimedia.org/wiki/File:Schmetterlingsplatz_(Berlin-Grunewald).JPG>), 03.04.2014, nur zur Ansicht.
- Bezirksamt Charlottenburg-Wilmersdorf, [Schmetterlingsplatz](https://www.berlin.de/ba-charlottenburg-wilmersdorf/ueber-den-bezirk/freiflaechen/plaetze/artikel.157078.php).
