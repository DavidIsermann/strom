# Trainingsverlauf

```ts
import { activitySensors, bestPowers, buildTrends, compareMetric, type SensorStats } from '../trends'

const entries = await journal.list()
const filter = { source: 'trainer', days: 28, now: Date.now() } as const
const { current, previous, buckets, bucketSize, routes } = buildTrends(entries, filter)
const distance = compareMetric(current.totals.distanceM, previous?.totals.distanceM ?? null)
```

`buildTrends(entries: readonly Entry[], options: TrendOptions)` liest ausschließlich
gespeicherte Fahrten der gewählten `source` (`'trainer'` oder `'demo'`). Optional
beschränkt `route: RouteId` alle Ergebnisse auf einen Kurs. `now` in Unix-ms
bestimmt den heutigen Tag und hat den Standardwert `Date.now()`.

- `days: TrendDays` umfasst 7, 28, 84 oder 365 lokale Kalendertage bis einschließlich
  heute. `previous` umfasst direkt davor genauso viele Kalendertage. Bei `'all'`
  beginnt `current` am ersten passenden Fahrtag (bei leerer Liste heute) und
  `previous` ist `null`.
- `current` und `previous` liefern als `TrendPeriod` jeweils `{ start, end, totals, entries }`.
  Es zählt der Fahrtstart. `entries` ist absteigend sortiert. Alle Zeiträume
  beginnen um Mitternacht in Ortszeit (`start`, inklusive) und enden um Mitternacht
  nach dem letzten Tag (`end`, exklusive), jeweils in Unix-ms.
- `buckets: TrendBucket[]` liefert `{ start, end, totals }` für `current` chronologisch
  einschließlich leerer Abschnitte. `bucketSize` ist `'day'` für 7/28, `'week'`
  für 84 (12 Blöcke à 7 Tage), `'month'` für 365 (Kalendermonate, am Rand
  gekürzt). `'all'` wählt bis 28 Tage Tageswerte, bis 84 Tage Wochenwerte,
  bis 730 Tage Monatswerte und darüber Kalenderjahre (`'year'`).
- `routes` enthält je vertretenem Kurs aus `current` einmal `{ route, totals }`.
- `compareMetric(current, previous)` liefert `{ delta, percent }`. Die Differenz
  bleibt in der Ausgangseinheit. Ein Anstieg von 80 auf 90 ergibt 12,5 %.
  Bei Basis 0 bleibt `percent` leer (`null`), bei fehlendem Wert auch `delta`.

## Einheiten und Datenabdeckung

`TrendTotals` enthält `count` (Fahrten), `seconds` (aktive Sekunden), `distanceM`
und `ascentM` (Meter). `avgPowerW` und `avgSpeedKmh` beziehen sich auf die aktive
Zeit einschließlich Ausrollen. `zone2Seconds` zählt die gemessene Zeit im
jeweils gültigen Pulsziel, `zoneMeasuredSeconds` die dazugehörige Messdauer.
Fehlende Mittelwerte und unbelegte Zonenzeiten sind
`null`. Gemessene Nullwerte bleiben 0. Fahrten ohne gültigen Startzeitpunkt,
positive Fahrzeit oder gültige Weg- und Höhenangaben entfallen.

Beim Abschluss speichert `Workout` eine kompakte Zusammenfassung als
`entry.sensorSummary` in derselben IndexedDB-Transaktion wie die letzten Messwerte.
Der Verlauf benötigt dann nur `Journal.list()`. Bei älteren Trainingsfahrten lädt
das Dashboard einmal die vollständige Reihe mit `Journal.load()`, bildet die
Zusammenfassung und gibt die einzelnen Messwerte wieder frei. `heartRateSeconds` und `cadenceSeconds` geben die
jeweilige Abdeckung an. Eine angebrochene letzte Sekunde zählt mit ihrer
tatsächlichen Dauer. Bei Probefahrten ist die gespeicherte Kadenz simuliert,
der Puls bleibt leer. Pro Fahrt genügt ein kleiner Cache-Eintrag. Der Schlüssel
ist die Fahrt-ID. Nur passende Quelle, ID und Revision fließen ein.

```ts
const sensors = new Map<string, SensorStats>()
for (const { id } of [...current.entries, ...(previous?.entries ?? [])]) {
  sensors.set(id, activitySensors(await journal.load(id)))
}
const withSensors = buildTrends(entries, { ...filter, sensors })
```

`bestPowers(activity)` liefert für eine geladene Fahrt
`Record<5 | 60 | 300 | 1200, number | null>`. Die Schlüssel sind Sekunden,
die Werte die höchsten gleitenden Mittel in Watt über lückenlose volle
Sekunden. Pausen trennen die Intervalle. Eine durch eine Pause geteilte Sekunde
enthält Anteile beider Abschnitte und entfällt für Bestwerte. Ohne vollständiges
Fenster bleibt der Wert `null`.

## Zeit im Pulsziel

`pulseTargetTime(entry, stats = entry.sensorSummary)` liefert für eine gespeicherte Fahrt
`{ by, measuredSeconds, insideSeconds }`, ohne ihre Messreihe zu laden:

- `by: 'ride'`: Fahrt ohne `entry.workout`. Es gilt wie bisher die globale Zone aus `pulseZone`.
- `by: 'sections'`: Fahrt mit Workout. Jede Sekunde zählt nur für das
  [Ziel ihres Abschnitts](../../docs/Pulsziele.md). `activitySensors` legt dafür beim Speichern und
  beim Einlesen einer Sicherung `targetTime` in der Zusammenfassung ab, immer genau zwei Zahlen.
- `undefined`: nicht gemessen, kein Pulsziel oder ein beschädigtes Workout. Die globale Zone springt
  dafür nie ein. Die Fahrt selbst zählt mit allen anderen Werten weiter.

`sectionMeasuredSeconds` ist der Teil von `zoneMeasuredSeconds` mit Abschnittszielen. `metricName` in
[plot.ts](plot.ts) nennt die Kennzahl nur dann „Zone 2“, wenn er im gewählten Zeitraum und im
Vorzeitraum null ist, sonst „Im Pulsziel“.

## Dashboard

Über die Startseite oder das Fahrmenü lassen sich gespeicherte Trainings- und
Probefahrten getrennt öffnen. Ein Wechsel der Quelle und die Streckenauswahl
filtern Verlauf, Vergleiche und Einzelfahrten gemeinsam. Offene Checkpoints
sind separat sichtbar und fließen in keine Summe ein. Die aktive Fahrt
erscheint erst nach dem Abschluss. Der optionale Einblick über „Beispieldaten
ansehen“ verwendet bei leerem Verlauf ein ausschließlich im Arbeitsspeicher
erzeugtes Beispiel. Es hat weder Zugriff auf den Gerätespeicher noch auf
Sensoren, Export oder Funktionen zum Löschen und Wiederaufnehmen.

Die Zeitachse der Einzelansicht verwendet aktive Sekunden mit gestrichelten
Pausenmarken. Der Cursor folgt Maus, Touch und Tastatur. Die Pfeiltasten
wechseln den Messpunkt. Pos1 und Ende springen an die jeweiligen Ränder.
Große Reihen werden pro waagerechtem Pixel auf lokale Minima und Maxima
reduziert. Lücken trennen Linien. Die angezeigten Werte und die Position auf der
Strecke werden aus der ungekürzten Reihe gelesen.
