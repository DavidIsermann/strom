# Menschen an der Havelrunde

```ts
import { createHavelPeople, groundExclusions, planHavelPeople } from '../havelmenschen'

stages.push(createHavelPeople(course, terrain.ground, faces))
const { people, dogs } = planHavelPeople(course, terrain.ground)
const herbs = [...masksForWaldgrund, ...groundExclusions(course)]
```

`course` ist `circuits.havel`. `faces` ist das optionale Ergebnis von `loadPortraits()`.
Ohne vollständigen Satz verwendet die gemeinsame Garderobe die eingebauten Köpfe.
Der Aufrufer kann die Seiten mit anderen Figurengruppen teilen. `stage.dispose()` gibt die
eigenen Instanzen, das Hundeskelett und die Referenzen auf die Porträts wieder frei.

## Orte und Bewegung

127 Personen in 90 Gruppen folgen der Krone, den Querwegen der Waldsaum-Stage und
den Gehwegen in Westend. Dazu gehören die Pause mit Hund bei 1.965 m, das Kartenlesen
am Hüttenweg, drei versetzt laufende Personen ab 4.302 m, der Weg zur Fähre Lindwerder,
der Aufgang und die Terrasse am Grunewaldturm, der Messevorplatz und der Bus am
Schmetterlingsplatz. Die Szene verwendet ausschließlich Modelle aus dem Spiel.
Die Wege und Objekte beziehen sich auf die Berliner Module einschließlich ihrer
[Geodaten und Quellen](../havel-course/README.md) und auf die in Waldsaum
verzeichneten Orte (© OpenStreetMap-Mitwirkende, ODbL 1.0).

Alle Mitglieder einer Gruppe kommen auch auf unterschiedlich langen Kurven annähernd
gleichzeitig an. Sie behalten ihre eigene Schrittlänge und variieren das Tempo leicht.
Die Bewegung folgt der absoluten Spielzeit. Sprünge, Pausen und die Wiedereinfahrt
ins Sichtfeld benötigen keine Simulation von Zwischenbildern. Nur nahe Gruppen werden
abgetastet. Bis 20 m kommen die detaillierten Köpfe zum Einsatz, bis 160 m vereinfachte
Figuren. Im Nahbereich passen sich die Beine zusätzlich an das Quergefälle an.
Beim Wenden behält die Wegneigung ihre Richtung, während sich der Körper dreht. So bleiben
aufgesetzte Schuhe auch auf erhöhten Gehwegen stehen.
Die Schuhe der Sitzenden stehen auf dem verdichteten Boden vor der Bank. Der Oberkörper
behält seine eigene Bewegung und die Accessoires. Die ganze Ausdehnung der Wege
bestimmt, wie viele Personen gleichzeitig in die Puffer passen müssen. Personen,
die zusammen im Nahbereich auftauchen können, erhalten verschiedene Porträts.

## Abgleich mit der Umgebung

- `planHavelPeople` benötigt keinen Renderer. Pro Person bilden
  `[person, ...(person.path ?? [])]` die vollständige Polylinie in lokalen Metern
  mit Höhe. Hin- und Rückweg stimmen überein. `group` ist ein stabiler Schlüssel,
  bei Querwegen mit Vorzeichen für die Seite. `bench` nennt die absichtlich belegte Bank.
- Der Hund bleibt mit vier aufgesetzten Pfoten stehen. Sein Prüfbereich reicht von
  `dog.guest(0, -0.7, 0)` über `dog` bis zum Gurt bei `dog.guest(0.67, 1.38, 0)`.
- `treeExclusions` ist leer. Die Wege wurden um die vorhandenen Bäume gelegt.
  `groundExclusions(course)` ergänzt die Sperren für Gras und Farne ausschließlich
  bei `createWaldgrund`. Waldsaum schützt die eigenen Weg- und Bankflächen.
- Die Höhen der Nebenwege kommen aus den Querschnitten von Waldsaum. In der Stadt
  wird die Oberkante der Gehwegplatten aus dem Eichkamp-Querprofil angenähert.
  An Dreieckskanten sind wenige Zentimeter Unterschied möglich. Im Basisrelief
  verdecken Kuppen an den Abzweigen Hüttenweg und Lindwerder je nach Kameraposition
  einen Teil der Szene.

## Prüfen

```sh
nice -n18 node_modules/.bin/vitest run src/havelmenschen --maxWorkers=1
nice -n18 npm run typecheck
```

Die Tests prüfen den gesamten Kurs samt Rundenwechsel, 3,20 m links und
2,65 m rechts sowie die jeweils breitere Asphaltfläche der Havelchaussee.
Die Abtastung erfolgt spätestens nach 16 cm, mit 70 cm Körperradius und
8 cm zusätzlicher Reserve. Weitere Tests prüfen Begleitpersonen über beide
Wenden, die Belegung der Porträtseiten, die Leine und die Ressourcenfreigabe.

Der [erweiterte Abgleich](../../tools/havelmenschen/README.md) mit beiden Geländevarianten
prüft die Nachbarmodule, die Masten, die Vegetation und die Kartendaten.
