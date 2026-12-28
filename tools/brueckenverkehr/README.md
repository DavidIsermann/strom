# Verkehr auf den Rheinbrücken

Die beiden Brückenmodule liefern ihre eigenen Fahrbahnkanten, Höhen und Fahrstreifen an [den gemeinsamen Verkehr](../../src/brueckenverkehr/flow.ts). Die Stadtbahn bleibt im Stadtmodul. Das lokale Fahrzeugkoordinatensystem zeigt mit +X nach vorn. Die Objekt- und Funktionsnamen bleiben erhalten.

## Fahrbetrieb

Jede Spur hat ein eigenes Tempo und 32 deterministisch versetzte Plätze. Modell, Farbe und Abstand hängen am Platz. Der Versatz beträgt höchstens ein Viertel des mittleren Abstands nach vorn oder hinten. Dadurch bleibt beim Periodenwechsel mindestens der halbe Abstand frei, gemessen von Fahrzeugmitte zu Fahrzeugmitte. Die Simulationszeit legt die Position direkt fest, auch nach einem Sprung.

| Fahrbahn | mittlere Abstände von innen nach außen in m | Geschwindigkeit in m/s |
| --- | --- | --- |
| A44 | 255 / 187 / 137 | 31,7 / 27,65 / 23,6 |
| Uerdingen | 153 | 13,6 |
| Rheinknie | 287 / 227 / 176 | 15,8 / 14,2 / 12,6 |
| Oberkassel und Theodor-Heuss | 287 / 176 | 15,8 / 14,2 |

Die Abstände sind gestalterische Annahmen. Fahrzeuge bleiben auf ihrer Spur. An den Enden der modellierten Fahrbahn ist eine Sekunde für den Übergang vorgesehen. Am Sichtweitenrand erfolgt der Übergang über 80 m. Eine gemeinsame Pixelmaske blendet Karosserie, Glas und Leuchten zusammen aus. Jenseits der Widerlager gibt es keine simulierten Anschlussstraßen.

## Darstellung

Vorder- und Hinterachse folgen den Sehnen der tatsächlichen Decksegmente einschließlich der zusätzlichen Nähte am Radweg. Die gemeinsame [Fahrzeuggeometrie](../../src/brueckenverkehr/vehicle.ts) trennt Lack und Glas von Reifen, Metall und Linsen. Nur die beiden Fahrzeuggruppen verwenden Instanzfarben. Damit bleiben die übrigen Varianten des Brückenmaterials und der vorhandene Lichtatlas für die blaue Stunde erhalten.

Beide Gruppen teilen sich einen instanzierten [Kontaktschatten](../../src/brueckenverkehr/contact.ts). Er benötigt einen zusätzlichen Zeichenaufruf im Hauptbild und keine Textur. Für die vorhandene Schattenkarte wird mit denselben Transformationen ein vereinfachter Körper aus 36 Dreiecken je naher Instanz gezeichnet. Die detaillierten Modelle nehmen am Schattenpass nur als Empfänger teil. Die Stadt- und Nordbrücken entsorgen ihre jeweiligen Ressourcen über die bisherigen Wege.

## Nachprüfung

```sh
npm run typecheck
npx vitest run tools/brueckenverkehr src/bridges src/nordbruecken src/flusslicht --maxWorkers=1
STROM_ASSETS=public npx vitest run tools/encounters/ride.test.ts -t 'checks both directions of traffic' --maxWorkers=1
STROM_ASSETS=public STROM_FALLBACK=1 npx vitest run tools/clearance/live.test.ts --maxWorkers=1
```

Der [Fahrzeugtest](traffic.test.ts) misst Kontakt gegen die Asphalt-Dreiecke und überprüft Fahrtrichtung, Spurraum und zeitliche Übergänge. Er beobachtet jede Brückenmitte zehn Minuten und beide Enden je eine Minute in Schritten von 100 ms. Die Sichtprüfung zählt Fahrzeugmitten im horizontalen Cockpitwinkel bei 16∶9 bis 115 m vor dem Rad. Verdeckungen durch Leitplanken, Tragwerk oder andere Autos müssen zusätzlich im gerenderten Bild geprüft werden.

| A44 bei km 5,2–5,9 | Fahrzeuge im Mittel vor / nach der Änderung | längste Lücke in s vor / nach der Änderung |
| --- | --- | --- |
| 5 m/s | 1,66 / 3,25 | 5,04 / 0,70 |
| 7 m/s | 1,61 / 3,27 | 6,40 / 2,30 |
| 12 m/s | 1,69 / 3,24 | 2,33 / 0,00 |

Ausgangsstand `78dae8f`. Pro Geschwindigkeit wurden 1.000 Positionen mit der Standbilduhr `24 + Strecke / Geschwindigkeit` ausgewertet. An den fünf Brücken lagen 53.384 Reifenproben zwischen 11,7 mm unter und 0,7 mm über der Asphaltoberfläche. Der kleinste beobachtete Abstand auf derselben Spur betrug rund 88 m von Mitte zu Mitte. Die Messung an der Oberkasseler Brücke erfolgt auf Deckhöhe. Die Radstrecke selbst unterquert sie.

## Standbilder

Für eigene Standbilder in einem isolierten Chrome-Profil stehen in [tools/rides](../rides/run.mjs) unter anderem `CAMERA=cockpit`, `LIGHT=day` bzw. `LIGHT=dusk` und `STATIONS` zur Verfügung. Die reguläre Standbilduhr zeigt auf `long` bei 5360 m einen überholenden Transporter. Für gezielte Vergleiche bei nahen Vorbeifahrten wurden in einer lokalen Kopie des Testlaufs die folgenden Simulationszeiten für beide Versionen und Lichtstimmungen festgehalten.

| Route | Station in m | Simulationszeit in s |
| --- | --- | --- |
| long | 5235 / 5360 / 5493 / 5640 / 18346 | 576,10714 / 789,71429 / 808,71429 / 663,26429 / 2720,05714 |
| city | 2864 / 2959 / 6026 | 286,49286 / 446,71429 / 1019,05714 |

Die 16 Bildpaare bei 1536 × 864, DPR 1 und hoher Qualität ergaben je Gesamtbild 0 bis 2 zusätzliche Zeichenaufrufe und eine Änderung der Dreieckszahl um −1,91 % bis +3,26 %. Gemessen wurden die Renderer-Zähler im zweiten Bild nach dem Sprung. Chrome mit SwiftShader eignet sich hier für den Bildvergleich und die Zähler, für Bildraten auf echter Hardware ist eine eigene Messfahrt nötig.
