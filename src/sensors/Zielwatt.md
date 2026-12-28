# Zielwatt über FTMS

[power.ts](./power.ts) stellt den Widerstand einer Rolle über den Fitness Machine Control Point auf eine Zielleistung. **Die Steuerung wurde bisher nur mit simuliertem GATT geprüft.** [PowerPanel](../ui/PowerPanel.tsx) gibt einen Startwert und die gewählte Obergrenze beim Klick an [TrainerDrive](../training/trainerDrive.ts) weiter. Ohne `activate` bleibt es beim Lesen.

## Ablauf

```tsx
const control = connection.powerControl // fehlt bei CPS, Puls, Kadenz und Mac-Suche
const support = await control?.inspect() // liest nur, vor dem Klick aufrufen

// Nur im Klick-Handler des Einschalters, ohne await davor:
async function turnOn(event: React.MouseEvent) {
  const abort = (abortRef.current = new AbortController()) // „Aus“ ruft abort() auf, auch vor dem Ende von activate()
  try {
    const session = await control.activate({
      event: event.nativeEvent,
      signal: abort.signal,
      targetW: 150,
      onChange,
    })
    const outcome = await session.setTargetPower(180)
    const handback = await session.release()
  } catch (error) {
    // PowerControlError: code, message, handback, uncertainW
  }
}
```

- **`inspect()`** liest Merkmale (`2ACC`, Bit 3), Leistungsbereich (`2AD8`) sowie Control Point (`2AD9`) und Status (`2ADA`). Es schreibt und abonniert nichts. Fehlt ein Teil, lautet das Ergebnis `{ supported: false, reason }` und die Rolle bleibt im Lesebetrieb. Bei `no-answer` ist die Eignung unbekannt. Die Merkmalsabfrage läuft nur einmal je Verbindung, nach einem Fehler dort hilft nur neu verbinden.
- **`activate()`** verlangt das native `click`-Ereignis des Einschalters. Es muss vom Browser stammen (`isTrusted`), neuer sein als die Verbindung und das letzte Sitzungsende und gilt nur einmal. Zusätzlich muss `navigator.userActivation.isActive` wahr sein. Sonst folgt `needs-gesture`. Tastendruck auf einen Button erzeugt ebenfalls ein solches `click`. Danach abonniert es Status und Indications, hebt [alte Ziele](#alte-ziele) auf und sendet `Start or Resume` und das erste Ziel. Scheitert ein Schritt, räumt es auf und lehnt mit einem `PowerControlError` ab.
- **Frist beim Einschalten:** 8 s ab dem Klick, geprüft unmittelbar vor jedem Befehl. Danach folgt `expired`. Ein noch offener Kopplungsdialog darf in Ruhe bestätigt werden, die Messung läuft weiter. Eingeschaltet wird erst mit dem nächsten Klick. Hält der Dialog den ersten Schreibzugriff auf, lautet die Antwort bis dahin `busy`, nach 30 s `needs-reconnect`.
- **`signal`** ist Pflicht und wirkt jederzeit. Vor dem ersten Befehl lehnt `activate()` sofort ab und es wird nichts geschrieben. Danach folgt zuerst die Rückgabe, höchstens 3 s.
- **Erstes Ziel:** höchstens `FIRST_TARGET_LIMIT_W` (400 W) und höchstens das Maximum der Rolle, sonst `invalid-target`.
- **`setTargetPower()`** passt den Wert an Bereich und Schrittweite an und liefert den tatsächlich gesendeten `targetW`. Werte unter dem Minimum der Rolle werden **angehoben**, Werte über dem Maximum mit `invalid-target` abgelehnt. `fitTargetPower(range, watts)` zeigt das vorab. Immer nur ein Befehl ist unterwegs, von wartenden Zielen zählt das neueste. Das Promise wird nie abgelehnt.
- **`release()`** sendet `Reset`. Das setzt Vorgaben auf die Standardwerte und gibt die Steuererlaubnis zurück. Lehnt die Rolle ab, folgt `Stop`. Bestätigt sie eines von beiden, laufen die Messwerte auf derselben Verbindung weiter. Nach insgesamt 3 s ohne Ergebnis **trennt das Modul die Verbindung selbst**.
- **`onChange`** meldet jede Änderung, zuletzt genau einmal `phase: 'ended'` mit `reason` und `handback`. Endet auch die Verbindung, kommt es immer vor `onDisconnect`.

- **`onReset`** meldet jedes von der Rolle bestätigte `Reset` dieses Versuchs. Frühere Ziele gelten dann nicht mehr, auch wenn das Einschalten danach scheitert. Bei verspäteter Antwort kommt es erst nach dem Fehler.
- **`trainer`** am `powerControl` unterscheidet Rollen: ein Symbol, gleich über alle Verbindungen zu derselben Rolle bis zum Neuladen. Es trägt keine Berechtigung und wird nicht gespeichert.

Der Status unterscheidet vier Werte, keiner davon ist eine Messung:

- `confirmedW`: von der Rolle angenommen. Nach dem Ende leer.
- `requestedW`: gewünscht, wartet noch auf Versand oder Antwort.
- `uncertainW`: das **höchste** Ziel, das möglicherweise wirkt. Bleibt nach 350 W die Antwort auf 80 W aus, steht hier 350. Während der Steuerung nur gesetzt, solange eine Antwort fehlt. Nach dem Ende gesetzt, wenn ein Ziel nicht nachweislich aufgehoben ist, auch eines aus einer früheren Verbindung derselben Seite oder ein höheres, das die Rolle selbst meldet. Leer nach `reset`. Bleibt im letzten Status und im `PowerControlError` stehen.
- `deviceW`: letzte Zielmeldung der Rolle.

## Ende der Steuerung

| Anlass                                                                                                                                       | `reason`                               | Danach                               |
| -------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- | ------------------------------------ |
| `release()`, Abbruch über `signal`, Frist beim Einschalten                                                                                   | `released`, `aborted`, `expired`       | `Reset`, bei Ablehnung `Stop`        |
| Pause, Stopp, Sicherheitsschlüssel oder Reset an der Rolle                                                                                   | `stopped-on-device`, `reset-on-device` | wie oben                             |
| Rolle meldet Tempo, Steigung, Widerstandsstufe, Puls, Trittfrequenz oder Simulation als Ziel oder einen Spin-down                            | `overridden`                           | wie oben                             |
| Rolle meldet 3 s lang ein um mehr als 5 W (oder die Schrittweite) abweichendes Zielwatt. Eigene neue Ziele verlängern das auf höchstens 10 s | `overridden`                           | wie oben                             |
| Schreibfehler, unbekannter Fehlercode                                                                                                        | `failed`                               | wie oben                             |
| `Control Permission Lost` oder Fehlercode `05`                                                                                               | `permission-lost`                      | kein Befehl                          |
| Keine Bestätigung nach 10 s, Schreibzugriff über 30 s                                                                                        | `timeout`                              | kein Befehl, trennen                 |
| `connection.disconnect()`                                                                                                                    | `disconnected`                         | `Reset`, höchstens 3 s, dann trennen |
| Funkabbruch                                                                                                                                  | `disconnected`                         | kein Befehl                          |

Die 3 s umfassen auch einen noch unbeantworteten Befehl. Nur `0xFF` und Fehlercode `05` belegen, dass die Erlaubnis weg ist. Alles andere führt zur Rückgabe.

Das gilt, sobald `Start or Resume` geschrieben wurde. **Scheitert das Einschalten vorher, bleibt die Verbindung bestehen und die Messung läuft weiter:**

- Lehnt die Rolle `Request Control` ab oder scheitert dieser Schreibzugriff, folgt kein weiterer Befehl. `Reset` oder `Stop` könnten sonst die Sitzung einer anderen App treffen.
- Wurde die Erlaubnis erteilt, sendet das Modul nur `Reset`, nie `Stop`.
- Bleibt eine Antwort aus, folgt `not-needed`. Weitere Versuche brauchen dann eine neue Verbindung.

| `handback`    | Bedeutung                                                                              | Verbindung   | Neues `activate()`                                                                                            |
| ------------- | -------------------------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------- |
| `reset`       | Vorgabe aufgehoben, Erlaubnis zurückgegeben                                            | bleibt       | nach neuem Klick                                                                                              |
| `not-held`    | Rolle hat die Erlaubnis verweigert oder entzogen, ein früheres Ziel kann weiter wirken | bleibt       | nach neuem Klick. Fehlt noch die Antwort auf den letzten Befehl, bis zu 10 s `busy`, danach `needs-reconnect` |
| `stopped`     | nur angehalten, **Ziel kann wieder wirken**                                            | bleibt       | erst nach Trennen und Wiederverbinden (`needs-reconnect`)                                                     |
| `unconfirmed` | unbekannt, **Ziel kann weiter wirken**                                                 | ist getrennt | erst nach Wiederverbinden                                                                                     |
| `not-needed`  | weder Start noch Ziel gesendet                                                         | bleibt       | nach neuem Klick, nach fehlender Antwort `busy` oder `needs-reconnect`                                        |

Verbinden, Wiederverbinden und „gestartet“-Meldungen der Rolle lösen nie einen Befehl aus. Nach einem Timeout verlangt [FTMP §4.4.14.3][ftmp] eine neue Verbindung. Das verhindert auch, dass eine verspätete Antwort ein neueres Ziel bestätigt. Die Norm lässt 30 s Zeit, Strom gibt nach 10 s auf. Das Trennen beendet laut FTMS die Steuererlaubnis. Einen neutralen Widerstand verspricht die Norm dabei nicht.

## Alte Ziele

Eine Rolle kann ein Ziel über das Trennen hinaus behalten, `Start or Resume` würde es wieder wirksam machen. Das kann auch von einem neu geladenen Tab oder einer anderen App stammen. Deshalb beginnt **jedes** Einschalten so, immer erst nach dem Klick:

1. `Request Control`, denn `Reset` verlangt die Erlaubnis.
2. `Reset`. Setzt die Vorgaben auf Standardwerte und beendet die Erlaubnis (§4.16.2.1, §4.16.2.2).
3. Erneut `Request Control`, dann `Start or Resume` und das neue Ziel.

Ohne bestätigtes `Reset` endet das Einschalten vor `Start or Resume` mit `failed`. Eine Rolle, die `Reset` nicht unterstützt, lässt sich mit Strom also nicht steuern. Sie ließe sich auch nicht verlässlich ausschalten. Bei einer solchen Ablehnung bleibt die erteilte Erlaubnis bis zum Trennen bestehen und kann andere Apps blockieren.

Bis zum ersten eigenen Ziel gelten Statusmeldungen über Reset oder andere Zielarten als Folge dieses `Reset` und beenden nichts.

## Andere Bluetooth-Zugriffe

Während der Steuerung ruht die ergänzende CPS-Suche und wird danach nachgeholt. Fehlt der Rolle die Trittfrequenz über FTMS, kommt sie in dieser Zeit also nicht über CPS. Eine schon hängende Suche verzögert das Einschalten um höchstens 5 s und kann später nicht zwischen zwei Befehle geraten.

## Pflichten der App

- **Doppelklick und gehaltene Taste abfangen.** Ein zweiter echter Klick auf einen Umschalter schaltet nach „Aus“ sofort wieder ein. Das Modul kann ihn nicht von einer Absicht unterscheiden.

- Bei Pause, Fahrtende, Rückblick, Trainerwechsel und veralteten Leistungswerten `release()` aufrufen. Dieses Modul kennt weder Workout noch Messwertalter.
- `uncertainW` nach dem Ende als möglichen Restwiderstand anzeigen, auch bei `stopped`.
- [TrainerDrive](../training/trainerDrive.ts) merkt sich Restziele **pro Rolle**. Nur ein bestätigtes Ziel oder `Reset` derselben Rolle löscht ihren Eintrag. `uncertainW` bleibt dort eine einzelne Zahl, das höchste mögliche Restziel aller Rollen. Bei `uncertainTargets` kennzeichnet `connected` die aktuell verbundene Rolle. `latest` bleibt auch bei einem Funkabbruch für die zuletzt verwendete Rolle gesetzt. Erst nach dem Wechsel auf eine andere steuerbare Rolle ordnet die Anzeige alte Restziele einem anderen Gerät zu.
- **Bewusstes Koppeln** über `TrainerDrive.pair()` melden, Funkabbruch und Demo über `connect(undefined)`. Eine gekoppelte Nur-Lese-Verbindung (CPS, Mac-Suche) trägt kein `trainer`, kann also dieselbe oder eine andere Rolle sein. `latest` ist danach `undefined` und die Anzeige spricht neutral von einer „zuvor gesteuerten Rolle“. Restziele und `handback` bleiben erhalten, nur der Rat zum Neuverbinden entfällt. Eine unbestätigte Rückgabe ohne bekannten Wattwert bleibt als neutrale Warnung stehen.
- Das Modul kann die Verbindung selbst beenden. `onDisconnect` deshalb nicht als reinen Funkabbruch melden, wenn `onChange` zuvor `unconfirmed` nannte.
- Das Ereignis des Einschalters übergeben, nicht das eines beliebigen anderen Klicks. Die Absicht hinter einem Klick kann das Modul nicht prüfen.
- Die Fristen laufen über Browser-Timer. In einem Hintergrundtab können sie sich verzögern.
- Beim Schließen des Tabs endet nur die Verbindung. Ein `Reset` ist dann nicht garantiert.
- **Ohne Kadenzsensor** funktioniert die Übertragung unverändert. Fällt die Trittfrequenz, erhöht eine Rolle im ERG-Betrieb jedoch den Widerstand, bis Weitertreten kaum möglich ist. Dieses Modul erkennt das nicht. Die Oberfläche braucht einen jederzeit erreichbaren Ausschalter.
- Der Control Point verlangt eine verschlüsselte Verbindung (FTMS §4). Der erste Zugriff kann deshalb einen Kopplungsdialog des Betriebssystems öffnen.

## Mac-Suche: nur Lesen

Der [lokale Helfer](../../native/mac-ble/README.md) abonniert ausschließlich Messwerte und hat bewusst keinen Schreibweg. Verbindungen darüber tragen kein `powerControl`. Zum Steuern die Rolle in Chrome verbinden.

## Abnahme an der Rolle

Erst nach ausdrücklicher Freigabe, zuerst im Stand, andere Trainings-Apps getrennt:

1. `inspect()` ausführen, Leistungsbereich und Modell notieren. Bei `supported: false` endet die Abnahme.
2. Mit niedrigem Ziel (etwa 80 W) einschalten. Kopplungsdialog, Antwort auf `Start or Resume` und Antwortzeiten festhalten. Nimmt die Rolle `Reset` und danach ein zweites `Request Control` an? Meldet sie danach verspätet `0x01` oder `0xFF`, endet das Einschalten fälschlich. Dauert das Einschalten nahe 8 s oder eine Antwort nahe 3 s, die Fristen anpassen.
3. Bei ruhigem Tritt 80, 120, 100 W setzen. Die gemessene Leistung muss folgen, `confirmedW` allein genügt nicht. Eigene Statusmeldungen der Rolle notieren: Meldet sie zu Zielwatt auch Widerstandsstufen, beendet das die Steuerung fälschlich mit `overridden`.
4. `release()` im Tritt: Fällt der Widerstand ab und kommen weiter Messwerte? Dasselbe beim Trennen, beim Schließen des Tabs, bei ausgeschaltetem Bluetooth und bei gezogenem Netzstecker.
5. Aufhören zu treten, dann langsam wieder antreten. Meldet die Rolle dabei „angehalten“, endet die Steuerung und braucht einen neuen Klick.
6. Mit sinkender Trittfrequenz prüfen, wie stark die Rolle zuzieht und ob der Ausschalter rechtzeitig hilft.
7. Eine zweite App verbinden und die Steuerung übernehmen lassen. Strom muss das Ende melden und darf nicht zurückgreifen.
8. Bei laufendem Ziel die Verbindung kappen, neu verbinden und noch nicht einschalten: Behält die Rolle das alte Ziel? Danach mit niedrigem Ziel einschalten, der Widerstand darf dabei nicht kurz ansteigen.

**Offene Grenze:** Hält ein anderer Tab oder eine andere App die Funkverbindung offen, beendet das Trennen hier sie womöglich nicht. Eine verspätete Antwort auf ein altes Ziel ließe sich dann nicht von der auf ein neues unterscheiden, da FTMS-Antworten den Wert nicht nennen.

## Quellen

Am 27.12.2026 in der offiziellen HTML-Fassung gelesen: [FTMS 1.0.1][ftms] §4.3, §4.14, §4.16, §4.17 und [FTMP 1.0.1][ftmp] §4.4.14, §4.7, §6. Feldformat von `2AD8` laut [GATT Specification Supplement][gss].

`npx vitest run src/sensors/power.test.ts` prüft gegen eine simulierte Rolle, die Indications, Erlaubnis und einen einzelnen offenen Befehl erzwingt.

[ftms]: https://www.bluetooth.com/specifications/specs/html/?src=ftms-v1-0-1_1756429637/FTMS_v1.0.1/out/en/index-en.html
[ftmp]: https://www.bluetooth.com/specifications/specs/html/?src=FTMP_v1.0.1/out/en/index-en.html
[gss]: https://bitbucket.org/bluetooth-SIG/public/src/main/gss/org.bluetooth.characteristic.supported_power_range.yaml
