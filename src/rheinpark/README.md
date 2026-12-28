# Parkleben der beiden Stadtrunden

`createParkLife(course, ground.ground)` liefert eine synchrone `Stage` mit
`people: Pedestrian[]`. Die Stadtszene übernimmt die Menschen in der bestehenden
Reihenfolge. Der Park erzeugt weder ein zweites Skelett für Personen noch einen
weiteren Porträtatlas. Für `long` bleibt die Stage leer.

```ts
const park = createParkLife(course, ground.ground)
stages.push(park)
stages.push(createPeople([...quay.people, ...park.people], faces))
```

Beide Stages erhalten dieselbe Position und absolute Szenenzeit in Sekunden.
Nach einem Sprung reicht ein Update. Die Park-Stage gibt ihre eigenen Puffer,
das gemeinsame Material und das Hundeskelett über `dispose()` frei.

## Plätze und Wege

Stationen in Streckenmetern, für bewegte Personen auf die Fahrlinie projiziert
und gerundet. Positive Abstände zeigen nach rechts. Die Baumgruppen stammen aus
`plantBanks`. Auf der Stadtstrecke bleiben die steilen Flanken am Niederkasseler
Deich frei. Die beiden Rundengeometrien erzeugen unterschiedliche Baumstandorte,
deshalb liegen die beiden Pausen in Golzheim an leicht versetzten Stellen.

| Szene                                               |      city |       north | Lage                                                                                  |
| --------------------------------------------------- | --------: | ----------: | ------------------------------------------------------------------------------------- |
| Zwei Klappstühle, karierte Decke, Obst und Baguette |      4051 |        4051 | +15,6 m, unter Bäumen auf der Oberkasseler Wiese                                      |
| Zu zweit auf dem Trampelpfad                        | 4309–4316 |   4309–4316 | [106792417](https://www.openstreetmap.org/way/106792417), läuft schräg vom Radweg weg |
| Laufpaar am Pappelwäldchen                          |         — |   4703–4724 | [1493686513](https://www.openstreetmap.org/way/1493686513), rechts                    |
| Badmintonpause mit Schlägern auf der Decke          |         — |        6569 | −15,6 m, die Spielfläche daneben bleibt frei                                          |
| Spaziergang im Löricker Bogen                       |         — |   7834–7862 | [617376356](https://www.openstreetmap.org/way/617376356), rechts                      |
| Laufpaar am Deich                                   |         — |   8906–8939 | [616344971](https://www.openstreetmap.org/way/616344971), links                       |
| Teepause mit aufgeklapptem Buch                     |      7128 |       11300 | −6,8 m, gestreifte Decke im Rheinpark                                                 |
| Zwei Erwachsene bleiben mit ihrem Hund stehen       |      7495 |       11513 | −6,4 m, freie Wiese neben dem Weg                                                     |
| Laufpaar unter der Allee                            | 7669–7715 | 11745–11791 | [25528244](https://www.openstreetmap.org/way/25528244), links im Hintergrund          |

Insgesamt sind es 10 bzw. 18 Erwachsene. Die Paarwege behalten über die ganze
Länge 1,10 m seitlichen und 34 cm Längsversatz im gemeinsamen Bezugssystem.
Das gemeinsame Tempo und das Umsetzen an beiden Enden liefert
[die vorhandene Bewegung](../promenade-people/motion.ts). Jede Spur tastet
das Gelände in höchstens 80 cm Abstand ab. Im Fallback fehlen die
DGM1-Belagmasken, die Pfade liegen dort auf dem vereinfachten Grün.

Der Hund schnuppert, hebt den Kopf und schaut zur Seite. Ohren und zweiteilige
Rute folgen zeitversetzt. Die vier Pfoten stehen auf einzeln gemessenen Höhen.
Die durchhängende Leine reicht zum Hüftbereich der Begleitung. Dieser Endpunkt
ist eine Näherung für unterschiedliche Körpergrößen und Kleidung. Der Hund
bleibt bei der Gruppe. Es gibt keine freie Wegsuche. Die Sitzenden nutzen
die 46 cm hohen Klappstühle passend zur Sitzpose des gemeinsamen Modells.

## Prüfung und Kosten

```sh
npm run typecheck
npx tsc -p tools/rheinpark
STROM_ASSETS="$HOME/.cache/strom-assets" STROM_REPORT=1 npx vitest run --maxWorkers=1 --reporter=verbose src/rheinpark tools/rheinpark src/promenade-people src/cycling-life/traffic.test.ts src/world/rideCamera.test.ts
node tools/rheinpark/review.mjs
```

Die [Abstandstests](../../tools/rheinpark/clearance.test.ts) laufen ohne
`STROM_ASSETS` nur mit dem Fallback. Mit Datenpaket prüfen sie zusätzlich
beide DGM1-Felder samt Grasmaske. Die Tests erfassen die vom Spiel gesetzten
Bäume und Büsche, Grashalme mit 45 cm Windreserve, Gebäudegrundrisse aus
`city/rhine.json`, Brückenachsen und die Aufstellabstände der Bänke und
Laternen aus `createRoad`. Sie prüfen die ganzen Wegsegmente gegen die
Hindernisse. Um die Personen bleiben 1,05 m für die Bewegung und am niedrigen
Gras 56 cm für die Füße reserviert. Für den Kameratest werden alle vier
Fahransichten in 50-cm-Schritten abgetastet. Die Gegenfahrt nutzt
`createTraffic` bei 8 m/s mit 1,25 m Radius um jedes Fahrrad.

Unter Linux betrugen die kleinsten verbleibenden Abstände in beiden Modellen
3,88 m zur Fahrlinie, 1,22 m zu den Kamerapositionen, 2,57 m zum getesteten
Gegenverkehr, 1,25 m zu Stadtmöbeln, 14 cm zu den Gehölzhüllen und 16 cm
zu den Grasflächen mit Windreserve. Die nächste Brückenachse lag über 113 m
entfernt, der nächste Gebäudegrundriss über 53 m. Über Hinweg, Wenden und
Rückweg mit 20 Stichproben pro Sekunde blieben der Interpolationsfehler unter
6 mm und das Einsinken der geprüften Sohlenpunkte unter 8 mm. Die Decken
liegen einschließlich Falten höchstens 23 mm über der abgetasteten Fläche.
Die Stichprobe nutzt den aktuellen Versatz von 286 Menschen an der Werft.
Bei neuer Bepflanzung, anderen Wegdaten oder geänderter Personenreihenfolge
die Platzierung und Kleidung im Renderer erneut ansehen.

Jeder Platz nutzt ein Mesh mit Vertexfarben. Unter 48 m kommen die kleinen
Requisiten dazu. Bei 160 m endet die Sichtbarkeit der Picknicks, bei 88 m
die des Hundes. Unter 34 m werfen die Meshes Schatten. Ein sichtbarer Platz
kostet einen zusätzlichen Draw im Farbpass und höchstens einen im Schattenpass.
Die Menschen durchlaufen die gemeinsamen Detailstufen von `createPeople`.

[Die Browserprobe](../../tools/rheinpark/review.mjs) baut die Einbindung bei
Bedarf nur im Speicher in `urban` ein. Sie lädt die vollständige Spielwelt
aus dem lokalen Datenpaket und zeichnet mit `createWorld.draw`. Der Modus
`fallback` liefert gezielt ein leeres Höhenfeld und prüft das Basismodell.
Bilder und JSON-Protokolle mit Zeiten, Draws und Dreiecken liegen unter
`~/.cache/rheinpark/<Zeitstempel>` oder im gesetzten `STROM_REPORT`.
Mit `COURSES=city MODES=terrain SHOTS="7118 7484-2 7484-8"` lässt sich ein
Ausschnitt wiederholen. Die Zahlen bedeuten Streckenmeter, optional gefolgt
von Szenensekunden und Kameramodus.

Bildprüfung unter Linux am 27.12.2026 mit Chrome 159, SwiftShader, 1152 × 648,
Tag, hoher Qualität und Verfolgerkamera. Die Serie `check` enthält jeweils
6 Bilder der Stadt- und 9 Bilder der Löricker Runde pro Geländevariante.
Die letzte Spalte misst den Median eines kompletten Einzelbilds einschließlich
GPU-Rücklesen und JPEG-Ausgabe. Die Mikromessung umfasst ausschließlich das
Update der Requisiten mit sichtbarem Hund, ohne Menschen und Rendern.
Gemessen wurden 20 Blöcke zu 1000 Updates nach fünf Aufwärmblöcken.

| Runde | Gelände  | Park-Update Median / p95 | Draws Gesamtbild | Einzelbild |
| ----- | -------- | -----------------------: | ---------------: | ---------: |
| city  | DGM1     |             1,7 / 3,8 µs |          154–177 |     6,46 s |
| city  | Fallback |             3,0 / 6,1 µs |          145–166 |     6,28 s |
| north | DGM1     |            5,2 / 10,4 µs |          131–176 |     6,78 s |
| north | Fallback |             1,6 / 1,7 µs |          126–167 |     9,69 s |

Nach der Serie wurden der höchste Deckenrand abgesenkt, der zweite
Hundebegleiter versetzt und der Wendepunkt in der Allee um rund 5 m
zurückgenommen. Die DGM1-Nachkontrolle `final` umfasst Stadtmeter
7118, 7484 (2 und 8 s) und 7640 sowie Lörickmeter 11500 (3 s) und 11723.
In der Allee ziehen die Läufer kurz hinter den Stämmen vorbei. Beide Serien
blieben ohne Browserfehler. Die Abstandsangaben beziehen sich auf den letzten
Stand mit beiden Geländemodellen.

Die Läufe auf dem geteilten Linux-Rechner dienen der Sichtprüfung und
Kostenabschätzung. 60 fps auf dem M1 müssen auf dem Zielgerät gemessen werden.

## Vorlagen

Die kurzen bearbeiteten Wegstücke in [sites.ts](./sites.ts) basieren auf dem
lokalen Stadtauszug von [© OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright)
unter [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
Projektion und Höhenquellen stehen in der [Kursdokumentation](../course/README.md).
Für Wiesenbreite, Wegränder und lockere Baumgruppen dienten die Aufnahmen der
[Stadt Düsseldorf im Rheinpark](https://www.duesseldorf.de/medienportal/pressedienst-einzelansicht/pld/gartenamt-praesentiert-parkpflegewerk-fuer-den-rheinpark-golzheim/),
[Anna Bobrova in Oberkassel](https://www.mrduesseldorf.de/heimaturlaub-top-sonnenplaetze-in-duesseldorf/oberkassel-rheinwiesen-foto-anna-bobrova/)
und [Oberkassel bei Keifzicke](https://www.keifzicke.de/Stadtteile_Oberkassel.html)
als Sichtreferenzen. Sämtliche Requisiten werden aus Geometrie im Code erzeugt.
