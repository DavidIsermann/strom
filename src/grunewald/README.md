# Wald der Havelrunde

```ts
import { createGrunewald } from '../grunewald'

const trees = await createGrunewald(course, sections, terrain.ground, exclusions, signal)
stages.push(trees)
```

Der Aufrufer übergibt den geschlossenen Kurs, die Abschnitte mit from, to und kind
(krone, chaussee oder urban), den Bodensampler und Sperrkreise in lokalen Metern.
Sperrkreise für den Turm, die Messe, Straßenmöbel, Waldwege und Brücken einschließlich
der gesonderten Baumfreihaltungen zusammenführen. Der Aufbau prüft das AbortSignal
auch zwischen den Teilen des Atlas. Wie bei den übrigen Stages vor jedem Bild
update(x, z, timeSeconds) aufrufen und beim Verlassen dispose().

## Platzierung

Die X-Achse zeigt nach Osten, Z nach Süden und Y nach oben. Der Ursprung liegt
bei 13,25° Ost und 52,49° Nord. Ein Längengrad entspricht 67.900 m, ein Breitengrad
111.270 m. Die Höhe kommt direkt von ground und enthält bereits den Abzug von
29,38 m für den Havelpegel. Werte bis 24 cm über Wasser sowie ungültige Höhen
entfallen. Große Stämme reichen unter die Oberfläche, damit der Wurzelfuß auch
an einem Hang geschlossen bleibt.

[Die Standorttabelle](stands.csv) ist eine aus Berliner Geodaten und
[© OpenStreetMap-Mitwirkenden](https://www.openstreetmap.org/copyright)
abgeleitete Datenbank unter [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
[Quellen, Stand, Datenlizenz Deutschland – Zero 2.0 und Reproduktion](../../tools/grunewald/README.md)
sind beim Generator dokumentiert. Die Tabelle enthält ausschließlich öffentliche
Landschaftsdaten. Unter macOS und Linux genügt der Quellstand. Es gibt keine
zusätzlichen Modelle, Texturen oder Netzwerkabrufe für die Vegetation.

Der Generator schneidet unter anderem Gleise, Straßen, Gebäudeflächen, Gewässer
und Sichtachsen aus. Die Laufzeit prüft jeden Standort gegen die tatsächliche
Fahrlinie. Dazu gehört der Schluss der Runde. Die Breite ist seitenabhängig
und im 25-m-Übergang gilt jeweils die größere Breite. Hinzu kommen 1,5 m für
ausgewachsene Bäume, 2,75 m für Bäume unter 11 m Höhe und bei Sträuchern 0,6 m plus
125 Prozent ihrer Höhe. Brückendecks erhalten 10 m je Seite vor diesem Zuschlag.

## Darstellung

Zwei Kiefernformen, zwei Laubbaumformen, eine Birke und ein mehrstämmiger
Strauch teilen sich einen 2048²-Atlas mit Mipmaps (rund 21,3 MiB auf der GPU).
Jede Form entsteht aus einem gemeinsamen Astgerüst für drei Detailstufen.

- In der Nähe haben die Stämme Wurzelrippen, Astabbrüche, eine gekrümmte Achse
  und gerichtete Borkenstruktur. Auf einigen Abschnitten der Chaussee tragen
  kräftige registrierte Laubbäume zur Straße hin verwitterte weiße Farbfelder.
  Die Auswahl ist gestalterisch angenähert. Es gibt keine amtlichen Standorte
  für die hier gezeigten Markierungen.
- Die mittlere Stufe übernimmt die Hauptäste und vereinfachte gefaltete
  Blattgruppen. Die beiden vorderen Stufen werfen und empfangen Schatten.
  Laterale Triebe übernehmen dieselbe Windphase in Kamera und Schattenkarte.
- Ferne Kronen projizieren Äste und Blattgruppen auf zwei Dreiecke pro Baum.
  Die zweite Abtastung enthält die Richtung der Blattgruppen und den offenen
  Himmelsanteil. Die Ansicht bleibt eine Annäherung mit begrenzter Parallaxe.
  Die Reichweite variiert reproduzierbar je Baum von 220 bis 1.100 m.
- Zwischen mittlerer und ferner Stufe öffnet sich die Krone büschelweise mit
  scharfer Kante. Am Ende der Reichweite wächst der Baum vom Stammfuß aus auf.
  Beides vermeidet Teildeckung über ganze Kronen, die MSAA auf manchen
  Grafikkarten als Punktraster zeigt. Details in [coverage.ts](../trees/coverage.ts).

Das Raster hat 96 m Kantenlänge. Alle 65 cm Bewegung werden die lokalen Instanzen
neu zugeordnet. 18 Plätze in der Nähe und 142 in der mittleren Stufe gelten
gemeinsam für alle Arten. Kleine Sträucher wechseln früher. Überlappungen zählen
bereits zum Budget. Die [gemeinsame Auswahl](../trees/transitions.ts) folgt der
Fahrt auch zwischen zwei Rasterabfragen. Der Shader führt die nahen Äste und
Blattgruppen bis auf die vereinfachte Form der mittleren Stufe zurück, bevor er
das Netz wechselt. Farbe und Schatten durchlaufen dieselbe Bewegung. Die
18 Instanzgruppen benötigen bis zu 18 Haupt- und zwölf
Schattenaufrufe für eine gerichtete Lichtquelle. Das Material verwendet
Shader-Bausteine von Three.js r188.

## Messung

Bei der Prüfung der 22,13-km-Runde in 5-m-Schritten blieben nach dem Filter
für Fahrbahn und Decks 64.175 von 64.781 Standorten erhalten, davon 236 mit
Farbfeld. Dieser Test nimmt überall trockenen Boden an und setzt keine externen
Sperrkreise. Die höchste Zahl lag bei 111.380 Dreiecken im Hauptpass und
216.170 einschließlich der Sonnen-Schattenkarte. Der Median mit Schatten lag
bei 204.404 Dreiecken.

Mit dem Berliner Höhenmodell blieben 63.923 Standorte, mit dem Ersatzgelände
64.163. Der kleinste seitliche Abstand der geprüften Ast-, Stamm- und Blattpunkte
zur Fahrbahn betrug in beiden Varianten 52,8 cm, einschließlich der Reserve für
Windbewegung. Der Sichttest in Chrome unter Linux umfasste auch die Seitenblicke
auf den Turm bei km 11,308 und km 11,337. Die Probe erfasst weder die Kosten
der vollständigen Berliner Welt noch die Bildrate auf dem M1.
