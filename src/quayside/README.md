# Unteres Rheinwerft

Der Einstieg bleibt `createQuay(course)` in [quay.ts](../world/quay.ts). Die Szene verwendet
`root`, übergibt `people` einmal an `createPeople` und ruft vor jedem Bild `update(x, z)` auf.
`dispose()` entfernt die Gruppe und gibt die gemeinsam genutzten Geometrien, Materialien,
Instanzpuffer und Texturen frei. Zusätzliche Downloads sind nicht erforderlich.

## Maße und Platzierung

- Die beiden Stadtrouten nutzen dieselbe Abtastung alle vier Meter. In [profile.ts](profile.ts)
  liegen die Stationen vor dem Start am Burgplatz im negativen Bereich. Die Stufen, Wege und
  Terrassen folgen denselben Querschnitten wie der Boden. Bei Änderungen des Startpunkts oder der
  Abtastung die Stationsnummern der Sitzbuchten, Laufwege und Gastronomie mitprüfen.
- Der Fahrstreifen reicht von −2 bis +2 m. Zwei schmale Asphaltfugen begrenzen ihn. Die
  Schiffsanleger bleiben auf Grundlage von `landings` frei.
- Die Sitzbuchten haben je eine 46 cm hohe Kante und eine ebene Fußauflage. Diese gestalterische
  Anpassung berücksichtigt die Beinstellung des [Figurenmodells](../promenade-people/README.md).
  Die Sitzhöhe stammt aus dessen Rig. Die Anzahl gleichzeitig sichtbarer Personen regelt
  weiterhin `createPeople`.
- Die Terrassen teilen sich einen gezeichneten Atlas für Markisen, Tafeln und Regale. Jedes
  wiederkehrende Möbelstück ist mitsamt seinen Einzelteilen ein Instanzmodell. Die nahe und die
  vereinfachte Geometrie werden nach Entfernung ausgewählt. Instanzpuffer werden nur bei einer
  geänderten Auswahl hochgeladen. Die Kontaktschatten verwenden je 30 Dreiecke und Vertex-Alpha.

## Bildreferenzen

Die Modellierung orientiert sich an [Terrassenansichten](https://www.thegirlonthemove.com/dusseldorfs-breweries/),
[den Hochtischen und Markisen](https://www.lokalbuero.com/2021/05/26/die-aussengastronomie-zu-pfingsten-die-kasematten-ziehen-bilanz/),
[der Freitreppe](https://www.duesseldorf.de/fileadmin/Amt13/pressebilder/2007/200703.markierung-freitreppe.jpg)
und [der Pegeluhr](https://www.keifzicke.de/Altstadt/DUS_Altstadt_Pegeluhr_1.jpg).
Für die [Kuhna-Mauer](https://www.visitduesseldorf.de/attraktionen/kuhna-mauer-cfe8471010)
erzeugt die Szene eine eigene farbige Keramikstruktur. Die Aufteilung der Terrassen und
die Ausstattung sind angenähert. Alle Oberflächen und Modelle dieser Erweiterung entstehen im Code.

## Rheinort und Bäckerstraße

Zwei Orte unterbrechen die gleichförmige Mauer südlich der Kasematten. Beide sind für `city` und
`north` gebaut. Meter ab Rundenstart, links und rechts in Fahrtrichtung.

| Ort                                     |            Meter | Inhalt                                                                                                            |
| --------------------------------------- | ---------------: | ----------------------------------------------------------------------------------------------------------------- |
| [Bastion am Rheinort](rheinort.ts)      | 343,6–367, links | Basaltmauer mit Bogenfenstern, Konsolen, Granitbrüstung, Schmiedegittern, rundem Südende, Treppe und Kugelpfeiler |
| [Landungsbrücke](landungsbruecke.ts)    |  324–358, rechts | Stahlplattform, Portal, Fachwerksteg, Ponton, zwei Dalben                                                         |
| [Treppe Bäckerstraße](baeckertreppe.ts) |   509–527, links | Zwei symmetrische Läufe mit Podest, Granitpfosten und Schmiedegeländer                                            |

`stations` markiert die Felder bei 360–368 m und 512–524 m mit `step` und `site`. `createQuay` ruft
dort wie am Burgplatz `staircase` statt der Mauer auf. So entsteht die Öffnung zur oberen Promenade
ohne Änderung an `src/world`. Das Mauerwerk liegt in den vorhandenen Netzen `Hochwassermauer` und
`Mauerkronen`. Fenster, Gitter und Steiger sind drei Modelle in `QuayBatches`.

**Belegt**

- Lage und Grundriss: [OSM](https://www.openstreetmap.org/copyright), Wege 979866286 und 985239518
  (Steiger), 35827316 (Treppe Bäckerstraße), Knoten 3045538361 (Umweltinfozentrum), ODbL. Dazu das
  Orthofoto von Geobasis NRW (WMS `nw_dop_rgb`), DL-DE Zero 2.0.
- Höhen: DOM1 und DGM1, Kachel 344/5677 von 2022. Terrasse 3,8 m und Brüstung 4,7 m über der unteren
  Ebene, Ponton rund 1,7 m und Dalben rund 6 m über dem Modellwasser.
- Aufbau und Material, nur zur Ansicht:
  [Bastion von Norden, 2016](https://commons.wikimedia.org/wiki/File:D%C3%BCsseldorf,_Hochwassermauer,_Blick_auf_Unteres_Rheinwerft,_2016.jpg),
  [Bastion und Steiger von Süden, 2026](https://commons.wikimedia.org/wiki/File:D%C3%BCsseldorf_-_evening_view_in_November_2026.jpg),
  [Treppe Bäckerstraße, 2012](https://commons.wikimedia.org/wiki/File:D%C3%BCsseldorf_-_Rathausufer%2BUnteres_Rheinwerft_02_ies.jpg).

**Geschätzt oder angepasst**

- Fenstermaße, nördliches Bogenfenster, Zahl der Gitterfelder, Profile und Stufenmaße. Die Gitter
  sind vereinfacht, das Portalschild bleibt leer.
- Die Mauer des Spiels steht am Rheinort rund 2 m und an der Bäckerstraße rund 1 m weiter zum Weg als
  die echte. Die sichtbaren Vorderkanten liegen richtig, die Tiefe dahinter ist angepasst.
- Die Kaikante liegt im Spiel rund 2,5 m weiter außen. Der Steiger ist an ihr ausgerichtet.
- Das Geländer schließt bei 354,9 und 357,9 m an das geschlossene Tor des Steigers an. Die Höhe
  der Steinlagen an Kai und Hochwassermauer folgt der Weltachse auch bei Gefälle und am Rundenwechsel.
- Die echte Rampe bei 276–340 m und der Durchgang zum Alten Hafen bei 260–276 m fehlen. Dort steht die
  vorhandene, frei gestaltete Caféterrasse.

**Kosten:** rund 2.700 Dreiecke in den beiden Mauernetzen ohne neuen Zeichenaufruf. Dazu an
keiner Stelle mehr als fünf Aufrufe und 16.600 Dreiecke, jeweils mit Schattendurchlauf. Ausblendung
nach 460 m (Steiger) und 170 m (Fenster und Gitter), einfachere Fassung ab 120 und 60 m. Keine
Texturen, Downloads oder Lichter. Sieben zusätzliche stehende Gäste in den vorhandenen `people`.

**Bildanteil** ohne Bäume und Schiffe, Tiefenpuffer im Test: in der Verfolgeransicht 12,4 % bei 342 m
und 5,9 % bei 508 m für das Mauerwerk. Der Steiger liegt unter der Kaikante und kommt auf höchstens
1,6 % (Weitwinkel, 342 m). Vom Sattel sieht man Dalben, Portal, Geländer und den oberen Steg, kaum
den Ponton.

|   Station | Kamera           | Sichtkontrolle                                                                |
| --------: | ---------------- | ----------------------------------------------------------------------------- |
|       320 | wide             | Dalben, Portal und Steg über dem Geländer, Bastion hinter der letzten Markise |
|       338 | cockpit          | Bogenfenster, Konsolen, Gäste an der Brüstung                                 |
|       350 | chase            | Rundes Ende, Treppe und Kugelpfeiler, rechts Plattform mit Tor                |
|       500 | chase            | Beide Treppenläufe, Gitter und Öffnung zur Promenade                          |
| 338 / 500 | chase, Dämmerung | Mauerwerk im Laternenlicht, Glasflächen nicht zu hell                         |

## Kontrolle

`npm test -- src/quayside` prüft Sitzflächen, Schuhkontakt über die Gelenkmatrizen, Laufwege,
Fahrstreifen, Bodennormalen, Sichtbarkeit und Freigabe der Ressourcen. Mit `STROM_ASSETS` kommt für
Rheinort und Bäckerstraße der Abgleich mit DGM1 dazu.
Für die Sichtprüfung mit [createWorld](../world/renderer.ts) eignen sich die Positionen
−20 und 0 m in der Verfolgeransicht, 25 und 59 m im Cockpit, 104 m in der Weitwinkelansicht,
146 m bei Sonnenuntergang sowie 198 m an der Pegeluhr. Die lokalen Caches für Terrain,
Stadtmodell und Kaibeläge können wie im Hauptprojekt unter `public` eingebunden werden.
