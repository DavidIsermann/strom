# Kaiserswerth und Wittlaer

`createOldTowns({route, eastBank}, ground)` aus [index.ts](./index.ts) liefert `root`, `lamps`, `setDusk(enabled)`, `update(x, z, timeSeconds)` und `dispose()`. Einmal pro Fernkurs aufbauen, die Gruppe der Szene hinzufügen und die **Radposition** pro Frame übergeben. Die Zeit bleibt für die festen Bauwerke ungenutzt. `dispose` entfernt die Gruppe und gibt ihre GPU-Ressourcen frei. `exclusions` enthält Kreise in Metern für den Gebäudefilter von Nordstadt.

X zeigt nach Osten, Z nach Süden, Y nach oben. Wasser liegt bei Y = 0. Die Sockel verwenden direkt die korrigierte Geländeabfrage des Fernkurses. Bei eigenen NHN-Messungen gilt `y = NHN − waterLevelNHN(z)`. Mauern und Geländer orientieren sich an der geglätteten Rückfahrt, die Anleger an der simulierten Wasserlinie. Die Streckenreferenz für die Abstimmung war `rhein/fernkurs` bei `f38d8d4`.

## Umfang

- Bockumer Ufer an der Duisburger Stadtgrenze mit Gartenwirtschaft am Hasselberg, Schwarzbachquerung, St. Remigius, Brand’s Jupp, Myriameterstein LIX und Treidelstation Haus Werth.
- Stadt- und Stiftsmühle, Herbert-Eulenberg-Weg mit Schiffsanleger, Zollhaus, Häuser am Markt und Stiftsplatz, Hochwassermauer mit Anker, Treppen und St. Suitbertus.
- Kaiserpfalz mit durchbrochener Rheinfront, Nordportal, Plattform und Brücke am Klever Turm, Kellerarkaden und Zisterne. Südlich folgen Burghof, Haus Freiheit, Alte Rheinfähre und feste Auffahrt der Autofähre.

Die Modelle sind für Außenansichten ausgelegt. Öffnungen, Mauerabbrüche, Anstriche und die Platzierung einzelner Ausstattungsstücke sind gestalterisch angenähert. Der Schwerpunkt liegt am befahrenen Ufer. Innenräume, das weiter landeinwärts liegende Wasserwerk, die bewegliche Fähre und Rheinkilometertafeln gehören nicht zum Modul.

## Wittlaer aus Fahrersicht

Kilometertafel 759 (24.526 m) und St. Remigius (ab 25.480 m im Blick) liegen rund einen Kilometer auseinander. Strahlen von der Verfolgerkamera durch die vollständige Szene ergaben:

- Der Kirchturm ist von etwa 25.480 bis 25.634 m im Bild, 330 bis 480 m entfernt. Frei sichtbar ist er ab rund 10 m über dem Kirchplatz, darunter verdecken ihn Gelände und Häuser. Danach dreht der Weg nach Süden und die Kirche liegt außerhalb des Bildes.
- Kirchtreppe, Kirchhofmauer und der untere Turm mit dem Portal sind vom Weg nicht zu sehen. Dort lohnt kein weiterer Ausbau.
- Der Myriameterstein LIX steht direkt am Leinpfad, laut [OSM](https://www.openstreetmap.org/node/5148244429) 2,3 m neben der Fahrlinie. Er fehlte bisher. Zwischen 26.120 und 26.191 m ist er in allen drei Vorwärtskameras vollständig frei.

[milestone.ts](./milestone.ts) baut den Stein mit einem kurzen Weidezaun. [churches.ts](./churches.ts) gliedert den Turm nach Foto in glatten Schaft, Lisenengeschoss und niedriges Glockengeschoss mit zwei Rundbogenfriesen.

| Angabe | Grundlage |
| --- | --- |
| Lage, 400 m nördlich von Haus Werth | belegt, OSM und Wikipedia |
| Schaft 50 × 50 cm, Gesamthöhe rund 1,2 m, breiterer Sockel, flache Pyramide | Maße vom baugleichen Stein in Nierst, Proportionen aus Fotos in Wittlaer |
| „590,000 K.M. von Basel“, „234,450 K.M. bis Rotterdam.“ zum Weg hin | belegt. Der Stein steht seit der Restaurierung um 180° gedreht |
| „227,180 K.M. von der Landes Grenze“ auf der Nordseite | abgeleitet aus Stein 48 (117,180 km) plus 110 km, passend zu den 227 km in Nierst. Wortlaut am Stein 59 nicht geprüft |
| Römische Nummer und Pegelhöhe auf der Landseite | nicht modelliert, vom Weg unsichtbar. Die Quellen nennen verschiedene Höhen |
| Achse 3,62 m links der Fahrlinie | bewusst 1,3 m weiter außen als OSM, damit die Seitenkamera frei bleibt |
| Eichenpfosten und drei Drähte hinter dem Stein | belegt durch Fotos. Abstand 2,45 m und Länge von 69 m geschätzt |
| Gurtgesimse des Turms bei 10,5 und 14,6 m, Schallöffnungen von 15,0 bis 16,4 m | aus einem Foto entzerrt, etwa ±0,5 m. Traufe und Spitze passen zum DOM1 |

Positionen der Verfolgerkamera für die Abnahme: **25.550** und **25.620** (Turm über dem Ortsrand), **26.170** (Stein und Zaun in der Wiese), **26.187** (Schrift auf Nord- und Wegseite), **26.191** (Stein im Vorbeifahren, dazu einmal die Seitenkamera bei 26.200).

Kosten: ein zusätzlicher Zeichenaufruf nur zwischen etwa 25.930 und 26.465 m, dazu im Nahbereich einer im Schattenpass. Bis 48 m sind es 2.238 Dreiecke, darüber 384, ab 270 m keine. Die Geometrie belegt 118 KiB. Der Turm kommt ohne weiteren Aufruf aus. Abends gelten Umgebungslicht und Turmaufhellung wie bisher, der Stein hat kein eigenes Licht. Eine Bildprüfung im Browser steht noch aus.

Quellen zum Stein sind [Deutsche Leuchtfeuer, Wittlaer](https://www.deutsche-leuchtfeuer.de/binnen/rhein/rheinkilometer/myriameterstein-59-rechts.html) und [Nierst](https://www.deutsche-leuchtfeuer.de/binnen/rhein/rheinkilometer/myriameterstein-59-links.html) sowie [Wikipedia](https://de.wikipedia.org/wiki/Myriameterstein). Die Turmgliederung folgt den Aufnahmen bei [Komoot](https://www.komoot.com/highlight/1010728). Alle Fotos dienten nur der Ansicht. Schrift und Steinkörnung sind selbst gezeichnet.

## Kaiserpfalz aus Fahrersicht

Der Weg führt zwischen 28.240 und 28.440 m in rund 3 bis 9 m Abstand an der Ruine vorbei. Die Verfolgerkamera sieht zuerst Plattform und Nordfassade, danach streift der Blick die 50 m lange Rheinfront. Die Seitenkamera schaut zum Wasser und zeigt die Mauer nicht. Hof und Innenmauern liegen dahinter und blieben bis auf den Steinverband unverändert.

[palace.ts](./palace.ts) enthält den Bau, [bond.ts](./bond.ts) den Mauerverband. Eine Tabelle mit 64 × 64 Zufallswerten legt jede Fuge fest. Der Shader malt danach dicht gepackten Bruchbasalt und verwitterte Trachytquader. Im Nahbereich stehen dieselben Steine zusätzlich um 1 bis 5 cm vor. Der Shader aus [fabric.ts](./fabric.ts) bleibt für alle anderen Orte gleich, die Erweiterung hängt nur am Material dieses Moduls.

| Angabe | Grundlage |
| --- | --- |
| Lage der Öffnungen und hellen Streifen | belegt. Aufriss und Rheinfoto stimmen auf etwa 0,3 m überein. Im Süden saßen die Fenster vorher bis zu 2,4 m daneben |
| Aufbau von unten: dunkler Fuß, helles Quaderband, Basalt mit verzahnten Trachytstreifen | belegt durch Aufriss und Fotos. Höhen 2,4 und 4,0 m aus dem Foto, etwa ± 0,3 m |
| Mauerkrone mit Absatz bei 41 m, Höhe 12,7 bis 14,8 m | belegt, DOM1 auf ± 0,5 m |
| Rahmenlose große Öffnung mit Stahlgerüst, südliches Fenster mit Ziegelgewände und Gitter | belegt durch Foto |
| Nordfassade mit Ziegelaufsatz, Mauerabbruch, Fenstern und Portal | belegt durch Fotos, Maße daraus etwa ± 0,4 m |
| Plattform des Klever Turms, 3,6 m hoch mit Brüstung, Brücke und offener Durchgang | belegt, DOM1, OSM und Fotos. Steinbild der Rheinseite geschätzt |
| Lage der Plattform zum Weg | bewusst verändert. Sie steht rund 3 m weiter landeinwärts und leicht gedreht, weil die geglättete Fahrlinie die Ecke schneidet |
| Landseitige Treppe zur Plattform, einzelne Steine, Bewuchs und Flechten | geschätzt |
| Keine Ziegelmauer zwischen 28.235 und 28.287 m | DOM1 und DGM1 zeigen eine flache Rasenböschung. Unter den Bäumen bei z = −7803 bis −7782 ist der Befund nur aus dem DGM1 abgeleitet |

Nicht modelliert: das Geländer am Rheinrand (auf dem Foto erkennbar, würde aber den Raum der freien Kamera einschränken), die bis zu 8 m hohen Büsche der Böschung (gehören zum Pflanzplan in Nordgrün) sowie Kellertür und Bogen im Fuß, die nur der alte Aufriss zeigt.

Positionen der Verfolgerkamera für die Abnahme: **28.262** (Plattform und Nordfassade ohne die frühere Ziegelmauer), **28.290** (Portal, Brücke, Mauerabbruch), **28.316** (Steine der Plattform aus der Nähe, Ecke mit Quaderband, Durchgang), **28.336** (Basalt und Quaderband im Streiflicht, auch bei Sonnenuntergang und Dämmerung), **28.356** (große und südliche Öffnung).

Kosten: weiterhin ein Mesh und kein weiterer Zeichenaufruf. Bis 92 m vom Mittelpunkt sind es rund 33.100 Dreiecke, darüber hinaus 7.500, ab 412 m 3.800. Im Nahbereich gilt das auch für den Schattenpass. Die Geometrie belegt 1,2 MiB, die Fugentabelle 16 KiB. Die plastischen Steine teilen ihre Eckpunkte. Der Shader liest pro Bildpunkt der Pfalz höchstens acht Texturwerte.

Das Bauwerk hält 3,2 m Abstand zur Fahrlinie und 0,7 m zu jeder Fahrkamera.

### Aussehen der Steine

Die erste Fassung zeigte gleich große, gewölbte Basaltköpfe mit breitem hellem Mörtel und fast weiße Quader. In Bewegung wirkte das wie Noppen. Der Vergleich mit den Fotos im gleichen Maßstab (Nordfassade rund 63 Bildpunkte pro Meter, Rheinfront 45) ergab:

| Merkmal | Fotos | vorher | jetzt |
| --- | --- | --- | --- |
| Helligkeit Trachyt zu Basalt samt Fugen, linear | 3,5 bis 5 | rund 4 | 4,2 |
| Trachyt, mittlere Helligkeit im Tageslicht, linear | nicht absolut messbar | 0,53 | 0,31 bis 0,36 |
| Streuung im Trachyt (Standardabweichung durch Mittel) | 0,29 bis 0,50 | 0,28, fast nur aus Fugen | 0,30 bis 0,36, aus dem Stein |
| Basaltanteil der Wandfläche | dicht gepackt, Fugen 2 bis 3 cm mit offenen Zwickeln | runde Köpfe, breite Fugen | 78 %, Fugen um 2 cm mit Zwickeln |
| Vorstand der Basaltsteine | wenige cm, viele fast bündig | 3,5 bis 9 cm | bis 5 cm, jeder sechste bündig |

- **Belegt durch Fotos:** gebrochene, vieleckige Steine in welligen Lagen, einzelne flache Doppelsteine, wechselnde Quaderhöhen, dunkle Fugen im Trachyt, ockerfarbene Flechten im oberen Drittel, Ruß- und Regenspuren, vereinzelte braune Steine, bewachsene Fugen.
- **Geschätzt:** Lage jedes einzelnen Steins und Flecks, absolute Helligkeit. Belichtung und Tonwertkurve der Fotos sind unbekannt, deshalb wurden nur Verhältnisse übernommen. Der dunkle Fuß unter 2,4 m ist auf den Fotos von Büschen verdeckt. Sein Steinbild folgt der übrigen Wand.
- **Schrägblick:** Der Shader kennt die Größe eines Bildpunkts getrennt entlang und quer zur Wand. Dünne Fugen verblassen flächentreu. Stoßfugen, Einzelsteine und Relief blenden aus, bevor ein Bildpunkt einen halben Stein überspannt, die Lagen später.

Geprüft ohne Browser und GPU: Der GLSL-Text der Pfalz lief als C++ auf der CPU, mit Geometrie, Fahrkamera, Sonne und Tonwertkurve der App, aber ohne Schatten, Gelände und Nebel. Die alte Fassung deckte sich dabei sichtbar mit den Bildern aus der App. Bei 28.336 m sinkt die sprunghafte Helligkeitsänderung bei Verschiebung um einen Viertelbildpunkt am fernen Ende der Wand von 6,4 auf 4,0 von 255 Stufen und am Fuß von 9,8 auf 5,4. Eine 16-fach abgetastete Referenz liegt bei 3,8 und 4,5. Der vollständige Fragment-Shader wurde mit `glslangValidator` übersetzt. Bild und Bewegung im Browser sowie die Dämmerung stehen noch aus. Die Anstrahlung fällt abends auf dem dunkleren Trachyt entsprechend schwächer aus.

Quellen: Aufriss [Fig. 57, Palas zu Kaiserswerth](https://commons.wikimedia.org/wiki/File:Kaiserswerth_Aufriss.jpg) (gemeinfrei), Rheinfoto und Nordfassade bei [baukunst-nrw](https://www.baukunst-nrw.de/objekte/3185-kaiserpfalz-kaiserswerth), weitere Ansichten auf [Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:Kaiserpfalz_Kaiserswerth), DOM1 und DGM1 Kachel 342/5685 (2022), OSM-Wege [Pfalzmauern](https://www.openstreetmap.org/way/145080114) und [Brücke](https://www.openstreetmap.org/way/1446377159). Material laut [Wikipedia](https://en.wikipedia.org/wiki/Kaiserpfalz_Kaiserswerth). Alle Fotos dienten nur der Ansicht.

## Blaue Stunde

Der Renderer ruft `setDusk(light === 'dusk')` beim Aufbau, nach Wiederherstellung und beim Wechsel auf. Der Schalter ändert nur eine Uniform. Das bestehende Byte `finish` enthält unten drei Bits für das Material und oben fünf für den Lichtakzent. Vier inverse Modelltransformationen beziehen die Aufhellung von Tuff, Ziegeln und Basalt auf die tatsächlichen Fundamente. Die Fenster nutzen vorhandene Glasflächen und UVs. Die Bildwirkung entsteht vor Tonemapping und Nebel, ohne zusätzliche Szenenlichter, Schattenkarten, Texturen oder Zeichenaufrufe der Ortsmodelle.

Fünf Laternen am Ufer und zwei auf der Burghof-Terrasse melden ihre Glasmittelpunkte in Weltmetern, jeweils 3,925 m über dem Mastfuß. [Lamplight](../world/lamplight.ts) zeichnet die Lichtpunkte und beleuchtet die Umgebung. Die kleinen Leuchten unter den Schirmen bleiben Bestandteil der Tischgruppen. Reflektoren am Schwarzbach und an der ehemaligen Treidelstation reagieren auf Abstand und Einfallswinkel. Das Streiflicht an der Ruine und die Lichtverteilung in den Häusern sind gestalterische Annäherungen. Es gibt keine Simulation von Innenräumen oder gemessenen Leuchtstärken.

Die Tabelle nennt die geprüften Positionen der Verfolgerkamera ab Spielstart auf der Großen Rheinschleife.

| Streckenmeter | Motiv |
| ---: | --- |
| 23574 | Gartenwirtschaft am Hasselberg |
| 25595–25634 | St. Remigius über dem Deich, Ortsrand von Wittlaer |
| 25685 / 26580 | Geländer am Schwarzbach und Haus Werth |
| 27835 / 28084 | Stiftsmühle und Marktzugang am Schiffsanleger |
| 28138–28159 | St. Suitbertus mit Obergaden und Vierpässen |
| 28273–28329 | Nordportal und durchbrochene Rheinfront der Kaiserpfalz |
| 28372–28389 | Burghof mit Treppe und Terrasse |

Die [städtischen Fotos](https://www.duesseldorf.de/verkehrsmanagement/verkehrsmanagement/beleuchtung) und die [Denkmalliste zur Gasbeleuchtung](https://www.duesseldorf.de/fileadmin/Amt63/denkmalschutz/Gasleuchten/200926_Denkmalliste-Gasbeleuchtung_Anhang-1_Tabelle-Einzelstandorte-denkmalwerte-Leuchten.pdf#page=316) (Herbert-Eulenberg-Weg, 3211-001 bis 3211-007) dienen als Referenz für die historischen Mastleuchten. Die Standorte im Modell folgen dem Spielweg. Die [Forschungsstelle Glasmalerei](https://www.glasmalerei-ev-web.de/pages/b7177/b7177.shtml) dokumentiert die Farbigkeit der Fenster von St. Suitbertus. Die Glasflächen abstrahieren die Farben ohne Übernahme der Bildmotive. Die [Rheinische Post vom 5. Februar 2019](https://www.kaiserpfalz-kaiserswerth.de/wp-content/uploads/2019/02/190205-RP_Jahresausblick-2019.pdf) beschreibt die rheinseitige Anstrahlung. Zahl und Montage der damaligen Scheinwerfer sind im Modell nicht nachgebildet. Für die Terrasse diente die [Abendansicht des Biergartens](https://www.duesseldorfer-anzeiger.de/duesseldorf/spaziergang-durch-kaiserswerth_aid-36132661) als Orientierung. Alle Aufnahmen dienten nur der Ansicht.

## Darstellung und Prüfung

16 örtliche Gruppen mit je einem indizierten Mesh, drei Detailstufen über `drawRange`, einer gemeinsamen, prozedural erzeugten 256²-Textur und der Fugentabelle der Pfalz. Der Materialzusatz verwendet `MeshStandardMaterial.onBeforeCompile` für Three.js r188 / WebGL. Er benötigt weder Bilder noch Netz- oder DOM-Zugriff. Schattenwurf ist auf den Nahbereich begrenzt.

`npx vitest run src/kaiserswerth` prüft unter anderem die Durchbrüche, den 5,2 m breiten freien Korridor, Ausschlusskreise und die Freigabe. Mit vorhandenem `src/long-course` wird der volle Kurs geladen, sonst ein gekürzter Testauszug. Beim Durchlauf mit `f38d8d4` liegen höchstens 10 Meshes und rund 58.000 Dreiecke pro Hauptpass (seit dem Ausbau der Pfalz 72.000) im Sichtbarkeitsbereich vor Frustum-Culling. Die Geräteperformance hängt auch von Terrain, Vegetation und den anderen Szenenteilen ab.

## Grundlagen

- Geodaten © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), Auszug [BBBike Düsseldorf](https://download.bbbike.org/osm/bbbike/Duesseldorf/), Stand 19.12.2026. Die bearbeiteten OSM-Geodaten einschließlich der daraus abgeleiteten Koordinaten und Testpunkte stehen unter [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Die Attribution der App beibehalten. Verwendet wurden u. a. [Pfalzmauern](https://www.openstreetmap.org/way/145080114), [St. Suitbertus](https://www.openstreetmap.org/way/52882428), [Mühle](https://www.openstreetmap.org/way/198817947), [St. Remigius](https://www.openstreetmap.org/way/52882431), [Haus Werth](https://www.openstreetmap.org/way/91924939), [Schiffsanleger](https://www.openstreetmap.org/way/55962756) und [Fährzufahrt](https://www.openstreetmap.org/way/6992660).
- Land NRW, Geobasis NRW, [LoD2](https://www.opengeodata.nrw.de/produkte/geobasis/3dg/lod2_gml/lod2_gml/), [DGM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dgm1_tiff/dgm1_tiff/) und [DOM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dom1_tiff/dom1_tiff/), [dl-de/zero-2-0](https://www.govdata.de/dl-de/zero-2-0). Grundrisse und Höhenprofile aus den Kacheln 340/5689, 341/5685, 341/5689, 342/5685, 342/5687 und 342/5688 in EPSG:25832 wurden in die lokale Projektion umgerechnet.
- Bild- und Formreferenzen bei baukunst-nrw für [Kaiserpfalz](https://www.baukunst-nrw.de/objekte/3185-kaiserpfalz-kaiserswerth), [St. Suitbertus](https://www.baukunst-nrw.de/objekte/2507-st-suitbertus-kaiserswerth) und [Stadtkern](https://www.baukunst-nrw.de/objekte/3219-historischer-stadtkern-kaiserswerth), außerdem [St. Remigius](https://www.sankt-suitbertus.de/kirchen/st.-remigius/), [Stiftsmühle](https://www.kuladig.de/Objektansicht/KLD-343343), [Wittlaerer Denkmäler](https://www.wittlaer.net/de/pages/denkmaler), Straßenansichten von [Kaiserswerth](https://www.keifzicke.de/Stadtteile_Kaiserswerth.html) und [Wittlaer](https://www.keifzicke.de/Stadtteile_Wittlaer.html), [Haus Freiheit](https://haus-freiheit.de/), [Brand’s Jupp](https://www.brandsjupp.de/) und [Aschlöksken](https://www.komoot.com/de-de/highlight/95908). Die Fotos dienten nur der Ansicht.
