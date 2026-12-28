# Ersatzgelände am Rhein

[createFallback](../ground.ts) erzeugt für alle drei Kurse eine gemeinsame Oberfläche für beide Ufer. Sie verwendet die lokalen Meterkoordinaten der Strecke. Das Höhenmodell ist synthetisch und benötigt keine Cache-Dateien. Die DGM1-Lader bleiben unverändert.

## Fahrbahn und Ufer

- [grid](grid.ts) teilt rechtwinklige Dreiecke an ihren Hypotenusen. Ein Mittelpunkt erzwingt die nötigen Teilungen auf beiden Seiten der Kante, auch an Kachelgrenzen. Die Höhenabfrage folgt denselben Teilungen und interpoliert die gerenderten Float32-Höhen. Dadurch schließen Bankette, Fundamente und Baumfüße an die sichtbare Oberfläche an.
- [relief](relief.ts) erfasst jedes Streckensegment samt Rundenschluss mit 3,5 m Rand. In diesem Bereich liegen die Dreiecke in höchstens 8 m großen Rasterzellen. Jeder Eckpunkt eines berührten Dreiecks liegt also höchstens `3,5 + 8√2` Meter vom Segment entfernt. Bis dahin begrenzt die entlang der Steigung fortgesetzte Fahrbahnebene alle Eckhöhen auf mindestens 13 cm unter der Fahrbahn. Diese Schranke gilt durch lineare Interpolation für das gesamte Dreieck.
- Alle lokalen Segmente tragen zur Obergrenze bei. So bleibt bei Überführungen der untere Weg frei. Nur ebenerdige Abschnitte formen das Gelände. Die Höhe geht zwischen 15 und 95 m Abstand weich in die umliegende Ebene über.
- Das Ufer folgt dem vorzeichenbehafteten Abstand zum Rhein. An engen Stellen wird die Böschung schmaler und das Netz feiner, am Kai bis auf 1 m. [material](material.ts) mischt Wiese, Stein und Pflaster entlang der Böschung. Fehlen die lokalen Texturen, werden die Ersatztexturen im Speicher erzeugt.

[plantBanks](../planting.ts) prüft in beiden Stadtvarianten auch mit DGM1 den Kronenraum gegen alle nahen Streckenabschnitte. Bei Änderungen der Baumformen, ihrer Skalierung oder des Winds die Radien beider Detailstufen erneut prüfen.

## Prüfung

```sh
npx vitest run src/world/fallback --maxWorkers=1
STROM_FALLBACK=1 npx vitest run tools/clearance/live.test.ts --maxWorkers=1 -t 'offline scene'
STROM_ASSETS="$HOME/.cache/strom-assets" npx vitest run tools/clearance --maxWorkers=1
```

Die kleinen Tests prüfen unter anderem die tatsächlichen Dreiecke an früheren Überdeckungen und beiden Unterführungen der Flughafenbrücke. Der [Szenentest](../../../tools/clearance/README.md) prüft die vollständigen Fahrerkorridore und meldet die Kamerabahnen separat.
