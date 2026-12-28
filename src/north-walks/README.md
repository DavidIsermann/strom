# Zu Fuß an der Großen Rheinschleife

In `country.ts` nach dem Aufbau des Geländes einmal einhängen.

```ts
import { createNorthWalks } from '../north-walks'

stages.push(createNorthWalks(geography, ground))
```

Die Stage erhält die X/Z-Position der Fahrlinie und die absolute Simulationszeit in Sekunden.
Ein einziger Aufruf von [createPeople](../promenade-people/README.md) liefert Körper, Köpfe,
Kleidung, Bewegungen und Kontaktschatten. Die um 34 Sekunden versetzte Uhr lässt die Leute
schon beim Start gehen. Paare haben parallel verschobene Wege und gemeinsame Geschwindigkeit.
Alle 60 Personen teilen die Detailstufen bis 160 m. Außerhalb der Wegbereiche ruht die Animation.
`dispose()` entfernt die Stage und gibt auch Pflaster, Bänke und Texturen frei.

## Orte und Abstände

- Golzheim und Nordpark nutzen **einen** Gehweg für Hin- und Rückfahrt. Zwischen Messe und
  Lohausen bleibt Platz für die Arena-Fans. Auf den Deichen gibt es einzelne Läufer, am Hafen
  und auf den Brücken keine Spaziergänger.
- Fünf Bänke mit 46 cm Sitzhöhe blicken zum Rhein. Am Schwarzbach steht ein Besucher mit
  Becher, bei Haus Werth führt ein Spaziergang am Holzzaun vorbei. Die Uferpromenade von
  Kaiserswerth folgt der Mauer. Am Schiffsanleger führt ein Weg durch die Marktöffnung.
  Die Gäste der Autofähre warten östlich der Rampe. Das Wartehäuschen in Langst liegt
  außerhalb der Sichtweite.
- [layout.ts](./layout.ts) verwendet 3D-Streckenmeter ab Golzheim, rechts positive Abstände
  und Blickwinkel im Uhrzeigersinn ab Fahrtrichtung. Auf Rasen zählt die Geländehöhe, am
  Markt das Profil der gepflasterten Rampe. Die Platzierung ist künstlerisch gewählt.
  Es gibt keine dynamische Ausweichlogik. Bei Änderungen der Linien, Mauern oder
  Möblierung die Korridore erneut prüfen. Geodaten und Attribution wie im
  [Fernkurs](../long-course/README.md), © OpenStreetMap-Mitwirkende, ODbL 1.0.

## Prüfung und Kosten

```sh
npm run typecheck
NORTH_ASSETS="$HOME/.cache/strom-assets" npx vitest run src/north-walks --maxWorkers=1
node tools/north-walks/measure.mjs
node tools/north-walks/review.mjs
```

Ohne `NORTH_ASSETS` entfällt der Test mit den lokalen Fernrelief- und Nordstadt-Dateien.
Die Tests prüfen unter anderem 1,04 m breite Bewegungsräume gegen die Dreiecke von Bauwerken
und Geländern, die Abstände zu Bäumen und beiden Fahrspuren sowie die Bodenhöhe alle 25 cm.
Das Chrome-Werkzeug ergänzt die Stage bei Bedarf im Speicher und speichert Fahransichten
in `~/.cache/strom-review/north-walks`. Einzelne Motive lassen sich als Argumente wählen,
etwa `begegnung`, `lauf`, `anleger` oder `faehrerweg`.

Messung auf Linux mit Node 26, Stand 4bf2638 plus diesem Modul. Bei 5, 8 und 11 m/s über alle
9.226 Kurspunkte waren bis zu zehn Personen aktiv. Im Farbpass vor Frustum-Culling ergaben
sich im Mittel 0,66 Zeichenaufrufe und 1.109 Dreiecke, maximal acht Aufrufe und 44.074 Dreiecke.
Geometrie und Instanzpuffer belegen 1,89 MiB ohne Texturen. Das CPU-Update am Markt dauerte
im Median rund 0,05 ms. In zwölf Fahransichten mit Headless Chrome und 1280 × 720 Pixeln
entfielen einschließlich Schatten 3–11 Aufrufe und bis zu 69.840 Dreiecke auf die Stage.
Das ist keine FPS-Messung am M1.
