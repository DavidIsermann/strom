# Lauftechnik prüfen

Alle Läufer und Spaziergänger teilen sich das Skelett aus `src/promenade-people`. Die Tests
messen daran Gelenkwinkel, Schrittfrequenz und das Verrutschen der Sohlen, ohne Browser und GPU.

```sh
nice -n 18 npx vitest run tools/lauftechnik src/promenade-people --maxWorkers=1
# Zusätzlich fünf Gangarten mit je zwölf Phasen als Strichfiguren (gang.svg)
LAUFTECHNIK_REPORT="$PWD/.cache/lauftechnik" npx vitest run tools/lauftechnik --maxWorkers=1
```

Die Zielbereiche sind gerundete Näherungen üblicher Gangkurven für ruhiges Gehen und lockeres
Laufen, keine Messung einer bestimmten Person. `slip` in [measure.ts](measure.ts) verfolgt beide
Sohlenkanten in Weltkoordinaten vom Aufsetzen bis zum Abheben, einschließlich Anlauf und Wende.

## Stationen für die Sichtprüfung

Bei `STATION_TIME=60` befinden sich diese Personen rund 11 m vor dem Rad. Die Lage hängt nur
von Route und Weltzeit ab. Mit 60, 60.12, 60.25, 60.37, 60.5 und 60.62 entsteht ungefähr ein
Doppelschritt der Laufenden. Für Gehende bis 61.1 fortsetzen.

| Kurs    | Station | Zu sehen                                                                  |
| ------- | ------: | ------------------------------------------------------------------------- |
| `havel` |    4181 | Drei Laufende kommen rechts entgegen, unterschiedliche Stile, Quergefälle |
| `havel` |    5172 | Zwei Laufende rechts von hinten, 3,2 m/s                                  |
| `havel` |    2810 | Lockerer Trab links entgegen, 2,6 m/s                                     |
| `havel` |    3370 | Wende eines Läufers rechts, danach Anlauf bis etwa 63 s                   |
| `havel` |    3262 | Zwei Gehende rechts von hinten auf leichtem Gefälle                       |
| `long`  |     256 | Schneller Läufer rechts entgegen auf ebenem Pflaster                      |
| `long`  |     700 | Schneller Läufer rechts von hinten                                        |
| `long`  |      28 | Zwei zügig Gehende rechts von hinten                                      |
| `city`  |     220 | Schneller Läufer rechts entgegen am Rheinufer                             |

```sh
COURSES=havel STATIONS='2810 3262 3370 4181 5172' STATION_TIME=60 CAMERA=chase npm run test:rides
# Bewegt: Zwischen 4151 und 4302 m sind die drei Laufenden immer unterwegs.
COURSES=havel FROM=4100 UNTIL=4320 CAMERA=cockpit npm run test:rides
```

Auf Folgendes achten: Schuh steht still, solange er den Boden berührt. Das Standbein wirkt lang.
Schultern und Becken drehen gegeneinander. Die Hände bleiben vor dem Rumpf. Shorts, Trikotsaum und
Rucksack zeigen beim seitlichen Kippen des Beckens keine Lücke. Beim Wechsel bei 20 und 40 m bleibt
die Pose gleich.
