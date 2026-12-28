# Pulsziele je Abschnitt

[sectionTargets.ts](../src/training/sectionTargets.ts) sagt für jede Aktivsekunde einer Fahrt, welcher
Pulsbereich galt, und wie lange der Puls darin lag. Das Modul ist rein. Abschnittsgrenzen, Messintervalle
und Zonenzeit kommen aus [`summarizeWorkout`](Trainingsabschnitte.md).

```ts
const targets = rideTargets(activity, samples) // samples aus activitySeries, sonst weglassen
const second = 'spans' in targets ? targetSecond(targets.spans, samples[i]) : undefined
```

| `kind`     | Fahrt                                          | Zeit im Ziel (`time`)                         |
| ---------- | ---------------------------------------------- | --------------------------------------------- |
| `sections` | mit `entry.workout`, Ziele je Abschnitt        | aus Sekundenmitteln, ohne geteilte Sekunden   |
| `ride`     | ohne Workout, ein globales Ziel (`pulseZone`)  | wie bisher aus einzelnen Pulssignalen gezählt |
| `none`     | ohne gespeichertes Ziel, oder Probefahrt       | –                                             |
| `invalid`  | Ziel gespeichert, aber unbrauchbar (`problem`) | –                                             |

- Ein gespeichertes Workout entscheidet allein. Ist es beschädigt oder hat es kein Pulsziel, wird die
  globale Zone **nicht** ersatzweise verwendet. `spans` ist dann leer oder `kind` ist `invalid`.
- Die gespeicherte Workout-Uhr kann hinter der Fahrt zurückliegen. `rideTargets` zieht die Phasen deshalb wie
  der Abschnittsdialog mit `restoreWorkout` und `storeWorkout` bis zur Fahrzeit nach, bevor gezählt wird.
  Fahrtbericht, Wochenwert und Dialog nennen so dieselbe Zeit. `sectionTargets.test.ts` vergleicht alle drei.
- `time` fehlt ohne Messung. Das ist etwas anderes als null Sekunden im Ziel.
- `targetSecond` liefert `undefined` für Sekunden ohne Pulsziel und für Sekunden, die eine Abschnittsgrenze
  teilt. Mit Ziel, aber ohne Puls fehlt `zone`.
- Bei `sections` ergeben die einzelnen Sekunden zusammen `time`. Bei `ride` können sie leicht abweichen,
  weil `time` dort jedes Signal zählt und nicht das Sekundenmittel.

## Kontaktstellen für die Integration

Der Fahrtbericht ist umgestellt. Wochenstatistik, Verlauf, laufende Fahrt und Abschluss noch nicht.

**Fahrtbericht, `src/ui/RideReport.tsx` (umgestellt)**

- `targetBands` in `src/ui/dataLanes.ts` macht aus `spans` die Bänder. Jedes endet mit seinem Abschnitt,
  Zeiten ohne Pulsziel bleiben frei. Dasselbe Ziel im direkt folgenden Abschnitt ergibt ein Band ohne Naht.
- Alle Ziele liegen auf einer gemeinsamen Achse, auch wenn der Puls ein Ziel nie erreicht hat.
- `targetText` in `src/ui/reportTargets.ts` liefert die Legende: „Pulsziel je Abschnitt“, am Zeiger den
  Bereich der Sekunde, „Hier ohne Pulsziel“ oder „Abschnittswechsel“, bei `invalid` „Pulsziel nicht lesbar“.
- „Zone 2 · min–max“ steht nur bei `ride` und wie bisher erst ab der ersten Messung.
- `onWorkout` zeigt den Button „Trainingsabschnitte“, sofern die Fahrt ein Workout gespeichert hat. Das gilt
  auch für ein beschädigtes, damit der Dialog den Grund nennen kann.

**Wochenstatistik und Verlauf, `src/trends/metrics.ts`**

- `totals` (Zeile 98) kennt nur Einträge ohne Messreihe. Deshalb in `activitySensors` (Zeile 52) für
  gespeicherte Fahrten mit `entry.workout` das `time` aus `rideTargets` als optionales Feld in
  `SensorStats` ablegen. Journal, Import und Dashboard rufen `activitySensors` bereits auf.
- In `totals` nur ohne `entry.workout` weiter `recordedPulseZone(entry)` nehmen, sonst das Feld aus `stats`,
  nach der vorhandenen Prüfung von `id`, `source` und `revision`. Alte Fahrten brauchen keine Migration.
- `src/trends/plot.ts:11` und `src/ui/TrendView.tsx:553`: Beschriftung „Zone 2“ in „Im Pulsziel“ ändern.
- `total` in `src/training/analysis.ts:10` summiert ebenfalls die globale Zone. Außer `calendar` nutzt es
  derzeit niemand in der App. Umstellen oder entfernen.

**Laufende Fahrt und Abschluss**

- `src/ui/Finish.tsx:106`: `rideTargets(ride.currentActivity()!)`, einmal je Pause und nicht bei jedem Rendern.
- `src/ui/LiveRide.tsx:290`, `src/ui/Hud.tsx:83` und die Meldung in `src/training/session.ts:492` lesen das
  globale Ziel. Live gehört dorthin das Ziel des laufenden Abschnitts aus dem Workout-Zustand, nicht dieses Modul.
