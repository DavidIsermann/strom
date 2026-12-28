# Vier Brücken der Havelrunde

```ts
import { createHavelBridges, exclusions, treeExclusions } from './havelbruecken'

const crossings = createHavelBridges(course, underpasses, terrain.ground)
```

Die zurückgegebene `Stage` verwendet dieselben Meter wie der Kurs. `x = (lon − 13.25) × 67900` zeigt nach Osten, `z = (52.49 − lat) × 111270` nach Süden, `y = NHN − 29.38` nach oben. Der Wasserspiegel liegt auf null. Die Intervalle messen 3D-Meter entlang der Fahrlinie. Die Zuordnung läuft über die Namen der Bauwerke. Die Kurs-ID spielt dabei keine Rolle.

- Die Havelchaussee verläuft unter der **Stößenseebrücke** bei km 15,56. Das Modul erhält den Abschnitt über `underpasses`. Der Straßenbau liefert hier die untere Straße. Zwei Leuchten stehen links auf dem Seitenstreifen. Die Lampen der Heerstraße gehören zum oberen Deck.
- Auf allen drei Abschnitten in `course.geography.spans` liefert der Straßenbau den 9 cm starken Belag von −3,00 bis +1,50 m relativ zur Fahrlinie einschließlich beider Markierungen. Die Tragplatte schließt bei −0,09 m an. Die Brücken liefern Ränder, Geländer, Straßenleuchten, Haltestelle und seitliche Kfz-Fahrbahnen mit etwa 15 m Zufahrt. In diesen Abschnitten zusätzliche Bordsteine und Straßenmöbel aussparen. Die Kfz-Fahrbahnen verbinden die schrägen Widerlager mit den rechtwinklig zur Fahrlinie geschnittenen Anschlüssen von Eichkamp. An der Heerstraße beträgt der Längsversatz zwischen äußerem und innerem Widerlager bis zu 57 m. Am Messedamm läuft der Anschluss der parallelen AVUS bis etwa km 20,884.
- An der **Heerstraßenbrücke** liegen die Fernbahn und der S-Bahnhof Heerstraße unter den Fahrbahnen. Die beiden Kreise in `exclusions` sind für das Gebäudemodul bestimmt. Sie ersetzen vier geschlossene LoD2-Teile über Gleis 1 durch die Empfangshalle mit freier Durchfahrt und Uhrturm.
- Unter der **Jafféstraße** verläuft der Fußweg zu den westlichen Treppen von Messe Süd. Das Modul MesseWest ergänzt den verglasten Mittelsteg. Am **Messedamm** folgen der östliche Zugang, die Bahnquerung und das Parallelbauwerk der AVUS. Für Wald und Dekoration die separaten `treeExclusions` ergänzen. Die Freihaltung der Gleisachsen und die Einschnitte ins Gelände übernehmen Wald und Gelände.
- `update(x, z, time)` vor dem ersten Bild und danach pro Frame aufrufen. Das Zeitargument in Sekunden steuert einen creme-roten S-Bahn-Halbzug auf der Strecke 6025 Richtung Westkreuz. Er bremst am Bahnsteig von Messe Süd, wartet zwölf Sekunden und fährt unter den Messedamm. Die vier Wagen folgen einzeln der Gleiskurve. Die Folgezeit von 112 Sekunden ist für die Szene gewählt. Auf den S-Bahn-Gleisen liegt eine seitliche Stromschiene, an den beiden Fernbahngleisen der Strecke 6109 hängt eine Oberleitung. Das Anschlussgleis bleibt ohne Fahrdraht.
- `setDusk` schaltet Leuchten, Fenster und Lichtfelder. Die Stage an Straßenbeleuchtung und Wasser übergeben. Die [Spiegelung](../flusslicht/silhouettes.ts) erkennt das Haupttragwerk der Stößenseebrücke über den bestehenden Meshnamen. Beim Kurswechsel `dispose()` aufrufen. Alle Modelle und Materialien entstehen lokal, zusätzliche Dateien für den Asset-Import entfallen.

## Geometrie und Grenzen

Die [Beschreibung von Karl Bernhard, Zeitschrift für Bauwesen 61, 1911, Spalten 325–334](https://dbc.wroc.pl/Content/30964/PDF/33893.pdf#page=63) und die zugehörigen [Tafeln Bl. 28 und 29/30](https://dbc.wroc.pl/Content/30967/PDF/33906.pdf#page=33) liefern Querschnitt, Trägeranordnung, Bogenlinie, Fußpunkt und Widerlager. Vier Hauptträger in 5,85 m Abstand tragen die 16 m breite Fahrbahn und beidseits rund 4 m Gehweg. Je zwei Träger sind über Windverbände gekoppelt. Die beiden Öffnungen von je 50 m gliedern sich im Modell in je zwölf Felder. Auf der Westseite liegt das Gelenk nach sieben Feldern am Obergurt. Die vier runden Auflagersteine in der Mitte haben 2,434 m Durchmesser. Die historische Höhe von 49,86 m und das Gefälle von 1 zu 200 dienen als Näherung im lokalen Bezugssystem.

Der [Bericht der Berliner Senatsverwaltung zur Lagerinstandsetzung, 2014, S. 110–112](https://vfib-ev.de/img/uploads/files/661_2014-10-15%20Bauwerkspr%C3%BCfertagung%202014%20Tagungsband.pdf#page=110) zeigt das Tragwerk und die Lagerbedingungen. Stahlprofile, Auflager, Rohrleitungen, Mauerwerk und Farben sind vereinfacht. Orientierung für die sichtbaren Details geben die [Aufnahmen von KHP](https://khp.berlin/referenzen/ingenieurbau/nachrechnungen/stoessenseebruecke/) und der [Berliner Denkmaleintrag](https://denkmaldatenbank.berlin.de/daobj.php?obj_dok_nr=09085599).

Die [Beschreibung der Heerstraßenbrücke durch den Bezirk Charlottenburg-Wilmersdorf](https://www.berlin.de/ba-charlottenburg-wilmersdorf/ueber-den-bezirk/bauwerke/bruecken/artikel.178372.php) dient als Vorlage für Fahrstreifen, Granitpfeiler und Ziergeländer. Die [Ansicht des Bahnhofs Heerstraße von Lars Brüggemann](https://larsbrueggemann.de/fotos-eb-14-630px/529ewd-bahnhof-heerstrasse-berlin.jpg) diente als Orientierung für Giebel und Uhrturm. Sämtliche Fotos dienten nur der Anschauung.

Brückenränder folgen der ausgerundeten Fahrlinie. Widerlager, Nebenfahrbahnen, Bahnhofsausstattung, Licht und Fahrzeuge sind für die Blickhöhe auf dem Rad modelliert. Die Gleishöhen unter Brücken sind aus den benachbarten Geländehöhen interpoliert. Die sichtbaren Abschnitte enden außerhalb der Querungen. Es gibt weder eine durchgängige Bahnsimulation noch eine unabhängige Bauwerksvermessung.

### Durchfahrt Havelchaussee

[tragwerk.ts](./tragwerk.ts) enthält das Bezugssystem und die Bogenlinie, [landpfeiler.ts](./landpfeiler.ts) das östliche Widerlager, [stoessensee.ts](./stoessensee.ts) das übrige Bauwerk. Alles liegt in den drei vorhandenen Batches mit demselben Material.

| Bauteil                   | Belegt                                                                                                                                                                                                     | Geschätzt                                                                          |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Östlicher Landpfeiler     | Pfeiler und Öffnungen 5,00 · 4,35 · 1,50 · 4,35 · 1,50 · 4,35 · 5,00 m, Lagerbank +45,92 m NHN, Anlauf, obere und untere Gewölbe, schräge Betonschale, Seitengewölbe 12,90 m (Bl. 29/30, Abb. 1 und 18–20) | Steinformate, Farbton im Einzelnen, Verkleidung der Bogenzwickel, Brüstungsteilung |
| Mauerwerk                 | Rau bossierter Granit an Pfeilern und Gewölbestirnen, sonst vielfarbige Findlinge, Böschung 1 : 1 mit Findlingen gepflastert (Sp. 329)                                                                     | Ausdehnung des Pflasters unterhalb der Pfeiler                                     |
| Bogen und Fachwerk        | Bogenlinie an den Knoten 8–14 vom Blatt abgegriffen (etwa ±0,1 m), Fuß rund 60° steil, zwei getrennte Untergurte, Diagonalen treffen sich an ungeraden Knoten unten, ausgerundete Knotenbleche             | Blechgrößen, Lage der Vergitterung                                                 |
| Fußpunkt                  | Auflagerstein, Grundplatte 1,60 m mit acht Rippen, Gusskörper, geschlossene Stegbleche, Querriegel (Abb. 14–17)                                                                                            | Bruchflächen der Steine                                                            |
| Endquerträger, Untersicht | Gebogener Untergurt mit Ringen (Abb. 23), Belageisen alle 35 cm (Sp. 331)                                                                                                                                  | Stabdicken                                                                         |

Zur Kontrolle des heutigen Zustands dienten die CC0-Fotos [von der Havelchaussee](https://commons.wikimedia.org/wiki/File:St%C3%B6%C3%9Fenseebr%C3%BCcke_from_Havelchausee_05.jpg), aufgenommen in Fahrtrichtung. Weder Fotos noch Tafeln sind Teil des Moduls. Das Widerlager ist nach den Plänen von 1911 gebaut. Spätere Änderungen daran sind nicht geprüft. Die viertelkreisförmigen Flügelmauern und die Torbauten fehlen. Nach Norden gerichtete Pfeilerflanken bleiben glatt, weil die Runde nur nach Norden führt.

Für die Grafikabnahme eignen sich diese Kurspositionen:

- **15.505 m**: Gesamtform mit V-förmigem Bogenfuß links und Widerlager rechts
- **15.535 m**: Fußpunkte, Knotenbleche, Seitengewölbe
- **15.550 m**: Untersicht, Endquerträger und drei Öffnungen, auch abends
- **15.568 m**: unter der Brücke, Pfeileranlauf und Findlingspflaster über dem Hangweg

Kosten der Stößenseebrücke: 115.392 statt 93.500 Dreiecke und 9,3 statt 7,6 MB Geometriedaten am Tag, weiterhin drei Zeichenaufrufe. Der Schattenkörper wächst von 14.964 auf 21.136 Dreiecke, die Wasserspiegelung nutzt dieselbe Geometrie. Ab 100 m entfallen 45.756 Dreiecke, ab 225 m weitere 48.504. Der engste Abstand zum Radler bleibt das vorhandene Geländer am Hangweg mit 3,3 m.

## Daten und Reproduktion

Der [Generator](../../tools/havelbruecken/survey.py) liest die westliche Berliner PBF-Datei und die vorbereiteten DGM1-Kacheln aus dem gemeinsamen Berlin-Cache. Das zentrale Werkzeug `tools/berlin/prepare.py` der integrierten App erzeugt beide Eingaben mit der Osmium-Kommandozeile und Python. Alternativ lässt sich der Generator direkt mit der im Cache vorbereiteten Python-3.12-Umgebung ausführen.

```sh
cache="$HOME/.cache/strom-review/berlin-data"
uv run --python 3.12 tools/berlin/prepare.py "$cache"
uv run --python 3.12 tools/havelbruecken/survey.py "$cache" --check
npx vitest run tools/havelbruecken --maxWorkers=1
```

Ohne `--check` schreibt der Generator [survey.json](./survey.json). Negative OSM-Wegnummern kehren die Reihenfolge um. Der Generator prüft die Anschlussknoten, kürzt die Gleise auf die Umgebung der Bauwerke und vereinfacht ihre Lage auf 6 cm. Zur Höhenabfrage wird die Transformation EPSG:25833 → EPSG:4326 mit `always_xy=True` rückwärts angewandt. Südwestliche Zelle zuerst, Mittelpunkte um je 0,5 m versetzt. Ein gleitender Median, eine Steigungsbegrenzung und Interpolation an den überdeckten Abschnitten vermeiden Sprünge auf Deckhöhe. Unter der AVUS sind das zweite S-Bahn-Gleis und das Anschlussgleis an die Oberkante des Geländeeinschnitts angepasst. Die Gleislisten enthalten `[x,z,y]` in Metern, zweidimensionale Linien `[x,z]`, Baumfreihaltungen `[x,z,radius]`. Bei neuen OSM-Daten insbesondere Wegaufteilungen, Treppen und Gleisrichtungen prüfen.

**Geodaten © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright)**. Die bearbeitete Geodatensammlung in Weglisten, Prüfpunkten und `survey.json` steht unter der [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Beim Veröffentlichen die Quelle in der App verlinken. Die bearbeitete Datenbank mit den [Attributionshinweisen der OSMF](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines) zugänglich machen.

- [Geofabrik Berlin](https://download.geofabrik.de/europe/germany/berlin.html), Stand 26.12.2026 um 21:21:21 UTC. Ausschnitt `13.145,52.395,13.33,52.543`. Bearbeitet am 27.12.2026. Zu den verwendeten Wegen gehören die [Stößenseebrücke](https://www.openstreetmap.org/way/4474790), der [Fußgängertunnel](https://www.openstreetmap.org/way/11249790), der [westliche Steg](https://www.openstreetmap.org/way/437438596), die AVUS-Brücken [Richtung Süd](https://www.openstreetmap.org/way/4480592), [Richtung Nord](https://www.openstreetmap.org/way/8788062) und [Nordkurve](https://www.openstreetmap.org/way/8788064) sowie die Bahnsteige [Heerstraße](https://www.openstreetmap.org/way/185315592) und [Messe Süd](https://www.openstreetmap.org/way/397859380).
- Geoportal Berlin, Senatsverwaltung für Stadtentwicklung, Bauen und Wohnen, [ATKIS® DGM mit 1 m Rasterweite](https://gdi.berlin.de/view/dgm1), [Download und Metadaten](https://gdi.berlin.de/data/dgm1/atom), [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0).

## Prüfung

Die [Tests](../../tools/havelbruecken/index.test.ts) verwenden den integrierten Havelkurs, ersatzweise vier kurze Testabschnitte. Mit `HAVEL_COURSE=/pfad/zu/course.json` lässt sich ein vollständiger Export vor der Integration prüfen. Die Dreiecksprüfung folgt dem gesamten Verlauf von −3,15 bis +1,62 m und von 1 mm bis 4 m über dem Asphalt. Dazu kommen die neun Gleisprofile, lotrechte Strahlen gegen die Decks und die seitlichen Fahrbahnen an allen sechs Anschlüssen, Spiegelobjekt und Lichtquellen, Lichtwechsel, Sichtweiten, zeitabhängige Zugpositionen und Ressourcenfreigabe. Die automatisierten Tests nutzen ein flaches Ersatzgelände.

[Das Höhenmodell](../havel-terrain/railbed.ts) formt die Zufahrten zu den neun Gleisen auch im vereinfachten Gelände. Unter den Brücken hat die lichte Höhe der Durchfahrt Vorrang. Die [Geländeprüfung](../../tools/havel-terrain/probe.test.ts) vergleicht alle 50 cm die Höhe der Gleismitte, beider Schienen, der Schwellenenden und der Außenkanten des Schotterbetts mit dem Gelände. Sollte eine spätere Geländeversion die westliche Zufahrt verdecken, wird der Zug erst am verglasten Mittelsteg von Messe Süd sichtbar.

Der [Test der Durchfahrt](./stoessensee.test.ts) vergleicht die Hauptmaße mit Bl. 29/30, schießt Strahlen in Pfeiler und Öffnungen, sucht aus fünf Kamerapositionen nach Löchern und verdrehten Flächen und misst den Abstand zu Radler und Kameras. Mit `STROM_ASSETS` verwendet er DGM1 statt einer schematischen Böschung.

Die Haupttragwerke reichen je nach Standort 350 bis 850 m weit. Querverbände und Ausstattung enden bei 225 m, feine Stäbe und Beschläge bei 100 m. Gleise, instanzierte Schwellen und Zug haben eigene Sichtweiten. Mit `HAVEL_STATS=1` gibt der Test den Speicher der Geometrieattribute und Indizes sowie die maximale Anzahl sichtbarer Meshes und Lichtpunktgruppen vor der Sichtfeldprüfung aus. Schatten und die separate Spiegelung werden dabei nicht mitgezählt.
