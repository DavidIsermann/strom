# Wasservögel am Rhein

`createBirds(course: Circuit): Stage` aus [index.ts](index.ts) synchron zu den Stages der jeweiligen Runde hinzufügen. `update(x, z, timeSeconds)` erhält Fahrerposition und dieselben absoluten Sekunden wie die Schiffe. Die Szene lässt sich nach einer Pause oder einem Sprung direkt neu auswerten. Beim Abbau `dispose()` aufrufen. Keine Downloads oder Audioaufrufe. Die Begegnungen passen räumlich zur Geräuschkulisse und laufen unabhängig von den zufälligen Rufzeiten.

Die Möwen segeln mit 1,30 bis 1,39 m Spannweite. Schulter, Ellenbogen und Handgelenk bewegen sich zeitversetzt. Beim Einkurven führen Kopf und Schwanz mit, die Daumenfittiche heben sich. Acht Stellungen pro Schlag und zwei Kurvenhaltungen entstehen einmalig aus den Gelenken. Ein `InstancedMesh` mischt sie für bis zu sechs Tiere in einem Drawcall mit je 1.668 Dreiecken. Ab 128 m blenden sie bis 192 m aus. Die Stockenten auf der großen Runde teilen sich einen zweiten, räumlich getrennten Bereich mit zwei Drawcalls einschließlich Kielwasser. Keine eigenen Schatten- oder Spiegelpässe.

[flight.ts](flight.ts) verwendet Ufermeter ab dem nördlichen Ende der jeweiligen Kursdaten. Das Vorzeichen wählt das Ufer. Die Korridore halten die Brücken frei und die Flügel bleiben über den maximal 10 m hohen Schiffen. Bei Änderungen an Ufern, Schiffshöhen, Stegen oder Brücken die Abstände erneut prüfen. Eine Laufzeitkollisionserkennung ist nicht vorgesehen.

## Bildprüfung

Meter entlang der Runde und Sekunden seit Szenenstart, 16∶9. Die kleinen Silhouetten sind in Bewegung am besten zu sehen.

| Kurs        |  Meter | Sekunden | Kamera und Motiv                                        |
| ----------- | -----: | -------: | ------------------------------------------------------- |
| city, north |      0 |        0 | Verfolger, drei Möwen rechts vom Rheinturm              |
| city, north |    100 |     12,5 | Verfolger, versetzter Gleitflug                         |
| city, north |    585 |       58 | Verfolger, Gegenflug über der Werft, auch im Abendlicht |
| north       |  7.615 |       59 | Verfolger, entfernte Gruppe vor Lörick                  |
| long        | 24.090 |        2 | Verfolger, fünf Möwen am Bockumer Ufer                  |
| long        | 24.530 |        5 | Cockpit, Enten zwischen den Buhnen                      |
| long        | 25.745 |       44 | Cockpit, Enten vor dem Wittlaerer Deich                 |

`npm test -- src/schwingen --maxWorkers=1` prüft Flugraum, Schwimmbahnen, Posen, Kameras, Instanzbudget und Abbau ohne DOM. Lokale Bildkontrolle in Chrome mit SwiftShader auf Linux. Auf dem M1 wurde die Bildrate noch nicht gemessen.

Die Formen und Bewegungen sind im Modul modelliert. Als Orientierung für Größe und Gefieder dienten die NABU-Porträts von [Silbermöwe](https://www.nabu.de/natur-und-artenwissen/voegel/vogelportraets/silbermoewe) und [Stockente](https://www.nabu.de/natur-und-artenwissen/voegel/vogelportraets/stockente). Für die Ufer gelten die Quellen der [Stadtrunde](../course/README.md) und der [großen Runde](../long-course/README.md).
