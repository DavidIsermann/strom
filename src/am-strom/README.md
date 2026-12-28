# Am Strom

Kaimauern, Stadtmöbel und Besucher für die Fahrt vom Medienhafen durch den Bürgerpark bis zur Auffahrt auf die Rheinkniebrücke. Die Stage ist für `city` und `north` gebaut. Auf `long` bleibt sie leer.

## Einbau und Kontrolle

`createAmStrom(course, ground.ground)` erhält denselben Bodensampler wie Straße und Marina. Das Ergebnis hat den Typ `Stage & { people: Pedestrian[] }`. In `urban` die Stage einmal einhängen und die Besucher an die Gruppe der Rheinwerft anhängen. Die Reihenfolge beeinflusst die Auswahl von Kleidung und Gesichtern.

```ts
const amStrom = createAmStrom(course, ground.ground)
stages.push(amStrom)
// Beim bestehenden Aufruf von createPeople
stages.push(createPeople([...quay.people, ...amStrom.people], faces))
```

Der Renderer ruft `update` mit der Fahrerposition auf und gibt Geometrien, Materialien und Atlanten mit `dispose` frei. Es gibt keine zusätzlichen Downloads. Auf `long` sind sowohl die Gruppe als auch `people` leer.

Die Angaben sind Meter ab Rundenstart auf beiden Kursen. Die Station bezeichnet den Fahrer, das Motiv liegt meist wenige Meter voraus. Rechts und links gelten in Fahrtrichtung.

| Station | Kamera | Sichtkontrolle |
| --- | --- | --- |
| 1.477 / 1.510 | cockpit | Straßenschild Am Handelshafen, Betonbänke, abgestellte Räder rechts |
| 1.545 / 1.554 | wide | Anschluss der Klinkerwege, Blick auf den Zollhof über die Yachten, Treppen und Wasserstandsspuren der Kaimauer, Besucher am Geländer |
| 1.612 / 1.620 | wide / cockpit | Übergang zum Café, links Hafenmeisterei und Spazierweg an der Kaimauer |
| 1.618 / 1.626 / 1.637 | chase / side / wide | Rechts Holzdeck, Kreidetafel, drei offene und drei gebundene Schirme, besetzte Tische und Theke |
| 1.640 / 1.648 / 1.660 | wide / chase / cockpit | Binnenbecken, Anleger und Sitzplätze, Bügel und Wegweiser zum Rheinturm |
| 1.680 / 1.710 | side / cockpit | Besucher an der Ausstellung, Zweimaster und auslaufender Klinkerweg am Park |
| 1.762 / 1.772 | cockpit / side | Rechts begrünte Pergola mit Sitzplätzen und Stufen, links Zugang zum Turm |
| 1.902 / 1.963 | cockpit | Junge Baumreihe, Sandsteinbänke, Fahnen und Platz des Landtags |
| 1.999 / 2.011 / 2.040 | cockpit / cockpit / wide | Linker Bildrand mit Steinverband, Treppenhausfenstern, Schild, Fensterrahmen und Laibungen |
| 2.114 / 2.165 / 2.180 | cockpit | Radbügel, Kugelleuchten, Apollo-Platz, Plakatsäule und Poller vor der Unterführung |
| 2.225 / 2.242 | wide / cockpit | Grün und Sitzplätze unterhalb der beginnenden Rampe, freier Übergang zum vorhandenen Geländer |

## Bauweise und Grenzen

### Ufer

Die [Marina](../marina/README.md) liegt auf beiden Seiten der gerundeten Strecke. Die Anker der geraden Wände in [quays.ts](./quays.ts) sind in den lokalen Metern der Stege angegeben. `afloat` prüft die westliche Steggruppe und die beiden Gruppen im Binnenbecken getrennt. Zusätzlich prüft die Stage im Abstand von fünf Metern Wasser vor und Land hinter den geraden Mauern. Ohne passendes Becken entfallen die betreffenden Wände einschließlich ihrer Leitern, Poller, Treppen und Rettungsringe. Auf dem Ersatzgelände endet der Abzweig zur Hafeneinfahrt bei einer Bank mit Pflanzkübeln.

Die Mauerkronen am Zollhof und gegenüber der Hafenmeisterei liegen bei rund 8,25 m über dem simulierten Wasserspiegel, am niedrigen Beckenende bei 4,01 m. Die Sicht aus dem Sattel ist empfindlich gegenüber der Böschung der künstlichen Fahrkurve. Dort folgt die Verkleidung einem abgestuften Querschnitt. Bei 1.545 m bleiben die zwei flachsten Sichtstrahlen zur Kajütenmitte nur etwa vier Zentimeter über dem Gelände. Der Abschluss am rechten Geländer fällt deshalb schon innerhalb der ersten Platte leicht ab. Die Steine, Kalkspuren und feuchten unteren Lagen entstehen in [masonry.ts](./masonry.ts).

### Besucher

Die 38 Einträge umfassen 19 Sitzende, 13 Stehende und sechs Spaziergänger. Acht Gäste sitzen an den Tischen auf dem Deck, zwei Personen stehen an der Theke. Stühle und Bänke verwenden dieselben lokalen Koordinaten wie ihre Besucher. Die Sitzfläche liegt beim [Personenmodell](../promenade-people/README.md) 46 cm über dem Ursprung. Die besetzten Café-Stühle stehen mit der Mitte 98 cm vom Tischzentrum entfernt. Zwischen Hüfte und Tischkante bleiben rund 58 cm. Vom nächsten Schirmmast sind die Sitzmitten mindestens 1,48 m entfernt. Freie Tische, gebundene Schirme und die Stufen lassen Lücken zwischen den Gruppen. Die Spazierwege folgen der Neigung der Gehwege.

### Renderaufwand und Grenzen

- Die sieben Straßenabschnitte teilen sich einen 1024²-Atlas. Die beiden Kaimauern teilen sich einen 1024 × 512 großen Atlas. Alle Abschnitte wechseln bei 52 und 108 m Abstand zum Begrenzungsrechteck die Indexbereiche. Die Wände entfallen ab 138 m, die übrigen Abschnitte ab 175 m. Nur die Straßenabschnitte werfen bis 41 m Schatten. Die Kaimauern benötigen zusammen höchstens zwei zusätzliche Drawcalls und 9.304 Dreiecke.
- Mit DGM1 enthalten die neun Geometrien zusammen 92.762 Dreiecke und rund 9,09 MB Attribut- und Indexdaten. Die Messung im Meterabstand auf `city` ergab maximal neun Aufrufe. Bei 1.634 m erreichte die Dreieckszahl mit 84.668 ihren Höchstwert, einschließlich des zusätzlichen Durchlaufs für jeden aktiven Schattenwerfer. Die Tests begrenzen beide Strecken auf neun Aufrufe und 85.000 Dreiecke vor der Frustumprüfung. Das gilt für die statische Stage. Personen, Porträts und deren Schatten belasten die vorhandenen gemeinsamen Batches zusätzlich. Keine FPS-Messung am M1.
- Feste Sockel überbrücken lokale Höhenunterschiede. Pflaster und Geländer folgen dem Bodensampler. Die Schaufenster beziehen sich auf die beiden Wandabschnitte um `(-743.85, 1446)` und `(-716.85, 1430.5)` im Stadtmodell. Die Steinflächen folgen den Sehnen der vorhandenen Landtagsflügel aus `landmarks/civic.ts`. Diese Anker bei Änderungen an den Gebäuden oder an der Fahrlinie überprüfen.
- Die Strecke glättet und versetzt die realen Wege. Die Terrasse wurde zum sichtbaren Platz am weißen Gehry-Haus gerückt, die Pergola in den Sichtbereich des Wegs. Das Stadttor selbst steht über 200 m von diesem Weg entfernt. Ausstattung, Fassadendetails, Laufrichtungen auf Schildern und Bepflanzung sind eine gestalterische Interpretation. Die Stage ändert weder Gelände und Gewässer noch Gebäude- oder Brückengeometrie. Stoffe und Laub sind statisch.

## Prüfung und Fahrbilder

Aus dem Projektstamm nach Installation der Projektabhängigkeiten ausführen.

```sh
export STROM_ASSETS="$HOME/.cache/strom-assets"
npm run typecheck
npm test -- src/am-strom src/marina src/promenade-people --maxWorkers=1
for route in city north; do
  ROUTE="$route" OUT="$route" node tools/am-strom/ride.mjs 1545-wide 1554-wide 1620 1640-wide 1648-chase 1660 1710
  ROUTE="$route" FALLBACK=1 OUT="$route-basis" node tools/am-strom/ride.mjs 1545-wide 1554-wide 1620 1640-wide 1648-chase 1660 1710
done
```

Der Geometrietest verwendet die vollständigen Dreieckslisten. Er prüft den Korridor von ±2,35 m und −0,60 bis +5,00 m relativ zur Strecke sowie die Körper- und Kameravolumina aus `tools/clearance`. Für die Personen prüft er den seitlichen Abstand der Positionen und Wegsegmente, den Bodenkontakt an den Wegpunkten, den Abstand zu den Straßenlaternen, die Sitzflächen und die Tischabstände. Die beiden DGM1-Tests laufen bei vorhandenen `terrain/rhine.bin` und `terrain/north.bin` zusätzlich zum prozeduralen Ersatzgelände.

Die Mauerprüfung schneidet jedes Dreieck mit den Liegeflächen aller 48 Boote und aller Pontons einschließlich 50 cm Reserve. Für die sieben Stationen oben prüft sie in allen vier Fahrkameras die Sichtlinien zur Bootsmitte in 1,5 m Höhe, soweit Geländesampler und horizontaler 16:9-Bildwinkel die Sicht zulassen. Bei 1.545 und 1.648 m rechnet der Test auf beiden Seiten zwölf Grad Reserve für Schwenks ein. Das erfasst die zusätzlichen Mauergeometrien. Verdeckungen durch Masten, Bäume, Personen, andere Boote oder gröbere Gelände-LOD lassen sich in den Fahrbildern beurteilen.

Das Fahrbildwerkzeug bündelt den echten Renderer mit Vite im Speicher und rendert in lokalem Chrome über Playwright. Bis zur Integration mischt es die Besucher im Testbundle in die bestehende Personengruppe. `BASE=1` unterdrückt diese Ergänzung. `STROM_ASSETS` setzt für Tests und Fahrbilder den Datenordner anstelle von `public`. `FALLBACK=1` unterdrückt beim Rendern alle optionalen Dateien. Mit `WIDTH`, `ROUTE` und `OUT` lassen sich Bildbreite, Strecke und Unterordner in `~/.cache/am-strom/` wählen. Lichtwechsel etwa mit `1623-chase-sunset`. Die Konsolenzähler des Werkzeugs erfassen das ganze Bild samt restlicher Stadt und Nachbearbeitung. Keine Fahrbilder einchecken.

## Öffentliche Referenzen

Nur für die Sichtprüfung und Gestaltung verwendet. Keine Bilddateien, Logos, Texturen oder fremden Modelle übernommen.

- [Stadtplan Düsseldorf, S. 12–13](https://www.visitduesseldorf.de/_Resources/Persistent/460c9046919bb5f20e64b06c46479258d600f9e9/DT_Barrierefrei_2025_A4_DE_Online.pdf#page=14) und [Streckengrundlage mit Quellen und Lizenz](../course/README.md) für Lage und Orientierung.
- [Stadt Düsseldorf, Freiflächengestaltung im Medienhafen](https://www.duesseldorf.de/verkehrsmanagement/verkehrsmanagement/oeffentliche-raeume-und-plaetze/in-planung/freiflaechengestaltung-im-medienhafen) zu steinernen Ufern, historischen Pollern, Sitzblöcken und Geländern. [Uferfoto mit Promenade](https://www.behance.net/gallery/143448895/Neuer-Medienhafen-Duesseldorf-Germany) für Klinker und Stabteilung.
- [Blick über die Stege zum Zollhof](https://www.opreismetco.nl/duitsland/bezienswaardigheden-in-dusseldorf/) für Steinfarbe, Kalkränder, Steigleitern und die schrägen Treppen. [Blick auf Hafenmeisterei und Ufer](https://www.anadventurousworld.com/wp-content/uploads/2019/06/neur-zollhof-dusseldorf-1024x684.jpg) für die unterschiedlichen Höhen der Ufer. [Visit Düsseldorf zum Medienhafen](https://www.visitduesseldorf.de/files/assets/pdf/presse/themenservice/deutsch/Duesseldorf_Medienhafen_2018.pdf) zur historischen Hafenausstattung.
- [Hafenterrasse bei den Gehry-Bauten, Fotostrecke](https://www.hola.com/viajes/20231026242462/dusseldorf-alemania-ciudad-moderna/) und [WDR, Blick auf die Promenade](https://www1.wdr.de/nrw/rheinland/medienhafen-duesseldorf-turm-100~_v-gseapremiumxl.jpg) für die dunklen Schirme, Holzflächen, Pflanzgefäße und Tischreihen.
- [Stadt Düsseldorf, Auslobung zur Landtagserweiterung, Kapitel 3](https://www.duesseldorf.de/fileadmin/Amt61/Planung/03_Bilder_und_Plaene/03_Wettbewerb_Erweiterung_Landtag_NRW/Auslobung.pdf#page=16) für Bestandsfotos, Parkwege, Baumreihen, Pergola und Sichtachsen. [Landtagsflügel](https://commons.wikimedia.org/wiki/File:Landtag_Nordrhein-Westfalen_003.jpg) und [Eingang am Landtag](https://www.wdrmaus.de/hoeren/MausLive/Reportagen/landtagnrw.php5) für Steinverband und dunkle Fensterbänder.
- [Platz unter der Rheinkniebrücke](https://q-park-online-prod.azureedge.net/-/media/images/website/qpark-de/a/apollo/apollo-theater_picture.jpg?rev=0da473de-9201-4a43-ac3a-b3ea33e569b0) für Kugelleuchten und Fahrräder. [KHM, Plakatsäulen im Stadtraum](https://www.khm.de/termine/news.5071.public-art-die-litfaSssaule-als-massenmedium/) für Proportionen und Profil der Säule.
