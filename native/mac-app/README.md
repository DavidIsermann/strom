# Strom.app für Apple Silicon

Ein Doppelklick auf `Strom.app` öffnet [das Training](http://localhost:5190) im normalen Google Chrome. Verwende weiterhin dasselbe Chrome-Profil. Der Start über Launch Services übergibt nur die URL. Chrome entscheidet bei mehreren Profilen, welches sie öffnet. Fahrten, Zwischenstände und Web-Bluetooth-Freigaben bleiben im jeweiligen Browserprofil.

Über das Fahrrad in der Menüleiste kannst du das Training erneut öffnen oder Strom beenden. Lass den Tab während der Fahrt geöffnet. **Erst speichern, dann beenden.** Vor dem Stoppen des eigenen Servers fragt die App nach. Chrome und ein bereits vorgefundener Server laufen weiter. Bei der ersten Mac-Suche kann macOS nach der Bluetooth-Freigabe fragen.

## Einmalig lokal bauen

Für macOS ab 13 auf Apple Silicon mit Xcode Command Line Tools und Node.js ab 22.12. Beim Start benötigt die App nur Google Chrome. Node.js liegt im Paket. Lässt es sich nicht starten, prüft sie der Reihe nach `~/.local/bin/node`, `/opt/homebrew/bin/node`, `/usr/local/bin/node` und die Homebrew-Pfade `/opt/homebrew/opt/node@{24,22}/bin/node`.

Im Projekt mit dem bereits getesteten Web-Build und dem dazugehörenden [BLE-Helfer](../mac-ble/) ausführen. Falls der Helfer fehlt, vorher einmal `bash native/mac-ble/build.sh` ausführen. Die festgelegte Node.js-Fassung lädt `runtime.mjs` einmalig von nodejs.org nach `.cache/runtime` und prüft sie gegen die hinterlegte Prüfsumme.

```sh
node native/mac-app/runtime.mjs
node native/mac-app/build.mjs .cache/abnahme
```

Das Argument ist der Pfad zum fertigen Web-Build. Ohne Argument gilt `STROM_DIST`, sonst `dist` im Projekt. Die Ausgabe nennt das fertige Paket unter `.cache/strom-app-XXXXXX/Strom.app`. Im Finder lässt sich der Pfad mit ⇧⌘G aufrufen. Jeder Bau erhält ein neues Verzeichnis. Das Skript installiert, öffnet und ersetzt keine App.

- Der Bau übernimmt den gesamten gewählten Ordner samt Medien und 3D-Paketen nach `Contents/Resources/dist`. Nur einen vertrauenswürdigen, rein öffentlichen Build angeben. Links, versteckte Einträge, unbekannte Dateitypen und typische private Exporte führen zum Abbruch. Die Dateinamenprüfung erkennt keine in öffentlichen Dateien eingebetteten persönlichen Daten.
- Aus dem Projekt des Bauskripts stammen `scripts/start.mjs`, `scripts/ble-bridge.mjs`, `.cache/strom-ble` und das Icon aus `public/strom.svg` (bis 48 Pixel aus `public/strom-klein.svg`). Die relativen Pfade bleiben im Paket erhalten. Der Bau prüft den Helfer, signiert die App lokal ad hoc und prüft die Signatur. Keine Notarisierung oder automatische Aktualisierung.
- Das Paket läuft auch außerhalb des Checkouts. Bei Änderungen erneut bauen. Eine laufende App erst nach der Fahrt beenden, bevor du sie verschiebst oder zu einer anderen Fassung wechselst.

- `Contents/Resources/node` enthält das offizielle Node.js mit seiner eigenen Signatur und Lizenz. Für eine neue Fassung Version und beide Prüfsummen in [runtime.mjs](runtime.mjs) ändern.
- [licenses.mjs](licenses.mjs) legt unter `Contents/Resources/Lizenzen` die Lizenztexte und `Strom-Kartendaten.zip` ab. Das Archiv ist das Angebot der aus OpenStreetMap abgeleiteten Daten nach der ODbL. Es enthält alle Tabellen und Koordinatenlisten unter `src`. Neue Kartendaten in anderen Dateien dort ergänzen. In der App führt **Lizenzen und Kartendaten** im Menü dorthin.

## Weitergeben

```sh
node native/mac-app/dmg.mjs .cache/strom-app-XXXXXX/Strom.app
```

Das Skript legt `Strom-<Version>.dmg` samt SHA-256 neben die App. Im Image liegen Strom, ein Verweis auf „Programme“ und [die englische Anleitung](<Read me first.txt>). Die App ist nicht notarisiert. Auf einem anderen Mac muss sie beim ersten Start unter **Datenschutz & Sicherheit** freigegeben werden. Vor einer Veröffentlichung diesen Weg einmal auf einem fremden Mac prüfen, einschließlich der Bluetooth-Suche durch den mitgelieferten Helfer. Die [Produktseite](../../produkt/) beschreibt dieselben Schritte.

## Start und Fehler

Die App prüft per `HEAD` auf IPv4 den Status 200, HTML, `X-Strom: local-v1` und die Fassung in `X-Strom-Version`. Sie folgt keinen Weiterleitungen und bricht auch bei einem belegten IPv6-Loopback auf Port 5190 ab. Die Kennung schützt vor einer Verwechslung mit anderen Diensten. Ein absichtlich nachgeahmter Server kann dieselbe Kennung liefern.

Die Fassung ist der SHA-256 über `scripts/start.mjs`, `scripts/ble-bridge.mjs`, `dist/index.html` und, wenn vorhanden, `dist/entdecken/index.html` in dieser Reihenfolge. Der Server merkt sich beim Start seine Skripte und liest beim Versionsvergleich beide Einstiegsseiten neu. Ein alter Prozess fällt deshalb auch dann auf, wenn er bereits die neue Oberfläche ausliefert. Die App berechnet den Wert aus ihrem Paket, `npm start` aus dem Projekt. Es gibt keine Versionsnummer zu pflegen.

- **Gleiche Fassung** – der laufende Server wird weiterverwendet, auch aus einem anderen Ordner mit identischem Inhalt oder nach einem neuen Web-Build im selben Ordner.
- **Ältere oder andere Fassung** – Strom öffnet Chrome nicht und nennt die Schritte. Erst speichern, die bisherige Fassung an ihrem Startort beenden, dann neu starten. Server ohne `X-Strom-Version` zählen dazu. Strom beendet den gefundenen Prozess nicht und wechselt nicht auf einen anderen Port.

Schon ein geänderter Kommentar in den Skripten ergibt eine andere Fassung. Der Vergleich erfasst keinen anderen BLE-Helfer und keine ausgetauschten Medien ohne neue `index.html`.

Bei freiem Port startet die App aus ihren Ressourcen `node scripts/start.mjs --no-build --no-open` und wartet auf die Bestätigung, bevor sie Chrome öffnet. Für einen erneuten Versuch dient **In Chrome öffnen** im Menü.

## Isoliert prüfen

```sh
bash native/mac-app/test.sh
```

Der Test baut ein temporäres Paket unter `.cache`, verschiebt es, vergleicht die Kopien und prüft die Signaturen nach Entfernen der Testquellen. Simulierte HTTP-Antworten und ein Node-Prozess ohne Netzwerk prüfen Start, Wiederverwendung und Beenden. Weder Strom.app noch Chrome, Bluetooth oder ein echter Server werden gestartet.
