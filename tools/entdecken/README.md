# Strom entdecken

Die [lokale Seite](http://localhost:5190/entdecken/) ist ein eigener Einstieg im Web-Build und in der Mac-App. **App öffnen** führt auf demselben Server zur Startseite. Der Aufruf der Vorschau lädt weder Streckendaten der 3D-Welt noch die Sensoren oder das Fahrtenbuch. Es gibt keinen externen Dienst.

## Vorschau mit geprüften Bildern

Mit den installierten npm-Abhängigkeiten im Projektverzeichnis übernimmt der normale Abgleich die acht Hintergrundbilder, das Standbild der Fahrerin und die vier Lichtsituationen. Unter Linux für den Abgleich `STROM_ASSETS="$HOME/.cache/strom-assets/"` setzen.

```sh
npm run assets:sync
npm run dev
```

[Entwicklungsansicht](http://localhost:5187/entdecken/). Die Bilder und Lichtwerte in `public/panorama/` bleiben außerhalb von Git. Den Satz vom 28. Dezember gibt es unter macOS und Linux zusätzlich unter `~/.local/share/strom/references/entdecken-20261228/panorama`. Dort prüfen auf dem Mac `shasum -a 256 -c ../media.sha256` und unter Linux `sha256sum -c ../media.sha256` die zehn Dateien. Fehlt eine Aufnahme, überspringt die Seite diese Station bis zum nächsten Formatwechsel. Beim Drehen des Displays bleibt der Ort unter der Fahrerin erhalten.

Scrollen bewegt den Bildwechsel in beide Richtungen. Die Pfeiltasten links und rechts wechseln die Szene, die vier Markierungen wählen sie direkt. Die übrigen Scrolltasten bleiben beim Browser. Die Pause hält die Trittbewegung an. Bei reduzierter Bewegung beginnt die Seite im Stand und schaltet die Szenen ohne Wischeffekt um. Ohne WebGL 2 übernimmt das freigestellte Standbild dieselbe Fläche.

Fehlen alle Aufnahmen für ein Format, zeigt Strom eine ruhende Titelseite mit **App öffnen**. Beim Zurückdrehen erscheint wieder der letzte sichtbare Ort. Die Auswahl folgt der Szene, auch wenn mehrere Bilder vor dem nächsten Browser-Frame ausfallen. Bei einem beschädigten Lichteintrag übernimmt die andere Aufnahme derselben Tageszeit die Beleuchtung. Fehlt auch diese oder ist die Lichtdatei unlesbar, bleibt die Fahrerin als Standbild sichtbar, sofern es geladen werden konnte. Ohne Fahrerin und Standbild erscheint ebenfalls die Titelseite.

## Aufnahme unter Linux

Mit Google Chrome, Vulkan und dem geprüften lokalen Datenpaket. Vorab die GPU-Nutzung wie für die anderen Fahrten abstimmen. Jeder Aufruf erzeugt ein neues Verzeichnis in `.cache/` dieses Worktrees und gibt es aus.

```sh
STROM_ASSETS="$HOME/.cache/strom-assets/" nice -n18 node scripts/assets.mjs sync
bash tools/entdecken/run.sh render
```

`draft` rendert die Hintergrundpaare in halber Breite und Höhe. Für eine neue Ausgabe immer den vollständigen Lauf `render` ausführen. Erzeugt werden acht Referenzaufnahmen mit Rad als JPEG, der Ordner `media/` für die Seite, `media.sha256` und der GPU-Bericht. Die Prüfsummen im Repository identifizieren die freigegebene Ausgabe. Chrome, Treiber und Änderungen an den Szenen können neue Pixel und damit andere Prüfsummen liefern. Die Liste erst nach gemeinsamer Prüfung aller Bilder und der Vorschau ersetzen.

Die [Aufnahmeliste](shots.mjs) enthält Meter ab Rundenstart und die Szenenzeit in Sekunden. [render.mjs](render.mjs) ergänzt die Kamera und den Zugriff auf das Licht über einen Vite-Transform ausschließlich im Aufnahmeprozess. [drive.mjs](drive.mjs) setzt die Kamera nach `orientRider` in das lokale Koordinatensystem des Rads. Die Straßensteigung bleibt erhalten, die Geschwindigkeit ist für die Ausrichtung null. Zwischen Referenz und Hintergrund bleibt die Schattenkarte der Referenz stehen. Kontaktfläche und Lichtkegel bleiben auf der Fahrbahn, die Fahrerin und die zwei Lichtpunkte am Rad verschwinden.

Im Browser zeichnet nur [rider.ts](../../entdecken/rider.ts) mit WebGL. Ein einziger Aufruf von `createRider` liefert die Fahrerin für alle Szenen. [frame.ts](../../entdecken/frame.ts) bestimmt für Bild, Standbild und Canvas die gleiche Perspektive. Die Zeit für `seek` läuft unabhängig vom Scrollen. Das Sonnenlicht und die Beleuchtung durch Straßenlampen kommen in Radkoordinaten aus der Aufnahme. Die Seite nähert den Himmelsreflex ohne HDR-Panorama an. Der Schlagschatten auf der Straße bewegt sich mit den Pedalen nicht mit.

## Prüfen

```sh
nice -n18 node_modules/.bin/tsc -p tools/entdecken
nice -n18 node_modules/.bin/vitest run --maxWorkers=1 tools/entdecken
bash tools/entdecken/run.sh review
```

Der letzte Befehl startet Vite vorübergehend auf der Loopback-Adresse. `review` prüft die lokale Seite in Headless Chrome. Die PNGs zeigen die vier Szenen, Zwischenstände, Pedalstellungen, weitere Bildschirmformate und das Verhalten bei fehlendem oder verlorenem WebGL. Der Test vergleicht den Bildausschnitt vor und nach dem Zurückscrollen bei angehaltener Bewegung pixelgenau. Die Sichtbarkeit des Tabs wird im Test simuliert. `stats.json` enthält Canvas-Maße und die Abstände von 120 Animationsframes während eines Scrolllaufs je Hauptformat. Das ist eine Browser-Stichprobe unter Linux. Die Leistung auf dem M1 muss dort gemessen werden. `sample` verkürzt die Prüfung für die Arbeit am Layout.

Kartendaten © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Weitere Quellen für die Szenen und verwendeten Materialien wie in der App unter **Einstellungen → Daten und Lizenzen**. Hinweise zu den bearbeiteten Daten siehe [Rhein](../../src/course/README.md) und [Havel](../../src/havel-course/README.md).
