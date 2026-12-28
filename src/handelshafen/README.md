# Brücken am Handelshafen

`createHandelshafen(course, ground): Stage` baut die beiden Fußgängerbrücken im Medienhafen:
die Hafeneinfahrtsbrücke direkt an der Strecke und dahinter The Living Bridge. Ohne
vermessenes Gelände und auf Kursen ohne Düsseldorfer Rheinufer bleibt die Gruppe leer.

```ts
import { createHandelshafen } from '../handelshafen'

stages.push(createHandelshafen(course, ground.ground)) // nach createHafenmund
```

Die Stage prüft `course.downtownRhine` selbst. Sie passt zu `city` und `north` und darf in
[urban.ts](../world/urban.ts) deshalb außerhalb des reinen `city`-Blocks stehen.

## Befund

Es sind zwei verschiedene Bauwerke. Das Brückenhaus gehört nur zum zweiten:

|         | Hafeneinfahrtsbrücke                                                                            | The Living Bridge („Hafenbrücke“ der Stadt)                                                  |
| ------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| OSM     | 369746913, Deck 119656512, Rampen 4996669 und 119656520                                         | 369746486, Deck 34258146                                                                     |
| Lage    | Parlamentsufer – Lausward, x −893…−959, z 1367…1288                                             | Speditionstraße – Am Handelshafen, x −1094…−1200, z 1630…1529                                |
| Bauart  | Schrägseilbrücke von 1992, Spannweite rund 96 m, weiße Rohrböcke bis 36,8 m über der Rheinebene | Kastenträger aus wetterfestem Stahl, 150 m lang, 11,5 m breit, gläsernes Brückenhaus daneben |
| Strecke | rechts, die Rampe beginnt bei km 1,43 am Weg                                                    | rechts, 300 m entfernt                                                                       |

Das im Auftrag genannte Way 369746913 ist also die Einfahrtsbrücke. Beide fehlten: Bisher lagen
in ihren Korridoren nur Gelände, Bäume und das Deckwerk aus [hafenmund](../hafenmund/README.md).

### Sicht aus dem Sattel

Bildpunkte bei 960 × 540, Tiefenpuffer auf der CPU mit der vollständigen Szene. Bäume zählen
als undurchsichtig, die Werte sind also eher zu klein:

| Kilometer                | 1,15 | 1,25 |  1,35 |  1,40 |   1,45 |  1,50 |  1,52 |
| ------------------------ | ---: | ---: | ----: | ----: | -----: | ----: | ----: |
| Einfahrt, `chase`        |  380 |  425 | 2.855 | 7.141 | 42.562 | 6.839 |     0 |
| Einfahrt, `cockpit`      |  234 |  174 | 1.634 | 4.287 | 30.042 |   316 |     0 |
| Living Bridge, `chase`   |   99 |  319 |   202 |   508 |    741 |   994 | 1.678 |
| Living Bridge, `cockpit` |   54 |  140 |    50 |   228 |    289 |   658 | 1.283 |

Von km 1,60 bis 1,80 war in `chase` keine der beiden zu sehen. Auf der übrigen Runde sieht man
die Pylone noch bei km 0,05 bis 1,55 und mit wenigen Bildpunkten bei km 8,2 bis 9,1.

## Aufbau

- **Hafeneinfahrtsbrücke:** Rohrböcke mit Querriegeln und Seilen, überhöhtes Deck mit Trägern,
  Verbänden und Unterseite, Aussichtsplattformen an beiden Enden, Rampen mit Podesten,
  Hauptpfeiler, Rampenstützen, Geländer.
- **Living Bridge:** Deck mit Randträgern, Kasten, Pfeiler, Leuchtbänder, Sitzwürfel und das
  Brückenhaus mit Lamellen. Die Sitzstufen sind je
  Seite eine schräge Fläche. Die Insel darunter fehlt, weil Gebäude sie verdecken.
- Zwei Netze, zwei Zeichenaufrufe: ein deckendes (rund 7.000 Dreiecke) und eines für Geländer
  und Seile (rund 430 Dreiecke), deren Stäbe der Shader mit Kantenglättung zeichnet. Ein
  weiterer Aufruf für Schatten nur in höchstens 96 m Entfernung. Reichweite 2.300 und 900 m.
- Keine Downloads und keine Bilddateien. Eine Rauschtextur (64²) entsteht im Speicher.
  `setDusk` schaltet Leuchten und Brückenhaus.

**Abweichung von der Vermessung:** Die vereinfachte Strecke läuft bei km 1,434 bis 1,485 über den Fuß
der echten Ostrampe. Die ersten 54 m der Rampe rücken deshalb um weniger als 7 m zum Rhein. Ihre
Achse bleibt mindestens 6,45 m rechts der Ideallinie. Alles Übrige steht am vermessenen Ort.

**Fuß der Ostrampe (km 1,431 bis 1,435):** Im Laserscan liegt der Boden vor dem echten Rampenfuß eben
auf 8,17 bis 8,29 m, ohne Platte oder Stufe. Die Geländer beginnen dort in voller Höhe. Weil der Fuß
im Modell zum Rhein rückt, liegt er 1,35 m über dem Rasen des Parlamentsufers. Das Podest schließt
deshalb bündig an Weg und Rampe an, und eine Rasenböschung führt an den drei offenen Seiten bis in den
Boden. Die Böschung ist eine Anpassung an die verschobene Lage und nicht vermessen.

Die Seite zum Fahrer liegt tagsüber von der Sonne abgewandt. Mit 1 : 1,5 bekam sie kein direktes Licht
und stand als dunkelgrüne Platte im Rasen. Sie läuft jetzt mit 1 : 4,5 aus, zum Rhein mit 1 : 2,3 und
unter der Rampe mit 1 : 2,5 (`bank` in [entrance.ts](entrance.ts)). Die Fläche ist eine einzige glatte
Höhenkurve mit gerundeter Schulter und runden Ecken. Ihr Muster liegt im Grundriss und läuft durch,
die Eckpunkte tönen es vom trockenen Rasen am Weg zum Grün des Parlamentsufers. Der Rasen glänzt nicht.

## Vermessen und geschätzt

| Vermessen (Laserscan, Luftbild)                              | Geschätzt nach Fotos                               |
| ------------------------------------------------------------ | -------------------------------------------------- |
| Achsen, Decks, Rampen, Podeste, Geländerabstand              | Pfeilerformen und die meisten Pfeilerorte          |
| Lage, Neigung und Radius der Rohre (0,625 m), Seilanschlüsse | Querriegel, Träger, Verbände, Seilhülsen           |
| Umriss der Plattformen, Grundriss und Dach des Brückenhauses | Pfeiler der Living Bridge, Farben, Fassadenteilung |

[survey.py](../../tools/handelshafen/survey.py) misst Decks und Rohre im Laserscan nach und
vergleicht sie mit [survey.ts](survey.ts). Größte Abweichung in der Höhe: 0,16 m.

## Prüfen

```sh
export STROM_ASSETS="$HOME/.cache/strom-assets"
nice -n 18 npx vitest run --maxWorkers=1 --silent=false src/handelshafen tools/handelshafen
python tools/handelshafen/survey.py ORDNER_MIT_3DM_KACHELN
```

Ohne `STROM_ASSETS` überspringt vitest die Prüfungen mit DGM1. Sie decken ab:
freie Strecke und Kameras, 4,6 m Gehstreifen, Podest ohne Spalt und Stufe, Böschung bis in den Boden,
besonnt, ohne Knick und neben dem Klinkerweg, Pfeiler, mehr als 25 m Abstand zu Booten, Sichtbarkeit
und keine fremde Geometrie auf den Decks.

Auf der GPU ansehen: km 1,35, 1,435, 1,455, 1,48 und 1,52, tags und in der Dämmerung. Zu prüfen
sind vor allem Flimmern der Geländer und Seile, der Übergang der Rampe zum Weg und der Schatten.

## Grenzen

- Unter Linux wurden beide Brücken bei Tag und Dämmerung in Chrome auf der GPU geprüft
  (Rheinrunde, 1.060 bis 1.630 m). Daraus folgt keine Bildrate für den Mac.
- Podest und Endpfosten wurden auf der GPU angesehen. Die flachere Rasenböschung ist bisher nur auf der
  CPU geprüft. Ihre Töne sind aus Bildern bei km 1,415 und 1,425 zurückgerechnet.
- Blätter der Platane bei x −853, z 1355 berühren das Geländer der Ostrampe bei 68 bis 71 m.
  Der Gehweg der Rampe bleibt frei. Wer das vermeiden will, versetzt den Baum um rund 1 m.
- Auf den Brücken ist niemand unterwegs, und das Hochwassertor der Living Bridge fehlt.

## Quellen

- Geobasis NRW, dl-de/zero-2-0: 3D-Messdaten, Kacheln
  [342_5676](https://www.opengeodata.nrw.de/produkte/geobasis/hm/3dm_l_las/3dm_l_las/3dm_32_342_5676_1_nw.laz)
  und 343_5676, dazu DGM1 und digitale Orthophotos.
- OpenStreetMap, ODbL: Zuordnung der Bauwerke, Ausgangspunkt für Achsen und Rampen.
- Stadt Düsseldorf: [Hafenbrücke](https://www.duesseldorf.de/amt-fuer-bruecken-tunnel-und-stadtbahnbau/bruecken/hafenbruecke).
  Die Adresse mit `www2` liefert 404.
- SSF Ingenieure: [Hafeneinfahrtsbrücke](https://www.ssf-ing.de/en/news/project-completion-port-entrance-bridge-duesseldorf/),
  Bauart, Maße und Sanierung 2023/24.
- Wikimedia Commons, nur zum Abgleich der Proportionen angesehen, nichts übernommen: „Düsseldorf,
  Brücke am Parlamentsufer -- 2015 -- 8168.jpg“ (CC BY-SA 4.0), „Duesseldorf view over
  Hafenbruecke.jpg“ und „Düsseldorf - The Living Bridge-Medienhafen (Rheinturm) 01 ies.jpg“
  (CC BY-SA 3.0).
