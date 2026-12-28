# Landwege an der Großen Rheinschleife

[createCountryDetails](./index.ts) ergänzt die bestehende [Nordrunde](../long-course/README.md) um 63 seitliche Wegstücke, 29 Ruhebänke, einen Picknickplatz, zehn Tore, einzelne Hofstellen und Wegweiser. Alle Stationen sind dreidimensionale Kursmeter ab Golzheim. Positive Abstände zeigen in Fahrtrichtung nach rechts. Die Wege dienen der Kulisse. Die befahrbare Route und die Fahrphysik bleiben unverändert.

## Einbau

Nach dem Aufbau von Gelände und Deichweg in [country](../world/country.ts) einhängen.

```ts
import { createCountryDetails } from '../landwege'

const details = createCountryDetails(geography, ground)
stages.push(details)
```

Wenn die Wiesensäume aktiv sind, beim **bestehenden** Aufruf von `createVerge` als drittes Argument `[...exclusions, ...details.vergeExclusions]` verwenden. Die 559 Sperrkreise rechnen mit den 3 m Zuschlag dieser Komponente und halten die Wegmündungen und Sitzplätze frei. Für Nordstadt und Nordgrün bleiben die bisherigen Filter erhalten.

Der Aufbau ist synchron. `update(x, z, timeSeconds)` erwartet die Fahrerposition. `dispose()` entfernt die Gruppe und gibt beide Materialien, die zwei Texturen und sämtliche Geometrien frei. Alle Modelle und Texturen entstehen lokal. Der Baukasten aus [fabric](../kaiserswerth/fabric.ts) fasst die festen Bauteile zusammen.

## Orte und Quellen

Geodaten © OpenStreetMap-Mitwirkende, [Urheberrecht und Lizenz](https://www.openstreetmap.org/copyright). Die abgeleiteten Standortdaten in [sites.ts](./sites.ts) und [layout.ts](./layout.ts) stehen unter der [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Bei Veröffentlichung zusammen mit den Kursdaten zugänglich machen und den OSM-Hinweis in der App beibehalten.

Grundlage war der lokale Auszug [BBBike Düsseldorf](https://download.bbbike.org/osm/bbbike/Duesseldorf/) mit Replikationszeit 19.12.2026 00:00 UTC. Wege, Grundstücke und Punkte wurden in die [Kursprojektion](../course/README.md) übertragen, auf die geglättete Linie bezogen und für die Breite des Radwegs, die Böschung und den Gebäudebestand von Hand eingepasst. Die letzte Zahl je Sitzplatz ist die OSM-Knoten-ID. Bei Wegen enthält Feld 6 die ID des Wegs oder der als Vorlage verwendeten Fläche.

- **Langst-Kierst** mit [Knoten 05](https://www.openstreetmap.org/node/495384798), [Radwegweiser](https://www.openstreetmap.org/node/1021069430), [rotem Pflaster](https://www.openstreetmap.org/way/338052800), [Wegekreuz](https://www.openstreetmap.org/node/13232148066), [Bank](https://www.openstreetmap.org/node/9966326739) und [Zur Rheinfähre](https://www.openstreetmap.org/way/243813625). Die Hauszufahrten orientieren sich an der Bebauung entlang [Am Oberbach](https://www.openstreetmap.org/way/229890830) und [Rheindamm](https://www.openstreetmap.org/way/123391277). Lage und Belag dieser einzelnen Einfahrten sind gestalterisch gewählt.
- **Nierst und die Felder Richtung Krefeld** mit [rotem Deichpflaster](https://www.openstreetmap.org/way/174484794), zwei Obstflächen [bei Langst](https://www.openstreetmap.org/way/1466206731) und [bei Nierst](https://www.openstreetmap.org/way/1464421670), [Hoffläche](https://www.openstreetmap.org/way/1463505633), [Picknicktisch](https://www.openstreetmap.org/node/9966326736), [Knoten 94](https://www.openstreetmap.org/node/1644375240) und [Wegweiser](https://www.openstreetmap.org/node/4270377146). Die Zufahrt bei 10.004 m ist aus der Nutzung der Obstfläche abgeleitet.
- **Mündelheim** mit [Dammhausweg](https://www.openstreetmap.org/way/24002205), [Rheinfeldsweg](https://www.openstreetmap.org/way/48915401), [Ackerfläche](https://www.openstreetmap.org/way/1552392698) und [Schotterweg in die Aue](https://www.openstreetmap.org/way/691180831).
- **Serm und Bockumer Ufer** mit [Rheinheimer Weg](https://www.openstreetmap.org/way/81245262), [Rheinheimer Hof](https://www.openstreetmap.org/way/91855107), Abschnitten von [Koppelzaun](https://www.openstreetmap.org/way/1552703956) und [Deichzaun](https://www.openstreetmap.org/way/741647470) sowie den beiden Metallbänken [bei 22.786 m](https://www.openstreetmap.org/node/6942844330) und [22.792 m](https://www.openstreetmap.org/node/6942844329). Weiter südlich folgen bei **Lohausen** einzelne Anschlüsse wie [Der Grüne Weg](https://www.openstreetmap.org/way/5104686).

Die Bauformen, Kisten, Spanndrähte, Tore, Mauern, der abgestellte Anhänger, das Angelgerät bei 24.063 m und die Inhalte der Schilder sind Illustrationen. Die Tafeln eignen sich nicht zur Navigation. Die Modelle ergänzen die vorhandenen Häuser und lassen Platz für die Vegetation der anderen Komponenten.

## Darstellung und Kosten

[tracks.ts](./tracks.ts) schneidet jede Mündung an den tatsächlichen Stützpunkten der 3,20 m breiten Einzelspur von [DikeRoad](../deichweg/profile.ts). Der Anschluss liegt 1 mm unter der Asphaltkante. Dahinter folgen die aufgespreizten Ränder und Fahrspuren dem Höhenfeld. Die Außenränder und die auslaufenden Enden sinken ins Gelände. An steilen Deichflanken können Teile der Abfahrt aus Augenhöhe hinter der Böschung verschwinden. Bei Änderungen der Kursgeometrie oder der Fahrbahnbreite die Positionen und Anschlüsse neu prüfen.

Je 125 Kursmeter gibt es höchstens zwei Meshes. Feste Objekte werfen im Nahbereich echte Schatten und empfangen wie die Wege die Schatten der Welt. Die Bodenflächen für Kontakt und Abnutzung blenden bis 48 m aus. Die Ausstattungsdetails reduzieren sich bei 36 und 104 m, Wege enden bei 155 m, gewöhnliche Bauteile bei 225 m und Hofgebäude bei 480 m. Die Sichtprüfung berücksichtigt jeweils den Radius des Meshes.

Unter Linux ergab die Abtastung aller 9.226 Stationen mit dem Höhenfeld von Fernrelief für das 16:9-Cockpit im Mittel 1,18 zusätzliche Zeichenaufrufe und 1.587 Dreiecke, maximal 8 Aufrufe und 17.112 Dreiecke. Für die Tageslicht-Schattenkamera kamen maximal 3 Aufrufe und 11.081 Dreiecke hinzu. Die Zahlen bilden die Sichtvolumen und Detailstufen ab. Spiegelungen und die übrige Welt sind ausgenommen. Geometriepuffer belegen 9,47 MiB, die beiden RGBA-Texturen mit Mipmaps etwa 3 MiB. Eine Bildrate am M1 wurde nicht gemessen.

## Prüfung unter Linux

```sh
npm run typecheck
npx vitest run tools/landwege --maxWorkers=1
node tools/landwege/verify.mjs
node tools/landwege/review.mjs 7934 8508 9999 19951 20355 20919 21977 22324 22779 24054
CAMERA=chase LIGHT=sunset node tools/landwege/review.mjs 9999 19958 21977 24058
```

Die Tests laufen ohne externe Daten. Der [Geometrieabgleich](../../tools/landwege/verify.mjs) liest Fernrelief, Nordstadt und Nordgrün aus `~/.cache/strom-assets`. Er prüft sämtliche Detailstufen gegen einen 6 m breiten Korridor für feste Objekte, alle Dreiecke ab 2 mm über der Fahrbahn und die volle Nennbreite der Abzweige mit 10 cm Zugabe auf jeder Seite. Der Abgleich mit 6.206 Gebäudehüllen einschließlich Überständen und 7.660 Pflanzpunkten verwendet in der Draufsicht 0,8 m Abstand je Baum und 1,65 m je Busch. Kronen können über die Wege reichen. Mit `WALKS_SRC` als Pfad zu `src/north-walks` prüft das Werkzeug auch die 1,04 m breiten Bewegungsräume aller 60 Personen.

Die [Vorschau](../../tools/landwege/review.mjs) verwendet den echten Renderer und Headless Chrome. Ein Vite-Transform ergänzt die Stage im Speicher, solange sie im Einstieg fehlt. Optional kann `VERGE_SRC` auf das absolute Verzeichnis `src/verge` eines parallelen Worktrees zeigen. `MATERIALS` überschreibt die Quelle der Himmelstexturen. PNGs und `audit.json` landen in `~/.cache/strom-review/landwege`. Die Konsolenzähler von Chrome enthalten die gesamte Szene.
