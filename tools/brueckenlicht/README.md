# Brücken in der blauen Stunde

[Stadtbrücken](../../src/bridges/index.ts) und [Nordbrücken](../../src/nordbruecken/index.ts) liefern jeweils eine `BridgeStage`. Nach dem Aufbau und bei jedem Wechsel `stage.setDusk(light === 'dusk')` aufrufen. Vor dem ersten Einschalten und nach `setDusk(false)` bleiben die Materialien für Tag und Sonnenuntergang aktiv. `update` und `dispose` werden wie bisher aufgerufen.

## Anschluss an den Radweg

`stage.lampPositions` ist direkt nach dem Aufbau ein `readonly { x: number, y: number, z: number }[]`. Die Punkte liegen in Weltmetern in der Mitte des Leuchtglases. Sie enthalten beide Straßenseiten, einschließlich der Kabeldurchhänge am Rheinknie, der geschwungenen Masten der Nordbrücke und der äußeren Hafenlaternen. Pylonlichter, Fahrzeuge und Stadtbahn sind ausgenommen.

Beim Bau der Radwegoberfläche die Punkte einmal auf die benachbarten Streckenabschnitte projizieren. Die Höhenlage mitprüfen, damit die Wege unter der Brücke dunkel bleiben. Im Modell liegen die Köpfe ungefähr 6 bis 10 m über der Fahrbahn. Die Lichtkarte der Brücken hat je Leuchte einen weichen elliptischen Abfall mit Halbachsen von 23 m längs und 13 m quer. Für einen passenden Verlauf bei Abstand `s` längs und `d` quer kann der Radweg `max(0, 1 - (s/23)² - (d/13)²)⁴` verwenden. Der Anteil auf dem Radweg und das Spiegelbild im Rhein sind Sache der jeweiligen Renderer.

## Licht und Fernwirkung

Die [Lichtkarte](../../src/bridges/dusk.ts) markiert beim Bau zusammenhängende Bereiche der vorhandenen Geometrie. Beim ersten Einschalten erzeugt sie je Stage eine gemeinsame sRGB-Textur und einen zusätzlichen Satz UV-Koordinaten für die betroffenen Meshes. Die warme Straßenbeleuchtung fällt auf die nach oben gerichteten Flächen der Brücke. Die Pylone erhalten separate Helligkeitsverläufe. Die Rücklichter und Scheinwerfer der Fahrzeuge sowie Fenster und Anzeige der Stadtbahn benutzen die vorhandenen Instanzen.

[Additive Lichtpunkte](../../src/bridges/glints.ts) überblenden den Übergang in die Ferne. Die Leuchtstärke fällt mit der Entfernung, die Stahlprofile verdecken rückseitige Punkte. Die fernen Masten und die durchhängenden Tragseile der Leuchten bleiben als schwache Linien stehen, wenn das detaillierte Straßenmobiliar ausgeblendet wird. Die blaue Stunde verwendet keine zusätzlichen Szenenlichter, Schattenkarten oder Vollbilddurchläufe. Das Umschalten nach dem ersten Aufbau tauscht Materialreferenzen und schaltet die Sichtbarkeit um. Beim Streckenwechsel gibt die Stage ihre Ressourcen frei.

## Kosten und Prüfung

Messstand mit den Strecken aus `1a5575d` und Three.js 0.188.0. Vor dem ersten Einschalten entstehen nur CPU-Daten zu den Bauteilen und Standorten. Tag und Sonnenuntergang benötigen keine zusätzlichen Draw Calls. In der blauen Stunde kommt bei den markierten Meshes ein linear gefilterter Zugriff auf die Emissionskarte hinzu. Beim Zurückschalten bleiben die einmal angelegten Puffer bis zur Entsorgung erhalten.

| Runde | Straßenleuchten | zusätzliche Draw Calls pro Sicht | Geometrie für die Ferne | zusätzliche Puffer inkl. Textur |
| --- | ---: | ---: | --- | ---: |
| Rheinrunde | 224 | bis 2 | 298 Punkte, 456 Linien | 1,64 MiB |
| Löricker Runde | 224 | bis 2 | 298 Punkte, 456 Linien | 1,64 MiB |
| Große Rheinschleife | 22 | bis 2 | 4 Punkte am Flughafen, 6 im Hafen, 16 in Uerdingen | 1,56 MiB |

Die Größen zählen die Rohdaten der UV-, Punkt- und Linienattribute sowie eine 768 × 336 Pixel große RGBA8-Textur ohne Mipmaps je geladener Stage. Die Nordbrücken schalten ihre Punkte mit der jeweiligen Gruppe. Die Sichtweiten der beiden Krefelder Brücken überschneiden sich. Die Zahl der Dreiecke ändert sich auf keiner Strecke.

```sh
npx vitest run src/bridges src/nordbruecken --maxWorkers=1
npm run typecheck
```

Der [Lichttest](../../src/bridges/dusk.test.ts) ordnet alle 246 Köpfe ihrem Leuchtglas zu und prüft Abschattung der Fahrbahnunterseite, Abfall des Lichts, Sichtweiten, Materialwechsel und Entsorgung. Beim lokalen Vergleich mit dem Ausgangsstand stimmten Indizes, bisherige Vertexattribute, Materialwerte, Texturdaten und sichtbare Fahrzeuginstanzen vor und nach dem Umschalten überein. Bei unveränderter Umgebungsbeleuchtung und Kamera am Burgplatz waren die beiden Aufnahmen vor dem Einschalten und nach dem Ausschalten bytegleich. Bei bereits erfasster Flussspiegelung benötigte die Testszene 51 Draw Calls ohne Brückenlicht und 53 mit Licht, jeweils bei 169.047 Dreiecken. Sichtprüfung unter Linux in Chrome mit SwiftShader bei 850 × 500 Pixeln, dem HDR-Film für Tag und simuliertem Dämmerungslicht. Der getrennte Aufbau für die Sichtprüfung verwendete auf dem Fernkurs das Ersatzgelände. Bildrate und Metal sind damit nicht geprüft.

## Bildreferenzen

Die Aufnahmen dienen als visuelle Referenz. Alle Texturen und Lichteffekte entstehen im Spiel. Lichtstärke, Farbtöne, Abstände der Pylonleuchten und Betriebszustand sind gestalterische Annäherungen.

- Am Rheinknie sitzt die bernsteinfarbene Reihe auf der Außenseite der Stiele. Vom Ufer ist jeweils die zugewandte Reihe zu sehen. Referenzen sind [Dirk Eubel, Rheinkniebrücke at night](https://commons.wikimedia.org/wiki/File:Rheinkniebr%C3%BCcke_at_night.jpg) (CC BY-SA 2.0) und [Cristian Bortes, Nacht in Düsseldorf](https://commons.wikimedia.org/wiki/File:Nacht_in_D%C3%BCsseldorf.jpg) (CC BY 2.0). Das [Panorama von Matthias Bojar](https://commons.wikimedia.org/wiki/File:Panorama_D%C3%BCsseldorf_bei_Nacht.jpg) (CC BY-SA 4.0) zeigt auch die dunkle Silhouette mit roten Spitzen.
- Für die feinere Reihe auf dem Oberkasseler Einzelpylon und die Straßenleuchten vom Burgplatz aus diente [Johannes Reimer, Düsseldorf Innenstadt (1)](https://commons.wikimedia.org/wiki/File:D%C3%BCsseldorf_Innenstadt_(1).jpg) (CC BY 4.0) als Vorbild.
- Die niedrigen V-Pylone der Flughafenbrücke tragen im Spiel nur die vorhandenen roten Hindernisleuchten. Die bewusst freie Fahrbahnsilhouette folgt der [Ansicht von Walter Koch](https://commons.wikimedia.org/wiki/File:Flughafenbr%C3%BCcke_komplett.jpg) (CC BY-SA 2.0 DE).
- Die warmen Portal- und Außenleuchten im Hafen orientieren sich an [Tom Kurpjuweit, Drehbrücke Krefeld DRI](https://commons.wikimedia.org/wiki/File:Drehbr%C3%BCcke_Krefeld_DRI.jpg) (CC BY-SA 2.0 DE). In Uerdingen und an der Theodor-Heuss-Brücke geben die vorhandenen Leuchten und die dokumentierten Bauwerksmodelle die Positionen vor.
