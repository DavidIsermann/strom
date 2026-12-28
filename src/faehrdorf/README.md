# Höfe am Deich in Langst-Kierst

Die Große Rheinschleife zählt ab Golzheim. Im Kurs dieser Version liegt km 5,7 auf der [Flughafenbrücke](../long-course/README.md). Erst kurz vor km 8 sieht man die ersten nahen Hofgiebel links. Die fünf Gruppen folgen diesen Blickachsen, einschließlich des Hilgershofs bei km 8,524 und des Abzweigs zur Rheinfähre bei km 9,140.

## Einbau

Nur im Zweig für `circuits.long` nach dem Laden von [Nordstadt](../../tools/nordstadt/README.md) mit demselben Höhensampler wie die Gebäude aufrufen.

```ts
import { createFaehrdorf } from '../faehrdorf'

stages.push(createFaehrdorf(course, ground, !!city))
```

Die synchrone `Stage` verwendet `update(x, z, seconds)`, `setDusk(enabled)`, den vorhandenen Leuchtenpool über `lamps` und `dispose()`. Sie ergänzt vier Hofleuchten und aktiviert die Linsen der sieben vorhandenen [Landwege-Masten](../landwege/layout.ts). Ohne Stadtpaket bleiben nur diese sieben Lichtpunkte und die Weidegrenze an der Fähre. Die Gestaltung berücksichtigt die vorhandenen Einfahrten und deren Wiesenaussparungen. Weitere `vergeExclusions` sind nicht erforderlich.

Die [21 Wandabschnitte](./fronts.ts) gehören zu 16 vorhandenen Gebäudeteilen. Jeder Eintrag enthält den Sockelanker der Stadtdatei und zwei auf 2 cm quantisierte Wandecken in Kurskoordinaten. Die Höhe kommt von `ground(cx, cz)`, genau wie bei Nordstadt. Pfosten und Pflanzen folgen dagegen einzeln dem Gelände. Ein anderer Gebäudeexport oder eine Änderung der Kurslinie erfordert einen erneuten Abgleich. Bei abweichenden Wandankern darf das Modul erst nach Anpassung mit `cityLoaded=true` laufen.

## Ortsbezug und Quellen

| Sicht in Fahrtrichtung | Zuordnung und Gestaltung                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 8,017 km               | [Niedriger Bau](https://www.openstreetmap.org/way/234522899) am Ortseingang mit grünem Bogentor, Holzstapel und hoch liegenden Fenstern. Dahinter [Wohnhaus](https://www.openstreetmap.org/way/234522931) und [steiler Giebel](https://www.openstreetmap.org/way/234522930) mit Lüftungsrosette.                                                                                                                                                                                                                                                                                                                                                                                                    |
| 8,111 bis 8,200 km     | [Am Oberbach](https://www.openstreetmap.org/way/229890830) mit [Gartenfront](https://www.openstreetmap.org/way/234522927), [Querflügel](https://www.openstreetmap.org/way/234522926) und [weiteren](https://www.openstreetmap.org/way/200698410) [Häusern](https://www.openstreetmap.org/way/200698409). Ochsenrote Läden, Rosen am Rankgitter, Hortensien, einzeln angeschlagene Torflügel.                                                                                                                                                                                                                                                                                                        |
| 8,267 km               | [Häuser](https://www.openstreetmap.org/way/198474006) [am Knick](https://www.openstreetmap.org/way/198474005) und [hoher Backsteinbau](https://www.openstreetmap.org/way/1466857506) mit Holzverschalung, Segmentbogen und abgestütztem Vordach.                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 8,494 km               | [Hilgers- oder Köhneshof](https://www.openstreetmap.org/way/229890865) am [Rheindamm](https://www.openstreetmap.org/way/123391277), [Flügel](https://www.openstreetmap.org/way/229890857) und [Nachbarhaus](https://www.openstreetmap.org/way/229890879). Die Klinkerverblendung folgt dem vorhandenen Giebel um die Ecke. Kleine Öffnungen, zugemauerte Mitte, Maueranker und schräg gesetzte Steine am Ortgang orientieren sich an der [Hofansicht auf Wikimedia Commons](https://commons.wikimedia.org/wiki/File:34_Hilgers-oder_K%C3%B6hneshof,_Rheindamm_1_%28Langst-Kierst%29.jpg) und der [Denkmalliste, Nr. 34](https://de.wikipedia.org/wiki/Liste_der_Baudenkm%C3%A4ler_in_Meerbusch#34). |
| 9,056 bis 9,140 km     | An [Zur Rheinfähre](https://www.openstreetmap.org/way/243813625) stehen [Nebengebäude](https://www.openstreetmap.org/way/1464320992) und [Wohnhaus](https://www.openstreetmap.org/way/465227085) weiter zurück. Die Weidezäune folgen dem Knick am Abzweig. Das Sichtfeld zu Wegweisern und Fähre bleibt offen.                                                                                                                                                                                                                                                                                                                                                                                     |

Zur Ausrichtung der Höfe am Deich siehe auch die [Radbroschüre der Stadt Meerbusch](https://meerbusch.de/media/Default/Bilder/Stadtmarketing/Fahrradbrosch%C3%BCre_2022_webversion.pdf#page=31). Die genaue Nutzung der Nebengebäude, Fenstereinteilungen, Farben, Tore, Bepflanzung und Lichtstimmung sind gestalterische Annäherungen. Die Referenzbilder dienten ausschließlich dem Vergleich. Alle Materialien entstehen lokal aus Code. Es gibt keine zusätzlichen Downloads.

- Land NRW, Geobasis NRW, [LoD2 CityGML](https://www.opengeodata.nrw.de/produkte/geobasis/3dg/lod2_gml/), [DGM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dgm1_tiff/dgm1_tiff/) und [digitale Orthophotos](https://www.wms.nrw.de/geobasis/wms_nw_dop?service=WMS&request=GetCapabilities), [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0). Für den visuellen Abgleich wurden die drei DOP-Ausschnitte in EPSG 25832 mit den Grenzen `340370,5684590,340670,5684970`, `340560,5684940,340820,5685200` und `340885,5685400,341155,5685680` herangezogen.
- Geodaten [© OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), Auszug [BBBike Düsseldorf](https://download.bbbike.org/osm/bbbike/Duesseldorf/) wie beim [Fernkurs](../long-course/README.md). Für daraus abgeleitete Standortdaten gilt die [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Die Wandkoordinaten stammen aus dem NRW-Gebäudeexport. Zur Lage der Wege siehe auch [Landwege](../landwege/README.md).

## Darstellung und Prüfung

Die festen Teile jedes Hofs teilen sich jeweils eine indizierte Geometrie mit drei Detailstufen bis 42, 93 und 194 m Abstand zum Begrenzungsrechteck. Schattenwerfer bleiben bis 55 m, Bodenkontakte bis 49 m aktiv. Eine gemeinsame Vegetationsgeometrie schiebt den gezeichneten Indexbereich mit der Fahrerposition mit. Fensterlicht und Vorhänge liegen im selben Material wie die Wände. Der Dämmerungsschalter ändert nur eine Shader-Uniform.

```sh
npm run typecheck
export STROM_ASSETS="$HOME/.cache/strom-assets"
npx vitest run src/faehrdorf tools/faehrdorf --maxWorkers=1
# Nach dem Einbau in die Große Rheinschleife
STROM_FALLBACK=1 npx vitest run tools/clearance/live.test.ts --maxWorkers=1 -t 'Große Rheinschleife'
```

[Die Szenenprüfung](../../tools/faehrdorf/scene.test.ts) testet alle Detailstufen gegen die Fahrlinie, vier Kamerapfade, einen seitlichen Freiraum von 3,25 m plus 38 cm Reserve und die tatsächlichen Achsen der Einfahrten. Sie läuft auch mit Basishöhen und aktiviertem Stadtpaket. Mit vollständigen Daten prüft sie die Wandecken, die konvexen Gebäudeumrisse und die Reserven der beiden Pflanzenkataloge. Bei den Anbauten sind Kontakte zum eigenen Baukörper und zu Flügeln mit gemeinsamer Ecke beabsichtigt.

### Fahrprobe unter Linux

Verglichen wurde die Verfolgerkamera von `tools/rides/run.mjs` gegen den Stand `a988b60`. Beide Varianten nutzten das vollständige Datenpaket, Chrome mit SwiftShader, `quality=auto`, DPR 1 und dieselbe Weltzeit je Station. Tag mit 1280 × 720, Dämmerung mit 1024 × 576. Die Stationen in Metern waren 8017, 8051, 8111, 8131, 8150, 8200, 8267, 8494, 8532, 8550, 9056, 9096 und 9119.

- Die 26 Bildpaare ergaben jeweils 5 bis 7 zusätzliche Drawcalls, im Mittel 5,77. Die Zunahme lag zwischen 12.570 und 30.968 Dreiecken pro Frame über alle erfassten Renderpässe. Das ist eine Stichprobe an den Höfen. Auf dem Mac wurde keine Bildrate gemessen.
- Die Modultests erfassten vor Sichtvolumenprüfung über alle 9.226 Kurspositionen höchstens sechs gleichzeitig aktive Meshes, davon höchstens drei Schattenwerfer. Der Abgleich der freistehenden Details mit 6.206 Gebäudeteilen und 7.660 Pflanzenstandorten ergab keine Überschneidungen.
- Mit und ohne Einbau waren die gemessenen Freiräume der vollständigen Szene auf allen 9.226 Abschnitten für DGM1 und Basismodell jeweils identisch. Die vorhandene Straßenbeschilderung bei 8.661 m reicht links bis auf 3,215 m an die Fahrlinie heran. Die seitliche Auslenkung der [Spielkamera](../world/photoCamera.ts) beträgt hier höchstens 2,67 m. Die strengere Prüfung mit 3,25 m Radius plus Reserve gilt für die neuen Details.
