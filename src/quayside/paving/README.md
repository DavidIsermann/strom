# Asphalt am unteren Rheinwerft

`createQuay(course)` bindet die Fläche über `lowerWalk({ first, last, at })` ein.
Die Gruppe enthält weiterhin das schattenempfangende Mesh `Unteres Rheinwerft`.
Es benötigt weder eine Aktualisierung pro Bild noch einen zusätzlichen Download.
Der vier Meter breite Korridor für die Fahrt bleibt für die Fußgängerplanung
erhalten. Die zwei symmetrischen dunklen Streifen der vorherigen Fassung entfallen.

## Bezug zu Düsseldorf

- Die [Ansicht von der Freitreppe](https://www.komoot.com/de-de/highlight/478380)
  zeigt eine hellere Zone am Treppenfuß und einen durchgehenden grauen Belag.
  Im [Gegenblick auf die Stufen](https://dynamic-media-cdn.tripadvisor.com/media/photo-o/16/0b/85/ce/schody-renu.jpg?h=-1&s=1&w=1200)
  erkennt man unregelmäßige Nähte und flache Senken.
- An den [Tischen der Kasematten](https://www.lokalbuero.com/2021/05/26/die-aussengastronomie-zu-pfingsten-die-kasematten-ziehen-bilanz/)
  sind die feine Körnung und vereinzelte helle Einschlüsse gut sichtbar.
  Die [Ansicht parallel zum Geländer](https://www.stadtpfade-reisen.de/kasematten-duesseldorf/)
  zeigt einen leicht abgesetzten, längs erneuerten Abschnitt.
- Die [Stadt Düsseldorf](https://www.duesseldorf.de/aktuelles/news/detailansicht/newsdetail/stadtentwaesserungsbetrieb-ist-teil-von-fortunas-sondertrikot-altstadt)
  beschreibt Radschlägerdeckel in der Altstadt. Als Formreferenz dient eine
  [Nahaufnahme des Gussreliefs](https://www.evangelisch.de/inhalte/202613/23-06-2022/duesseldorf-will-den-kirchentag).
  Das vereinfachte Figurenpaar, die Schrift und die Einfassung entstehen lokal in
  [iron.ts](iron.ts). Maße, Positionen der Deckel und Ausbesserungen sind gestalterische
  Annahmen. Die Fotos dienen ausschließlich als Sichtreferenz.

## Modell und Kosten

Die Streckenkoordinaten in Metern laufen am Burgplatz von negativen zu positiven
Werten. Die Mitte des Wegs folgt den Querschnitten des Kurses. Der äußere Streifen
gleicht die schräg dazu verlaufende Uferkante aus. Die Kante der untersten Stufe
liegt wie in [burgplatz.ts](../burgplatz.ts) bei −3,72 m. Ändert sich die Treppe,
muss auch `apron` in [index.ts](index.ts) angepasst werden.

[material.ts](material.ts) erweitert das Standardmaterial von Three.js r188.
Körnung und Verwitterung stammen aus der deterministischen
[Deichweg-Textur](../../deichweg/grain.ts). Zwei gegeneinander gedrehte Abtastungen
in Weltkoordinaten entsprechen etwa 5 und 14 mm pro Texel. Die beiden
Neigungskomponenten kommen aus periodischen zentralen Differenzen. Mipmaps und
anisotrope Filterung glätten auch die Glanzlichter. Das Relief klingt zwischen
6 und 24 m aus, die großflächige Variation zwischen 15 und 60 m. Schmale Nähte
berücksichtigen die projizierte Pixelbreite. Der Gussrahmen misst 76 cm im
Durchmesser. Relief und Fugen wirken im Material, die Fahrhöhe bleibt unverändert.

Der Stadtparcours braucht für den unteren Belag einen Zeichenaufruf und 2.022
Dreiecke. Drei RGBA8-Texturen à 512 × 512 beanspruchen zusammen rund 4 MiB mit
Mipmaps. Der Asphalt ersetzt das bisherige Paar aus 2.048er Farb- und Normalkarte.
Für die übrigen Kaiflächen gilt weiter der optionale Cache unter `public/quay`.
`disposeGroup` gibt die Grundkarte frei. Die beiden zusätzlichen Shader-Texturen
werden beim Freigeben des Materials entsorgt.

## Prüfung

```sh
npm run typecheck
npm test -- src/quayside --maxWorkers=1
RUN=after node tools/paving/review.mjs 0 25 59 146 -19 1.4 192
RUN=fallback FALLBACK=1 node tools/paving/review.mjs 0 59
RUN=chase CAMERA=chase WIDTH=1920 node tools/paving/review.mjs 0 64
```

Die Sichtprüfung verwendet die vollständige Welt in Headless Chrome. Sie liest
lokale Daten aus `~/.cache/strom-assets` sowie `public/materials` und speichert
Tag- und Abendaufnahmen unter `~/.cache/strom-review/phalt/<RUN>`. `FALLBACK=1`
blendet den gesamten Kai-Cache aus. Im Cockpit prüft sie zusätzlich, ob der
Vordergrund bei Stillstand pixelgleich bleibt und beim Überqueren der Startlinie
um 0,5 mm kontinuierlich wechselt. Für den Vergleich unter Linux mit 1.440 × 810
Pixeln betrug die mittlere absolute Änderung 0,754 von 255 pro Kanal am Tag
und 0,892 am Abend. Eine Messung auf dem M1 steht aus.
