# Pflanzplan erzeugen und prüfen

Die beiden CSV-Dateien entstehen gemeinsam. Ein erneuter Lauf mit veränderten
Luftbildern oder anderer Streckengeometrie kann andere Standorte liefern.
Die Meterintervalle der Sichtfenster in [plan.py](./plan.py) beziehen sich auf
`rhein/fernkurs` bei `f38d8d4`. Bei einem neuen Verlauf diese zuerst prüfen.

## Eingaben und Verfahren

- **[© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)**,
  [BBBike Düsseldorf](https://download.bbbike.org/osm/bbbike/Duesseldorf/),
  Replikationszeit 19.12.2026 00:00 UTC. Verwendet wurden Baumstandorte,
  Baumreihen, Hecken, Landnutzung, Gewässer, Gebäude, Straßen und Wege sowie
  die daraus abgeleiteten Kursdaten. Die abgeleitete Geodatensammlung in
  `sites.csv` und `groves.csv` steht unter [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
  Bei Veröffentlichung die OSM-Attribution in der App sichtbar verlinken
  und die Geodatensammlung zugänglich machen.
- Land NRW, Geobasis NRW, [DOM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dom1_tiff/)
  und [DGM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dgm1_tiff/)
  (2022 und 2025), [DOP](https://www.wms.nrw.de/geobasis/wms_nw_dop?service=WMS&request=GetCapabilities)
  (`nw_dop_rgb`, 1 m je Pixel), [LoD2](https://www.opengeodata.nrw.de/produkte/geobasis/3dg/lod2_gml/),
  ETRS89/UTM 32N, [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0).

[crowns.py](./crowns.py) sucht lokale Höhenmaxima in DOM1 minus DGM1 auf
52 Kacheln im Streckenkorridor. Der Grünanteil des Luftbilds und OSM-Flächen
stützen die Zuordnung. OSM- und LoD2-Grundrisse erhalten 3,8 m Puffer.
In Golzheim wird die enge Allee seitlich für die zwei Fahrspuren versetzt.
Die drei Modelle bilden Wuchsformen ab. Kronenspitzen können vom Stamm abweichen,
junge Gehölze fehlen teilweise und die Höhen sind für das Modell begrenzt.
Der Plan lichtet dichte Bestände mit wachsendem Abstand zum Weg stärker aus.

## Ablauf im Projektverzeichnis

Erfordert npm-Abhängigkeiten, Python mit [requirements.txt](./requirements.txt),
osmium-tool und curl. Den regionalen PBF-Auszug als `~/.cache/rheinkurs/d.osm.pbf`
bereitstellen. Als Kursverzeichnis ist auch eine temporäre Kopie mit benachbartem
`src/world/path.ts` möglich. Rohdaten und Zusatzbestand bleiben außerhalb von Git.

```sh
work="$HOME/.cache/nordgruen"
mkdir -p "$work"
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 OSMIUM_POOL_THREADS=1 PYTHONDONTWRITEBYTECODE=1
node tools/nordgruen/course.mjs src/long-course > "$work/course.json"
osmium extract --strategy=complete_ways -b 6.642,51.242,6.771,51.363 \
  --overwrite -o "$work/nord.pbf" "$HOME/.cache/rheinkurs/d.osm.pbf"
python tools/nordgruen/sources.py "$work/course.json"
python tools/nordgruen/crowns.py "$work/course.json"
python tools/nordgruen/plan.py "$work/course.json"
NORDGRUEN_COURSE="$work/course.json" \
NORDGRUEN_GROVES="$HOME/.cache/strom-assets/nordgruen/groves.csv" \
npx vitest run src/nordgruen tools/nordgruen --maxWorkers=1 --reporter=verbose --silent=false
```

[sources.py](./sources.py) verwendet vorhandene NRW-Kacheln der anderen Module
und lädt fehlende Kacheln seriell in `~/.cache/nordgruen/nrw`.
Der letzte Schritt prüft jede Position gegen die Strecke, tastet die Sichtachsen
alle 12 m ab und misst die Instanzbudgets an allen Kurspunkten. Ohne
`NORDGRUEN_GROVES` läuft dieser Test nur mit dem Grundbestand.
