# Waldsaum der Havelrunde

Die Stage ergänzt die Krone und die Havelchaussee um 87 Wegstücke, zwei Treppenansätze und 73 Ausstattungspunkte. Die Wege dienen der Kulisse. Kurs und Fahrphysik bleiben unverändert. Es gibt keine zusätzlichen Downloads, Lichtquellen oder Binärassets.

```ts
import { createWaldsaum, exclusions as waldsaum } from '../waldsaum'

stages.push(createWaldsaum(course, terrain.ground))
stages.push(
  await createGrunewald(course, sections, terrain.ground, [...otherExclusions, ...waldsaum], signal),
)
```

Die 1.038 Kreise gehören in die Pflanzplanung für Bäume und hohen Bewuchs. Gebäude bleiben unverändert. Die Schutzhütte am Schildhornweg befindet sich bereits im Gebäudemodell. Auerbachstraße links bei km 0,38 gehört zu Eichkamp. Das Sichtfenster bei km 11,2–11,6 und die Stößenseebrücke bleiben frei.

## Gestaltung und Geometrie

Die Abzweige folgen den ersten 6–40 Metern tatsächlich kartierter Wege. Der Generator schneidet die ausgewählten OSM-Achsen mit dem asymmetrischen Asphaltprofil der geglätteten Runde. Er verwendet Meter ab Start einschließlich Steigungen. Rechts ist positiv. Die Umrechnung erfolgt mit `x = (lon - 13.25) * 67900` und `z = (52.49 - lat) * 111270`. Die Höhe kommt ausschließlich von `course` und `ground`, beide in Metern über dem lokalen Wasserspiegel.

In [tracks.ts](./tracks.ts) ragen die Nebenwege seitlich 16 cm unter den Asphalt und beginnen 6,5 cm unter Fahrbahnhöhe. Am äußeren Rand des 83 cm breiten Waldstreifens liegt das Wegstück knapp über der Einfassung. Die Querschnitte drehen aus der Straßenrichtung in die Normale des OSM-Wegs. Danach folgen sie dem lokalen Höhenfeld. Rand und Ende versinken im Gelände. Helle Sandpfade, zweispurige Forstwege mit bewachsenem Mittelstreifen, Kies, Asphalt, Betonplatten und Kleinpflaster teilen sich ein Material.

Die Ausstattung ist vor allem an Kreuzungen zu sehen. Zwei Holzpolter liegen an der Krone bei km 1,85 und 4,51. Auf einer Bank bei km 4,11 liegen Trinkflasche und Faltkarte. An der Bankreihe bei km 13,24 steht ein kleiner Rucksack. Am Hüttenweg stehen Straßenschilder und eine Waldkarte. Der Schildermast steht auf der südlichen Insel bei km 2,71, wo der Laserscan einen 2,76 m hohen Pfosten zeigt. Hinzu kommen der Meilenstein am Fischerhüttenweg, die Tafel am Aufstieg des Havelhöhenwegs, der Briefkasten bei der Fähre und die hölzernen Friedhofswegweiser. Die Geländehöhen der Treppen werden vor Ort abgetastet. Es sind nur die von der Straße aus sichtbaren ersten Läufe ausgearbeitet.

[atlas.ts](./atlas.ts) zeichnet die Schrift, eigene Kartenskizzen, Wegmarken, das gemeinsame Rad-/Fußzeichen und die Schnittflächen der Stämme zur Laufzeit. Der [Geometriebaukasten](../kaiserswerth/fabric.ts) und die [Holz- und Körnungstexturen](../landwege/surfaces.ts) werden mit der Rheinwelt geteilt. Pro 110 m Kurs gibt es höchstens ein Objekt- und ein Bodenmesh. Die Schatten der Ausstattung enden bei 63 m, Details bei 36 und 104 m, Wege bei 149 m und Objekte bei 198 m, jeweils zuzüglich des Mesh-Radius. `dispose()` gibt die eigenen Geometrien, Materialien und Texturen frei.

## Einmündung Straße am Schildhorn, km 13,48–13,61

[schildhorn.ts](./schildhorn.ts) ersetzt nur die Darstellung des 5,3 m breiten Pflasterstreifens bei km 13,57. Der Eintrag in `arms` bleibt für Fußgänger und Pflanzplanung bestehen. [schildhornSurvey.ts](./schildhornSurvey.ts) enthält die Lagepunkte in lokalen Metern.

**Aus Quellen.** Beide Bordlinien, 39 Poller, vier Schilderstandorte und Schildnummern stammen aus der Straßenbefahrung 2014. Trichterform, Breitstrich, Gehwege und der Wechsel von Asphalt zu Großsteinpflaster rund 24 m hinter der Kante sind am TrueDOP 2024 abgelesen. Die Höhen kommen aus dem DGM1. Links fällt das Gelände bei km 13,60 auf 28 m Abstand gut 5 m zum Wasser ab, rechts steigt die Böschung bei km 13,58 auf 10 m Abstand um 1,6 m. Diese Hänge waren im Gelände bereits enthalten. Die Leuchte an der Ecke (km 13,574) steht im Beleuchtungsregister und schon im Spiel. Die Rückseiten zweier Schilder sind richtig herum: Sie gelten dem Gegenverkehr.

**Geschätzt.** Pollerhöhe 0,81–0,88 m, Durchmesser und graues Holz nach einem Foto derselben Straße an der Haltestelle Havelchaussee, Bordhöhe 8,5 cm, Schildmaße und Masthöhen nach üblichen Größen. Der Mast mit den beiden Straßennamen steht dort, wo das Luftbild ein winkelförmiges Objekt zeigt. Dass es das Namensschild ist, ist eine Vermutung. Vorher stand er mitten auf der realen Fahrbahn der Einmündung.

**Verschoben.** Unsere Fahrbahn ist breiter. Deshalb stehen rechts 14 Poller und zwei Halteverbote 3,78 bzw. 3,90 m statt etwa 2 m neben der Fahrspur, linke Poller mindestens 6,95 m und der südliche Gehweg bis zu 0,8 m weiter außen. Die Pollerreihe beginnt real schon bei km 13,37. Hier endet sie bei 13,483, damit der Ort ein Ort bleibt.

**Weggelassen.** Das Wartehäuschen der Haltestelle (km 13,53, 31 m links, rund 2 m tiefer) ist nach Relief und Baumplan zwischen km 13,44 und 13,49 durch die Stämme zu sehen, rechnerisch knapp 50 Pixel hoch. Es fehlt hier, ebenso die Pflasterfläche davor. Das Schildhorndenkmal in 300 m Entfernung ist fast durchgehend verdeckt. Das Ende des Pflasters blendet auf den letzten 9 m aus.

Alles liegt in den zwei vorhandenen Meshes der Kachel 13.530 (7.036 Dreiecke in voller Stufe). Nur diese Kachel nutzt Materialkopien mit `roadLight`, damit Eckleuchte und Radlicht abends auf Asphalt, Borden und Pollern ankommen. Das kostet zwei Shaderprogramme und keinen Draw. Vier Bäume und drei Sträucher entfallen für Fahrbahn und Gehwege. Im groben Basisrelief ohne DGM1 folgt die Einmündung einem Hang mit bis zu 61 % Neigung und wirkt dort zu steil.

| Kursmeter | Ansicht                | Prüfen                                     |
| --------: | ---------------------- | ------------------------------------------ |
|    13.505 | Verfolger              | Pollerreihen beidseits, links der Gehweg   |
|    13.540 | Verfolger, Cockpit     | Bordkurve öffnet sich, Halteverbot rechts  |
|    13.550 | Verfolger, weit        | Asphalttrichter, Breitstrich, Straßennamen |
|    13.558 | Verfolger, auch abends | Laterne auf Asphalt und Bord, Pflasterfuge |
|    13.562 | Seite                  | nördliche Pollerreihe hinter dem Rad       |

## Quellen

Geodaten © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), Auszug [Geofabrik Berlin](https://download.geofabrik.de/europe/germany/berlin.html) vom 26.12.2026, Replikationszeit 21:21:21 UTC. Die abgeleiteten Standortdaten in [sites.ts](./sites.ts) und die OSM-Auswahl in [generate.py](../../tools/waldsaum/generate.py) stehen unter der [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Bei Veröffentlichung die OSM-Attribution in der App beibehalten und die Daten zusammen mit den Kursdaten zugänglich machen.

Die ersten Zahlen in `arms` bezeichnen OSM-Wege, etwa [Fischerhüttenweg](https://www.openstreetmap.org/way/37719326) und [Schildhornweg](https://www.openstreetmap.org/way/51244063). In `places` steht die erste Zahl je nach Generatorliste für einen Knoten (`NODES`) oder einen als Standortbezug gewählten Weg (`DRESSING`). Für das Rad-/Fußzeichen dient der [Königsweg](https://www.openstreetmap.org/way/4420987) als Bezug. Zu den kartierten Einzelobjekten zählen [Tafel](https://www.openstreetmap.org/node/5664751521), [Briefkasten](https://www.openstreetmap.org/node/4210841301) und [Wegweiser](https://www.openstreetmap.org/node/14159243861). Breiten, Beläge, einzelne Mastpositionen, Modellformen, Schilderinhalte, Holzpolter, Gepäck und Ruheflächen sind für die Simulation ausgelegt. Die Tafeln eignen sich nicht zur Navigation.

Für Schildhorn: Geoportal Berlin, [Straßenbefahrung](https://gdi.berlin.de/services/wfs/strassenbefahrung), [Beleuchtung](https://gdi.berlin.de/services/wfs/beleuchtung), [TrueDOP 2024](https://gdi.berlin.de/services/wms/truedop_2024) und DGM1, Abruf 27.12.2026, [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0). Zur Orientierung zwei Fotos von Colin Smith und geo.hlipp.de auf Wikimedia Commons, CC BY-SA 2.0: [Haltestelle Schildhorn](https://commons.wikimedia.org/wiki/File:Haltestelle_Schildhorn_-_geo.hlipp.de_-_37230.jpg), [Havelchaussee](https://commons.wikimedia.org/wiki/File:Grunewald_-_Havelchaussee_-_geo.hlipp.de_-_30284.jpg).

Als visuelle Orientierung dienten die [Kreuzung bei infraVelo](https://www.infravelo.de/projekte/radverkehrswege/radschnellverbindungen/), der [hölzerne Wegweiser am Friedhof](https://fromplacetoplace.travel/germany/berlin/suicide-cemetery/) und die [Zeichenerklärung der Berliner Forsten](https://www.berlin.de/forsten/_assets/walderlebnis/waldspaziergang-havelhoehenweg/wegeabschnitt2.pdf). Die Anwendung enthält keine übernommenen Fotos oder Kartenausschnitte.

[Reproduktion und Prüfungen](../../tools/waldsaum/README.md)
