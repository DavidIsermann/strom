# Menschen an der Rheinwerft

`createPeople(people: Pedestrian[])` baut eine Gruppe für den Three.js-WebGLRenderer (r188).
Einmal in die Szene einhängen und vor jedem Rendern `update(x, z, timeSeconds)` mit
der horizontalen Beobachterposition und der **absoluten Zeit in Sekunden** aufrufen.
`dispose()` entfernt die Gruppe und gibt Geometrien, Instanzpuffer, Texturen und Materialien frei.

- Alle Positionen sind in Metern im Koordinatensystem der Gruppe angegeben.
  `heading` ist die Rotation um Y in Radiant. Null blickt nach −Z, π/2 nach −X.
- Der Ursprung liegt unter der Hüftmitte am Boden. Beim Sitzen gehört die Sitzfläche
  46 cm darüber. Vor dem Ursprung rund 80 cm für Knie und Schuhe frei lassen.
  Einige Sitzende halten einen Becher. Stühle, Tische und Bänke werden separat platziert.
- Bei `walk` und `run` wird der Ursprung vor die Weltpunkte aus `path` gesetzt.
  Ein wiederholter Startpunkt ist zulässig. Die Laufrichtung folgt der Strecke.
  Die Höhe wird linear interpoliert. Die Personen bremsen an beiden Enden,
  drehen sich und gehen zurück. Ohne begehbares Segment bleiben sie am Platz.
- Die aufrufende Stadtlogik platziert Gruppen und hält Wege, Sitzplätze und
  Wendepunkte von Radweg, Hindernissen und anderen Personen frei. Es gibt keine
  selbstständige Wegsuche. Für jede Person wird eine eigene Route angegeben.
  Gruppen gleicher Bewegungsart behalten ein gemeinsames Tempo, wenn ihre Routen
  in X/Z um einen konstanten Vektor von höchstens 1,8 m versetzt sind und der
  Höhenunterschied am Start höchstens 18 cm beträgt. So können Begleiter
  nebeneinander laufen, mit jeweils eigener Schrittlänge und Phase.
- Körperbau, Kleidung, Haare und Gangphase hängen reproduzierbar von Position und
  Listenindex ab. Reihenfolge und Platzierung pro Szene deshalb stabil halten.

## Bewegung und Gestaltung

`motion.ts` berechnet die Weglänge während Anlauf, Reise und Abbremsen. Gehende
brauchen dafür 0,8 s, Laufende 1,3 s. `gait.ts` legt die Tritte beider Füße auf die
Route und rechnet sie in das bewegte System des Körpers um. In der Stützphase bleibt
der Schuh deshalb auch in Kurven, an Ecken und bei wechselnder Steigung an seinem
Platz und rollt über Ferse und Ballen ab. Beim Abdruck nimmt er über `pushOff` weich
Fahrt auf, damit das fast gestreckte Knie nicht ruckt. Beim Wenden setzt jeder Fuß
zweimal um. Er hebt ab, schwenkt seitlich aus und senkt sich erst dann ab.
Nur wo ein Schuh über einem Knick im Höhenprofil steht, taucht eine Sohlenkante
wenige Millimeter ein.

Die Schrittlänge folgt dem Tempo. Laufende verlängern vor allem den Schritt bei rund
155 bis 175 Schritten pro Minute, Gehende verteilen es auf Schrittlänge und Takt.
Das gilt auch für Begleiter, die sich dem Tempo der Gruppe anpassen. Aus Tempo und
`manner` entsteht der Laufstil vom lockeren Trab mit Fersenaufsatz bis zum schnellen
Lauf mit flachem Aufsatz, hoher Ferse und kräftigem Armschwung. Es gibt dafür keine
festen Klassen und keine zusätzlichen Modelle.

Die Knie folgen über inverse Kinematik. Das Standbein ist beim Gehen fast gestreckt
und beugt sich beim Laufen auf rund 40°. Das Becken kippt zur unbelasteten Seite und
dreht gegen den Brustkorb. Reicht ein Bein nicht bis zum Tritt, senkt sich das Becken,
statt den Fuß mitzuziehen. Unterarme und Hände schwingen zeitversetzt. Die Prüfung der
Gelenkwinkel, einen Bildstreifen und passende Stationen beschreibt
[tools/lauftechnik](../../tools/lauftechnik/README.md).

Kleidung, Schuhe, Haare und Requisiten entstehen aus Querschnitten. Der gemeinsame
512 × 512 große RGBA-Atlas in `atlas.ts` enthält Stoffdruck, Falten, Haarsträhnen
und Gesichtsdetails. `features.ts` modelliert die Kopfoberfläche in Millimetern
relativ zur Hüfte. `portrait.ts` ergänzt Haare, Kappe und Brille. Der Blick folgt
dem Kopf. Lidbewegung und Mundwinkel verändern sich über `personInfo.zw` im
Fragmentshader `printFragment`. Augen und Lippen bleiben stilisiert.

`tailor` und `makeAtlas` geben gleiche Schnitte und Pixel mehrfach aus, ohne sie neu
zu berechnen. Die Arrays deshalb nicht verändern. Attribute und Texturen legt jede
Gruppe selbst an und gibt sie selbst frei. Gemerkt wird nur, was gerade getragen wird.

Die Fans verwenden weiter den separaten Trikotdruck und die einfachere Kopfform.
Beide Gruppen teilen sich das Skelett, die Instanzverwaltung und den weichen
Bodenschatten aus `../supporters/contact.ts`. Die Passanten richten diesen an der
lokalen Weghöhe und -neigung aus. Er blendet zwischen 18 und 28 m aus.

## Renderbudget

Eine Float-Textur enthält die Gelenktransformationen und linearen Farbwerte
für bis zu 60 Personen. Farb- und Tiefenpass verwenden dieselbe Pose über
`onBeforeCompile`. Bei einem Three.js-Upgrade die Shader-Chunks prüfen.
Sonne, HemisphereLight, ACES und Schattenkamera stellt die aufrufende Szene.

| Detailstufe | Entfernung | Personen | Dreiecke pro Person |
| --- | ---: | ---: | ---: |
| Nah, vier Schnitte | bis 20 m | 8 | 7.894–8.130 |
| Mittel, mit Requisiten | bis 40 m | 15 weitere | 1.398 |
| Silhouette | bis 160 m | übrige bis 60 | 321 |

Die Stufen wechseln ohne Überblendung und behalten die Pose. Im Farbpass
fallen höchstens 98.127 Dreiecke und acht Drawcalls an, einschließlich vier
Dreiecken pro Person für die Bodenschatten. Eine gerichtete Schattenquelle
benötigt bis 40 m höchstens sechs zusätzliche Drawcalls.

Tests im Projektstamm mit `npm test -- src/promenade-people src/supporters`.
