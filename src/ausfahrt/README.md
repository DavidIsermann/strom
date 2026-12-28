# Gemeinsame Ausfahrt

Reiner Kern für zwei Personen, ohne Oberfläche, Weltcode und Speicherung. `JointRide` liest die eigene Position und tauscht sie über einen `Link` aus. Es gibt zwei Verbindungen, beide ohne Server:

- `tabLink` für zwei Fenster im **selben Browserprofil unter derselben Adresse**. `localhost` und `127.0.0.1` erreichen einander nicht.
- [peer.ts](peer.ts) für zwei Geräte im **selben lokalen Netz**, über zwei Texte, die von Hand weitergegeben werden.

## Einbau

```ts
import { JointRide, newTabCode, readTabCode, suggestAlias, tabLink, workoutPosition } from './ausfahrt'

const joint = new JointRide(workoutPosition(ride)) // einmal neben dem Workout, öffnet nichts

// Nur nach einem Klick
const code = newTabCode() // anzeigen, für jede Ausfahrt neu
joint.host(tabLink(code), { alias, rider: ride.profile.rider })
joint.join(tabLink(code), { alias, rider: ride.profile.rider }) // im anderen Fenster

// Beim Verlassen, beim Abbau der App und bei `pagehide`
joint.leave()
```

Für zwei Geräte gehört `open` **sofort** in `host` oder `join`, sobald der eigene Text da ist, und nicht erst nach `accept`:

```ts
import { answerInvitation, createInvitation } from './ausfahrt/peer'

// Eröffnendes Gerät
const invitation = await createInvitation()
joint.host(invitation.open, me) // Status `opening`
show(invitation.text)
await invitation.accept(answerText) // Text angenommen, aber noch nicht verbunden

// Anderes Gerät
const reply = await answerInvitation(invitationText)
joint.join(reply.open, me)
show(reply.text)
```

- Ob beide verbunden sind, sagt allein der Status: erst `together`. `accept` prüft nur den Text. Nach einem falschen Text ist die Einladung weiter gültig. Die Gründe stehen in `PeerProblem`.
- Eine Einladung gilt für genau zwei Personen und eine Verbindung. Nach `ended` und `disconnected` braucht es eine neue. Kommt nach `accept` 30 Sekunden lang keine Verbindung zustande, endet die Ausfahrt mit `disconnected`, beim Gast zehn Minuten nach seiner Antwort.
- `joint.leave()` schließt auch die Verbindung. Ein noch laufendes `accept` lehnt dann mit `closed` ab. `invitation.close()` und `reply.close()` sind für Texte, deren `open` nie übergeben wurde.

Für beide Verbindungen:

- `suggestAlias()` liefert den Vorschlag für das Pseudonym. `readTabCode(eingabe)` ergibt den bereinigten Code oder `undefined`, `tabLink` wirft bei einem ungültigen Code einen `RangeError`. Kann der Kanal nicht geöffnet werden, reichen `host` und `join` den Fehler weiter und der Status ist `off`.
- `subscribe` und `getState` passen zu `useSyncExternalStore`. Der Zustand ändert sich bei Status, Person, Phase und Strecke, nie durch die Position.
- `motion()` im vorhandenen Bildtakt der Live-Ansicht lesen und als `Motion.companion` übergeben. Räder nach der Änderung von `distanceM` drehen, denn Korrekturen stecken nicht in `speedMps`.
- `marker()` ist für die Karte. `gapM` ist positiv, wenn die andere Person vorn liegt. `stale` kennzeichnet den letzten bekannten Ort.
- Beide liefern `null`, wenn es nichts zu zeigen gibt, auch auf verschiedenen Strecken. `companion.course` nennt dann den Grund. Kennt nur die App der anderen Person deren Strecke, ist `course` ebenfalls `other-route` und `companion.route` fehlt.

| Status                  | Bedeutung                                                                                                                                 |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `off`                   | keine Ausfahrt                                                                                                                            |
| `opening`               | Verbindung noch nicht offen                                                                                                               |
| `waiting`, `unanswered` | niemand da. Als Gast nach fünf Sekunden `unanswered`, die Suche läuft weiter                                                              |
| `together`              | verbunden                                                                                                                                 |
| `interrupted`           | fünf Sekunden Stille oder Verbindung gestört, erholt sich von selbst                                                                      |
| `full`                  | abgewiesen, Verbindung ist zu                                                                                                             |
| `ended`                 | die andere Person hat sich verabschiedet, Verbindung ist zu. Bei `tabLink` nur für den Gast, die eröffnende Person wartet dort auf andere |
| `disconnected`          | Verbindung endgültig verloren oder nie zustande gekommen, Verbindung ist zu                                                               |

Bei `full`, `ended` und `disconnected` gibt es weder Begleitung noch Timer. `role` bleibt bis zu `leave()` stehen.

## Weitere Verbindungen

Ein `OpenLink` öffnet erst beim Aufruf, überträgt Text zuverlässig und in Reihenfolge und meldet `open`, `message` und `lost`. Nach `lost()` darf er selbst wieder `open` melden, `lost(true)` ist endgültig und beendet die Ausfahrt. `close()` soll vorher Gesendetes noch zustellen. `pair: true` am `Link` heißt, dass nach einem Abschied niemand anderes mehr kommen kann. Wer `open` umhüllt, muss `final` und `pair` weiterreichen.

## Regeln

- Übertragen werden Pseudonym, Aussehen ohne Aufdruck, Strecke und Bewegung, also Ort, Tempo und Fahrtphase. Auf die Trainingsrolle der anderen Person gibt es keinen Zugriff. Einladung und Antwort enthalten lokale Netzadressen und sind nur für die andere Person bestimmt.
- `encode` in [protocol.ts](protocol.ts) ist der einzige Weg nach außen und nennt jedes Feld einzeln. Puls, Leistung, Kadenz, Geräte, Kürzel und Startnummer gehören nicht dazu. Aus Tempo und Strecke lässt sich die Leistung pro Kilogramm trotzdem grob schätzen. Die Einzelheiten stehen im aufklappbaren Hinweis beim Beitritt.
- [follow.ts](follow.ts) rechnet nur aus der übergebenen lokalen Zeit. Es gibt keine Animationsschleife. Während einer Ausfahrt läuft ein Timer mit 250 ms zum Senden.
- `parse` verwirft Nachrichten einer anderen Protokollversion, sie zählen auch nicht als Lebenszeichen. Eine sonst gültige Position auf einer unbekannten Strecke zählt als Lebenszeichen, ihr Streckenname wird nicht weitergegeben.
- Der Platz des Gastes wird bei `tabLink` nach `bye` oder fünf Sekunden Stille frei. Wer ohne Abschied neu lädt, wird vorher mit `full` abgewiesen.

## Grenzen

- Der Code von `tabLink` ordnet Fenster zu und ist kein Passwort. Jedes Fenster dieser Adresse mit dem Code kann mithören. Denselben Code nicht in zwei Fenstern gleichzeitig eröffnen.
- Verdeckte Fenster bremst Chrome auf einen Timer pro Sekunde und später pro Minute. Dann wechselt der Status zu `interrupted`. Beide Fenster sichtbar lassen.
- Ältere Stände der App halten eine Position auf einer ihnen unbekannten Strecke für Stille und geben den Platz nach fünf Sekunden frei.
- Bleibt es trotz offener Verbindung bei `waiting` und `unanswered`, können die Protokollversionen verschieden sein. Einen eigenen Status dafür gibt es nicht.
- Zwei Geräte brauchen jeweils einen sicheren Kontext, also `localhost` oder HTTPS. Netze, die Geräte voneinander trennen, verhindern die Verbindung. Einen Umweg über einen Server gibt es nicht.
- [Zwei Geräte](../../tests/ausfahrt.e2e.ts) prüft den vollständigen Austausch in getrennten Chrome-Profilen. Zwischen Mac und Linux wurde die Direktverbindung zusätzlich mit beiden Einladungsrichtungen in Düsseldorf und Berlin gefahren. Die Eingaben waren simuliert. Ein anderes Netz mit gesperrtem Direktverkehr kann die Verbindung verhindern.
- [Zwei Fenster](../../tests/openWindows.e2e.ts) prüft getrennte Aufnahmen, Doppelklick beim Wiedereinstieg, veraltete Übersichten, den Wechsel des Treffpunkts und überlappende Kartenfahnen. Die Fenster teilen Einstellungen und Fahrtenbuch. Die Web Locks API schützt jede aktive Aufzeichnung einschließlich Pausen. Alte Clients ohne Web Locks stützen sich weiter auf die Versionsprüfung des Fahrtenbuchs.
- Jede bestätigte Startwahl enthält pro Strecke eine Kennung. Eine beendete Probefahrt darf nur ihren eigenen Vorschlag aufbrauchen. Auch die erneute Wahl desselben Punkts im anderen Fenster bleibt damit erhalten. Vorhandene Startpunkte ohne Kennung bleiben lesbar.
- Auf der [großen Karte](../ui/mapPennants.ts) bleiben die Ortskoordinaten fest. Die Fahnen suchen einen freien Platz oberhalb oder unterhalb des Rings. Am Rundenanfang kann die Restdistanz zusammen mit „Du“ erscheinen. Eine kurze Linie führt vom blauen Punkt zum exakten Standort, wenn er sonst unter einem Ring läge. Beim Drehen weicht die Karte der Kopfzeile und dem Profil aus.
