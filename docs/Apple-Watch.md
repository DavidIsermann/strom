# Live-Puls von der Apple Watch

Entscheidungsvorlage, Stand 27. Dezember 2026. Grundlage sind öffentliche Quellen und der Code dieses Repositorys. Es wurde kein Gerät gekoppelt, keine App gebaut und kein Gesundheitswert gelesen. Aussagen ohne Link sind Schlussfolgerungen oder Vorschläge.

## Empfehlung

**Machbar ist der Live-Puls voraussichtlich nur mit einer eigenen kleinen App auf Watch und iPhone.** Die Watch misst, das iPhone gibt den Wert als normaler Bluetooth-Pulssensor an den Mac weiter. Strom kann solche Sensoren bereits lesen und bräuchte dafür zunächst keine Änderung.

1. **Zuerst das vorhandene WHOOP-Band testen** ([Test 1](#nächster-kleiner-test)). Es kann den Puls laut Hersteller selbst per Bluetooth senden. Strom liest Sensoren mit Bluetooth Heart Rate Service (HRS) bereits, bisher aber [nur mit simulierten Sensoren geprüft](../src/sensors/README.md#referenzen-und-tests). Ein Brustgurt mit HRS wäre der gleiche Weg.
2. Nur wenn das nicht zuverlässig läuft oder die Watch ausdrücklich gewünscht ist, folgt Test 2 mit erfundenen Pulswerten vom iPhone. Er braucht weder Watch noch Gesundheitsdaten.
3. Die Watch-App erst beginnen, wenn Test 2 besteht.

## Die Wege im Vergleich

| Weg | Live beim Treten? | Befund |
| --- | --- | --- |
| Watch direkt per Bluetooth an den Mac | Nein | Laut Apple können Apps unter watchOS [keine Bluetooth-Dienste anbieten](https://developer.apple.com/documentation/corebluetooth/cbperipheralmanager). |
| HealthKit direkt auf dem Mac | Nein | Das Framework ist vorhanden, Apps können dort aber [keine Health-Daten lesen oder schreiben](https://developer.apple.com/documentation/healthkit/hkhealthstore/ishealthdataavailable()). |
| Export aus der Health-App | Nein, nur nachträglich | Der [XML-Export](https://support.apple.com/de-de/guide/iphone/iph5ede58c3d/ios) umfasst alle Gesundheits- und Fitnessdaten, also viel mehr als den Puls einer Fahrt. Strom hat dafür keinen Import. |
| GymKit | Nicht für Strom | Die Watch koppelt sich über das [Kontaktlos-Lesegerät kompatibler Fitnessgeräte](https://support.apple.com/guide/watch/use-gym-equipment-apd15b0268fd/watchos). Ein öffentlicher Weg zu einer Mac-Web-App ist nicht belegt. |
| Bluetooth-Pulssensor (HRS) | Ja | Strom liest `180D / 2A37` über [Chrome](../src/sensors/index.ts) oder den [Mac-Helfer](../native/mac-ble/README.md). Ein Praxistest fehlt. |
| WHOOP mit „HR Broadcast“ | Voraussichtlich ja | Sendet laut [WHOOP](https://support.whoop.com/s/article/Heart-Rate-Broadcast) per Bluetooth Low Energy an Trainings-Apps. Der Artikel war nur in Suchauszügen lesbar. Unterstützte Modelle, Verzögerung und das Zusammenspiel mit Strom sind offen. |
| Eigene App auf Watch und iPhone | Voraussichtlich ja | Alle Bausteine sind dokumentiert. Die gesamte Kette ist ungetestet. |

**Offener Widerspruch.** Die App [HeartBLE](https://apps.apple.com/us/app/heartble-heart-rate-bluetooth/id6758879454) wirbt mit einer direkten Bluetooth-Verbindung von der Watch zum Mac ab watchOS 26. Das ist eine ungeprüfte Herstellerangabe. Sie widerspricht der Apple-Dokumentation und dem lokal installierten watchOS-26.5-SDK, das die üblichen Initialisierer als nicht verfügbar kennzeichnet. Darauf sollten wir keine eigene App aufbauen.

## So würde die Begleit-App arbeiten

```text
Watch: Trainingssitzung → iPhone: App im Vordergrund → Bluetooth HRS → Chrome oder Mac-Helfer → Strom
```

- **Messen.** Eine Trainingssitzung liefert [häufige Pulswerte](https://developer.apple.com/documentation/healthkit/hkworkoutsession) und läuft [bei gesenktem Handgelenk weiter](https://developer.apple.com/documentation/healthkit/running-workout-sessions).
- **Zum iPhone.** Die Sitzung lässt sich [auf das iPhone spiegeln](https://developer.apple.com/documentation/healthkit/hkworkoutsession/startmirroringtocompaniondevice(completion:)) und kann [eigene Daten senden](https://developer.apple.com/documentation/healthkit/hkworkoutsession/sendtoremoteworkoutsession(data:completion:)). Apple bietet dazu ein [Beispielprojekt](https://developer.apple.com/documentation/healthkit/building-a-multidevice-workout-app).
- **iPhone entsperrt und App sichtbar lassen.** Bei angehaltener iPhone-App können zwischen zwei Datenlieferungen [mehrere Minuten](https://developer.apple.com/documentation/healthkit/hkworkoutsessiondelegate/workoutsession(_:didreceivedatafromremoteworkoutsession:)) liegen. Im Hintergrund sendet das iPhone zudem die Dienstkennung nur noch in einem Bereich, den [ausschließlich iOS-Geräte gezielt finden](https://developer.apple.com/documentation/corebluetooth/cbperipheralmanager/startadvertising(_:)). Die Pulssuche in Strom filtert nach dieser Kennung oder bekannten Sensornamen.
- **Kein WLAN-Umweg.** Direkte Socket-Verbindungen sind normalen Apps [unter watchOS gesperrt](https://developer.apple.com/documentation/technotes/tn3135-low-level-networking-on-watchos). Der [lokale Server](../scripts/start.mjs) nimmt nur Verbindungen vom Mac selbst an. Das sollte so bleiben.

## Voraussetzungen

| Thema | Stand |
| --- | --- |
| Entwicklerkonto | Apple führt HealthKit für [iOS](https://developer.apple.com/help/account/reference/supported-capabilities-ios) und [watchOS](https://developer.apple.com/help/account/reference/supported-capabilities-watchos) auch in der Spalte ohne bezahlte Mitgliedschaft. Mit einem kostenlosen „Personal Team“ läuft die Installation [nach 7 Tagen ab](https://developer.apple.com/help/account/basics/about-your-developer-account). Ob die Signierung hier klappt, zeigt erst der Versuch. |
| Geräte | Das Beispielprojekt [braucht echte Geräte](https://developer.apple.com/documentation/healthkit/building-a-multidevice-workout-app) sowie mindestens iOS 17 und watchOS 10. Auf iPhone und Watch muss der [Entwicklermodus](https://developer.apple.com/documentation/xcode/enabling-developer-mode-on-a-device) an sein. Er senkt laut Apple die Gerätesicherheit. |
| Xcode | Auf diesem Mac liegen macOS 26.5 und Xcode 26.6. Diese Xcode-Version unterstützt Geräte [bis iOS und watchOS 26.5](https://developer.apple.com/xcode/system-requirements). Geräte mit Version 27 brauchen Xcode 27 und damit mindestens macOS 26.6. |
| Freigaben | Health-Zugriff [je Datentyp](https://developer.apple.com/documentation/healthkit/authorizing-access-to-health-data), hier Puls lesen und Training schreiben. Dazu [Bluetooth auf dem iPhone](https://developer.apple.com/documentation/bundleresources/information-property-list/nsbluetoothalwaysusagedescription) sowie auf dem Mac für Chrome oder den Helfer. Eine abgelehnte Leseerlaubnis kann die App [nicht erkennen](https://developer.apple.com/documentation/healthkit/protecting-user-privacy). Sie sieht dann nur keine Werte. |

## Verhalten während der Fahrt

- **Verzögerung.** Eine Gesamtzeit von Watch bis Mac nennt Apple in den geprüften Quellen nicht. Für die Herzfrequenz-App beschreibt Apple beim optischen Sensor [eine Messung alle 5 Sekunden](https://support.apple.com/de-de/120277). Strom blendet den Puls [nach 7 Sekunden ohne neue Meldung](../src/training/telemetry.ts) aus. Fällt ein Wert aus, kann also eine Lücke entstehen. Das iPhone darf alte Werte nicht unbegrenzt wiederholen, denn Strom erkennt deren Alter nicht.
- **Pause.** Strom zählt den Puls in der Pause nicht mit, die Watch misst weiter. Über HRS erfährt sie nichts von der Pause. Im Prototyp ist das in Ordnung.
- **Ende.** Das Speichern in Strom beendet die Watch-Sitzung nicht. Im Prototyp beendet man sie auf der Watch. Die iPhone-App hört auf zu senden, sobald [der Mac sein Abo beendet](https://developer.apple.com/documentation/corebluetooth/cbperipheralmanagerdelegate/peripheralmanager(_:central:didunsubscribefrom:)) oder die Sitzung endet.
- **Keine doppelte Erfassung.** Strom hat genau einen Platz für einen Pulssensor. Er hat Vorrang vor einem Pulswert der Rolle, der bei einem Ausfall einspringen kann. Auf der Watch läuft [nur ein Training zugleich](https://developer.apple.com/documentation/healthkit/hkworkoutsession). Die eigene App ersetzt für diese Fahrt also die Trainings-App von Apple.
- **Keine zweite Fahrt in Health.** Die Test-App verwirft das Training am Ende mit [`discardWorkout()`](https://developer.apple.com/documentation/healthkit/hkworkoutbuilder/discardworkout()). Einzelne Messwerte legt die Watch während der Sitzung [selbst in Health ab](https://developer.apple.com/documentation/healthkit/running-workout-sessions). Ob sie danach bleiben, ist zu prüfen.

## Datenschutz

Die Begleit-App überträgt nur den aktuellen Puls. Sie braucht kein Konto, keine Cloud, keine Analyse und keine Protokolldatei mit Messwerten. Zwei Punkte bleiben:

- Solange das iPhone als Pulssensor sendet, könnten auch andere Geräte in der Nähe den Wert abonnieren. Die App sollte deshalb nur nach einem Tipp senden und nach der ersten Verbindung nicht weiter sichtbar sein.
- Strom speichert den Puls im Browserprofil. Exporte und die [unverschlüsselte Sicherung](Entwicklung.md) enthalten ihn ebenfalls.

Vor einer Weitergabe im App Store wären zusätzlich eine [Datenschutzerklärung](https://developer.apple.com/documentation/healthkit/protecting-user-privacy) und die [Regeln für Gesundheitsdaten](https://developer.apple.com/app-store/review/guidelines/#health-and-health-research) nötig.

## Nächster kleiner Test

**Test 1, WHOOP und Mac.** Der Nutzer führt ihn selbst durch, ohne eigene App und ohne Entwicklerkonto.

1. In den Geräteeinstellungen der WHOOP-App **HR Broadcast** einschalten, während das Band mit dem Handy verbunden ist. Die Einstellung kann nach einem Update wieder aus sein.
2. Andere Empfänger wie Trainings-Apps oder Radcomputer trennen.
3. In Strom unter **Sensoren → Pulssensor → Verbinden** das Band auswählen. Erscheint es nicht, die **Mac-Suche** probieren.
4. Mit verbundener Rolle 15 Minuten fahren, einmal pausieren und das Band einmal trennen und neu verbinden.

Bestanden, wenn der Puls ohne auffällige Lücken ankommt und nach dem Trennen verschwindet. Dann ist die Watch-App für den Live-Puls vorerst unnötig. Findet weder Chrome noch die Mac-Suche das Band, Modell und Firmware notieren. Strom erkennt es nur, wenn es die HRS-Kennung aussendet.

**Vor Test 2 klären:** Modell und Systemversion von iPhone und Watch, Zustimmung zum Entwicklermodus und zur Anmeldung in Xcode.

**Test 2, nur iPhone und Mac.** Eine Mini-App sendet im Vordergrund einmal pro Sekunde einen erfundenen Puls über HRS. In Strom eine Probefahrt starten und den Wert unter **Sensoren** ablesen. Probefahrten übernehmen ihn nicht in die Aufzeichnung. Kein echtes Training starten, sonst landet der erfundene Puls im Verlauf.

- Bestanden, wenn Chrome oder die Mac-Suche das iPhone findet und der Puls 15 Minuten ohne Lücke ankommt, während die Rolle verbunden ist.
- Außerdem prüfen: iPhone sperren, App wechseln, Verbindung trennen und neu verbinden. Nach dem Ende muss der Wert in Strom verschwinden.

**Test 3, erst danach und nur mit ausdrücklicher Zustimmung.** Die Watch-App ergänzen und 20 Minuten locker fahren, mit einer Pause. Gemessen werden nur Abstände und Alter der Meldungen, keine Pulswerte. Vorschlag für die Abnahme: 95 % der Werte sind bei Ankunft auf dem iPhone höchstens 5 Sekunden alt, in Strom bleibt höchstens 1 % der aktiven Zeit ohne Puls, und Health enthält kein zusätzliches Training.

**Die Watch-App abbrechen und bei WHOOP oder einem anderen HRS-Sensor bleiben,** wenn der Mac das iPhone nicht zuverlässig findet, die Lücken bleiben oder das wöchentliche Neuinstallieren zu lästig ist und eine bezahlte Mitgliedschaft nicht infrage kommt.
