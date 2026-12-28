# Sommerhecken am Wittlaerer Leinpfad

[createHedges](./index.ts) ergänzt ausschließlich die Große Rheinschleife (`long`).
In [country](../world/country.ts) nach dem Gelände einhängen.

```ts
import { createHedges } from '../hecken'

stages.push(createHedges(geography, ground))
```

Der Aufbau ist synchron. Die Stage benötigt nur `geography.route` und die
Bodenhöhe `ground(x, z)` in Spielmetern. `update(x, z, timeSeconds)` erhält die
Fahrerposition und die laufende Szenenzeit. `dispose()` entfernt die Gruppe
und gibt Geometrien, beide Materialien und die gemeinsame Textur frei.

## Standorte und Freiräume

Die Standorte in [plants.ts](./plants.ts) sind gestalterisch gewählt.
Die Fotovorlage diente zur Beurteilung von Silhouette und Staffelung. Sämtliche
Pflanzen und Texturen entstehen prozedural aus festen Startwerten. Es gibt
keine zusätzlichen Downloads, Materialdateien oder Vorverarbeitungsschritte.

- Am linken Wegrand von 24.450 bis 24.660 m wechseln überhängende Kronen,
  freiliegende Ruten, verflochtenes Altholz, bodennahe Ranken und Gras.
  Die Hauptmasse liegt etwa 3 bis 5 m links der Fahrlinie. Einzelne
  Triebspitzen reichen bis auf rund 2,4 m heran.
- Die Öffnung bezieht sich auf `wittlaer759` in [course.ts](../world/course.ts).
  Bei 24.526 m bleibt Platz für eine separat gesetzte, längs zum Weg stehende
  Tafel von 4,1 × 2,45 m bei −2,6 m. Zwischen 24.522,9 und 24.529,1 m
  bleiben die ersten 3,1 m links frei. Die Hecke weicht schon im Anlauf zurück.
  Die anderen Kilometerzeichen bei 23.645, 25.553, 26.674 und 27.755 m
  haben jeweils über 7 m freien Raum in beiden Richtungen.
- Auf der Flussseite stehen fünf niedrige Weidengruppen nahe den Buhnen.
  Bei 21,1 km und 23,1 km begleiten je zwei kürzere, weiter zurückgesetzte
  Hecken die Wiesen. Die Zwischenräume bleiben offen.
- Die [Seitenkamera](../world/rideCamera.ts) fährt bei −2,8 m in 1,38 m Höhe.
  Zweige auf Augenhöhe wachsen deshalb weiter hinten. Die Geometrie lässt den
  Kameraweg frei. Zusätzlich blendet der Shader Laub direkt an der Linse aus.
  Bei geänderter Kameraführung oder Trasse die Freiräume erneut prüfen.
  Die separate Tafel auf −2,6 m braucht bei der Integration einen eigenen
  Sichttest für die Seitenkamera.

## Gärten am Leinpfad, 24.315–24.441 m

Vor der Feldhecke liegen in Bockum Terrassengärten über dem Leinpfad. Das
Gelände zeigte dort nur eine glatte graue Böschung. [gardens.ts](./gardens.ts)
baut diesen einen Ort nach. Er liegt in denselben vier Schichten, im selben
Material und im selben Atlas wie die Hecken und braucht keinen eigenen Aufruf.

| Kursmeter     | Bestand                                                                            |
| ------------- | ---------------------------------------------------------------------------------- |
| 24.315–24.329 | Lockere Sträucher unter dem Haus westlich der Treppe                               |
| 24.329,75     | Öffentliche Treppe von „Am Damm“ zum Leinpfad, Handlauf, heller Pfosten            |
| 24.331        | Immergrüne Reihe hangaufwärts neben der Treppe                                     |
| 24.333–24.384 | Niedrige Schnitthecke, Hang mit 75 runden Sträuchern, obere Hecke, Terrassenkanten |
| 24.384–24.404 | Grenzhecke, dunklere Hecke, Holzterrasse mit Staudenband, Pforte mit Stufen        |
| 24.407–24.440 | Großer Strauch, hohe Hecke, zweite Pforte bei 24.434 m, Heckenrücklauf             |
| 24.442–24.449 | Rasen ohne Pflanzung, der Blick hangaufwärts bleibt offen                          |

**Belegt** sind Lage und Unterbrechungen der Hecken, die Standorte der runden
Sträucher, Terrassenkanten, Grenzmauern und Pforten im Orthophoto. Die Höhen der
Hecken folgen der Differenz aus DOM1 und DGM1, gerundet auf etwa 0,2 m. Die Treppe
ist OSM-Weg 248102344. Ein Foto vom linken Ufer bestätigt die Folge aus unterer
Hecke, Strauchhang, oberer Hecke und heller Terrassenkante im Sommer.
**Geschätzt** sind Pflanzenarten und Farbtöne, Stufenmaß, Handlauf, Form der
Pforten, Oberfläche der Mauern und die Bodendecker zwischen den Sträuchern.

Das Spielgelände ist am Weg geglättet. Es steigt erst weiter hinten an als das
DGM1, an der Terrassenkante um gut 2 m versetzt. `onBank` verschiebt
die Querlage des Hangs deshalb auf die passende Höhe. Die Hecken am
Weg behalten ihren gemessenen Abstand. Auf dem ebenen Ersatzgelände
entfallen Terrassen, Grenzmauern und Handlauf.

Die Flussseite und der Baumbestand bleiben unverändert. Bis 3,2 m links der
Fahrlinie wächst nur kurzes Gras. Die 759 steht 85 m weiter.
Der zweite gemeldete Blick ab 24.889 m ist nicht gebaut. Orthophoto und
DOM1 zeigen dort eine geschnittene Hecke bei 2 bis 4 m links von 24.838 bis 24.895 m,
um 24.890 m hohe Gehölze und danach terrassierte Gärten mit Querhecken. Für einen
späteren Ausbau eignen sich dieselben Bausteine.

Quellen, abgerufen am 27.12.2026:

- Land NRW, Geobasis NRW, DGM1 und DOM1 2022, LoD2 und
  [digitale Orthophotos](https://www.wms.nrw.de/geobasis/wms_nw_dop),
  [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0).
- [OSM-Weg 248102344](https://www.openstreetmap.org/way/248102344), © OpenStreetMap contributors, ODbL.
- Nur zur Orientierung, ohne Übernahme von Bildinhalten:
  [NSG Die Spey (Meerbusch) (6)](<https://commons.wikimedia.org/wiki/File:NSG_Die_Spey_(Meerbusch)_(6).jpg>)
  auf Wikimedia Commons.

Für die Grafikabnahme eignen sich `24322-cockpit`, `24335-chase`, `24345-wide`,
`24378-chase` und `24402-chase`, dazu `24335-chase-sunset` für den Abend.

## Darstellung und Kosten

[atlas.ts](./atlas.ts) zeichnet in einen linearen RGBA8-Atlas mit 1.024 × 1.024
Pixeln. Rot und Grün beschreiben die Neigung der Blatthälften, Blau die
Helligkeit einschließlich der Adern und Alpha die Deckung. Die Werte sind für
die Mipmaps mit der Deckung gewichtet. Die gefalteten Zweige bleiben im Raum
ausgerichtet. Wind bewegt vor allem die Triebspitzen. [material.ts](./material.ts)
verwendet dieselbe Verformung und Blattmaske für Licht und Schatten mit den
Shader-Includes von Three.js r188. Ohne MSAA greift ein Alpha-Test.

[batch.ts](./batch.ts) ordnet die Geometrie nach Kursmetern. Je Schicht reicht
ein zusammenhängender Indexbereich für beide Seiten. Die Entfernung steuert
die Deckung jedes Triebs vor dem Entfernen aus dem Zeichenbereich. Beim Fahren
ändern sich nur die Uniform für Position und Zeit, Sichtbarkeit und Zeichenbereich.

| Schicht                           | Maximale Reichweite | Wirft Schatten |
| --------------------------------- | ------------------: | -------------- |
| Kronen                            |               157 m | ja             |
| Zweige, Grundgerüst und Laubstreu |                37 m | ja             |
| Triebspitzen und Verzweigungen    |                19 m | nein           |
| Gras, Ranken und Flechtwerk       |                16 m | nein           |

Alle Schichten empfangen Schatten. Geometriepuffer belegen zusammen 8,85 MiB,
der Atlas einschließlich Mipmaps 5,33 MiB. Bei der Abtastung alle 0,5 m von
20.900 bis 24.900 m unter Linux ergaben sich maximal vier Aufrufe und 43.482
Dreiecke im Hauptpass. Einschließlich einer Sonnen-Schattenkarte waren es
maximal sechs Aufrufe und 67.580 Dreiecke. Vor den Gärten waren es 6,66 MiB,
42.246 und 63.816 Dreiecke bei gleich vielen Aufrufen. Die Pflanzen der Gärten
blenden bis 95 m aus. Gezählt sind die eingereichten
Indexbereiche einschließlich Flächen hinter der Kamera. Die Messung betrifft
nur diese Stage. Eine Bildrate auf dem M1 wurde nicht gemessen.

## Lokale Prüfung

```sh
npm run typecheck
npx vitest run src/hecken --maxWorkers=1 --reporter=verbose
NORTH_ASSETS="$HOME/.cache/strom-assets" npx vitest run tools/hecken --maxWorkers=1
node tools/hecken/review.mjs 24498-chase 24498 24518 24526 24535-side 24540-cockpit-sunset
FALLBACK=1 node tools/hecken/review.mjs 24499 24522-chase
```

Die Tests unter `src` laufen ohne Browser oder Cache. Sie prüfen unter anderem
alle Dreiecke gegen die Fahrbahn und den Tafelraum sowie Sichtstrahlen zu den
vier Tafelecken. Der optionale [Geländetest](../../tools/hecken/clearance.test.ts)
prüft mit den vier lokalen Höhenstreifen und dem Ersatzgelände die gesamte
Runde einschließlich aller vier Kamerabahnen. Der
[Gartentest](../../tools/hecken/gardens.test.ts) prüft auf dem echten Gelände die
Abstände zu Fassaden und Stämmen, den Bodenkontakt und die Treppenstufen.

Der [Bildtest](../../tools/hecken/review.mjs) bindet die Stage bei Bedarf im
Speicher in die Originalszene ein. Er nutzt Vite und Headless Chrome. Bilder
landen unter `~/.cache/strom-review/hecken/`. Die Konsole zeigt die Werte der
gesamten Welt. `FALLBACK=1` unterbindet die Verwendung lokaler Materialpakete.
