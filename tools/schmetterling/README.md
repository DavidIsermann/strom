# Schmetterlingsplatz und Eichkampstraße

Der Abschnitt reicht von der Einfahrt am Dauerwaldweg über die Rundengrenze bis
kurz vor den Pappelplatz. Negative Kursmeter liegen unmittelbar vor dem Start.
Die Modelle stehen zwischen etwa −147 und +308 m. Die Fahrlinie bleibt samt
beiden Kameraseiten frei.

## Einbau

```ts
import { createSchmetterling, treeExclusions as square } from '../schmetterling'

stages.push(createSchmetterling(course, ground))
```

Die 14 Kreise aus `square` zur Baumliste in `havelSites` hinzufügen. Sie
können auch an Waldgrund gehen. Beim Abgleich mit dem bestehenden
Pflanzplan entfallen sieben Sträucher an der Stützwand, alle Bäume bleiben.
Weder Lampen noch Gebäude müssen versetzt werden. Es gibt keine neuen
Assets, Wege, Fahrzeuge oder Personen. Eichkamp
liefert beide Unterführungen, Buskehre, Haltestellen und Beschilderung.
Grunewald liefert die Bäume und den im Modul wiederverwendeten Blattpinsel.
Die Straßenseite der Terrasse erhält vier Lichtpunkte über `Stage.pendants`.
`setDusk` steuert die Helligkeit von Girlande, Schirmen und Tischleuchten.
Beide Materialien empfangen das gemeinsame Rad- und Straßenlicht.

Je Abschnitt gibt es einen Sammelpuffer für feste Körper und einen für Laub.
Die drei Detaillierungsstufen teilen die Indizes der Fernansicht. Die
Sichtbarkeit hängt von der Entfernung zum jeweiligen Begrenzungsvolumen ab.
Die sechs Puffer enthalten zusammen 29.792 Dreiecke. Auf beiden Geländen
waren es bei einer Fahrt in Meterschritten von −445 bis +624 m höchstens
27.078 aktive Dreiecke vor der Sichtfeldprüfung und 23.960 danach
(`rideCamera` in `chase`, 49,5° vertikal, Seitenverhältnis 1,7).
Hinzu kommen bis zu zwei Schattenwerfer für die festen Teile in der Nähe.

## Standort und Sichtprüfung

Der [Bahnhofsumgebungsplan](https://sbahn.berlin/fileadmin/user_upload/Bahnhoefe/Umgebungsplan/Grunewald.pdf)
und die [Wegbeschreibung der Berliner Forsten](https://www.berlin.de/forsten/walderlebnis/wald-berlin-klima/ausstellungskarte-und-wegeleitsystem/ausstellungskarte-und-wegeleitsystem-865674.php)
zeigen den westlichen Zugang durch die AVUS-Unterführung.
Der [Grundriss des Empfangsgebäudes](https://www.openstreetmap.org/way/23548151)
liegt mindestens 221,62 m von der Fahrlinie entfernt. Seine fünf LoD2-Teile
reichen bis 57,40 m NHN. Das Skript setzt den gesamten Umriss auf diese
Firsthöhe und prüft alle 25 cm einen Sichtstrahl aus 1,65 m über der Fahrbahn.
Im DGM1 ragt die Böschung bei s = 22.092 m mindestens 2,13 m und bei s = 0 m
mindestens 2,07 m über die Strahlen hinaus. Die Prüfung gilt für die
Originalhöhen. Das geglättete Basisrelief ist hier stellenweise flacher.
Das Bahnhofsgebäude bleibt am realen Ort. Die
[Gedenkstätten zur Deportation der Berliner Jüdinnen und Juden](https://www.berlin.de/ba-charlottenburg-wilmersdorf/ueber-den-bezirk/geschichte/gedenkstaetten/artikel.1137369.php)
bleiben außerhalb der Inszenierung.

Die linke Kante folgt der Geländestufe zwischen Gehweg und AVUS.
Stützwand, Bewuchs, Kappen und Leitplanken sind an den jeweiligen
Geländesampler angepasst. Das Berliner Oberflächenmodell und das Luftbild
zeigen bei etwa 27 m eine Schilderbrücke über der Gegenfahrbahn. Die
Rückansicht zeigt die Träger und Streben. Lage und Höhe sind angenähert.
Die [Außengastronomie](https://www.openstreetmap.org/way/1415928671) liegt
westlich der Kreuzung. Ihre Terrasse ist in die erfasste Fläche eingepasst.
Die Ausführung von Schirmen, Holzgeländern, Findlingen, Papierkörben,
Kletterpflanzen und Schnittgut ist eine freie Interpretation. Die Abstände
berücksichtigen die modellierten Bordsteine und die Wartenden. Einzelne
Möbel, Farben und Pflanzen sind nicht zentimetergenau vermessen.

## Nachvollziehen

Die [gemeinsamen Berliner Eingabedaten](../berlin/README.md) werden nur gelesen.
Zusätzlich benötigt das Python-Skript `course.json` und den Export
`havelstadt-footprints.json` aus [Havelstadt](../havelstadt/README.md).
Die Umrechnung nutzt ETRS89 / UTM 33N (EPSG 25833) und den lokalen Bezug
`x = (lon - 13.25) * 67900`, `z = (52.49 - lat) * 111270`, `y = NHN - 29.38`.

```sh
cache="$HOME/.cache/strom-review/berlin-data"
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
nice -n15 "$cache/env/bin/python" tools/schmetterling/sightline.py "$cache"
nice -n15 npm run test -- src/schmetterling --maxWorkers=1
nice -n15 npm run typecheck
```

Vitest nutzt den echten Kurs, das Basisgelände sowie bei vorhandener Datei
`$STROM_ASSETS/havel-terrain/grunewald-v1.bin` auch das feinere Relief
(Standardordner `~/.cache/strom-assets`). Die Dreiecksprüfung umfasst alle
Detailstufen, ±4,4 m um die Fahrlinie, den Bus, die Haltestellen, die Masten,
beide Autobahnachsen und die Standorte der Gruppen 22063, 22104, 22115, 4
und 144. Der Blick in die Unterführung wird über einen Strahl geprüft.
Für die Sichtkontrolle eignen sich 22.046 m mit Schwenk zur Terrasse,
22.092 m an der Buskehre und 0 m mit Blick auf die Allee, jeweils auch
in der Dämmerung.

## Quellen und Nutzung

- [© OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright),
  [Geofabrik Berlin](https://download.geofabrik.de/europe/germany/berlin.html),
  Stand 26.12.2026. Abgeleitete Standortdaten unter
  [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Den gemeinsamen
  Kartenhinweis beibehalten. Weitere Anker sind die
  [Grasinsel](https://www.openstreetmap.org/way/1036897565), der
  [Parkplatz](https://www.openstreetmap.org/way/23548152) und der
  [waldseitige Weg](https://www.openstreetmap.org/way/25507959).
- Geoportal Berlin, Senatsverwaltung für Stadtentwicklung, Bauen und Wohnen.
  [DGM1](https://gdi.berlin.de/geonetwork/srv/api/records/fa02f9e1-a0df-3be1-b0aa-bc624c0c7ff5),
  [DOM1](https://gdi.berlin.de/data/dom/atom/0.atom) jeweils Kachel 380_5816,
  [DOP20RGBI Frühjahr 2025](https://daten.berlin.de/datensaetze/digitale-farbige-orthophotos-2025-dop20rgbi-wms-6529de5a)
  und [LoD2](https://daten.berlin.de/datensaetze/3d-gebaudemodelle-im-level-of-detail-2-lod-2-3c7c49af)
  unter [DL-DE-Zero 2.0](https://www.govdata.de/dl-de/zero-2-0).
- Sichtreferenzen sind Bodo Kubraks Fotos vom
  [Schmetterlingsplatz](<https://commons.wikimedia.org/wiki/File:Schmetterlingsplatz_(Berlin-Grunewald).JPG>)
  und der [Eichkampstraße](https://commons.wikimedia.org/wiki/File:Eichkampstra%C3%9Fe_in_Berlin-Grunewald.JPG),
  die [Aufnahme am Schildhornweg von Klaus-P. Dietrich](https://www.landschaftsfotos.eu/bild/deutschland~brandenburg-berlin~stadt-berlin/41662/am-schmetterlingsplatz-nahe-dem-schildhornweg-am.html),
  die [Dokumentation des Bezirks zum Bahnhof](https://www.berlin.de/ba-charlottenburg-wilmersdorf/verwaltung/beauftragte/gleichstellung/broschuere_sicherselbstbestimmt-final.pdf?ts=1741610860#page=23)
  und die [Terrassenansichten bei Erstklassig Berlin](https://www.erstklassig.berlin/post/taverna-inos).
  Alle Formen und Materialien entstehen im Code. Keine Fotos oder Markenbilder sind eingebunden.
