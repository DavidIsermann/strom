# Schifffahrt am Rhein

```ts
import { createRiverLife } from './riverlife'

const river = createRiverLife({ eastBank, westBank, route, bridges })
scene.add(river.root)
river.setDusk(true) // Blaue Stunde, für Tag und Sonnenuntergang false
river.update(x, z, timeSeconds) // pro Frame
river.dispose() // beim Abbau der Szene
```

Die Uferpaare laufen von Nord nach Süd. Alle Punkte liegen im lokalen Meterkoordinatensystem des Kurses mit Wasser auf `y = 0`. Die Wasserfläche stellt die Umgebung. Die Schaumspuren verwenden Tiefentest und Polygonversatz. Bei transparentem Wasser sollte dessen `renderOrder` kleiner als 3 sein.

Das Rendering ist für Three.js 0.188 mit `WebGLRenderer` ausgelegt. Der Vertex-Shader des gemeinsamen Standardmaterials nähert die Reflexion von Himmel und Wasser auf den getönten Scheiben an. Die Bug- und Heckwellen nutzen ein transparentes Mesh pro Schiff und eine gemeinsam genutzte, prozedurale Rauschtextur. Die Sichtbarkeit der Schaumspuren nimmt zwischen 150 m und 590 m Kameraabstand ab.

`x` und `z` sind die Position des Fahrers oder der Kamera für die Entfernungsauswahl. Die Simulation nutzt absolute Sekunden seit Szenenstart. Eine Pause hält diesen Wert konstant. Zum Zurücksetzen genügt `update(x, z, 0)`.

Zwei geglättete Fahrspuren mit konstantem Abstand zwischen den Schiffen führen durch die Düsseldorfer Brückenöffnungen. Das 68-m-Ausflugsschiff fährt am Start zu Tal. Die beiden 110-m-Frachter tragen Container oder geschlossene Lukendeckel. Alle drei Modelle haben drei Detailstufen. Geometrien und Materialien werden zwischen den Schiffen geteilt. Die maximalen Masthöhen liegen unter 10 m. Die Durchfahrt ist auf den Düsseldorfer Kurs abgestimmt. Bei Änderungen der Brückengeometrie sollten insbesondere die Abstände zu den Pfeilern und die lichte Höhe erneut geprüft werden.

## Blaue Stunde

`createRiverLife`, [`createFerry`](../ferry/README.md), [`createMarina`](../marina/README.md) und [`createPort`](../krefeld/README.md) starten mit ausgeschalteter Beleuchtung. Nach dem Aufbau, beim Wechsel und nach einem Neuaufbau des WebGL-Kontexts jeweils `setDusk(enabled)` aufrufen. Das Umschalten wirkt sofort, auch bei pausierter Fahrt. Die Fenster nutzen die vorhandenen Materialien und Flächen. Ein Byte je Schiffsvertex enthält die Lage in der Scheibe und die Helligkeit. Tiefengeprüfte Lichtpunkte kosten bei sichtbaren Quellen pro Stage höchstens einen zusätzlichen Zeichenaufruf. Es gibt keine zusätzlichen Szenenlichter oder Schattenkarten.

Für den Wasser-Renderer steht nach `update` das gemeinsame `reflectionLights: Float32Array` bereit. Sechs aufeinanderfolgende Werte beschreiben einen Punkt mit `x, y, z` in Weltmetern und `r, g, b` in linearem RGB. Der Puffer bleibt derselbe. Die aktiven Einträge stehen vorne und können ihre Reihenfolge ändern. Freie Plätze und ausgeschaltete Quellen enthalten Nullen. Die Farbwerte berücksichtigen bereits Reichweite und Sichtsektor. Die Fensterflächen und die separat von der Straße gerenderten Laternen sind darin ausgenommen.

Auf dem Fahrgastschiff leuchten einzelne Tischgruppen, auf den Frachtern vor allem die achteren Kajüten. Zwei kleine Leuchten markieren jeweils die Dalben der Düsseldorfer Anleger. Die Fahrtlichter folgen dem bewegten Rumpf. Für die Sichtsektoren dient die in `update` übergebene Position als Blickpunkt. An den Grenzen überblenden die Farben weich.

Als gestalterische Referenz für Farben, Sektoren, Fähren und Lieger diente die [Rheinschifffahrtspolizeiverordnung bei ELWIS, Kapitel 3, insbesondere §§ 3.08, 3.16, 3.20 und 3.22](https://www.elwis.de/DE/Schifffahrtsrecht/Verzeichnis-Rechtsverordnungen-Gesetze-Richtlinien/RheinSchPV.pdf?__blob=publicationFile&v=24). Die Lichtpositionen folgen den eigenen Spielmodellen. Höhen, Reichweiten, Betriebszustände und Lichtstärken sind für die Ansicht vom Rad angenähert. Es wurden keine fremden Bilder oder Modelle übernommen.

Zur Sichtprüfung mit lokalem Chrome und vollständigem Gelände eignet sich auf der Rheinrunde besonders das Fahrgastschiff bei 7.830 m. Das Fahrskript setzt die Simulationszeit anhand der Streckenposition. Mit `LIGHT=day` oder `LIGHT=sunset` im jeweiligen Aufruf lässt sich dieselbe Passage vergleichen.

```sh
export STROM_ASSETS="$HOME/.cache/strom-assets"
export LIGHT=dusk WIDTH=920 HEIGHT=535 DPR=1 SOFTWARE=1 CHROME=chrome
COURSES=city STATIONS="0 1545 1660 7830" nice -n16 node tools/rides/run.mjs
COURSES=long STATIONS="16360 16542 16598 16630 16725 16890 28280" nice -n16 node tools/rides/run.mjs
```

## Anschluss an die Kaimauer

Die Positionen sind über festes `z` an die östliche Uferlinie gebunden. Das Auflager ist 3,54 m breit und reicht 0,75 m landeinwärts. Die Geländerlücke beträgt jeweils 4,40 m entlang der Uferkante.

| Anleger von Nord nach Süd | x in m, gerundet | z in m | Steglänge in m |
| --- | ---: | ---: | ---: |
| 1 | 30,06 | 209,37 | 17 |
| 2 | 21,08 | 346,06 | 20 |
| 3 | −14,15 | 507,89 | 23 |

Die Tests benötigen weder DOM noch WebGL.

## Fernkurs über Uerdingen

Mit den vollständigen Daten aus `long-course` wählt `createRiverLife` anhand der Rheinbrücke Uerdingen zwei eigene Fahrspuren. Die Düsseldorfer Stadtanleger entfallen. Auf dem rund 21 km langen Flussabschnitt verkehren überwiegend Güterschiffe. Die Geschwindigkeiten der Berg- und Talfahrer liegen bei rund 3,54 und 5,29 m/s. Sie ergeben sich aus der jeweiligen Länge der Fahrrinne und der ganzzahligen Anzahl der Schiffe im Umlauf. Dadurch fällt jede Passage in eine Liegezeit der [Fähre Langst–Kaiserswerth](../ferry/README.md), auch nach dem Umlauf am Rand des Modells. Die Sichtweite ist auf der Nordrunde auf 1.150 m begrenzt.

Schifffahrt und Fähre benötigen denselben Wert für `timeSeconds`. Die Tests in [north.test.ts](./north.test.ts) verwenden den echten Fernkurs. Die bisherigen Tests in [riverlife.test.ts](./riverlife.test.ts) arbeiten mit einem synthetischen Fluss.
