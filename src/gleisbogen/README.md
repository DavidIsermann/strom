# Bahneinschnitt an der Jafféstraße

Zwischen Heerstraße und Messe Süd sieht man rechts der Havelrunde zunächst über die Messegleise auf Fernbahn und S-Bahn. Hinter der Harbigstraße taucht die Fernbahn schräg unter den S-Bahn-Gleisen durch. Die Zufahrten der beiden Bahnhöfe, die Bahnsteige und der Zug bleiben bei [Havelbrücken](../havelbruecken/README.md). Davor liegt rechts die [Tankstelle am Abzweig](./tankstelle/README.md).

## Einbau

```ts
import { createGleisbogen, treeExclusions } from '../gleisbogen'

const gleisbogen = createGleisbogen(course, terrain.ground)
```

- In [Havel](../world/havel.ts) als normale `Stage` nach dem Gelände anlegen, auch an die Straßenbeleuchtung übergeben. Vor dem ersten Bild und danach `update(x, z, time)` aufrufen. Bei Kurswechsel `dispose()` aufrufen. Die Stage bleibt auf anderen Kursen leer.
- Die `treeExclusions` in [havelSites](../world/havelSites.ts) zu den Freihaltungen für Wald und Bodenbewuchs hinzufügen. Sie schützen Gleise, Straßenbrücke und Gehwegrand. Straßenlampen bleiben am Weg.
- Für [railBed](../havel-terrain/railbed.ts) direkt [tracks.json](./tracks.json) importieren. Die acht Listen über `...Object.values(tracks)` nach den neun Bahnhofsgleisen ergänzen. So benötigt der Gelände-Worker kein Three.js aus diesem Modul. Die Anzahl in der [Geländeprüfung](../../tools/havel-terrain/probe.test.ts) entsprechend auf 17 setzen.

Die folgenden Abstände in Metern gelten für die acht neuen Achsen in beiden Geländeversionen. Die bestehenden Bahnhofswerte bleiben erhalten.

| Achsen | Funktion | shoulder | reach |
| --- | --- | ---: | ---: |
| `s1`, `s2` | 6025 mit seitlichen Stromschienen | 2,35 | 4,7 |
| `south`, `north`, `exitSouth`, `exitNorth` | 6109 mit Oberleitung, westlich und östlich der Unterquerung | 2,35 | 4,7 |
| `yard` | Messeanschluss vom Prellbock bis zum bestehenden Anschlussgleis | 2,35 | 5,4 |
| `loop` | straßenseitiges Ausweichgleis zwischen zwei Weichen | 2,35 | 2,8 |

Beim inneren Messegleis bleiben bei km 19,55 nur rund 8,7 m zur Fahrlinie bei fast 7 m Höhenunterschied. Ein breiterer Aushub des Ersatzgeländes kann hier die Straße untergraben. Am äußeren Gleis verhindert die größere Reichweite einzelne stehenbleibende Erdspitzen vor der Harbigstraße. Die abgedeckten Abschnitte der [südlichen Gleisachse](https://www.openstreetmap.org/way/7628614) und [nördlichen Gleisachse im Tunnel](https://www.openstreetmap.org/way/21090039) fehlen absichtlich in den Achsen. Durchgehender Aushub würde hier die obere Trasse beschädigen. Bei verdeckten Zufahrten entfallen vergrabene Abschnitte und die zugehörige Oberleitung.

## Vorbild und Gestaltung

Die [Brücke am Heiligentalhügel](https://www.berlin.de/ba-charlottenburg-wilmersdorf/ueber-den-bezirk/bauwerke/bruecken/artikel.178370.php) trägt die Harbigstraße über die Bahnanlagen. Die Öffnung im Geländer lässt ihre Zufahrt frei. Die [Aufnahmen der Jafféstraße](https://commons.wikimedia.org/wiki/Category:Jaff%C3%A9stra%C3%9Fe_(Berlin-Westend)) und [Blicke auf die Bahnanlagen beim Messetunnel](https://commons.wikimedia.org/wiki/Category:Rail_tunnel_Jaff%C3%A9stra%C3%9Fe) dienten der Orientierung für Bewuchs, Mastformen und Böschungen. Dieser Tunnel zum Messegelände liegt abseits der dargestellten Unterquerung der Strecke 6109.

Der [Bebauungsplan VII-220](https://www.berlin.de/ba-charlottenburg-wilmersdorf/verwaltung/aemter/stadtentwicklung/vermessung/bebauungsplaene/artikel.202267.php) beschreibt die Begrünung von Schallschutzwänden. Die Aufteilung in bepflanzte Abschnitte, Gitter und offene Geländer zwischen km 19,466 und 20,505 ist für die Sicht vom Rad gewählt. Bei km 19,52 und 20,29 bleiben Blickfenster auf die Gleise. Zwischen km 19,466 und 20,505 stehen alle Laubkarten vollständig hinter dem Zaun und sind höchstens 2,1 m breit, weil breitere Karten den Zaun durchschneiden und das Laub sichtbar vergrößern. Hinter den geschlossenen Feldern entfällt Gebüsch, das kein Blick vom Rad erreicht. Dort wachsen einzelne Triebe über die Oberkante. Auch Karten unterhalb der Sichtlinie über den Zaunfuß entfallen, vor allem an der Spundwand neben dem inneren Messegleis. Am Zaunfuß wachsen Gräser und Kräuter, ihre Halme reichen durch die offenen Geländer. Dichten und Sichtgrenzen stehen als Konstanten in [verge.ts](./verge.ts).

Die Bäume hinter dem Zaun kommen aus dem Waldmodul, westlich der Harbigstraße mit den Ergänzungen aus [planting.ts](../messewest/planting.ts). Östlich davon stehen dort bereits kartierte Bäume. Die 16 hohen Sträucher in [saum.json](./saum.json) schließen die Lücken, wo die Vegetationshöhenkarte 2020 des Umweltatlas mindestens die Klasse um 3,8 m zeigt. Angenommen sind ihre Einzelstandorte und die auf 3,4 m begrenzte Höhe. Stützwände, Brückenquerschnitt, Mastabstände, Signalausführung und Pflanzungen sind Näherungen. Die Signalbilder sind statisch. Die Weichen und der Messeanschluss sind vereinfacht, der weitere Abzweig unter dem Messegelände entfällt.

Alle Meshes und die Textur mit Schotter, Schwellen, Stahl, Zaun, Laub und Gras entstehen lokal. Die Schwellen wiederholen sich im Abstand von 68 cm. Schienenköpfe, Stromschienen und Fahrdrähte haben eigene Geometrie. Die äußeren Profile schließen mit Lage und Richtung der [Bahnhofsgleise](../havelbruecken/survey.json) an. Es werden keine Fotos, Logos, zusätzlichen Binärdateien oder Fahrzeugmodelle geladen.

## Daten und Reproduktion

**Geodaten © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright)**. Die bearbeitete Geodatensammlung aus Weg- und Knotenlisten im [Generator](../../tools/gleisbogen/survey.py), [tracks.json](./tracks.json) und [site.json](./site.json) steht unter der [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Beim Veröffentlichen in der App auf die Quelle verweisen und die bearbeitete Datenbank gemäß den [Attributionshinweisen der OSMF](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines) zugänglich machen.

- [Geofabrik Berlin](https://download.geofabrik.de/europe/germany/berlin.html), Stand 26.12.2026 um 21:21:21 UTC. Ausschnitt `13.145,52.395,13.33,52.543`. Bearbeitet am 27.12.2026. Zu den verwendeten Wegen gehören die [S-Bahn](https://www.openstreetmap.org/way/208051248) und ihr [Gegengleis](https://www.openstreetmap.org/way/290880791), die [Fernbahn](https://www.openstreetmap.org/way/208051233) und ihr [Gegengleis](https://www.openstreetmap.org/way/4434431), [Messegleis](https://www.openstreetmap.org/way/290884380), [Ausweiche](https://www.openstreetmap.org/way/7735151), [Anschluss](https://www.openstreetmap.org/way/440953022) und [Straßenbrücke](https://www.openstreetmap.org/way/4616172). Die Standortdatei enthält die Brückenachse, zwei Stützwandlinien und acht Signalpositionen in der Form `[x,z]`.
- Geoportal Berlin, Vegetationshöhen 2020 des Umweltatlas, [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0). Ausgewertet, keine Bildkacheln übernommen.
- Geoportal Berlin, Senatsverwaltung für Stadtentwicklung, Bauen und Wohnen, [ATKIS® DGM mit 1 m Rasterweite](https://gdi.berlin.de/view/dgm1), Jahrgang 2025, [Download und Metadaten](https://gdi.berlin.de/data/dgm1/atom), [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0).

Der Generator verwendet den [gemeinsamen Berlin-Cache](../../tools/berlin/README.md) mit `berlin-west.osm.pbf`, DGM1-Kacheln und Python-Umgebung. Negative Wegnummern drehen die Reihenfolge um. Alle Gleislisten enthalten `[x,z,y]` in lokalen Metern mit `x = (lon − 13.25) × 67900`, `z = (52.49 − lat) × 111270` und `y = NHN − 29.38`. Die Höhenabfrage verwendet die inverse Transformation EPSG:25833 → EPSG:4326 mit `always_xy=True`. Ein gleitender Median über bis zu 13 Proben im Abstand von etwa 2 m glättet das Profil. Die Schotterbasis erhält 6 cm Zuschlag und gleicht sich auf den letzten 24 m der Höhe des jeweiligen Bahnhofsgleises an. Die Achsen sind horizontal auf 6,5 cm vereinfacht, mit höchstens 28 m zwischen zwei Proben. Der Generator prüft Weichen, Portalpositionen und Anschlüsse. Ohne `--check` schreibt er beide JSON-Dateien neu. Die Sträucher erzeugt [saum.py](../../tools/gleisbogen/saum.py) aus der Fahrlinie, den Gleisachsen und der Höhenkarte im [Waldcache](../../tools/grunewald/README.md).

```sh
cache="$HOME/.cache/strom-review/berlin-data"
nice -n15 "$cache/env/bin/python" tools/gleisbogen/survey.py "$cache" --check
nice -n15 "$cache/env/bin/python" tools/gleisbogen/saum.py "$cache" "$HOME/.cache/strom-review/grunewald" --check
STROM_ASSETS="$HOME/.cache/strom-assets" nice -n15 npx vitest run tools/gleisbogen --maxWorkers=1
```

## Prüfung und Kosten

Die [Tests](../../tools/gleisbogen/index.test.ts) prüfen die neun Anschlüsse, beide Weichen, Baumfreihaltungen, die Schienenköpfe per Strahltest und die Freiräume sämtlicher Dreiecke entlang der acht Gleisachsen und des gesamten Kurses. Sie prüfen außerdem jede Laubkarte auf Abstand zum Zaun, Größe und Sichtbarkeit. Der Korridor reicht seitlich jeweils 3,85 m, von 1 m unter bis 5,2 m über der Fahrlinie. Zusätzlich zum Basisgelände gibt es einen künstlichen vollständigen Einschnitt. Liegt das Berliner Höhenpaket unter `STROM_ASSETS` oder `public`, läuft die Prüfung auch auf DGM1.

Je rund 106 m Trasse teilen sich ein indiziertes Mesh. Bis 275 m zusätzlich zum Zellenradius bleibt die Grundform sichtbar, bis 86 m kommen unter anderem Zaunbeschläge, Isolatoren und Gräser dazu. Ein gemeinsames Material nutzt einen Texturatlas mit 256 × 1024 Pixeln. Laub und Gräser verteilen ihre Schnittkante auf die Abtastpunkte des Pixels. Der Maschendraht aller Zäune und der Brücke ist ein eigenes, überblendetes Mesh ohne Textur. Sein Shader in [finish.ts](./finish.ts) berechnet, welchen Anteil eines Pixels die Drähte bedecken. Ein harter Ausschnitt lässt Drähte, die dünner als ein Pixel sind, zu springenden Punkten zerfallen. Maschenweite, Drahtstärke und Ausblendung stehen dort in `weave`. Die Gleisanlagen empfangen Schatten und werfen selbst keine. Die Kostenprüfung verwendet alle vier Fahrkameras im Format 16:9 von km 19,1 bis 20,8 im 3-m-Takt. Mit den oben angegebenen Aushubbreiten ergaben sich nach Sichtfeldprüfung höchstens sechs Zeichenaufrufe und 18.932 Dreiecke im Basisgelände bzw. 18.732 im DGM, einschließlich der Tankstelle mit eigenem Material. Das sind Zählwerte für diesen Szenenteil im Hauptdurchlauf. `GLEIS_STATS` kann auf ein vorhandenes Verzeichnis für die Messwerte je Geländeversion zeigen.
