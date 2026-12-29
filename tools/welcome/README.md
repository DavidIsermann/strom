# Film der Startseite

## Einstiegsfilm

Acht ruhige Einstellungen aus Düsseldorf und Berlin, zusammen 36 Sekunden in einer Schleife. Die Fahrerin fährt rechts im Bild, links stehen Logo, Karte, Stadt und Knöpfe. Diese liegen nicht im Film. Die App zeichnet sie aus den echten Strecken, `src/ui/welcomeFilm.ts` zählt dafür mit denselben Zeiten.

Das geprüfte Datenpaket liefert den fertigen Film samt Startbild. Der Renderer für den Produktfilm liegt in einem gesonderten Arbeitsverzeichnis. Die folgende Befehlsfolge dokumentiert die Produktion in jenem Verzeichnis. Sie gehört nicht zur Installation oder zur Aufnahme der Streckenfilme.

```sh
export STROM_FILM=~/.cache/strom-welcome
flock ~/.cache/strom-review/gpu.lock node tools/film/render.mjs --list tools/welcome/shots.mjs
node tools/welcome/cut.mjs
```

`render.mjs` gehört zum Produktfilm in `tools/film`. `auftakt.mp4` und `auftakt.webp` kommen wie alle Bilder über das Datenpaket und nicht ins Repository. Wer Reihenfolge oder Startpunkt ändert, ändert beide Listen. `welcomeFilm.test.ts` vergleicht sie.

## Filme der fünf Strecken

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

Der Befehl erzeugt ein neues Verzeichnis unter `~/.cache/strom-review` und gibt dessen Pfad aus. Mit `--all` anstelle der beiden Namen werden alle 15 Streckenfilme neu erstellt. Dafür das Zeitlimit auf dem Testrechner erhöhen. Das Werkzeug schreibt weder ins Datenpaket noch in eine installierte App. Die Aufnahmen brauchen keinen Bluetooth-Zugriff und kein persönliches Browserprofil.

Mit dem [Filmtest](check.mjs) lassen sich die gespeicherten Filme zusammen oder einzelne Streckenfilme mit den passenden Startbildern prüfen.

```sh
node tools/welcome/check.mjs public/scenes
node tools/welcome/check.mjs "$AUSGABE" city-sunset havel-day
```

Der Test prüft Bildgröße, Bildzahl, Bildformat, Takt und Zahl der Spuren. Er dekodiert jedes Bild und misst in einer Übersicht von 96 × 54 Pixeln die durchschnittliche absolute Abweichung der RGB-Werte gegenüber dem vorigen Bild. `poster` beschreibt das erste Bild gegenüber dem Startbild, `loop` die Naht zwischen letztem und erstem Bild. `peakFrame` zählt ab null und bezeichnet das zweite Bild des stärksten Wechsels. `duplicates` zählt identische Nachbarbilder in dieser Auflösung. Bewegte Objekte können hohe Werte erzeugen. Deshalb die auffälligen Bilder in Originalgröße kontrollieren. Auf der Rheinrunde verdeckte ein entgegenkommendes Rad den Fahrer im Tagesfilm. Der Einstieg bei 48 m hält die Kamera frei.

Nach der Sichtkontrolle MP4 und JPEG gemeinsam unter `scenes/` in das Datenpaket beider Rechner übernehmen. Nur die beiden zugehörigen SHA-256-Werte je Film in [scripts/assets.sha256](../../scripts/assets.sha256) erneuern. Dann `npm run assets:sync`, `npm run assets:check`, den Web-Build und die Browsertests ausführen. Die Bildergebnisse bleiben außerhalb von Git. GPU, Codec und Änderungen an der Szene beeinflussen die Prüfsummen. Eine neue Aufnahme ist kein Ersatz für die Integritätsprüfung des ausgelieferten Pakets.

## Grafenberger Bergrunde

Die drei [Streckenfilme](routes.mjs) zeigen die Rennbahnstraße ab 6.446 m, den ARAG-Tower ab 21.796 m und den Flachsmarkt ab 9.279 m. `menuCamera` ändert nur den Bildausschnitt der jeweiligen Aufnahme. Der gemeinsame Einstiegsfilm bleibt unverändert.

Das [Vorschaupaket](https://github.com/DavidIsermann/strom/releases/download/grafenberg-previews-v1/grafenberg-previews.tar.gz) enthält die Filme, JPEG-Startbilder, WebP-Vorschauen und die [optionalen Straßenfassaden](../grafenberg/README.md). Umfang 43.847.438 Bytes. Die Dateien vor dem Build in `public` entpacken. Das reguläre Datenpaket bleibt unverändert.

```sh
(
  set -e
  mkdir -p .cache public
  curl -fL 'https://github.com/DavidIsermann/strom/releases/download/grafenberg-previews-v1/grafenberg-previews.tar.gz' -o .cache/grafenberg-previews.tar.gz
  printf '%s\n' '701642a90b74010d30c77a8ca34729485ea576dc6086a0df4c557d1ded8f1eac  .cache/grafenberg-previews.tar.gz' | shasum -a 256 -c -
  tar -xzf .cache/grafenberg-previews.tar.gz -C public
  (cd public && shasum -a 256 -c ../tools/welcome/grafenberg.sha256)
  printf '%s\n' '19d4cc9f51b145911f0f163a935adca9392a1e20bfd98884e9bb2af9142a0e9d  public/grafenberg/ufer.bin' | shasum -a 256 -c -
  node tools/welcome/check.mjs public/scenes grafenberg-day grafenberg-sunset grafenberg-dusk
  npm run build
)
```

Fehlen die neun Dateien unter `scenes/` beim Build auch nur teilweise, nutzt die App drei gezeichnete Standbilder ohne Videodownload. Die Fassaden können unabhängig davon installiert werden. `check.mjs` ohne Auswahl akzeptiert das ursprüngliche Datenpaket. Mit `--all` sind alle 16 Filme einschließlich Einstiegsfilm erforderlich.

Für neue Aufnahmen `node tools/welcome/previews.mjs grafenberg-day grafenberg-sunset grafenberg-dusk` ausführen. Die WebP-Bilder im ausgegebenen Verzeichnis mit `cwebp -q 83 "$id.jpg" -o "$id.webp"` für jede Aufnahme erstellen und vor der Übernahme die Schleifen prüfen. Die [neun Prüfsummen](grafenberg.sha256) gehören zu diesem Vorschaupaket.
