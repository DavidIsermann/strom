# Stein, Pflaster und Kaimauer

[bake.py](bake.py) rendert die eigenen Materialfunktionen aus [stone.glsl](stone.glsl) per ModernGL und EGL unter Linux. Jede Kachel hat eine Farbkarte in sRGB und eine lineare Normalenkarte im Tangentenraum. Die App kann die WebP-Dateien direkt verwenden. Die drei Materialien am unteren Rheinwerft haben zusätzlich einen Pfad für GPUs mit `WEBGL_compressed_texture_astc`.

## Lokaler Bau unter Linux

Zur Umwandlung braucht man NumPy, Pillow und den Kommandozeilenencoder [Arm astcenc](https://github.com/ARM-software/astc-encoder). Die sechs Eingaben sind die WebP-Dateien aus `quay` im lokalen Datenpaket. Beispiel für einen separat entpackten Encoder im Suchpfad.

```sh
python tools/materials/blocks.py ~/.cache/strom-assets/quay ~/.cache/strom-atelier/blocks --encoder astcenc --quality medium --jobs 2
```

Der Encoder filtert die Farbmipmaps in linearem Licht und normiert die gemittelten Normalen. Das Skript spiegelt jede Eingabe einmal in Y wie der WebGL-Bildlader. Jede RBA1-Datei enthält einen Acht-Byte-Kopf mit dem ASCII-Kürzel, der kleinen Byte-Reihenfolge für die 16-Bit-Kantenlänge 2048, einem Byte für die Art (0 Farbe, 1 Normalen) und der Blockkante 4. Es folgen zwölf ASTC-Ebenen, absteigend bis 1 × 1 Pixel. Die kleinsten beiden Ebenen belegen jeweils einen vollständigen 16-Byte-Block.

Die geprüften Ausgaben liegen im Datenpaket neben den WebP-Dateien unter `quay/*-astc.bin`. Nach einer Neuberechnung nur die gewollten Prüfsummen in [assets.sha256](../../scripts/assets.sha256) erneuern und mit `npm run assets:sync` zum Mac holen. Die Binärdateien bleiben außerhalb des Repositories.

## Kontrolle auf Apple Silicon

```sh
npm run assets:check
npx vitest run src/world/blocks.test.ts src/world/initialMaps.test.ts
node tools/materials/verify.mjs
```

Die Browserprüfung rendert beide Varianten im selben WebGL2-Kontext. Sie prüft die tatsächlichen WebGL-Speicherformate, liest den Farbwert jedes Pixels auf fünf Ebenen pro Karte und vergleicht ihn mit der WebP-Referenz. Ein gefülltes schwarzes Ersatzbild oder ein Farbraumfehler darf dabei nicht unbemerkt bleiben. Der Schwellwert liegt bei 27 dB PSNR. Die sechs GPU-Texturen belegen zusammen rechnerisch rund 32 MiB statt 128 MiB im RGBA8-Format mit Mipmaps. Der lokale Download ist dafür größer. Diese Werte betreffen nur die sechs Karten, der Treiber sowie die übrigen Modelle und Renderziele belegen weiteren Speicher.

[Der Lader](../../src/world/blocks.ts) verwendet dieselben Blockdaten direkt als Ansichten im Speicher. Er gibt die CPU-Daten nach der Übertragung oder beim vorzeitigen Schließen der Szene frei. Der Renderer baut nach einem Kontextverlust die Szene vollständig neu auf. Bei fehlender Erweiterung, defektem Dateikopf oder unvollständiger Mipkette bleibt der WebP-Pfad verfügbar.
