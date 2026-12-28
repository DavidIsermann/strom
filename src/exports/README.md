# Lokale Fahrtexporte

[`toCsv(activity: Activity)` und `toTcx(activity: Activity)`](./index.ts) liefern jeweils einen
String zum Speichern als UTF-8. Eingabe ist eine vollständige [Activity](../storage/journal.ts)
aus `Journal.load`, `Workout.finish` oder `Workout.currentActivity`. Beide Funktionen arbeiten
ohne Netzwerk, Speicherzugriff und Systemuhr. Sie geben weder GPS-Daten noch Profil oder Fahrt-ID aus.

## Zeit und Messwerte

Jede volle aktive Sekunde und gegebenenfalls die letzte Teilsekunde ergeben je einen Messpunkt.
Leistung, Kadenz und Puls sind die zeitgewichteten Mittel des jeweiligen Intervalls. Für die
Teilsekunde gilt `partial.mean`. Fehlende Kanäle bleiben leer. 0 W und 0 U/min sind gültig.
Die UTC-Zeit entsteht aus Start, aktiver Zeit und den bis dahin abgeschlossenen Pausen.
Eine Pause innerhalb einer Sekunde teilt deren Messwert nicht auf. Zeitmarken lösen höchstens
Mikrosekunden auf. Ein kürzerer Rest aus der Rundung der Uhr nach einer vollen Sekunde ergibt
keinen eigenen Messpunkt. Weicht der Pausenbeginn so wenig von einer vollen Sekunde ab, liegt
diese Sekunde vor der Pause.

## CSV

[Kommagetrennt mit Kopfzeile und CRLF](https://www.rfc-editor.org/rfc/rfc4180.html), Dezimalpunkt,
kein BOM. `source` ist `trainer` oder `demo`. `active_s` zählt aktive Sekunden, `elapsed_s` schließt
Pausen ein. Bei `event=sample` gilt der Zeitstempel am Intervallende und `duration_s` enthält die
aktive Intervalllänge. Bei `event=pause` gilt der Pausenbeginn und `duration_s` enthält die Pausenlänge.
Die Spalten `virtual_*` beschreiben die Simulation. `virtual_ascent_m` summiert den Anstieg,
`work_kj` die mechanische Arbeit. Sendet die Rolle während mindestens eines ganzen
Messintervalls ein Tempo, folgt ganz rechts `trainer_speed_kmh`. Die Einheit ist
km/h, in den virtuellen Geschwindigkeitsfeldern bleibt sie m/s. Während Pausen und
Signalverlust bleibt die Zelle leer. Die geschätzte Kurbelbewegung wird nie als Kadenz
exportiert. Eine leere Fahrt liefert nur die Kopfzeile.

## TCX

Eine `Biking`-Aktivität enthält eine Runde mit aktiver Dauer und virtueller Gesamtdistanz.
Jede Pause mit positiver Dauer trennt zwei Tracks. Start und Pausengrenzen erhalten Zeitmarken
ohne zusätzliche Sensorwerte. Zwischen zwei Messpunkten bleibt die Distanz der Zeitmarke offen.
Eine leere Fahrt enthält keinen Track. `Notes` kennzeichnet Demo oder Trainer, virtuelle Größen
und den Pflichtwert `Calories=0` für unbekannten Verbrauch. Höhenangaben entfallen.

Puls (1–255 bpm), Kadenz (0–254 U/min) und Leistung (0–65535 W) werden auf ganze Zahlen
gerundet. Werte außerhalb des Zielformats entfallen. `TPX` enthält das virtuelle Tempo und Watt,
`LX` die mittlere und maximale Leistung der Fahrt. Manche Importer runden Zeiten oder fassen
Punkte derselben Sekunde zusammen. CSV erhält die ungerundeten Messwerte.

## Prüfung

`npm test -- src/exports` prüft die Exporte ohne Netz, darunter eine synthetische Fahrt über 2,5 h
mit Sensorausfällen, Pausen und Neustart. Für die zusätzliche lokale Prüfung mit
`xmllint` die Garmin-Schemata [TrainingCenterDatabase v2](https://www8.garmin.com/xmlschemas/TrainingCenterDatabasev2.xsd)
und [ActivityExtension v2](https://www8.garmin.com/xmlschemas/ActivityExtensionv2.xsd) gemeinsam
in einem temporären Verzeichnis ablegen. Dort eine Datei `tcx.xsd` mit beiden Importen anlegen.

```xml
<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema">
  <xs:import namespace="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2" schemaLocation="TrainingCenterDatabasev2.xsd"/>
  <xs:import namespace="http://www.garmin.com/xmlschemas/ActivityExtension/v2" schemaLocation="ActivityExtensionv2.xsd"/>
</xs:schema>
```

`STROM_TCX_SCHEMA=/pfad/zu/tcx.xsd npm test -- src/exports` prüft auch, dass ein ungültiger
Wattwert in der Erweiterung vom Validator abgelehnt wird.
