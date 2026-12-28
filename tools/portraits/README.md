# Porträts am Rheinufer

Das optionale Paket wird unter Linux in einem externen Cache gebaut.
Verwendet werden ausschließlich die freigegebenen [CC0-Modell- und Texturdaten
von MakeHuman](https://static.makehumancommunity.org/about/license.html) aus dem
[Projektarchiv](https://github.com/makehumancommunity/makehuman) und dem
[Systempaket](https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip).
[sources.py](sources.py) prüft Lizenzköpfe, Commit und Prüfsumme. Die Zusammenstellung,
die Augenhöhe, die Überleitung zum Trikot, die Anpassung von Haaren und Hals,
die Schattierung und das Dateiformat sind für Strom entwickelt.

## Reproduktion

Mit Python 3.12, einer virtuellen Umgebung und EGL ab OpenGL 4.3 im Projektordner:

```sh
python -m pip install numpy Pillow moderngl glcontext
python tools/portraits/sources.py ~/.cache/strom-atelier/vendor
python tools/portraits/bake.py ~/.cache/strom-atelier/vendor ~/.cache/strom-assets/portraits/heads.bin --views 192
```

Der zweite Befehl lädt das Originalpaket und die benötigten Morphziele.
Der dritte Befehl schneidet je Variante ausschließlich Kopf und Hals aus, passt Augen,
Haare, Augenbrauen und Wimpern an und rechnet auf der GPU 192 Tiefenbilder pro Variante.
Mit `--proof` und einem Verzeichnis außerhalb des Projekts entstehen lokale Kontrollbilder.
Auf dem Mac genügt danach `rsync -az host:.cache/strom-assets/portraits/ public/portraits/`.
Die großen Quelldateien, das Paket und Renderbilder bleiben außerhalb von Git.

## Laufzeit

RHP1 enthält in einem Gzip-Strom acht Modelle mit je einem WebP-Atlas, den Werten
für die Helligkeit an jedem Scheitelpunkt, Referenzfarbe, Normalen, UV-Koordinaten
und Bewegungen von Lidern und Mund. Die Lage ergibt sich aus dem Kopf- und
Rückengelenk der gleichen Figur. Die Instanzen der höchstens acht nächsten Personen
teilen die Posen der vorhandenen Körper. Die dekodierten Quellbilder werden direkt
nach dem Upload freigegeben. Ohne den lokalen Cache werden die im Code modellierten
Köpfe verwendet. Diese dienen auch auf größere Entfernung als vereinfachte Modelle.
Die Modelle sind fiktional. Sie stellen keine konkreten Personen dar.

Die Generatoren schwenken längere Strähnen um den Kopf und halten die Sicht
auf die Augen frei. Die Farbkorrektur der Iris erhält den Alphakanal des
ursprünglichen Hornhautmodells. Beim Aufbau des Atlasses werden die
Gesichtskoordinaten auf die UV-Fläche abgebildet. So bleiben Sommersprossen
und Bartschatten an den richtigen Stellen, auch bei einer veränderten Mimik.
Die kleinen Blickbewegungen folgen der Simulationszeit. Beim Pausieren und
bei einem Wechsel der Detailstufe bleibt die Blickrichtung erhalten.
