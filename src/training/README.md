# Persönliche Pulszone 2

Die optionalen Grenzen in `Profile.pulseTarget` sind ganze bpm im Messbereich der
Telemetrie (1 bis 255). Beide Grenzen zählen mit. Ohne Eingabe bleibt das Feld leer.
Die Einstellung `zoneGuide` steuert nur die Live-Anzeige und ihre Meldungen.

`Workout.pulse` verwendet den aktuellen Pulssensor oder einen gültigen Pulswert der
Rolle. Die Telemetrie lässt den Wert nach sieben Sekunden ohne neues Pulssignal
verfallen. Beim Trennen entfällt die Quelle sofort. `Workout.pulseTarget` liefert
die Grenzen nur bei aktivierter Anzeige und aktuellem Puls. In der Probefahrt
bleiben beide Getter leer.

Beim Start mit der Rolle übernimmt die Fahrt die damaligen Grenzen. Für jedes
aktive Intervall mit Puls zählt `Telemetry.integrate` die Zeit bis zum nächsten
Messwert oder Signalablauf. Die Auswertung nutzt diese Intervalle, auch wenn
innerhalb einer Sekunde mehrere Werte die Grenze überschreiten.

Das Journal speichert `pulseZone` als optionale Metadaten zusammen mit jedem
Zwischenstand. Darin stehen `target`, die Messdauer `measuredSeconds` und die
Zeit im Bereich `inZoneSeconds`. Eine Fortsetzung verwendet genau diesen Stand.
`recordedPulseZone(entry)` liefert erst ab positiver Messdauer ein Ergebnis.
Lag der Puls durchgehend außerhalb des Bereichs, beträgt die Zeit darin null
Sekunden. Für ältere Fahrten ohne diese Daten entfällt die Auswertung auch
nach einer Profiländerung.

`RideFrame.zoneSeconds` bleibt für bestehende Aufzeichnungen unverändert.
Dieser leistungsbasierte Wert fließt in keine Pulsanzeige ein. Die bisherigen
Formate für Journal, CSV und TCX bleiben lesbar.

## Rückblick aus dem lokalen Journal

`Playback` in [replay.ts](replay.ts) verwendet die vollständigen Sekunden aus
`activitySeries` einschließlich des letzten angebrochenen Intervalls. Leistung
und Puls beziehen sich jeweils auf dieses Intervall. Bei fehlendem Puls bleibt
der Wert leer. Die Distanz folgt einer monotonen kubischen Interpolation zwischen
den Messpunkten mit der jeweiligen Geschwindigkeit als begrenzter Ableitung.
Die Startposition der Runde wird erst beim Zeichnen addiert. Das erlaubt auch
Sprünge über mehrere Runden. Das [Archiv](../storage/archive/README.md) kann
ab Version 2 das Rollentempo getrennt vom virtuellen Tempo speichern.

Ein vorab berechnetes Integral der gemessenen oder visuell geschätzten
Trittfrequenz bestimmt die Pedalstellung. Ohne Kadenz dient zuerst das gemessene
Rollentempo mit der aktuell gewählten Übersetzung der Animation. Bei Fahrten ohne
diesen Kanal gilt die leistungsbegrenzte Näherung aus dem virtuellen Tempo.
Bei wenigen Watt bleibt die Schätzung wie in der Fahrt
[im Rahmen des virtuellen Tempos](../rider/README.md#geschätzte-trittfrequenz).
Die Schätzung wird weder archiviert
noch beim Export eingetragen. Der Rückblick verwendet eine eigene Zeitachse
und berührt weder `Workout` noch die Bluetooth-Verbindungen. Ein Abspielwechsel
setzt keine Fahrt fort. Kamerawinkel und Lichtänderungen gelten nur im Rückblick.

[Ortsmarken](../ui/replayPlaces.ts) liegen in Fahrtrichtung ab dem individuellen
Startpunkt, auch wenn dieser mitten in einer Runde liegt. Pro ausgewählter Runde
werden ausschließlich bereits erreichte Orte der Streckenwahl angeboten.
`Playback.timeAt` findet zuerst das aufnehmende Zeitintervall und invertiert dann
die Interpolation des Rades. Bei längerem Stillstand zählt der Ankunftszeitpunkt.
Die Liste funktioniert auch mit vorhandenen Fahrten ohne weitere gespeicherte Daten.
