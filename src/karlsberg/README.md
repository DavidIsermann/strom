# Grunewaldturm auf dem Karlsberg

Das Modul baut Turm, Freitreppe, Aussichtsterrasse, Kaisergarten und Vorplatz aus eigenen Three.js-Geometrien. Die Laufzeit benötigt keine externen Dateien. Geometrie, Materialkarten und Schrift entstehen einmal beim Aufbau.

## Einbindung

```ts
import { createKarlsberg, exclusions, karlsberg } from '../karlsberg'

stages.push(createKarlsberg(course, ground))
```

- `karlsberg` ist der vermessene Mittelpunkt des Schafts in Berliner Spielmetern bei **(−3616,85 | 48,50 | 1314,08)**. Sein Höhenbezug ist der DGM-Schnitt von 77,88 m NHN abzüglich 29,38 m. Das Modell steht auf `ground(karlsberg.x, karlsberg.z)`, damit auch das vereinfachte Gelände den Sockel trägt.
- `exclusions` enthält Kreise in Weltkoordinaten für Bäume und generische Gebäude. Die Kreise decken auch die schmalen Sichtfenster von der südlichen Anfahrt und dem nordöstlichen Zugang ab. Der größte Radius beträgt 22 m. Das Restaurant gehört zum Modell.
- Die Stage meldet sechs Kugellaternen über `lamps` an die gemeinsame Beleuchtung. `setDusk` schaltet zusätzlich das warme Licht im Glas, an der Theke und in der Lichterkette. Auf der Anhöhe gibt es keine direkte Wasserspiegelung.
- Die Fahrlinie verläuft am nächsten bei km 11,307 rund 88,74 m östlich der Turmachse. Bei km 11,164 liegt die Spitze etwa 35,5° links und 18,6° über dem Horizont. Die Biergartenseite ist auf der Anfahrt sichtbar. Das Portal blickt nach Nordosten, eine frontale Ansicht ergibt sich bei km 11,337 mit Blick zurück nach Südwesten.

## Bauweise und Grenzen

Die Plattform der offenen Aussichtshalle liegt 36 m über dem Fußpunkt, die Spitze 55 m darüber. Der 24 × 24,2 m große Sockel steht leicht versetzt zur Turmachse. Die obere Treppe liegt in einem Ausschnitt der Terrasse. Beide Blickachsen der Galerie bleiben bis in die Fernansicht offen. Fensterlaibungen, Stufengiebel, Kegelhelm, vier Treppentürmchen, Konsolen, die niedrigen Arkaden und Teile der Gitter sind räumlich ausgeführt.

Ziegel und Werkstein erhalten Fugen, Farbvariation und Normalen aus einer gemeinsamen prozeduralen Oberfläche je Steinart. Schatten in den Laibungen, unter den Gesimsen und am Boden sind über Scheitelpunktfarben und weiche Kontaktflächen angenähert. Der Turm liegt außerhalb der lokalen Schattenkamera des Fahrers. Die beiden Wappen, Inschriften, Vierpässe und Schilder zeichnet ein eigenes Canvas. Die Maße kleiner Bauglieder, die Innenansicht hinter dem Tor und die Möblierung sind künstlerische Annäherungen. Das Modell ist für den Blick von außen gedacht.

| Abstand zur Achse | Zeichenaufrufe der Stage | Dreiecke |
| ----------------- | -----------------------: | -------: |
| bis 195 m         |                        7 |   36.992 |
| bis 490 m         |                        5 |   14.752 |
| bis 2.900 m       |                        3 |    3.148 |
| darüber           |                        0 |        0 |

Jedes Material verwendet einen gemeinsamen indizierten Puffer. Beim Wechsel der Detailstufe ändert sich nur der sichtbare Indexbereich und die Sichtbarkeit einzelner Gruppen. Im Fernbereich entfallen Leuchtflächen und Kontaktschatten. Die Werte sind auf der CPU aus den Indexbereichen gezählt. Gegenüber dem Stand vor der Zufahrt sind es bis 195 m ein Zeichenaufruf, rund 6.700 Dreiecke und zwei Texturen mit 256 × 256 Punkten mehr, bis 490 m knapp 400 Dreiecke, darüber nichts. Andere Stages und das gemeinsame Lichtsystem zählen separat.

## Zufahrt, Vorplatz und Freitreppe

Vom Rad aus erkennt man den Ort an der gepflasterten Buszufahrt, die links aus der Havelchaussee abzweigt und genau auf Portal und Freitreppe zuläuft. Vorher lag dort im Spiel durchgehend Wiese, obwohl das Geländemodell den Einschnitt der Zufahrt bereits enthält.

| Bauteil                                              | Grundlage                                                                                                                                                                                                                        | Geschätzt                                                                                                                   |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Lage und Verlauf der Zufahrt, Vorplatz bis zur Kette | OSM-Wege [31435559](https://www.openstreetmap.org/way/31435559), [72390679](https://www.openstreetmap.org/way/72390679) und [4693113](https://www.openstreetmap.org/way/4693113) mit `unhewn_cobblestone`, Böschungsfuß aus DGM1 | Fahrbahnbreite 8,2–8,4 m, Ausrundung der Einmündung, Bordstein und Rinne (nach dem Belag der benachbarten Parkplatzzufahrt) |
| Pflasterbild                                         | Fotos von 2013, 2018 und 2021                                                                                                                                                                                                    | Steinformat rund 18 × 20 cm, Farbverteilung, Moos                                                                           |
| Läufe der Freitreppe                                 | OSM-Wege [1540043981](https://www.openstreetmap.org/way/1540043981), [1540043982](https://www.openstreetmap.org/way/1540043982) und [1540043983](https://www.openstreetmap.org/way/1540043983)                                   | Schräge Arkadenbrüstungen, Wangen, vier Pfeiler und Eisengitter: Form von Fotos, Maße aus deren Proportionen                |
| Haltestellenmasten, Einfahrtsverbot                  | Fotos von 2020 und 2021                                                                                                                                                                                                          | Standorte auf etwa 2–5 m, Höhen. Ohne Betreiberzeichen                                                                      |
| Staketenzaun am Rasen neben dem Sockel               | Fotos von 2013 bis 2021, Rasenfläche [1540256978](https://www.openstreetmap.org/way/1540256978)                                                                                                                                  | Höhe rund 1 m, Lattenabstand                                                                                                |

An der Einfahrt gibt es weder Tor noch Stützmauer. Belegt sind bewachsene Erdböschungen, deshalb ist dort nichts gemauert. Das Sperrgitter im unteren Treppenlauf, der parallele Radweg, das Wartehaus und die weitere Schleife zum südlichen Parkplatz fehlen. Vom Vorplatz selbst ist aus der normalen Fahrtkamera wenig zu sehen, weil ihn die Böschung verdeckt. Er schließt vor allem die Fläche unter der Treppe.

[drive.ts](drive.ts) enthält nur den Umriss, [approach.ts](approach.ts) legt Pflaster, Rinne und Bord auf das Gelände. An der Einmündung taucht das Pflaster unter den Asphalt und trifft den Außenrand des Banketts, wie bei den Nebenwegen aus [Waldsaum](../waldsaum/README.md). Fahrbahn, Höhenprofil und Kamera bleiben unverändert.

**Nötig bei der Integration:** Waldgrund bepflanzt die Einmündung sonst weiter mit rund 750 Grasbüscheln. In `src/world/havelSites.ts` gehören die Kreise aus [drive.ts](drive.ts) in die Liste `verges`:

```ts
import { vergeExclusions as drive } from '../karlsberg/drive'
// const verges = [ …,
...drive,
```

### Positionen für die Grafikabnahme

| Kursmeter | Ansicht            | Prüfen                                                                |
| --------: | ------------------ | --------------------------------------------------------------------- |
|    11.200 | Verfolger, weit    | Freitreppe mit Brüstungen und Pfeilern links über der Wiese           |
|    11.236 | Verfolger, Cockpit | größte Ansicht der Treppe kurz vor dem Bildrand, Kette, Zaun          |
|    11.280 | Verfolger          | Einmündung taucht auf, Masten, Übergang zu Böschung und Gras          |
|    11.304 | Verfolger, abends  | Pflasterbild, Rinne und Bord aus der Nähe, Kontakt zum Asphalt        |
|    11.316 | Weit, Cockpit      | größte Ansicht des Pflasters am linken Rand, Flimmern in der Bewegung |

## Quellen

- [Geoportal Berlin, ATKIS DGM1](https://www.berlin.de/sen/stadt/stadtdaten/geoinformation/landesvermessung/geotopographie-atkis/dgm-digitale-gelaendemodelle/), Kachel 376/5814. [Metadaten und Lizenzangabe](https://daten.berlin.de/datensaetze/atkis-dgm-digitales-gelandemodell-wms-b0485f06), [Datenlizenz Deutschland – Zero 2.0](https://www.govdata.de/dl-de/zero-2-0).
- © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), Auszug [Geofabrik Berlin](https://download.geofabrik.de/europe/germany/berlin.html) vom 26.12.2026. Übernommene Geodaten in [site.ts](site.ts) unter [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). [Turm](https://www.openstreetmap.org/way/23722446), [Schaft](https://www.openstreetmap.org/way/1535209536), [Treppe](https://www.openstreetmap.org/way/1540043983) und [Restaurant](https://www.openstreetmap.org/way/109902354) dienen der Verortung.
- [Landesdenkmalamt Berlin, Objekt 09046482](https://denkmaldatenbank.berlin.de/daobj.php?obj_dok_nr=09046482) für den Aufbau, [Berlin.de](https://www.berlin.de/sehenswuerdigkeiten/3560626-3558930-grunewaldturm.html) für Höhen und Bildvergleich, [Bezirksamt Charlottenburg-Wilmersdorf](https://www.berlin.de/ba-charlottenburg-wilmersdorf/ueber-den-bezirk/bauwerke/tuerme/artikel.1129193.php) für die Inschriften.
- Weitere Ansichten auf [Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:Grunewaldturm), das [Luftbild](https://www.rundflug.de/flight/13437/berlin-von-oben-3/) und die [Anfahrt](https://image.climbfinder.com/karlsberg-grunewaldturm-lieber-bucht-upload-182034-1024x0.jpg) dienten ausschließlich dem visuellen Vergleich. Für Zufahrt und Treppe wurden dort unter anderem [Zufahrt 2013](https://commons.wikimedia.org/wiki/File:Grunewald_Grunewaldturm_Zufahrt.jpg), [Frontansicht 2018](https://commons.wikimedia.org/wiki/File:Grunewaldturm-01-Frontansicht.jpg), [Sommer 2020](https://commons.wikimedia.org/wiki/File:Grunewaldturm_2020-07-12_01.jpg) und [Winter 2021](https://commons.wikimedia.org/wiki/File:Grunewaldturm_with_snow_2021-12-10_01.jpg) verglichen. Das Modul enthält keine Bilddaten aus diesen Quellen.
