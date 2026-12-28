# Straßenbeleuchtung und Fahrbahn im Westen Berlins

Die Vermessung der [öffentlichen Beleuchtung](https://daten.berlin.de/datensaetze/offentliche-beleuchtung-wfs-77fc5415) der Berliner Senatsverwaltung für Mobilität, Verkehr, Klimaschutz und Umwelt ist unter [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0) veröffentlicht. Das Skript liest nur Standorte, Betriebszustände und Leuchtentypen. Die zugehörigen Stationen folgen dem [öffentlichen Streckenmodell](../../src/havel-course/README.md) mit Geodaten von [© OpenStreetMap-Mitwirkenden](https://www.openstreetmap.org/copyright). Die abgeleitete [Standortliste](../../src/havelweg/sites.ts) steht unter der [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

Die Laufzeit liest keine Netzdaten. Die Eingangsdatei vom 27. Dezember 2026 enthielt 4.774 Datensätze im Ausschnitt. Die 383 ausgewählten Leuchten liegen in einem 22 m breiten Streifen je Seite der Havelrunde. Beim Aufbau entfallen Masten an Brücken, doppelte Standorte, zu steile Böschungen und Konflikte mit Fahrzeugen oder Ausstattung. Einzelne Fußpunkte werden für die Breite des modellierten Wegs versetzt. Die sechs Leuchtenvarianten mit verschiedenem Ausleger, Schirm und Glaskörper sind Annäherungen. Das Höhenmodell setzt die Sockel, die Blickrichtung ergibt sich aus der Straßenachse. In der blauen Stunde verwendet der Renderer dieselben Lichtpunkte für die Leuchte, den Asphalt und die Person auf dem Rad.

## Reproduktion unter Linux oder lokal

Die Python-Umgebung aus [der Berlin-Vorbereitung](../berlin/README.md) braucht zusätzlich NumPy, SciPy und pyproj. Den Kurs als JSON gemäß [Kursgenerator](../../src/havel-course/README.md) erzeugen. Das Verzeichnis im Beispiel liegt außerhalb von Git.

```sh
dir="$HOME/.cache/strom-review/berlin-data"
mkdir -p "$dir/mast"
curl -fsSL 'https://gdi.berlin.de/services/wfs/beleuchtung?service=WFS&request=GetFeature&version=2.0.0&typenames=beleuchtung:beleuchtung&bbox=376850,5811550,382800,5819750,EPSG:25833&outputFormat=application%2Fjson' > "$dir/mast/berlin.json"
"$dir/env/bin/python" tools/havelweg/lamps.py "$dir/mast/berlin.json" "$dir/course.json" src/havelweg/sites.ts
```

Der Dienst enthält einen Zeitstempel und aktualisiert seine Einträge laufend. Die damalige Antwort hatte SHA-256 `9f295cadd5a8dbe826f6c174b1957f2b0fc1b08075d6d7250c11d7821e189084`. Maßgeblich für diese Version ist die erzeugte Datei mit SHA-256 `8b3b722c83b618c0e743264556cabf8240666de5d88bc91ea1f65a0a12a96e31`.

## Material

[Das Fahrbahnprofil](../../src/havelweg/profile.ts) entspricht den Straßenquerschnitten der Geländevorbereitung. Eine gemeinsame Geometrie enthält Asphalt, Granitrinnen, Randstreifen und die Böschungskanten. Der Materialshader verwendet die Mineralstruktur und das Fahrradpiktogramm der Düsseldorfer Strecken, eigenes Blattwerk und Kiefernnadeln sowie eine mit der Entfernung gefilterte Markierung. Die [Aufnahmen der Havelchaussee](https://www.komoot.com/de-de/highlight/99879) und die [Projektseite zum Königsweg](https://www.infravelo.de/projekt/koenigsweg-kronprinzessinnenweg/) dienten der Anschauung. Die Positionen der gestrichelten Abschnitte und Piktogramme sind gestalterisch gesetzt.
