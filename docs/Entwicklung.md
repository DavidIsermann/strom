# Strom · Urban Cycling App

Strom ist eine lokale Web-App für Trainingsfahrten durch Düsseldorf und Berlin. Die Fahrt läuft in 3D auf dem eigenen Rechner. Man kann per Bluetooth echte Leistungsdaten verwenden oder die Welt mit simulierter Leistung erkunden. Für Fahrten und Auswertung ist kein Konto erforderlich.

## Auf dem Mac starten

**Strom.app** braucht nur Google Chrome. Für die Arbeit im Projekt wird zusätzlich Node.js ab 22.12 benötigt. Auf einem Apple-Silicon-Mac öffnet ein Doppelklick auf **Strom.app** das Training in Chrome. Das Fahrrad in der Menüleiste öffnet es erneut oder beendet den selbst gestarteten Server nach Rückfrage. Zuerst die Fahrt speichern. [Das Mac-Paket](../native/mac-app/README.md) enthält den jeweiligen Web-Build inklusive aller darin vorhandenen 3D-Daten. Es startet keine Hintergrunddienste bei der Anmeldung.

Im Projekt gibt es außerdem **Strom.command**. Beim Start per Doppelklick das Terminal offen lassen. Mit Ctrl+C lässt sich der lokale Server beenden. Beide Wege verwenden [localhost:5190](http://localhost:5190) und teilen im selben Chrome-Profil das lokale Fahrtenbuch. Ein laufender Strom-Server derselben Fassung wird wiederverwendet. Bei einer älteren oder anderen Fassung nennt der Start die nötigen Schritte. **Erst die Fahrt speichern, dann die bisherige Fassung beenden und neu starten.** Strom beendet sie nicht selbst.

Bei einem frischen Checkout im Projektverzeichnis ausführen.

```sh
npm ci
npm start
```

Die Basisversion funktioniert ohne die separat erzeugten Stadtdateien. Für die vollständige Welt **vor dem Start** `npm run assets:sync` ausführen. Das lädt das Datenpaket der letzten Version, rund 340 MB. Alternativ ein vorhandenes, entpacktes Datenpaket oder eine rsync-Adresse angeben.

```sh
STROM_ASSETS=/Pfad/zum/Datenpaket npm run assets:sync
npm run assets:check
npm start
```

Die Synchronisation prüft die Dateien gegen [das Verzeichnis der Prüfsummen](../scripts/assets.sha256). Bei einem bereits aktiven Server derselben Fassung öffnet `npm start` die laufende App. Nach Änderungen an der Web-App erst mit `npm run build` den Stand aktualisieren und die Seite neu laden. Bei einer laufenden Fahrt vorher speichern.

Die vier Streckenfilme je Tageszeit im regulären Datenpaket zeigen die Rheinstrecken und Berlin. Für die Grafenberger Bergrunde gibt es ein [optionales Paket mit Filmen und Straßenfassaden](../tools/welcome/README.md#grafenberger-bergrunde). Ohne diese Dateien zeigt die Streckenwahl eine Illustration des Fluggeländes. Beim Blättern bleibt die 3D-Welt geschlossen. Die Aufnahme zeigt eine charakteristische Stelle der Runde mit einem Beispieloutfit. Dein Startpunkt und deine Ausrüstung gelten in der echten 3D-Fahrt. Bei reduzierter Bewegung bleibt das erste Bild stehen. Mehr zur Prüfung der Streckenvorschau.

## Städte entdecken

Unter [Strom entdecken](http://localhost:5190/entdecken/) wechseln beim Scrollen vier Ansichten zwischen Düsseldorf und Berlin. Die Fahrerin tritt an derselben Stelle weiter. Die Pfeiltasten wechseln den Ort, die Pause hält die Pedale an. **App öffnen** führt zur Startseite. Die [Aufnahmen und ihre Prüfung](../tools/entdecken/README.md) sind Teil der lokalen Ausgabe.

## Die erste Fahrt

1. **Workout starten** öffnet die Streckenwahl. Auf eine Streckensilhouette klicken oder mit den Pfeiltasten wechseln. Das Lichtsymbol wechselt zwischen Tageslicht, Abendlicht, blauer Stunde und **Automatisch**. Automatisch richtet sich nach der lokalen Uhrzeit: ab 6 Uhr Tageslicht, ab 17 Uhr Abendlicht, ab 21 Uhr blaue Stunde. Während der Fahrt bleibt das Licht vom Start. Dieselbe Wahl liegt unter **Einstellungen → Darstellung**. Unter **Strecke → Alle Orte** lässt sich ein Startpunkt wählen. Mit **Hier starten** bestätigen. Jede Runde wiederholt sich automatisch. Ein persönliches Zeit- oder Distanzziel kann über eine Runde hinausgehen.
2. Unter **Umkleide** die Figur, Kleidung und das Rad zusammenstellen. **Trikot → Selbst gestalten** öffnet den Rückendruck mit zwei Farben, Schriftzug und Nummer. Beide Felder können leer bleiben. Die Vorschau lässt sich drehen und zwischen Studio und Strecke umschalten. **Anziehen** speichert das Outfit im lokalen Browserprofil.
3. Für eine **Probefahrt** genügt der Startknopf. Für ein Training die Rolle mit Strom versorgen, kurz treten und bereits verbundene Trainings-Apps schließen. Unter **Hardware verbinden** die Rolle und bei Bedarf den Pulssensor oder einen Kurbelgeber einzeln im Chrome-Dialog freigeben. **Losfahren** startet den Streckenaufbau. Mit Esc lässt er sich abbrechen. Die Aufzeichnung wartet auf das erste Bild oder die Ersatzansicht und bei der Rolle auf positive Leistung.
4. Über **Zone 2 → Einrichten** die eigenen Pulsgrenzen in bpm eintragen und speichern. Der Schalter bleibt auch unter **Einstellungen → Training** sichtbar. Die Anzeige im Cockpit braucht Grenzen und ein aktuelles Pulssignal. Ausblenden lässt die Zeitmessung mit gültigem Puls weiterlaufen. Gewicht, Radgewicht und Ton lassen sich ebenfalls in den Einstellungen ändern.
5. Mit **Beenden → Fahrt speichern** abschließen. Im **Dashboard** liegen Trainingsverlauf, Trends, einzelne Strecken und die jeweiligen Messkurven. Probefahrten werden gesondert geführt. Einzelne Fahrten lassen sich als CSV oder TCX exportieren.

Unter **Dashboard → Fahrt → Tempo** zeigt die grüne Linie dein Tempo auf der Strecke. Meldet die Rolle eine Geschwindigkeit, kommt sie als gestrichelte Vergleichslinie hinzu. Beide können beim Beschleunigen, am Berg und im Freilauf voneinander abweichen. Beim Bewegen des Zeigers über die Kurve siehst du die Werte zum gleichen Zeitpunkt.

Unter **Puls** und **Kadenz** steht neben der Fahrzeit, wie viel Zeit in den jeweiligen Durchschnitt eingeht. Bei einem Training mit Pulsziel markiert ein helles Band in der Pulskurve den damals eingestellten Bereich. Spätere Änderungen deiner Pulsgrenzen verschieben dieses Band in früheren Fahrten nicht. Die Kurve lässt Intervalle mit fehlenden Werten frei. Das funktioniert auch ohne Pulsziel. Bei einem eingestellten Ziel zählt die Zonenanzeige zusätzlich einzelne gemessene Teile einer Sekunde. Fehlt nur das Pulsband, bleiben die Zeit und die Leistung der Rolle erhalten.

| Runde                  |  Distanz | Aufstieg | Unterwegs                                                               |
| ---------------------- | -------: | -------: | ----------------------------------------------------------------------- |
| Rheinrunde             |  9,15 km |     32 m | Burgplatz, Landtag, Medienhafen, Rheinkniebrücke und Oberkassel         |
| Löricker Runde         | 13,23 km |     35 m | Innenstadt, Rheinwiesen und Lörick                                      |
| Große Rheinschleife    | 36,90 km |     65 m | Golzheim, Arena, Flughafenbrücke, Uerdingen, Wittlaer und Kaiserswerth  |
| Grafenberger Bergrunde | 22,04 km |    165 m | Zoopark, Galopprennbahn, Gerresheim, Knittkuhl, Wolfsaap und Aaper Wald |
| Havelrunde             | 22,13 km |    153 m | S Grunewald, Krone, Havelchaussee, Grunewaldturm, Heerstraße und Messe  |

Auf der **Grafenberger Bergrunde** startet die erste Bergwertung an der **Fahneburgstraße**. Wer direkt in den zweiten Anstieg einsteigen möchte, wählt unter **Strecke → Alle Orte** die **Bergische Landstraße**.

Für den Anstieg in Berlin auf der Strecke **Havelrunde** den Startpunkt **Willi** wählen. Auf knapp 1,2 km geht es zum Grunewaldturm rund 48 m bergauf. Mit **Blick zum Grunewaldturm** startet man kurz vor dem höchsten Punkt. Bei **Einstellungen → Darstellung → Kameraschwenks** lassen sich die kurzen seitlichen Blicke auf Sehenswürdigkeiten ausschalten.

Auf längeren Auffahrten wechselt das Höhenprofil zum aktuellen Anstieg. Es zeigt die Distanz und den Höhenunterschied bis zur Kuppe. Wer die ganze Runde im Blick behalten möchte, kann **Einstellungen → Darstellung → Anstiege vergrößern** ausschalten.

Unter **Dashboard → Fahrt → Anstiege** erscheinen die Fahrzeit und die mittlere Leistung je vollständiger Auffahrt. Die Uhr zählt nur aktive Zeit. Angefangene Anstiege bleiben draußen, auch bei einem Einstieg auf halber Höhe. Mit **3D** startet die Wiederholung kurz vor der jeweiligen Auffahrt.

Beim Aufklappen werden die letzte Vergleichszeit und die bisherige Bestzeit für denselben Anstieg gesucht. Es zählt die schnellste vollständige Auffahrt jeder früheren Fahrt auf dieser Runde mit gleichem Gesamtgewicht aus Person und Rad. Die Anzeige trennt Training und Probefahrt. Bei mehreren Runden wird jede aktuelle Auffahrt einzeln mit dieser Vorgeschichte verglichen. Die Beispielansicht greift dafür auf keine eigenen Trainings zu.

Die Strecken wurden für das Indoor-Rad gestaltet. Die Wege, Höhen, Bauwerke und Kilometertafeln sind Annäherungen und eignen sich nicht zur Navigation im Straßenverkehr.

## Zu zweit fahren

Im Menü **Gemeinsam fahren** wählst du einen Rufnamen. Du kannst auch während der Fahrt über die Streckenkarte einladen.

- **Zwei Geräte** im selben Netz öffnen jeweils ihre eigene App. Wähle **Einladen** und teile den Text privat mit der zweiten Person. Sie wählt **Beitreten**, fügt die Einladung ein und schickt die Antwort zurück. Setze sie bei dir ein und wähle **Verbinden**. Die Texte enthalten lokale Netzwerkadressen. Die Verbindung läuft direkt zwischen beiden Rechnern.
- **Zwei Fenster** desselben Browserprofils nutzen einen kurzen Fenstercode und teilen sich das lokale Fahrtenbuch. Lass beide Fenster sichtbar, damit Chrome ihre Positionsmeldungen nicht anhält.

Über **Startpunkt übernehmen** kannst du dich vor dem Losfahren zur zweiten Person stellen. Ihr behaltet jeweils euer Trainingsziel und steuert nur die eigene Rolle. Auf derselben Strecke zeigt ein hellblauer Punkt die zweite Person. Verdeckt eine Fahne die Position, führt eine kurze Linie zum genauen Ort. Aus der Nähe siehst du das zweite Rad in der Szene. Pausieren und Beenden betreffen jeweils die eigene Fahrt.

## Bedienung

| Taste     | Funktion während der Fahrt                         |
| --------- | -------------------------------------------------- |
| Leertaste | Pause oder weiter                                  |
| ↑ und ↓   | Simulierte Leistung in 10-Watt-Schritten verändern |
| C         | Kamera wechseln                                    |
| P         | Streckenfoto ohne Anzeigen als PNG speichern       |
| R         | In der Pause den 3D-Rückblick öffnen               |
| H         | Anzeigen reduzieren oder wieder einblenden         |
| M         | Streckenansicht öffnen                             |
| D         | Im Rollen nach der Flasche greifen                 |
| S         | Ton aktivieren oder stummschalten                  |
| F         | Vollbild wechseln                                  |

Unter **Einstellungen → Darstellung → Bildrate der Fahrt** siehst du die Bildrate der letzten 60 sichtbaren Fahrsekunden, den Durchschnitt der gesamten Messung und den längsten Bildabstand mit Streckenabschnitt und gefahrenem Kilometer. Pausen, ausgeblendete Tabs, Umkleide und Rückblick sind ausgenommen. Der Verlauf bleibt nur bis zum nächsten Training oder Neuladen im Arbeitsspeicher. Er beschreibt die Abstände der gezeichneten Browserbilder. Ob jedes Bild auf dem Bildschirm ankommt, kann der Browser hier nicht messen.

Unter **Dashboard → Fahrt → Zwischenzeiten** vergleichst du aktive Zeit, durchschnittliche Leistung und Tempo pro Kilometer, fünf Kilometern oder Runde. Runden beginnen an deinem gewählten Start. Der letzte angebrochene Abschnitt steht separat. Nur vollständige Abschnitte zählen für die schnellste Zeit. Mit **3D** springst du direkt zum Abschnitt in der Aufzeichnung.

## Eine Stelle noch einmal ansehen

Während einer Pause öffnet **Rückblick** die letzten 15 Sekunden. Die Zeitleiste reicht bis zum Start der Fahrt zurück. Für eine gespeicherte Fahrt im **Dashboard** die Auswertung öffnen, in der Messkurve eine Stelle anklicken und auf der Karte **3D ab …** wählen. Über die Pfeiltasten und die Eingabetaste lässt sich die Stelle auch ohne Maus markieren.

Im **3D-Rückblick** öffnet der Ortsname unten links oder **M** eine Liste der erreichten Orte. Zum Beispiel lässt sich auf der Großen Rheinschleife beim Schild „Rheinkilometer 759“ anhalten. Bei mehreren Runden kannst du den Durchgang wechseln. Die Auswahl springt zur ersten Ankunft und hält das Bild für die freie Kamera und ein Foto an. **Esc** schließt die Liste ohne Sprung.

Im Rückblick springt **←** oder **→** um fünf Sekunden, mit **Umschalt** um eine Minute. **Pos1** und **Ende** springen an die Ränder. Das Tempo lässt sich von 0,5× bis 4× wechseln. **C** ändert die Perspektive, **P** speichert das aktuelle Bild. **Escape** führt zur Auswertung oder zur weiterhin pausierten Fahrt zurück.

Für eine eigene Perspektive im Bild ziehen. Die Wiedergabe hält an. Mit dem Mausrad oder zwei Fingern auf dem Trackpad zoomen. **A** und **D** drehen, **W** und **S** verändern die Kamerahöhe, **+** und **−** den Zoom. Mit **Play** folgt die Kamera aus diesem Winkel. **C** setzt die freie Kamera zurück.

In Fahrten mit Flaschenbewegung springt das **Tropfensymbol** zur nächsten Trinkszene. Die Kamera zeigt die Flasche von rechts, die Wiedergabe läuft in normalem Tempo. Mit **C** geht es zurück zur Fahrkamera. Gespeichert werden nur die Zeitpunkte der Animation. Sie sagen nichts über deine tatsächliche Flüssigkeitsaufnahme aus.

Der Rückblick verwendet die aufgezeichnete Strecke und aktive Fahrzeit mit der aktuell gewählten Ausrüstung. Die Szene wird aus den Messwerten neu berechnet. Pausenzeiten entfallen. Passanten, Schiffe und Pedalstellung können von der ursprünglichen Fahrt abweichen. Ohne gemessene Trittfrequenz nutzt der Rückblick das aufgezeichnete Rollentempo und die aktuelle Übersetzung für die Pedalbewegung, sofern vorhanden. Es wird kein Video mitgeschnitten.

## Trainingsplan und Rollensteuerung

Über **Training** wählst du freie Fahrt, ein Wattziel oder deinen eigenen Pulsbereich. Warm-up und Cooldown sind optional. Mit **T** kannst du unterwegs einen Plan beginnen, das Ziel ändern oder den Abschnitt wechseln. Ohne Zeitvorgabe wechselst du selbst. Am Ende des Plans läuft die Aufzeichnung weiter.

Ein Ziel allein ändert den Widerstand nicht. Eine kompatible FTMS-Rolle lässt sich während der Fahrt in **Training** steuern. Prüfe Obergrenze und Startwert und bestätige mit **Mit … W regeln**. Bei einem Pulsziel gilt die Obergrenze auch für automatische Anpassungen. Der große Wert im Cockpit ist deine Leistung. „Soll“ ist die von der Rolle bestätigte Vorgabe.

**X** oder **Regelung stoppen** schaltet die Steuerung aus. Nach einer Pause, einer Unterbrechung oder einem Neustart musst du erneut freigeben. Wenn die Rolle die Rückgabe nicht bestätigt, zeigt Strom den möglichen Restwiderstand an. In diesem Fall den Widerstand an der Rolle prüfen. Die [Steuerung](../src/sensors/Zielwatt.md) ist bisher nur an simulierten Rollen geprüft.

## Messwerte und lokale Daten

Die Rolle liefert Watt. Geschwindigkeit und Strecke in der Welt folgen der [Fahrphysik](../src/ride/README.md) mit virtueller Steigung. Beim Verbinden bleibt der Widerstand unverändert. Die optionale Wattsteuerung erfordert eine gesonderte Freigabe. Ohne Kurbelmessung folgt die Beinbewegung einer Schätzung, die ausschließlich die Animation steuert. Nur empfangene Kadenzdaten zählen zur Auswertung. Für die persönliche [Pulszone](../src/training/README.md) braucht es gültige Pulswerte und eingestellte Grenzen.

Unter **Sensoren → Smarttrainer → Signal prüfen** lässt sich vor der Fahrt kontrollieren, ob die Rolle auch bei langsamer Bewegung Leistung und Kadenz meldet. Jeder Strich steht für einen empfangenen Wattwert. Eine Lücke bedeutet, dass keine Leistung angekommen ist. In diesem Menü startet noch keine Aufzeichnung.

Für **WHOOP** zuerst in der WHOOP-App [HR Broadcast](https://support.whoop.com/s/article/Heart-Rate-Broadcast?language=en_US) einschalten. In Strom **Sensoren → Pulssensor → Verbinden** wählen und das Band freigeben. Ein aktueller Wert trägt dort den Hinweis **Live**. Nach dem Schließen des Fensters zeigt ein Herz neben dem Bluetooth-Symbol den Puls schon vor dem Losfahren. Nach sieben Sekunden ohne Messung erscheint ein Strich anstelle der letzten Zahl. Beim Trennen des Bands verschwindet die Anzeige, sofern auch die Rolle keinen Puls sendet. Die Kopplung mit einem echten Band wurde am Mac bestätigt. Gleichzeitige Aufzeichnung von Rolle und Band, Ausfall und Rückkehr wurden mit simulierten Geräten geprüft. Die [Testplanung für WHOOP und Apple Watch](Apple-Watch.md) beschreibt den nächsten Gerätetest.

Verliert die Rolle die Verbindung, pausiert das Training. **Neu verbinden** versucht in diesem Chrome-Tab die zuletzt gewählte Rolle einmal zu erreichen. Beim Start und beim Fortsetzen läuft die Zeit erst mit einem positiven Wattwert. Beim Ausrollen während der Fahrt zählen auch 0 Watt. Über **Sensoren** kannst du weiterhin ein anderes Gerät auswählen. Wer dort einen Sensor erneut verbindet, entscheidet anschließend im Cockpit selbst, wann es weitergeht. Nach einem Neuladen oder bei der Mac-Suche ist die Auswahl erneut erforderlich. Die Steigung beeinflusst das virtuelle Tempo. Die [Voraussetzungen für eine spätere Steigungssteuerung](Trainer-Simulation.md) sind separat beschrieben.

Die [Bluetooth-Anleitung](../src/sensors/README.md) beschreibt Gerätesuche, Leistung, Puls und Trittfrequenz. Auf Apple Silicon kann der Start zusätzlich den lokalen Swift-Helfer bauen, wenn die Xcode-Kommandozeilenwerkzeuge vorhanden sind. Chrome bleibt auch ohne Helfer nutzbar.

Fahrten und offene Zwischenstände liegen in IndexedDB, das Profil liegt im lokalen Browserspeicher. Immer dasselbe Browserprofil und **http://localhost:5190** verwenden. Ein anderer Port oder Browser hat einen eigenen Verlauf. Beim Löschen der Websitedaten können diese Aufzeichnungen verloren gehen.

Beim Fortsetzen eines Zwischenstands gelten das damalige Gewicht, die damalige Radmasse und die Ziele dieser Fahrt. Deine aktuellen Einstellungen gelten wieder beim nächsten Start. Chrome merkt sich pro Fenster die zuletzt geöffnete Fahrt. Solange ein Fenster die Aufzeichnung hält, kann ein zweites sie auch während einer Pause weder übernehmen noch löschen. Nach einem Absturz lässt sie sich wieder öffnen. Bearbeitet ein älteres Fenster ohne diese Sperre denselben Stand, pausiert die veraltete Kopie beim nächsten Speicherversuch. Über **Lokale Kopie** lassen sich die dortigen Werte noch als TCX oder CSV laden und danach nur diese Kopie schließen.

Unter **Dashboard → Sicherung → Alle Fahrten sichern** entsteht ein [lokales Archiv](../src/storage/archive/README.md) mit allen gespeicherten Trainings und Probefahrten. Die Datei enthält persönliche Messwerte und ist unverschlüsselt. An einem geschützten Ort aufbewahren. Noch laufende oder unterbrochene Fahrten vorher beenden und speichern. Profileinstellungen und Bluetooth-Kopplungen bleiben im Browser.

Hat eine gespeicherte Fahrt eine nachweislich beschädigte Messreihe, zeigt Strom die betroffenen Fahrten an. Erst nach Bestätigung kannst du die übrigen Fahrten in einer Datei mit dem Zusatz `unvollstaendig` sichern. Die ursprünglichen Einträge bleiben erhalten. Eine solche Datei ersetzt keine frühere vollständige Sicherung.

Zum Wiederherstellen im Zielbrowser unter **Dashboard → Sicherung → Sicherung öffnen** die Datei mit der Endung `.strom.gz` auswählen. Erst die Vorschau prüfen und die Übernahme bestätigen. Bestehende Fahrten bleiben unverändert. Die Auswertung trennt weiterhin echte Trainings und Probefahrten.

## Weiterentwicklung

- [Eine neue Stadt hinzufügen](Adding-a-city.md) und [Datenquellen](Data-sources.md), beide auf Englisch
- [Architektur](Architektur.md)
- [Stadtstrecken](../src/course/README.md), [Nordschleife](../src/long-course/README.md), [Grafenberger Bergrunde](../src/grafenberg-course/README.md) und [Havelrunde](../src/havel-course/README.md)
- [Trainingsauswertung](../src/trends/README.md) und [Testfahrten im Renderer](../tools/rides/README.md)
- [Sicht- und Fahrkorridor](../tools/clearance/README.md) und [Tests der Aufzeichnung](../tools/endurance/README.md)

`npm run dev` startet Vite auf Port 5187 für die Entwicklung. `npm run build` prüft die Typen und erstellt die lokale Fassung. `npm test` startet die Modultests. Mit dem vollständigen Datenpaket prüft `npm run test:full -- --maxWorkers=2` zusätzlich beide Geländevarianten, Bauwerke, Materialien, Kurse und Aufzeichnungen. `npm run test:e2e` prüft die gebaute Oberfläche mit Chrome in einem eigenen Profil.

Kartengrundlage © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright). Weitere Quellen und Bedingungen sind bei den jeweiligen Datenmodulen dokumentiert.
