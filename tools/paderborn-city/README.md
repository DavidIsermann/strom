# Paderborn · Gebäude aus LoD2

[createPaderbornCity](../../src/paderborn/city.ts) stellt die Häuser an der Runde „Haxterberg und Almetal“ auf: Altstadt, Wohnstraßen, Schloß Hamborn, Borchen und Wewer. Grundrisse, Traufen, Firste und Dachformen stammen aus dem amtlichen 3D-Gebäudemodell. **Die Fassaden sind gestalterische Annäherungen.** Das Modell enthält weder Fenster noch Türen, Farben oder Läden.

```ts
const city = await createPaderbornCity(course, field.ground, exclusions, signal)
```

`exclusions` ist eine Liste aus `{ x, z, radius }`. Ein Gebäudeteil entfällt, wenn sein auf ganze Meter gerundeter Grundrissschwerpunkt im Kreis liegt. Für große Bauten wie den Dom mehrere Kreise angeben. Das Ergebnis ist eine `Stage` mit `update`, `setDusk` und `dispose`. Ein Abbruch über `signal` beendet auch den Aufbau ohne Datenpaket.

## Auslieferung

`public/paderborn/stadt.bin`, 6.044.954 Bytes, bereits gzip-komprimiert. Als Binärdatei ohne zusätzliches `Content-Encoding: gzip` ausliefern.

```text
bd5029d995f3b3b6f7db53ffe50819a21ae39fb5f04bde3e47570ae85cd53860  paderborn/stadt.bin
```

Die Datei gehört nicht in Git und steht noch nicht in `scripts/assets.sha256`. Fehlt sie oder ist sie beschädigt, baut [town.ts](../../src/paderborn/town.ts) einfachere Häuser aus [buildings.json](../../src/paderborn/buildings.json) mit denselben gemessenen Höhen.

## Gemessen und angenähert

| Gemessen                                                       | Angenähert                                                     |
| -------------------------------------------------------------- | -------------------------------------------------------------- |
| Grundriss, Traufe, First und Dachflächen aus LoD2              | Fenster, Türen, Läden, Markisen, Balkone, Gauben, Schornsteine |
| Gebäudefunktion aus LoD2, zum Beispiel Kirche, Garage, Gewerbe | Putz, Klinker oder Fachwerk nach Lage, Funktion und Zufall     |
| Straßenname aus LoD2, nur für die Auswahl der Ladenzeilen      | Welche Häuser wirklich einen Laden haben                       |
| Farbrichtwert je Dach als Median aus dem Luftbild              | Wandfarben, Dachdeckung                                        |
| Höhen absolut als NHN − 100 m                                  | Geschosshöhen, passend zwischen Gelände und Traufe eingeteilt  |

Straßennamen, Adressen und Kennungen verlassen den Bake nicht.

**Hang.** Die oberen Fensterreihen hängen an der Traufe und laufen um das Haus herum durch. Das Erdgeschoss richtet sich Achse für Achse nach dem Gelände davor, bei Läden je Laden. Wo der Hang ein ganzes Geschoss freigibt, entsteht ein weiteres mit Fenstern. Bleibt ein höherer Sockel, bekommt er Kellerfenster. Die Haustür liegt an der Straßenseite, mit Stufen bis 1,05 m.

**Fassaden.** Rund um Markt, Michaelstraße und Liboristraße gibt es Läden im Erdgeschoss, sonst in der Altstadt Putz, Nachkriegsbauten, Klinker und wenig Fachwerk. In Borchen, Wewer und Hamborn kommen mehr Fachwerk und Höfe mit Scheunentoren dazu. Kirchen haben hohe Bogenfenster, Türme nur Schallöffnungen. Brandwände an Nachbarhäusern bleiben fensterlos.

**Abstand zur Fahrlinie.** Die Spiellinie ist geglättet und verläuft in der Altstadt stellenweise näher an den Häusern als die echte Straße. 104 Gebäudeteile sind deshalb auf 5,05 m Abstand zurückgeschnitten, möglichst mit einer geraden Wand. Acht davon entfallen ganz, weil zu wenig übrig bliebe. Zusätzlich prüft das Laufzeitmodul jedes Dreieck auf 3,05 m Abstand und hält die Alme zwischen ihren Ufern frei. Die kurzen Brücken tragen die Fahrlinie selbst. Ein breiterer Streifen wie am Rhein würde Häuser am Mühlenviertel löschen.

## Aufbau und Sichtweiten

Format NCT1, Dachtriangulierung, Umgebungsverdeckung und Lichtatlas stammen aus [Nordstadt](../nordstadt/README.md), das Material mit Innenräumen und Abendlicht aus [Havelstadt](../havelstadt/README.md). Beide Module sind unverändert.

7.718 Gebäudeteile liegen in 234 Kacheln zu 256 m. Die Konstanten `SIGHT` und `SHADOW_SIGHT` in [city.ts](../../src/paderborn/city.ts) legen die Stufen fest, gemessen bis zum Kachelrand. Jede Stufe wächst im angegebenen Bereich aus dem Boden:

| Stufe                    | vollständig bis | beginnt bei |
| ------------------------ | --------------: | ----------: |
| Silhouette, große Bauten |         1.100 m |     1.190 m |
| Wohnhäuser               |           560 m |       640 m |
| Nebengebäude             |           230 m |       275 m |
| Relief an den Fassaden   |            85 m |       105 m |

Echtzeitschatten reichen bis 70 m. Welche Häuser das Paket in welcher Entfernung enthält, steht in `selected()` in [styles.py](styles.py).

## Messwerte

Abweichung der Firsthöhe zum LoD2, absolut in NHN, für Gebäude ab 32 m² bis 260 m von der Fahrlinie. „Vorher“ sind die OSM-Umrisse mit geschätzten Geschossen.

| Stand             | Auswahl | Anzahl | Median |    P95 | über 3 m |
| ----------------- | ------- | -----: | -----: | -----: | -------: |
| Vorher            | alle    |  3.206 | 2,09 m | 6,98 m |   32,6 % |
| Vorher            | < 20 m  |    514 | 2,16 m | 6,76 m |   32,3 % |
| Ohne Paket, jetzt | alle    |  5.149 | 0,03 m | 0,05 m |    0,1 % |
| Ohne Paket, jetzt | < 20 m  |    616 | 0,03 m | 0,05 m |    0,2 % |
| `stadt.bin`       | alle    |  4.875 | 0,01 m | 0,01 m |    0,0 % |
| `stadt.bin`       | < 20 m  |    617 | 0,01 m | 0,01 m |    0,0 % |

Weil die neuen Häuser aus LoD2 stammen, zeigt diese Tabelle nur, dass beim Umrechnen nichts verloren geht. Unabhängig davon ist der Vergleich mit dem Oberflächenmodell DOM1 (97. Perzentil je Dach, Gebäude ab 60 m² bis 60 m von der Linie, Daten ohne Paket): Der Median fällt von 2,14 m auf 0,17 m, der Anteil über 3 m von 34 % auf 6,2 %. In diesem Rest stecken auch Bäume, die über Dächer ragen. Vorher waren 48 % der im LoD2 flachen Dächer geneigt, jetzt keines mehr.

Die ganze Runde bei Tag in der Verfolgerkamera, 1440 × 820, auf einer GTX 750 Ti mit Vulkan:

| Ganze Szene                      |    Vorher | Mit `stadt.bin` |
| -------------------------------- | --------: | --------------: |
| Zeichenaufrufe, Spitze           |       328 |             265 |
| Dreiecke, Spitze                 | 1.068.824 |         991.340 |
| Bilder pro Sekunde               |     59,91 |           59,87 |
| Bildzeit P95                     |   16,7 ms |         16,7 ms |
| Bilder über 33 ms von 6.816      |         2 |               3 |
| Grafikspeicher während der Fahrt |   499 MiB |         504 MiB |

Beim Laden steigt der Grafikspeicher kurz auf 768 MiB, vorher waren es 518 MiB. Das Paket belegt entpackt 36,5 MB. Die Stadt allein braucht höchstens 70 Aufrufe und rund 124.000 Dreiecke, bevor die Kamera etwas ausblendet.

## Erzeugung unter Linux

Gebraucht werden die npm-Abhängigkeiten, uv und curl. Der Cache liegt außerhalb des Repositorys, `work` ist ein eigener Arbeitsordner. Eingelesene Kacheln bleiben dort für den nächsten Lauf liegen.

```sh
cache="$HOME/.cache/strom-paderborn"
work="$PWD/.cache/paderborn-city"
uv venv --python 3.12 "$work/py"
uv pip install --python "$work/py/bin/python" -r tools/paderborn-city/requirements.txt
python="$work/py/bin/python -B"
$python tools/paderborn-city/fetch.py "$cache"
node tools/paderborn-city/ground.mjs "$work/ground.bin"
$python tools/paderborn-city/build.py "$cache" "$work"
$python tools/paderborn-city/lite.py "$cache" "$work"
$python tools/paderborn-city/measure.py "$cache" "$work" src/paderborn/buildings.json "$work/stadt.bin"
$python tools/paderborn-city/test_bake.py
mkdir -p public/paderborn && cp "$work/stadt.bin" public/paderborn/
npx vitest run src/paderborn --maxWorkers=1
STROM_ASSETS="$PWD/public" STROM_FALLBACK=1 npx vitest run tools/clearance -t Haxterberg --maxWorkers=1
```

`build.py --around x z radius` backt nur einen Ausschnitt als `probe.bin`. Der Bake rechnet eine gute Minute auf einem Kern. Nach einer Änderung der Fahrlinie oder des Geländes `ground.mjs` und `build.py` erneut ausführen, sonst passen Türen und Sockel nicht mehr. Kleine Geländeänderungen fängt das Laufzeitmodul ab, die Wände reichen 6 m unter den Boden. [landscape.py](../paderborn-course/landscape.py) liest die Umrisse aus `buildings.json`, um Bäume von Häusern fernzuhalten. Deshalb danach auch die Bäume neu erzeugen.

## Quellen

- Land NRW, Geobasis NRW, [3D-Gebäudemodell LoD2](https://www.opengeodata.nrw.de/produkte/geobasis/3dg/lod2_gml/lod2_gml/), Kacheln mit Erstellungsdatum Februar 2026, abgerufen am 28.12.2026. [Digitale Orthophotos](https://www.wms.nrw.de/geobasis/wms_nw_dop?SERVICE=WMS&REQUEST=GetCapabilities) und [DOM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dom1_tiff/dom1_tiff/) von 2023, letzteres nur zur Kontrolle. Jeweils [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0). Die Prüfsummen stehen in [sources.sha256](sources.sha256). Das Paket enthält keine Bilddaten, nur einen Farbwert je Gebäude.
- Fahrlinie und Nebenstraßen bestimmen Auswahl und Türseite. © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

## Grenzen

- Kein Haus ist nach einem Foto gestaltet. Wer dort wohnt, erkennt Baukörper, Dach und Lage, nicht die Fassade.
- Die Zonen für Altstadt und Dörfer sind von Hand gezogene Umrisse in [styles.py](styles.py).
- Im LoD2 fehlen Dachüberstände, Erker, Arkaden und die meisten Gauben.
- Ohne Paket gibt es weder Läden noch Türen oder Fachwerk, und zusammengesetzte Dächer sind als ein Satteldach vereinfacht.
- Eine Messung auf einem M1 mit 8 GB steht aus.
