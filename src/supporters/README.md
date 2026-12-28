# Spieltag auf dem Rheindeich

[createSupporters](./index.ts) baut synchron 18 Fans in sieben Gruppen für die
[Große Rheinschleife](../long-course/README.md). Trikots, Schrift, Schals, Fahne,
Kappen und Gesichtsbemalung sind eigene Entwürfe ohne Vereinswappen oder Sponsoren.

## Gemeinsame Porträts

Die Welt lädt die optionale [RHP1-Bibliothek](../../tools/portraits/README.md) einmal.
Beide Gruppen erhalten dieselben acht `Face`-Objekte. Die bisherige Form mit zwei
Argumenten funktioniert auch ohne lokale Dateien.

```ts
import * as geography from '../long-course'
import { loadPortraits } from '../portraits'
import { createNorthWalks } from '../north-walks'
import { createSupporters } from '../supporters'

const faces = await loadPortraits()
const fans = createSupporters(geography, ground, faces)
const walks = createNorthWalks(geography, ground, faces)
stages.push(fans, walks)
```

Jede Gruppe bietet `root`, `update(x, z, timeSeconds)` mit absoluter Zeit und `dispose()`.
Die [Porträts](../portraits/index.ts) teilen sich Texturen, Index- und Vertexpuffer.
Jede Gruppe hat eine eigene Posentextur, Instanzmatrizen und pro Gesicht ein eigenes
`actor`-Attribut für Posenzeile, Lidschlag, Lächeln und Haarbewegung. Die letzte
Freigabe einer Seite gibt auch die gemeinsamen Ressourcen frei. Die Reihenfolge
der beiden `dispose()`-Aufrufe ist beliebig.

- Unter 17 m tragen bis zu sechs der nächsten Fans ein Porträt. Die Zuordnung in
  [groups.ts](./groups.ts) bleibt bei einem Zeitsprung oder Spurwechsel erhalten.
  [tailoring.ts](./tailoring.ts) nutzt den [Sportschnitt](../promenade-people/SPORTSWEAR.md)
  mit genähten Ärmeln und Kragen. Die fünf Trikots behalten ihre eigenen Drucke.
  [complexion.ts](./complexion.ts) gleicht Hautfarbe und Normalen am Hals an.
  Bart und Wangenstreifen folgen der Mimik direkt auf der Haut.
- Bei fehlender oder unvollständiger Bibliothek bleiben die modellierten Köpfe aktiv.
  Ab 17 m sind sie immer Teil der Körpergeometrie. Ab 42 m entfällt die zusätzliche
  Modellierung von Mund, Nase, Ohren und Brille.
- Kontaktschatten reichen bis 28 m, dynamische Schatten bis 42 m. Jenseits von 168 m
  verschwinden die Figuren. Außerhalb des gesamten Sichtbereichs bleibt nur die
  Prüfung der Beobachterposition.

## Standorte und Bewegung

[groups.ts](./groups.ts) übernimmt die sieben `fanSpots` aus [Messe und Arena](../messe/README.md).
Die ersten fünf liegen am Deich, die letzten beiden am Zugang. Den hochgehaltenen Schal sieht
man auf der Hinfahrt gut bei Kilometer 1,77 rechts. Die Fahnenträgerin steht bei Kilometer
1,89 rechts und auf der Rückfahrt bei Kilometer 34,19 links. Stadion und große Fahnenmasten
gehören zur Messe.

Die Laufgruppen gehen kurze Abschnitte im selben Tempo, mit eigenen Schrittlängen und Pausen
zum Wenden. Zwei Gruppen bleiben zum Winken, Anfeuern und Reden am Weg stehen. Beim Aufbau
prüft das Modul den gesamten Gangbereich gegen jedes Segment der geschlossenen Runde.
Es reserviert zusätzlich zu 3 m Abstand zur jeweiligen Fahrlinie 0,92 m für Körper und
ausgestreckte Arme oder 1,86 m mit Handfahne. Bei geänderter Strecke entfallen unsichere Plätze.

[pose.ts](./pose.ts) nutzt das [Gangmodell der Rheinwerft](../promenade-people/README.md).
Die Beine folgen der örtlichen Längs- und Querneigung aus `ground`. Die Hand richtet sich
quer zum Fahnenstock oder zur Schalkante aus. Ein Zweigelenkmodell führt den Arm zum
Handgelenk. Die freien Stoffkanten bewegen sich relativ zu den Händen.
Die Szene steuert Licht und Schattenkamera. Die Bodenhöhe kommt direkt aus
[fernrelief](../../tools/fernrelief/README.md).

## Aufwand und Prüfung

Der Trikotatlas misst 512 × 1024 Pixel. Nach dem Upload werden seine 2 MiB CPU-Daten
freigegeben. Die Fan-Posentextur belegt 28 KiB. Körper, Requisiten und Kontaktschatten
einschließlich Instanzdaten benötigen rund 2,57 MiB mit Porträts oder 1,35 MiB ohne.
Die acht Köpfe teilen 2,57 MiB statische Puffer mit den Spaziergängern. Der zusätzliche
Instanzspeicher für die Fanköpfe beträgt insgesamt 3.840 Byte.

Die Stichprobe umfasst je 620 Meter ab Kilometer 1,58 und 33,90 in Einmeterschritten
bei 9 m/s. Die Spitzen im Farbpass umfassen die Fans mit Kontaktschatten vor der
Sichtfeldprüfung. Das sind Geometriezahlen. Eine Laufzeitmessung auf Apple M1 steht aus.

| Bibliothek | Nahporträts |    Dreiecke | Zeichenaufrufe |
| ---------- | ----------: | ----------: | -------------: |
| RHP1       |           6 | ca. 152.000 |             16 |
| Ohne Paket |           0 |  ca. 27.450 |             11 |

```sh
npx vitest run --maxWorkers=1 src/supporters src/promenade-people src/portraits src/north-walks src/messe
# Optional mit realen Bodendreiecken und allen acht Köpfen unter Linux
FERNRELIEF_CACHE="$HOME/.cache/strom-assets/fernrelief" \
PORTRAITS_CACHE="$HOME/.cache/strom-assets/portraits" \
npx vitest run --maxWorkers=1 src/supporters
```

Die Tests für [Bewegung](./index.test.ts) und [Porträts](./portraits.test.ts) prüfen
beide Fahrspuren, Stoff, Griffe, Schuhkontakt, Sichtfeld, Zeichenaufwand, Zeitsprünge
und die Freigabe der gemeinsamen Ressourcen. Für die Standorte und Fahrlinien gelten die
Quellen- und Attributionshinweise der verlinkten Kurs- und Messemodule.
