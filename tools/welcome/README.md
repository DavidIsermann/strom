# Film der Startseite

## Einstiegsfilm

Acht ruhige Einstellungen aus Düsseldorf und Berlin, zusammen 36 Sekunden in einer Schleife. Die Fahrerin fährt rechts im Bild, links stehen Logo, Karte, Stadt und Knöpfe. Diese liegen nicht im Film. Die App zeichnet sie aus den echten Strecken, `src/ui/welcomeFilm.ts` zählt dafür mit denselben Zeiten.

Das geprüfte Datenpaket liefert den fertigen Film samt Startbild. Der Renderer für den Produktfilm liegt in einem gesonderten Arbeitsverzeichnis. Die folgende Befehlsfolge dokumentiert die Produktion in jenem Verzeichnis. Sie gehört nicht zur Installation oder zur Aufnahme der fünfzehn Streckenfilme.

```sh
export STROM_FILM=~/.cache/strom-welcome
flock ~/.cache/strom-review/gpu.lock node tools/film/render.mjs --list tools/welcome/shots.mjs
node tools/welcome/cut.mjs
```

`render.mjs` gehört zum Produktfilm in `tools/film`. `auftakt.mp4` und `auftakt.webp` kommen wie alle Bilder über das Datenpaket und nicht ins Repository. Wer Reihenfolge oder Startpunkt ändert, ändert beide Listen. `welcomeFilm.test.ts` vergleicht sie.

## Filme der sechs Strecken

Die Seite nach **Workout starten** hat pro Strecke und Tageszeit einen eigenen Film und ein erstes Bild. [Die Aufnahmeliste](routes.mjs) enthält Einstieg in Metern, Tageszeit, lokale Szenenzeit, Leistung und Beispielausrüstung. Die Aufnahmen zeigen verschiedene Abschnitte einer Runde. Das gewählte Outfit und der eigene Startpunkt gelten beim Fahren und in der 3D-Vorschau der Umkleide.

Die [Aufnahme](drive.mjs) startet mit 20 simulierten Sekunden Vorlauf für die Fahrphysik und 30 Bildern für die Kamera. Sie zeichnet dieselbe 3D-Welt wie beim Fahren mit der Menükamera. Der [Schnitt](previews.mjs) blendet über 24 Bilder vom Ende der Fahrt in deren Anfang. Der nächste Schleifendurchlauf beginnt genau nach diesen Bildern. Erst danach wird das Standbild aus dem ersten Bild des H.264-Films gewonnen. Bildformat 1600 × 900, 30 Bilder/s, keine Tonspur. Ein Tagesfilm hat 456 Bilder, ein Abendfilm 396.

Unter Linux aus dem Projektverzeichnis mit den geprüften lokalen Daten in `public`, Google Chrome, FFmpeg mit libx264 und ffprobe. Den Grafiktest vor dem Rendern wie in den [Hinweisen für Linux](../rides/README.md) ausführen.

```sh
npm run assets:check
export STROM_VULKAN=1
mkdir -p ~/.cache/strom-review
python3 tools/rides/gpu_job.py --wait 1200 --seconds 360 ~/.cache/strom-review/film-gpu.jsonl \
  nice -n 16 node tools/welcome/previews.mjs city-sunset havel-day
```

Der Befehl erzeugt ein neues Verzeichnis unter `~/.cache/strom-review` und gibt dessen Pfad aus. Mit `--all` anstelle der beiden Namen werden alle achtzehn Filme neu erstellt. Dafür das Zeitlimit auf dem Testrechner erhöhen. Das Werkzeug schreibt weder ins Datenpaket noch in eine installierte App. Die Aufnahmen brauchen keinen Bluetooth-Zugriff und kein persönliches Browserprofil.

### Paderborn

Für beide Strecken gibt es je neun optionale Dateien außerhalb des veröffentlichten Datenpakets. Bis zur Aufnahme ins Paket bleibt `scripts/assets.sha256` unverändert. Die App prüft die beiden Pakete getrennt. Fehlt eines oder ist es unvollständig, erscheint auf dieser Strecke eine Illustration des Höhenprofils oder der Seen. Nach dem Ergänzen von Dateien den Entwicklungsserver neu starten oder neu bauen.

Das [Vorschaupaket auf dem Fork](https://github.com/DavidIsermann/strom/releases/tag/paderborn-previews-v1) umfasst 17.567.757 Byte. Die [Einzelprüfsummen](paderborn.sha256) beschreiben die drei H.264-Filme, die JPEG-Startbilder und die WebP-Bilder für die Berichte. Diese Befehle laden das Archiv im Projektverzeichnis herunter, prüfen es und spielen die Dateien ein.

```sh
mkdir -p .cache public &&
  curl -fL 'https://github.com/DavidIsermann/strom/releases/download/paderborn-previews-v1/paderborn-previews.tar.gz' -o .cache/paderborn-previews.tar.gz &&
  echo 'f5a1b65de2e66feb70709700788ae4d743fd5828c57c29cfce44b580446e4231  .cache/paderborn-previews.tar.gz' | shasum -a 256 -c - &&
  tar -xzf .cache/paderborn-previews.tar.gz -C public &&
  (cd public && shasum -a 256 -c ../tools/welcome/paderborn.sha256)
```

Alternativ erzeugt dieser Befehl auf dem Mac mit den installierten Daten, Chrome, FFmpeg und `cwebp` die Aufnahmen lokal. Den vom ersten Befehl ausgegebenen Ordner als `AUSGABE` setzen.

```sh
node tools/welcome/previews.mjs haxterberg-day haxterberg-sunset haxterberg-dusk
for licht in day sunset dusk; do
  name="haxterberg-$licht"
  cwebp -q 83 "$AUSGABE/$name.jpg" -o "$AUSGABE/$name.webp"
done
node tools/welcome/check.mjs "$AUSGABE" haxterberg-day haxterberg-sunset haxterberg-dusk
mkdir -p public/scenes
cp "$AUSGABE"/haxterberg-* public/scenes/
```

#### Paderborner Seentour

Das [Seentour-Paket](https://github.com/DavidIsermann/strom/releases/tag/seentour-previews-v1) enthält die Fahrt am Padersee, die Franz Dirksmeyer-Brücke am Lippesee und Schloss Neuhaus. Die 17.680.320 Byte umfassen drei stumme H.264-Filme und je ein JPEG und WebP pro Film. Die [neun Prüfsummen](seentour.sha256) gehören zu diesem Archiv. Es lässt sich einzeln oder zusätzlich zu Haxterberg installieren.

```sh
mkdir -p .cache public &&
  curl -fL 'https://github.com/DavidIsermann/strom/releases/download/seentour-previews-v1/seentour-previews.tar.gz' -o .cache/seentour-previews.tar.gz &&
  echo '46b3ca92a34a72d3ca52466aee5fdf6237ed87bb11a58e03f7852ee18a0279c0  .cache/seentour-previews.tar.gz' | shasum -a 256 -c - &&
  tar -xzf .cache/seentour-previews.tar.gz -C public &&
  (cd public && shasum -a 256 -c ../tools/welcome/seentour.sha256)
```

Zum eigenen Rendern in den obigen Befehlen `haxterberg` durch `seentour` ersetzen. Die Menükamera zeigt die Ufer links vom Rad und hebt beim Schloss den Blick zu den Türmen. Der Startfilm bleibt unverändert.

### Prüfung

Der [Filmtest](check.mjs) prüft die 13 Filme des veröffentlichten Datenpakets und vorhandene Paderborn-Aufnahmen. Unvollständige Paare aus Film und Startbild führen zu einem Fehler. Mit `--all` sind alle 19 Filme erforderlich. Explizit genannte Aufnahmen müssen immer vorhanden sein.

```sh
node tools/welcome/check.mjs public/scenes
node tools/welcome/check.mjs "$AUSGABE" city-sunset havel-day
```

Der Test prüft Bildgröße, Bildzahl, Bildformat, Takt und Zahl der Spuren. Er dekodiert jedes Bild und misst in einer Übersicht von 96 × 54 Pixeln die durchschnittliche absolute Abweichung der RGB-Werte gegenüber dem vorigen Bild. `poster` beschreibt das erste Bild gegenüber dem Startbild, `loop` die Naht zwischen letztem und erstem Bild. `peakFrame` zählt ab null und bezeichnet das zweite Bild des stärksten Wechsels. `duplicates` zählt identische Nachbarbilder in dieser Auflösung. Bewegte Objekte können hohe Werte erzeugen. Deshalb die auffälligen Bilder in Originalgröße kontrollieren. Auf der Rheinrunde verdeckte ein entgegenkommendes Rad den Fahrer im Tagesfilm. Der Einstieg bei 48 m hält die Kamera frei.

Nach der Sichtkontrolle MP4 und JPEG gemeinsam unter `scenes/` in das Datenpaket beider Rechner übernehmen. Nur die beiden zugehörigen SHA-256-Werte je Film in [scripts/assets.sha256](../../scripts/assets.sha256) erneuern. Dann `npm run assets:sync`, `npm run assets:check`, den Web-Build und die Browsertests ausführen. Die Bildergebnisse bleiben außerhalb von Git. GPU, Codec und Änderungen an der Szene beeinflussen die Prüfsummen. Eine neue Aufnahme ist kein Ersatz für die Integritätsprüfung des ausgelieferten Pakets.
