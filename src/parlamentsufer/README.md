# Parlamentsufer

Rechte Uferkante von `city` und `north` zwischen Rheinkniebrücke und Hafeneinfahrt, Fahrt-Meter 948 bis 1.470. Mit Ersatzgelände endet das Ufer bei rund 1.410 m, weil dort die Hafenmündung im Grundmodell fehlt. Auf `long` und `havel` bleibt die Stage leer.

## Ursache der alten Ansicht

Hier war nichts modelliert. Die Rheinwerft endet vorher, [am-strom](../am-strom/README.md) beginnt bei 1.477 m. Zu sehen war allein das Gelände. Im DGM1-Feld fällt es rechts der eingeebneten Fahrspur ab 6 m Abstand in eine bis zu 3 m tiefe Mulde, steigt bei 12 bis 14 m zur Krone der echten Promenade an und bricht dann zum Wasser ab. Die Geländemaske färbt diesen ganzen Streifen als Pflaster ein (`shore < 24` in `tools/terrain/build.py`).

## Aufbau

Querschnitt vom Weg zum Wasser, alle 2 m aus dem übergebenen Bodensampler berechnet:

1. Klinkerstreifen mit flach auslaufender Granitkante von 1.046 bis 1.172 m. Danach beginnt der vorhandene Rasen des Geländes.
2. Rasenböschung, die die Mulde bis auf Höhe der alten Krone füllt.
3. Uferweg aus Klinker, Granitabdeckung mit gusseisernen Pollern, fünf Steinbänke ohne Lehne.
4. Niedrige Mauer, gepflasterte und teils überwachsene Böschung, Steinschüttung bis unter den Wasserspiegel.
5. Eine Treppe bei 1.104 m. Sie entfällt, wenn Weg und Uferweg fast gleich hoch liegen, also auf dem Ersatzgelände.

An beiden Enden sinkt der Querschnitt auf 12 m in das Gelände. Das Gelände selbst bleibt unverändert. Den Rest der alten Terrasse neben dem Weg entfernt vorher [promenade.ts](../terrain/promenade.ts), sonst läge der Rasen bei 964 bis 1.030 m als Welle über dem Weg.

`createParlamentsufer(course, ground)` baut alles einmal. Die drei Personen auf dem oberen Klinkerweg, die Spaziergänger am Wasser und die sitzenden Gäste auf den Bänken nutzen die ausgeformten Oberflächen. Ein Abgleich per Strahltest prüft die Fuß- und Sitzhöhen gegen das fertige Netz. Das gemeinsame Fußgängermodell der Stadt übernimmt die Darstellung. `update` schaltet nur Gruppen nach Entfernung und setzt die Zeit für die feuchten Steine. Keine Downloads, keine Schattenwerfer. Höchstens acht Zeichenaufrufe und 55.000 Dreiecke vor der Sichtfeldprüfung. Steinmaterial und Rauschtextur kommen aus [revetments](../revetments/README.md).

Die Qualitätsstufen `eco`, `auto` und `high` ändern nur die Auflösung, die Geometrie ist überall gleich.

## Prüfen

```sh
export STROM_ASSETS="$HOME/.cache/strom-assets"
nice -n 18 npx vitest run src/parlamentsufer --maxWorkers=1
```

Die Tests laufen mit Ersatzgelände und, falls vorhanden, mit beiden DGM1-Feldern. Sie prüfen Fahrraum und alle vier Kameras, Bodenabdeckung, Lage rechts der Strecke, Abstand zu `am-strom`, Sicht auf das Wasser, Budget und Freigabe. Für neun Standorte rechnen sie das echte LOD-Netz samt Übergang nach: kein Durchstoßen bis 80 m, bis 160 m höchstens 25 cm. Dahinter bleiben an der Wasserkante einzelne grobe Dreiecke höher, unter 1,2 % der Punkte bis 320 m. Ein Tiefenversatz im Material dämpft das.

Vom Verfolgerblick aus beginnt das sichtbare Wasser mit DGM1 höchstens 7 m weiter draußen als vorher (bei 1.070 m 39 statt 36 m), mit Ersatzgelände meist 5 bis 14 m, vor 1.040 m bis zu 26 m. Der Test begrenzt den Verlust.

| Station | Kamera | Sichtkontrolle |
| --- | --- | --- |
| 960 / 1.000 | chase, wide | Beginn unter der Brücke ohne Kante oder Spalt am Quaipflaster |
| 1.046 / 1.070 | chase | Anfang des Klinkerstreifens, Böschung und Uferweg statt Mulde, freies Wasser |
| 1.095 | cockpit, wide | Treppe mit Wangen, Anschluss an den Uferweg |
| 1.125 | chase | Pappel rechts: Stamm steckt in der Böschung und schwebt nicht |
| 1.172 / 1.180 | chase | Übergang vom Klinker zum Rasen, Farbabgleich beider Rasenflächen |
| 1.251 / 1.340 | chase, wide | Granitkante und Poller vor dem Wasser |
| 1.400 bis 1.470 | wide | Vorsprung am Hafen, Auslaufen vor den Bänken von `am-strom` |

Zusätzlich 1.070 und 1.251 m bei Dämmerung und je einmal mit Ersatzgelände ansehen.

## Quellen und Annahmen

Nur zur Ansicht und für Proportionen verwendet. Keine Bilddaten übernommen.

- Geobasis NRW, DOP10 von 2023 bis 2025, [Kachel 343/5676](https://commons.wikimedia.org/wiki/File:Dop10rgb_32_343_5676_1_nw_2025.tif), DL-DE Zero 2.0: roter Klinkerweg, Mauerlinie, helles Band aus Wasserbausteinen.
- [Blick am Geländer entlang, März 2011](https://commons.wikimedia.org/wiki/File:D%C3%BCsseldorf_riverside_-_panoramio.jpg), CC BY 3.0: Granitabdeckung, Poller, Mauer, bewachsenes Böschungspflaster, Steinschüttung.
- [Kran und Ufer vom Rheinturm, 2012](https://commons.wikimedia.org/wiki/File:D%C3%BCsseldorf_-_Hafenkran_am_Parlamentsufer_(Rheinturm)_01_ies.jpg), CC BY-SA 3.0, und [Parlamentsufer, April 2026](https://commons.wikimedia.org/wiki/File:D%C3%BCsseldorf_-_Parlamentsufer.jpg), CC BY 4.0: Bewuchs, Rasen und Sitzplätze am Wasser.

Annahmen:

- Das echte Geländer fehlt absichtlich, damit der Blick frei bleibt.
- Lage von Treppe, Bänken und Pollern, Mauerhöhe und Steingrößen sind gestaltet, nicht vermessen.
- Der Böschungsfuß reicht 4 bis 6 m weiter ins Wasser als die alte Geländekante. Im Luftbild ist die Böschung noch breiter.
- Bäume aus `plantBanks` stehen weiter auf dem alten Boden. In der aufgefüllten Mulde stecken ihre Stämme bis etwa 2,5 m tief.
