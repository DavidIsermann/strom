# Nordbrücken

```ts
import { createNorthBridges } from './nordbruecken'

const crossings = createNorthBridges({ route, bridges, spans }, ground)
scene.add(crossings.root)
crossings.setDusk(light === 'dusk') // auch bei jedem Lichtwechsel
crossings.update(camera.position.x, camera.position.z, timeSeconds)
// Beim Streckenwechsel
scene.remove(crossings.root)
crossings.dispose()
```

Die Gruppe erwartet Meter im lokalen Koordinatensystem des Fernkurses. Die Straßenachsen verlaufen von West nach Ost. Der geschlossene Kurs läuft in Fahrtrichtung. `ground(x, z)` liefert die Geländehöhe im selben System, auch unter den Brücken. Der Wasserspiegel liegt bei null. Die Daten enthalten den örtlichen Abzug von `waterLevelNHN(z)` bereits.

**Im gesamten Intervall jedes `span` nur den 3,20 m breiten Radwegbelag auf `route.y` ergänzen.** Das Modul baut die Platte 9 cm darunter, die Ränder, beide Geländer bzw. Leitplanken und die Stützen bis an die Rampenenden. Anfang und Ende sind 3D-Meter entlang der Route. Die Zuordnung erfolgt über den Bauwerksnamen. Die beiden unteren Fahrspuren in Lohausen bleiben in der Zuständigkeit des Streckenbaus. `update` vor dem ersten Bild und danach pro Frame aufrufen.

Die [blaue Stunde](../../tools/brueckenlicht/README.md) ist anfangs ausgeschaltet. `crossings.lampPositions` enthält die Mittelpunkte der Straßenleuchten in Weltmetern für den Radwegbelag.

## Vorbilder und Anpassungen

- **Flughafenbrücke** mit zwei längs stehenden V-Pylonen, 34,5 m über Fahrbahn, etwa 39 m Kopfbreite, fünf roten Viererseilgruppen pro Seite und ca. 63 m Stützabstand im Vorland. Unter den Kragarmen liegen Streben, Längsrippen und Entwässerung. Quellen sind die [Fotos und Entwurfsdaten von Grassl](https://www.grassl-ing.de/projekt/_a44_flughafenbruecke_ueber_den_rhein__62.html), [P. Wagner, S. 13–17, besonders Abb. 2–3](https://bauforumstahl.de/wp-content/uploads/2024/02/D658a.pdf#page=12) und [baukunst-nrw](https://www.baukunst-nrw.de/objekte/1412-flughafenbruecke-duesseldorf).
- **Rheinbrücke Uerdingen** mit genieteten polygonalen Zügelgurten, je sieben Hängern pro Pylonseite, durchbrochenen Portalen, 7,25 m hohem Fachwerk, westlichen Vollwandträgern und sechs östlichen Vorlandfeldern. Die Aufteilung 125 / 250 / 125 m folgt den gelieferten Stielpaaren. Quellen sind die [Fotos und historischen Zeichnungen von Industriekultur Krefeld](https://www.industriekultur-krefeld.org/index.php/rheinbruecke/), die [Bauwerksbeschreibung](https://de.wikipedia.org/wiki/Krefeld-Uerdinger_Br%C3%BCcke#Konstruktion) und die [Luftaufnahme der DEGES](https://www.deges.de/projekte/projekt/b-288-ersatzneubau-der-krefeld-uerdinger-rheinbruecke/).
- **Drehbrücke** mit ca. 70 m langem beweglichem Teil, Doppelbögen, V-Stützen, Zügeln, geschwungenen Portalen, Holzstegen und Drehkranz. Das Modell bleibt in Fahrstellung. Quellen sind [baukunst-nrw](https://www.baukunst-nrw.de/objekte/713-hafendrehbruecke-krefeld), [KuLaDig](https://www.kuladig.de/Objektansicht/KLD-328358) und die [Detailaufnahmen von Oliver Ewe](https://www.oliverewe.de/krefelder-drehbruecke-2/).

Die Konsolen in Uerdingen und die Bogenabstände im Hafen sind für den Spielradweg verbreitert. An den Rheinbrücken fährt vereinfachter, zeitgesteuerter Verkehr bis zu den Enden der gelieferten Straßenachsen. Weiterführende Straßen und der mechanische Innenausbau entfallen. Alle Geometrien und Oberflächen entstehen lokal. Die Fotos dienen ausschließlich als Referenz.

## Prüfung

`npx vitest run src/nordbruecken --maxWorkers=1` prüft Deckhöhe, Rampengrenzen, Pylonlagen, Unterführung, Sichtweiten, Verkehr und Ressourcenfreigabe. Liegt `src/long-course/index.ts` vor, prüft ein weiterer Test die statischen Dreiecke einschließlich der instanzierten Geländerstäbe gegen den 3,36 m breiten und 3 m hohen Fahrkorridor der kompletten Runde. Getestet mit Fernkurs `f38d8d4`. Die Tests verwenden ein Ersatzgelände.

Die Hauptgeometrie ist in 330-m-Abschnitte aufgeteilt. Straßenausstattung, Nahdetails und Geländerstäbe werden getrennt ausgeblendet. Fahrzeuge und Stäbe sind instanziert. Die Sichtprüfung verwendet die Entfernung zur Begrenzungskugel jedes Abschnitts und ergänzt die Frustum-Prüfung von Three.js.

Stichprobe auf `f38d8d4` mit der Kamera 1,94 m über allen Kurspunkten, 68° vertikal bei 16:9 und 10 m/s. Die Hauptkamera erfasste für das gesamte Modul maximal 64.166 Dreiecke und 19 Drawcalls. Zusammen mit einer 56 × 56 m großen Schattenkamera bei Tageslicht waren es maximal 117.762 Dreiecke und 35 Drawcalls. Gezählt wurden Instanzen und sichtbare Begrenzungskugeln. Wasserspiegelungen und die übrige Szene fehlen in dieser Abschätzung. Die Werte sind keine Bildratenmessung auf einem M1.
