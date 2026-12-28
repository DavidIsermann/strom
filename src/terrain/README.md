# Speicher für das lokale Gelände und die Uferfassaden

## Messung mit dem lokalen Release

Unter Linux liefen die drei Kurse nacheinander in Headless Chrome 159 mit
WebGL2, SwiftShader und Three.js 0.188.0. Verglichen wurde mit `8c2a5c3`.
Die Testszene enthält Gelände, Umgebungslicht und bei den Stadtrunden das
Stadtmodell. Die Grundrunde nutzt den Export `facades`, Lörick den Export
`twin`. Alle Angaben sind in MiB (1.048.576 Byte).

| Szene | JS-Pufferspeicher nach Upload, vorher → jetzt | Ersparnis JS | Freigegebene Bildquellen, RGBA8-Äquivalent | Kleinere WebGL-Geometriepuffer |
| --- | ---: | ---: | ---: | ---: |
| Grundrunde | 134,88 → 68,13 | 66,75 | 68 | 2,16 |
| Lörick | 176,47 → 106,57 | 69,90 | 68 | 2,21 |
| Fernkurs am Start | 152,86 → 151,87 | 1,00 | 29,02 | 0 |

Die JS-Spalte verwendet `Runtime.getHeapUsage().backingStorageSize` nach
Garbage Collection. Bei Bildern zählt die Probe die offene Pixelfläche.
Die Rechnung mit vier Byte pro Pixel beschreibt deren Größenordnung.
Browser und Treiber können Bildspeicher teilen, komprimieren oder auf der
GPU halten. Die Spalten lassen sich daher nicht zu einem RSS- oder
Unified-Memory-Wert addieren. Auf einem M1 wurde hier nicht gemessen.

- Die RGBA8-Feldkarten haben 3072 × 5120 bzw. 3584 × 4608 Texel.
  Nach dem Upload fallen 60 bzw. 63 MiB JS-Daten weg. Hinzu kommen vier
  Canvas-Flächen mit je 512² Pixeln und der einmalige 4096²-Fassadenatlas.
  Die XYZ- und UV-Ansichten liegen zusammen in 1.322.784 Byte. Dadurch
  halten sie die WebP-Daten und den Dateikopf von 4,60 bzw. 4,70 MiB
  nicht mehr fest. Beim Entpacken von TWN1 entsteht dafür kurzzeitig die
  kompakte Geometriekopie.
- Das Gelände teilt fünf dynamische Puffer zwischen allen Gruppen.
  In Stichproben an jedem neunten Kurspunkt brauchte es maximal 25.277
  bzw. 31.508 Vertices. Zunächst stehen 40.960 Plätze und 16-Bit-Indizes
  für unverändert 110.000 Dreiecke bereit. Damit sinkt die Belegung von
  3.824.480 bzw. 3.878.600 auf 1.561.120 Byte auf CPU und GPU. Bei Bedarf
  wächst das Netz einmalig auf die volle Kapazität mit 32-Bit-Indizes.
  Dabei werden alle alten Bindungen gemeinsam abgebaut. Texturauflösung,
  Filter, Mipmaps, Sichtweite und Dreiecksfolge bleiben gleich.
- Beim Fernkurs sind es am Start 1 MiB JS-Daten für die Detailkarte und
  Bildquellen für Horizont (1536 × 2048) und vier Nahkarten (je 1056²).
  Eine Nahkarte lag im Test zunächst außerhalb des Sichtfelds. Ihre
  4,25 MiB Bildäquivalent blieben bis zum ersten Upload verfügbar.

## Laden und Lebensdauer

Die gzip-Ausgabe fließt direkt in die endgültigen Puffer. Damit entfällt
ein zusätzliches vollständiges entpacktes Array von 90,02 bzw. 112,24 MiB.
Auf dem Fernkurs summieren sich die vier entfallenen Streifenpuffer auf
70,71 MiB. Die tatsächliche Spitze hängt davon ab, wann die
Streams, die Bilddekodierung und die Garbage Collection laufen. Die Zentimeterhöhen,
Verfeinerungsradien und dynamischen Mesh-Puffer werden während der Fahrt
weiter benötigt. Bodensampling greift ausschließlich auf die Höhen zu.

[loadField](./field.ts) lädt das Feld im Hauptfenster, damit Abbruch und
`page.route` dort greifen. Jeder komprimierte Block geht per Transfer an den
[Worker](./field.worker.ts). Dieser entpackt und dekodiert mit
[decode.ts](./decode.ts) und gibt nur die beiden fertigen Puffer zurück,
ebenfalls per Transfer. Es entsteht keine zweite Kopie des Felds. Ist der
Download schneller als das Dekodieren, warten im Worker höchstens die
komprimierten Daten, also 13,6 bzw. 15,9 MB.

Der Worker startet erst nach einer gültigen Antwort und lebt für genau ein
Feld. Erfolg, Abbruch und Fehler beenden ihn und den restlichen Download.
Fehler lehnen `createTerrain` ab, die App nutzt dann ihr Ersatzgelände.
Fehlt die Worker-Unterstützung oder sperrt der Browser das Erstellen per
`SecurityError`, läuft derselbe Dekoder mit der bereits geöffneten Antwort
im Hauptthread. `decode.ts` ist von
`field.ts` getrennt, weil Vite keine Worker bündelt, die sich selbst
importieren.

`createTerrain(options, signal, step)` gibt den Hauptthread beim Berechnen der
Verfeinerungsradien nach jeweils rund 45 ms über `await step()` frei. Gemessen
wird die verstrichene Zeit, weil der Browser keine CPU-Uhr anbietet. Die
[Übergabe](./turns.ts) liegt immer zwischen zwei Rasterzeilen oder
Streckenabschnitten. Ohne `step` läuft dieselbe Rechnung ohne Pause durch,
ebenso in `buildMesh`. Bei Abbruch endet sie an der nächsten Übergabe.

[releaseAfterUpload](./upload.ts) gilt nur für unveränderliche Texturen
einer Welt mit genau einem WebGL-Renderer. In r188 ruft
`WebGLTextures.uploadTexture` nach der Übergabe der Pixeldaten und dem
Mip-Aufbau `Texture.onUpdate` auf. Die Freigabe lässt `Texture.source`,
Versionszähler und GPU-Textur bestehen. Bei Abbau vor dem ersten Upload
greift derselbe Aufräumcode über `dispose`.

Grundmodell und Relief verwenden exakt dieselbe Atlastextur. Der
WebGL-Cache zählt die registrierten Texturobjekte pro Quelle und
Parameterkombination. Beide Materialien nutzen damit einen Eintrag,
den `twin.dispose()` einmal freigibt. Beim Fernkurs besitzt jede Kachel
nur ihre jeweilige Nahkarte. Die gemeinsame Übersicht und die Detailkarte
bleiben bis zum Abbau der gesamten Fläche gebunden. Ein Shaderwechsel
kann sie erneut binden. Keine Texturklone,
nachträglichen `texture.needsUpdate`-Aufrufe oder Wiederverwendung dieser
Quellen mit einem anderen Renderer einführen. Nach Kontextverlust baut
die Hauptapp die Welt mitsamt ihren Texturen neu auf.

## Nachprüfen

Die Browserprobe liest standardmäßig `~/.cache/strom-assets` und die vier
JPEGs unter `~/.cache/strom-relief/materials`. Für andere Standorte
`STROM_ASSETS` und `STROM_MATERIALS` setzen. Der Vergleich lädt die drei
Module des Basisstands per `git show` in den Vite-Build im Speicher.

```sh
npm run typecheck
npx vitest run --maxWorkers=1 src/terrain src/twin src/fernrelief
BASELINE=8c2a5c3 node src/terrain/verify.mjs
node src/terrain/verify.mjs
```

[Die Probe](./verify.mjs) erfasst pro Kurs die Werte vor dem ersten Bild,
nach dem Zeichnen und nach explizitem Upload noch verdeckter Karten.
Sie prüft die Bodenhöhe, die Bildprüfsumme bei erneutem Zeichnen nach
Materialaktualisierung und den Rückgang der Three.js-Zähler für Geometrien
und Texturen auf null. Die ausgegebenen `hash`-Werte waren auf demselben
Rechner bei allen drei Ansichten zwischen Basisstand und Änderung gleich.
In einem separaten Test blieb die Prüfsumme der Grundrunde nach erzwungenem
Kontextverlust und vollständigem Neuaufbau identisch. Der Vergleich der
dekodierten Höhen und RGBA-Werte beider Stadtrunden sowie der Höhen aller
12.288 Fernkurskacheln mit dem Ausgangsstand ergab bytegleiche Puffer.

Die Release-Tests für Streckenpassung und Geometrie liegen unter
[terrain](../../tools/terrain/cache.test.mjs), [twin](../../tools/twin)
und [fernrelief](../../tools/fernrelief). Der Standardfilter von Vitest
erfasst den ersten Test als `.mjs` derzeit nicht. Für die isolierte Prüfung
eine temporäre Konfiguration mit `test.include = ['tools/terrain/cache.test.mjs']`
verwenden und `TERRAIN_CACHE` auf das Verzeichnis mit beiden Binärdateien setzen.

## Hochwassermauer am Rheinwerft

Gelände und Werft erhalten dieselbe Fahrerposition auf dem Streckenzug.
[wallReach](./wall.ts) berücksichtigt für jede Mauerstation die entferntesten
Stützpunkte aller Streckenabschnitte, von denen aus die Werft eingeblendet
sein kann. Werft und Gelände verwenden dieselbe [Sichtweite und denselben
Bezugspunkt](../quayside/sections.ts). Der größte Abstand zwischen zwei
geraden Abschnitten liegt an einem Paar ihrer Endpunkte. Zum Schutzradius kommen die halbe Diagonale
der jeweiligen Rasterstufe und die Blendbreite. So ist der Mauerfuß bereits
beim Einblenden frei. Bei einem frei beweglichen Geländefokus außerhalb der
Strecke müsste die Berechnung auch dessen Bewegungsbereich einbeziehen.

[mesh.ts](./mesh.ts) speichert dichte Kacheln bis zum nächstmöglichen
Wechsel ihrer Unterteilung. Die kleinste Entfernung zu einem geprüften
Teilungskreis begrenzt die Wiederverwendung auch nach Richtungswechseln.
Indizes werden beim Kopieren an die neue Pufferposition angepasst.
Höhen, Normalen und der laufende Übergang im Shader bleiben gleich.
Eingaben für das Netz müssen während seiner Lebensdauer unverändert bleiben.
