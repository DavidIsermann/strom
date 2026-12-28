# Trainingsphasen und Pulszone über die Wattvorgabe

Reine Zustandsmaschine für ein Workout aus optionalem Warm-up, Hauptteil und optionalem
Cooldown. Sie bekommt Messwerte und Zeit, entscheidet über **angeforderte** Watt und führt
Buch. Sie spricht mit keinem Gerät, liest keine Uhr, speichert nichts und kennt weder
Fahrphysik noch Trittfrequenz. Alle Wattziele und Pulsgrenzen kommen von der fahrenden
Person. Das Modul schlägt keine vor.

## API

| Funktion                                | Aufgabe                                                                             |
| --------------------------------------- | ----------------------------------------------------------------------------------- |
| `planProblems(plan)`                    | Leere Liste oder `{ phase, field }` je unbrauchbarem Feld, für Formulare            |
| `createWorkout(plan, activeSeconds)`    | Neuer Zustand ab der übergebenen Aktivzeit. Unbrauchbarer Plan: `RangeError`        |
| `dispatch(state, event)`                | Liefert `{ state, refused? }`. Bei `refused` ist `state` unverändert derselbe       |
| `view(state)`                           | Momentaufnahme für die Oberfläche                                                   |
| `state.sections`                        | Gefahrene Abschnitte mit `from` und `to` in Aktivsekunden, der letzte läuft         |
| `state.requests`                        | Die letzten 200 Anforderungen mit Nummer, Grund und den Messwerten in diesem Moment |
| `storeWorkout(state)`                   | Begrenztes JSON für das Journal, verändert den Zustand nicht                        |
| `decodeWorkout(value)`                  | Prüft beliebige Daten: `{ ok: true, workout }` oder `{ ok: false, problem }`        |
| `restoreWorkout(stored, activeSeconds)` | Prüft und setzt fort, immer ausgeschaltet: `{ ok: true, state }` oder mit `problem` |

```ts
import { createWorkout, dispatch, planProblems, slowPacing, type Plan } from '../workout'

// Alle Zahlen sind Eingaben der fahrenden Person.
const plan: Plan = {
  warmup: { goal: { kind: 'power', watts: warmupWatts }, seconds: 600 },
  main: { goal: { kind: 'pulse', min, max, startWatts, pacing: slowPacing } }, // offen
  cooldown: { goal: { kind: 'power', watts: cooldownWatts }, seconds: 300 },
}
if (!planProblems(plan).length) state = createWorkout(plan, ride.frame.seconds)
```

Weitere Ziele: `{ kind: 'free' }` fährt ohne Vorgabe, `{ kind: 'power', watts }` hält ein
Wattziel. Warm-up und Cooldown erlauben nur diese beiden. Ohne `seconds` endet eine Phase
ausschließlich von Hand (`view.endsManually`). **Ein offener Hauptteil braucht deshalb einen
sichtbaren Cooldown-Knopf.** Nach dem Plan folgt `free`, die Vorgabe ist dann aus.

### Befehle

| Ereignis                                                | Wirkung                                                                                      |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `engage` mit `at`, `atMs`, `acceptedMaxWatts`, `device` | Einschalten nach Bestätigung genau dieser Wattgrenze. Während des Betriebs: neue Grenze      |
| `limit` mit `acceptedMaxWatts`                          | Grenze im Betrieb senken, sofort und ohne neue Bestätigung, auch im Stillstand               |
| `disengage`                                             | Vorgabe aus, Phasen laufen weiter                                                            |
| `next`, `cooldown` mit `at`                             | Nächste Phase oder Cooldown jetzt. `cooldown.phase` ergänzt einen ungeplanten                |
| `change` mit `at` und `now`, `main`, `cooldown`         | Änderung ab jetzt. `now` ersetzt den Rest der laufenden Phase, `cooldown: null` entfernt ihn |
| `change` mit `at` und `plan`                            | Nur im freien Fahren nach dem Plan: weiterer Plan ab jetzt, immer ausgeschaltet              |
| `free`                                                  | Plan verlassen, sofort ohne Vorgabe weiterfahren                                             |
| `answer` mit `seq` und `ok`                             | Antwort der Rolle auf genau diese Anforderung                                                |
| `ended`                                                 | Rolle oder Transport hat die Steuerung beendet, etwa mit „Stopp“ an der Rolle                |

**`at` ist `view.section` aus dem Moment, den die Person gesehen hat**, nicht der Wert beim Absenden.
Ist der Abschnitt inzwischen vorbei, wird der Befehl mit `outdated` abgelehnt. `limit`, `disengage` und
`free` brauchen kein `at`, weil sie nie erhöhen.

**Vor jedem Befehl einen aktuellen `tick` senden**, denn Änderungen beginnen beim letzten Tick.
Höhere Watt entstehen nur in einem `tick` oder direkt in `engage`. Abschalten und Senken der Grenze
wirken sofort im Befehl.

**Weiterer Plan in derselben Fahrt.** Nach Planende oder `free` lehnen `now`, `main` und `cooldown` mit
`finished` ab, `plan` beginnt dagegen einen neuen Plan. Alle gefahrenen Abschnitte bleiben, der erste neue
trägt `begunBy: 'rider'`. Ginge er dadurch als nächste Phase des alten Plans durch, etwa ein Hauptteil direkt
nach dem Warm-up, trägt er `'plan'`. `startsPlan(vorher, abschnitt)` erkennt beides, auch wenn der Anfang noch
im selben Moment angepasst oder übersprungen wird. Watt und Obergrenzen des alten Plans gelten nicht weiter,
und gesteuert wird erst nach einem neuen `engage`. Läuft noch ein Plan, ist die Antwort `wrong-phase`, ab
100 Abschnitten `too-many-changes`. Über `Workout` ist das `guideNow(plan, at)`.

**Was `change.now` mit den Watt macht.** Verglichen wird das neue Wattziel mit dem bisherigen aus
`view.goal`, bei Pulsphasen `startWatts`:

| Neuer Wert                             | Wirkung                                                                            |
| -------------------------------------- | ---------------------------------------------------------------------------------- |
| Gleich, nur Dauer, Puls oder Schritte  | Die angeforderten Watt bleiben, auch hochgeregelte und auch im begrenzten Cooldown |
| Niedriger                              | Senkt oder lässt die Watt stehen, erhöht nie. Eine frühere Obergrenze bleibt       |
| Höher                                  | Ausdrückliche Wahl: wird angefahren, eine frühere Obergrenze entfällt              |
| Feste Watt statt Puls oder nach `free` | Neue Wahl, wird angefahren. Nach `free` erst mit neuem `engage`                    |

- Das gilt über mehrere Änderungen, Ausschalten, erneutes `engage`, Neuladen und jedes Raster der Rolle.
- Ausgeschaltet wird mit den zuletzt in dieser Phase angeforderten Watt verglichen: 100 W gehalten, aus,
  160 W gewählt, auf 140 W korrigiert, `engage` ergibt 100 W. Ohne die Korrektur wären es 160 W. Das gilt
  auch, wenn nur die alte Wattgrenze bremste oder dazwischen `free` lag.
- Eine reine Zeitänderung lässt auch die Wartezeiten der Pulsregelung weiterlaufen. Neue Pulsgrenzen
  oder Schritte beginnen sie neu.
- Wartet eine Erhöhung noch (`view.hold`), bleibt sie bei einer reinen Zeit- oder Pulsänderung bestehen.
  Ein niedrigerer Wert verwirft sie: 100 W angefordert, 150 W gewählt, vor der Erhöhung auf 140 W
  korrigiert bleibt bei 100 W. Schieberegler deshalb erst beim Loslassen senden.
- Beispiel Cooldown: Ziel 150 W, auf 100 W begrenzt (`limitedBy: 'earlier-request'`). 140 W lassen 100 W
  stehen, 80 W senken auf 80 W. Die Oberfläche zeigt deshalb Ziel **und** `requested.watts`. Für 120 W
  zuerst 100 W und dann 120 W als `change` senden, denn erhöht wird nur über das bisherige Ziel hinaus.
- Ein anderes `startWatts` ersetzt auch hochgeregelte Watt: Bei 170 W führen 120 → 130 zu 130 W. Für neue
  Pulsgrenzen `startWatts` deshalb unverändert mitgeben.

So bleibt bei neuen Pulsgrenzen das alte Ende der Phase:

```ts
const { section, goal, remainingSeconds } = view(state)
dispatch(state, {
  type: 'change',
  at: section,
  // `seconds` zählt ab jetzt. So bleibt das alte Ende.
  now: { goal: { ...goal, min: 122, max: 132 }, seconds: remainingSeconds ?? undefined },
})
```

### Einschalten

`engage` liefert im selben Aufruf das erste Ziel in `view.requested` oder lehnt ab. Es gibt kein
Vormerken: Kommt der Puls erst später, muss die Person erneut klicken.

| Ablehnung                                | Bedeutung                                                                             |
| ---------------------------------------- | ------------------------------------------------------------------------------------- |
| `free-phase`                             | Freie Phase, es gibt nichts zu steuern                                                |
| `no-pulse`, `above-zone`                 | Pulsphase ohne Puls ab 35 bpm von höchstens 3 s Alter oder mit Puls über `max`        |
| `release-pending`                        | Die letzte Freigabe ist noch unbeantwortet                                            |
| `needs-reconnect`                        | Die letzte Freigabe wurde abgelehnt. Erst nach neuer Verbindung wieder möglich        |
| `coarse-device`                          | Das Raster der Rolle ist gröber als `stepUpWatts`. Größeren Schritt bestätigen lassen |
| `stale`                                  | Letzter Tick älter als 1 s                                                            |
| `disconnected`, `not-riding`, `no-power` | Keine Verbindung, Pause, keine oder null Watt                                         |
| `invalid-limits`, `outdated`, `finished` | Unbrauchbare Grenzen, falscher Abschnitt, Plan zu Ende                                |

`dispatch` ist rein. Ob der Knopf gerade funktionieren würde, zeigt ein `engage` auf Probe, dessen
Ergebnis verworfen wird.

**Jede freie Phase schaltet aus** (`free-phase`), auch zwischen zwei Phasen mit Wattziel. Danach ist
ein neuer Klick nötig. `view.nextGoal` erlaubt es, das und einen Wattsprung vorher anzuzeigen.

## Anbindung an `Workout`

```ts
ride.subscribe(() => {
  const { powerW, heartRateBpm } = ride.signalsNow
  send({
    type: 'tick',
    atMs: performance.now(),
    activeSeconds: ride.frame.seconds,
    riding: ride.running,
    connected: ride.source === 'trainer' && ride.devices.trainer !== null,
    powerW,
    heartRateBpm,
    heartRateAgeSeconds, // seit dem letzten Paket, das diesen Puls geliefert hat
  })
})
```

- `signalsNow` lässt Watt nach 4,5 und Puls nach 7 Sekunden verfallen. Abgelaufene Werte als
  `undefined` weitergeben, nie durch null oder den letzten Wert ersetzen. Null Watt ist ein Messwert.
- `heartRateAgeSeconds` liefert `Telemetry` bisher nicht. **Ohne diesen Wert erhöht eine Pulsphase nie und
  lässt sich nicht einschalten.**
- `connected` meint die Datenverbindung zur Rolle, nicht die Steuersitzung. Die beginnt erst mit dem
  Einschalten, ihr Ende meldet `ended`. In der Probefahrt ist `connected` immer `false`. Jeder
  Abbruch braucht mindestens einen Tick mit `false`, auch wenn die Rolle sofort zurückkommt. Nur er
  erledigt eine offene oder abgelehnte Freigabe.
- Phasen zählen `frame.seconds`. Pausen verlängern sie nicht, Ausrollen zählt mit.
- `device` sind die gelesenen Grenzen der Rolle. Fehlen sie, die Vorgabe nicht anbieten.
- `engage` nur aus einem Klick mit angezeigter Wattgrenze, nie aus `resume()`, `reconnect()` oder
  der Wiederherstellung.

### Transport

Bezieht sich auf `PowerControl` aus `src/sensors/power.ts`, Stand `68507b9` auf `rhein/erg-zielwechsel`. Den
Adapter gibt es hier nicht.

**Erstes Ziel höchstens 400 W** (`FIRST_TARGET_LIMIT_W`). `engage` kennt diese Grenze nicht: Es nimmt 450 W an,
`activate` lehnt sie mit `invalid-target` ab, und ein `engage` auf Probe zeigt das nicht. Die Oberfläche muss
`acceptedMaxWatts` deshalb bei jedem Einschalten auf 400 W begrenzen, auch nach einer Pause. Mehr geht danach
mit einem zweiten `engage` im Betrieb.

Nach jedem `dispatch`:

- **Aus → an:** `activate` noch im Klick mit `view.requested.watts` und einem `AbortSignal` aufrufen und
  die `seq` dieser Anforderung merken.
- **Während `activate` läuft,** gibt es keine Session und Zieländerungen lassen sich nicht senden. Sie
  bleiben offen und werden nicht beantwortet. Bis zum Ende kann die Rolle dem ersten Ziel folgen, auch
  wenn die Grenze inzwischen niedriger ist. Bei Erfolg im selben synchronen Schritt:
  1. Nur die gemerkte `seq` mit `ok: true` beantworten, nie `view.requested.seq`.
  2. Den Zustand neu lesen. Hat `view.requested` eine andere `seq`, dieses Ziel sofort mit
     `setTargetPower` senden und erst mit dessen eigenem Ergebnis beantworten.
  3. Ist die Vorgabe inzwischen aus, nichts senden, sondern freigeben.
- **Neue `requested.seq` im Betrieb:** nur die neueste übertragen. `confirmed` ist `ok: true`, `rejected`
  ist `ok: false`. `superseded` nicht beantworten, die spätere Bestätigung gilt mit. Bei `ended` ein
  `ended` senden.
- **An → aus:** sofort abbrechen und freigeben, an `control.on === false` gekoppelt. Kein offener Befehl
  darf das aufhalten. Das Ergebnis nach der Tabelle unten auf die `null`-Anforderung melden.
- Bei Status `releasing` oder `ended` ohne eigenen Befehl sofort `ended` senden.
- **Scheitert `activate`** mit `PowerControlError`, zuerst `ended` senden, falls die Vorgabe noch an ist.
  Danach die `null`-Anforderung nach der Tabelle beantworten, nicht die gemerkte `seq`.
- Jede `null`-Anforderung beantworten. Eine unbeantwortete sperrt das Einschalten bis zur nächsten
  Verbindung. Nach einem Verbindungsabbruch (`answer: 'lost'`) nichts nachsenden.

**Antwort auf die `null`-Anforderung.** `ok: true` heißt: Die App hält keine Steuerung mehr und darf auf dieser
Verbindung neu einschalten. Hat das Ergebnis oder der Fehler ein `handback`, zählt nur dieses:

| `handback`    | `ok`    | Bedeutung und Folge                                                                               |
| ------------- | ------- | ------------------------------------------------------------------------------------------------- |
| `reset`       | `true`  | Freigabe bestätigt                                                                                |
| `not-needed`  | `true`  | Weder Start noch Ziel gesendet, `Request Control` und `Reset` möglicherweise schon. Siehe unten   |
| `not-held`    | `true`  | Die Rolle führt uns nicht mehr. Das letzte Ziel kann weiter wirken: `uncertainW` anzeigen         |
| `stopped`     | `false` | **Keine Freigabe.** Zum Trennen und Neuverbinden auffordern, `uncertainW` anzeigen                |
| `unconfirmed` | `false` | Unbekannt, der Transport hat die Verbindung getrennt. Neu verbinden lassen, `uncertainW` anzeigen |

`not-needed` sagt nichts über ein älteres Ziel. `uncertainW` kann gesetzt sein, etwa mit 350 W aus einer
früheren Verbindung, und gehört dann angezeigt. Blieb eine Antwort der Rolle aus, liefert der nächste
Versuch `busy` oder `needs-reconnect`.

Ohne `handback` hat dieser Versuch nichts gesendet und `uncertainW` bleibt, wie es war. Dann entscheidet `code`:

| `code`                                                  | `ok`    | Folge                                                                     |
| ------------------------------------------------------- | ------- | ------------------------------------------------------------------------- |
| `needs-gesture`, `invalid-target`, `expired`, `aborted` | `true`  | Meldung zeigen. Ein neuer Klick ist sofort möglich                        |
| `busy`                                                  | `true`  | Sofort beantworten, außer es läuft noch eine eigene Rückgabe, siehe unten |
| `needs-reconnect`                                       | `false` | Zum Trennen und Neuverbinden auffordern                                   |
| `disconnected`                                          | keine   | Tick mit `connected: false` senden, er erledigt die Anforderung           |

- **`busy` heißt meist nicht, dass eine Rückgabe läuft.** Oft wartet nur ein Befehl einer beendeten Sitzung,
  etwa nach entzogener Erlaubnis oder in einem Kopplungsdialog. Auf ein `handback` zu warten, würde das
  Einschalten bis zur nächsten Verbindung sperren. Nur wenn ein eigenes `release()` oder ein abgebrochenes
  `activate()` noch kein Ergebnis hat, dieses abwarten und **dessen** `handback` melden.
- Nach `ok: false` lehnt `engage` mit `needs-reconnect` ab, bis ein Tick mit `connected: false` kam. Eine
  spätere andere Antwort ändert daran nichts.
- `uncertainW` steht im letzten Status der Session oder im `PowerControlError`. Die Zustandsmaschine kennt
  es nicht. Der Adapter behält es auch nach `ok: true` und nach einer Trennung, bis die Rolle ein neues
  Ziel oder einen `reset` bestätigt. Wortwahl: „Die Rolle hält möglicherweise noch 150 W“.

## Speichern

```ts
// Im selben synchronen Schritt wie der Stand der Fahrt und im selben Journal-Eintrag.
entry.workout = storeWorkout(state)

const restored = restoreWorkout(entry.workout, engine.frame.seconds)
if (restored.ok) state = restored.state
```

- `StoredWorkout` enthält Plan, Abschnitte, Anforderungen, Uhr und die Obergrenzen `ceilingWatts` und
  `heldWatts`. Vorgabe, bestätigte Grenze und Rolle fehlen absichtlich.
- `version` ist 2, solange die Phasen in der Reihenfolge eines einzigen Plans stehen. Erst eine andere
  Reihenfolge durch einen weiteren Plan ergibt `version: 3`. Ältere App-Versionen melden dann ein neueres
  Format, keinen Schaden.
- `decodeWorkout` nimmt das Ergebnis von `JSON.parse` oder IndexedDB, wirft nie, repariert nichts und
  entfernt unbekannte Felder. `problem` ist `version`, `plan`, `sections`, `requests` oder `limits`.
  Für Import und gespeicherte Fahrten allein verwendbar.
- Abgelehnt werden auch Zahlen über den [technischen Grenzen](#technische-grenzen).
- `restoreWorkout` prüft immer selbst. Ist die Fahrt weiter als das Workout, laufen die Phasen planmäßig
  nach. Ist das Workout weiter, wurden beide nicht gemeinsam gespeichert: `riding-time`, kein Zustand.
  Holt die Fahrt die Uhr später ein, wäre es wieder lesbar. Deshalb merkt sich die Fahrt die Ablehnung mit
  `workoutRejected`.
- Größe: höchstens 200 Anforderungen, ältere entfallen und ihre Nummern fehlen am Anfang. Abschnitte
  entfallen nie, dafür lehnt `change.now` ab 100 Abschnitten mit `too-many-changes` ab. Selbst voll
  ausgeschöpft bleibt der Eintrag unter 80 kB.

## Technische Grenzen

`signalBounds` beschreibt, was Funkformate und App tragen können. Es sind keine Trainings- oder Gesundheitswerte.

| Grenze               | Wert          | Wirkung darüber oder darunter                                        |
| -------------------- | ------------- | -------------------------------------------------------------------- |
| `maxPowerW`          | 4.500 W       | Messwert gilt als fehlend wie in `Telemetry`, die Vorgabe endet      |
| `maxHeartRateBpm`    | 255 bpm       | Messwert gilt als fehlend                                            |
| `minControlBpm`      | 35 bpm        | Darunter entscheidet nur die Regelung wie ohne Puls                  |
| `maxTargetWatts`     | 32.767 W      | Größter FTMS-Wert (`sint16`). `engage` lehnt mit `invalid-limits` ab |
| `minDeviceStepWatts` | 1 W           | Kleinster FTMS-Schritt. `engage` lehnt mit `invalid-limits` ab       |
| `maxRideSeconds`     | 365 Tage      | Fahrzeit unbrauchbar: `RangeError`, `clock-gap` oder `riding-time`   |
| `maxSeq`             | 1.000.000.000 | Gespeicherte Anforderungsnummer wird abgelehnt                       |

Für Pläne gilt unverändert nur `planProblems`. Übergroße Wattziele und Dauern bleiben dort zulässig,
angefordert wird trotzdem nie mehr als bestätigte Grenze und Gerätemaximum.

## Was die Oberfläche zeigen darf

| Feld                         | Bedeutung                                                                          |
| ---------------------------- | ---------------------------------------------------------------------------------- |
| `measured`                   | Einzige echte Messwerte: aktuelle Watt und Puls                                    |
| `requested`                  | Wunsch der App, `answer` ist `none`, `pending`, `confirmed`, `refused` oder `lost` |
| `confirmed`                  | Letzte angenommene Anforderung. Belegt keine Wirkung am Pedal                      |
| `control`                    | An mit bestätigter Grenze oder aus mit Grund                                       |
| `pulse`, `hold`, `limitedBy` | Richtung der Regelung, Grund für eine ausbleibende Erhöhung, wirksame Grenze       |

Wortwahl: „angefordert 150 W“, „von der Rolle angenommen“, „gemessen 143 W“. `refused` bei
`watts: null` heißt, dass die Freigabe **nicht** bestätigt ist. Das braucht einen deutlichen Hinweis.
`lost` heißt, dass die Verbindung vor der Antwort endete.
`state.requests` enthält ausschließlich angeforderte Änderungen und gehört getrennt vom gemessenen Verlauf dargestellt.

## Regelung

- Erhöht wird um höchstens einen Schritt, nachdem der Puls seit der letzten Änderung `upSeconds`
  lang ohne Unterbrechung unter `min` lag. Gesenkt wird über `max` nach `downSeconds`.
- Der Schritt zählt ab der tatsächlichen Anforderung und wird auf das Raster abgerundet. Er überschreitet
  `stepUpWatts` und damit 10 W nie.
- Eine beendete Erhöhung beginnt erst wieder unter `min − hysteresisBpm`. Eine Senkung endet bei
  `max − hysteresisBpm`.
- Keine Erhöhung bei fehlendem Puls, null Watt, weniger als der Hälfte der Anforderung oder wenn die
  mittlere Leistung um mehr als 20 % (mindestens 10 W) abweicht. Die Wartezeit beginnt danach neu.
  Bis 50 W gemessener Leistung stört ein Überschuss nicht, weil Rollen so wenig oft nicht bremsen können.
- **Puls unter 35 bpm** (`signalBounds.minControlBpm`) behandelt die Regelung wie einen fehlenden: kein Einschalten,
  keine Erhöhung, neue Wartezeit, nach 15 s `pulse-lost`. Das ist eine technische Schwelle gegen Sensorfehler
  und keine medizinische Aussage. `view.measured`, `state.requests` und die Messreihe behalten den Wert.
  `hold: 'pulse-missing'` kann deshalb neben einem angezeigten Puls stehen, etwa als „Puls unplausibel“.
- Bei offener Antwort oder einem Puls älter als 3 s wartet eine fällige Erhöhung. Halten und Senken gehen weiter.
- Verspätete Ticks lösen höchstens einen Schritt aus. Überschüssige Zeit verfällt.
- Der Puls darf fehlen, wenn eine Pulsphase niedriger startet als die Vorgabe davor. Für einen
  höheren Startwert hält sie die bisherigen Watt und wartet auf einen frischen Puls bis höchstens `max`.
- Die Pulsregelung startet und senkt nie unter 25 W (`pacingBounds.minPulseWatts`). Null Watt wird nie angefordert.
- Ein Cooldown fordert höchstens die letzten Watt der Phase davor an, auch wenn die Vorgabe
  zwischendurch aus war oder die App neu geladen wurde. Nur ein höheres Ziel als das bisherige oder ein
  neues Ziel nach `free` hebt das auf.
- Angefordert wird nie mehr als `acceptedMaxWatts` und das Gerätemaximum, abgerundet auf das Raster
  der Rolle. Ziele unter dem Geräteminimum werden auf dieses Minimum angehoben (`device-min`).

`slowPacing` (5 W nach 60 s, −5 W nach 30 s, 3 bpm) ist eine träge technische Voreinstellung und
keine Trainingsempfehlung. Sie muss ausdrücklich übergeben werden. Zulässig sind höchstens 10 W je
Erhöhung und mindestens 30 Sekunden Abstand. Senken darf nicht langsamer sein als Erhöhen.

## Abschaltung

Pause, Trennung, fehlende Wattmessung und Zeitlücken über 4,5 Sekunden wirken im selben Tick.
Null Watt führen nach 10 Sekunden zur Freigabe, weniger als die halbe Anforderung nach 20 Sekunden.
Fehlt der Puls in einer Pulsphase, bleibt die Vorgabe 15 Sekunden stehen und endet dann. Dazu kommen
bis zu 7 Sekunden Gültigkeit in der Telemetrie, bei einem Puls unter 35 bpm nicht. Eine abgelehnte
Anforderung schaltet sofort ab, eine unbeantwortete nach 10 Sekunden. Beim Einschalten sind es
45 Sekunden, weil ein Kopplungsdialog dazwischenkommen kann. Bis zur ersten Antwort zählt zu wenig Leistung nicht, Stillstand schon.
Eine Grenze unter dem Geräteminimum schaltet ab (`limit-too-low`).

Jede Abschaltung fordert einmal `null` an und bleibt bestehen, auch wenn alle Werte zurückkehren oder
die nächste Phase beginnt. Erst ein neues `engage` schaltet wieder ein. Eine Pulsphase startet dann
nicht höher als zuletzt geregelt. Diese Zeiten sind technische Festlegungen in `timing` und an
keiner echten Rolle erprobt.

## Grenzen

- Ein falscher Puls ab 35 bpm ist nicht erkennbar, etwa ein eingefrorener oder halbierter Wert. Dann schützen
  nur langsame Schritte und die bestätigte Wattgrenze.
- Ohne Trittfrequenz ist sehr langsames Treten gegen hohen Widerstand nur an fallenden Watt erkennbar.
- Höhere Wattziele und ein höheres `startWatts` werden sofort angefahren, auch kurz nach einer Senkung.
- Ausdrückliche Wattziele werden nicht als Rampe angefahren. Wie schnell die Rolle folgt, bestimmt sie selbst.
- `null` beschreibt die Absicht. Welchen Widerstand die Rolle nach der Freigabe oder einem
  Verbindungsabbruch behält, ist [offen](../../docs/Trainer-Simulation.md).
- Meldungen zu Schmerzen, Schwindel oder gesundheitlichen Grenzen gibt es nicht.

`nice -n19 npx vitest run src/workout --maxWorkers=1` prüft Einzelfälle, 400 zufällige Fahrten
gegen die Schutzregeln (eigenes Zeitlimit von 120 s für ausgelastete Rechner), 300 Fahrten mit gestörtem
Puls, 500 Änderungsfolgen ein- und ausgeschaltet, beschädigte Journaldaten und
mehrstündige synthetische Fahrten über `Workout`, `Telemetry` und `RideEngine`.
