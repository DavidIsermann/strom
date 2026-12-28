# Kleidung für RHP1-Porträts

`tailor(2, style, true)` baut die Nahfigur bis zum Hals. Die vorhandene
Auswahl in `batches.ts` aktiviert diesen Schnitt erst nach erfolgreichem
Laden der [Porträtbibliothek](../../tools/portraits/README.md). Maximal
acht Personen tragen ihn gleichzeitig. Fans, klassische Figuren und
entferntere Personen behalten ihre bisherigen Schnitte.

| Stil | Kleidungsstück | Dreiecke ohne Porträt, mit Zubehör |
| --- | --- | ---: |
| 0 | Laufshirt | 10.834 |
| 1 | Kurzes Sportshirt | 10.922 |
| 2 | Windjacke mit Stehkragen | 10.702 |
| 3 | Ärmelloses Top | 10.250 |

Die Obergrenze von 11.000 Dreiecken gilt für die gesamte Körpergeometrie
einschließlich der per Pose ausgeblendeten Requisiten. Der Porträtpool und
die Bodenschatten werden separat gezählt. Kleidung und Gurtband bleiben in
den vorhandenen Instanzgruppen.

## Schnitt und Bewegung

- `sportswear.ts` beschreibt Brust, Rücken und Kragen in Millimetern ab der
  Hüfte. Bei der Übergabe an `loft` werden die Maße in Meter umgerechnet.
  Die beiden Armausschnitte haben jeweils 24 Randpunkte. Die letzte Reihe
  von `sleeves.ts` verwendet dieselben Positionen und folgt am Rand ganz
  dem Rücken. Die Ärmelkappe geht über kubische Kurven in den Oberarm über.
- Zwischen Kragen und Hals wechselt das Gewicht vom Rücken zum Kopf.
  Der verdeckte Innenrand bei 534 mm verwendet die gleiche Gewichtskurve
  von 495 bis 580 mm wie der RHP1-Shader. Bei einer Änderung des
  Porträtschnitts auch den geneigten Kopf in der Handy-Pose prüfen.
- Der Stoffdruck nutzt die bestehenden UV- und Farbattribute. Der
  klassische Atlas belegt weiterhin den Bereich von 0 bis 1. Für den
  neuen Stoff codiert U ab 2 den Umfang und V den Schnitt mit der Höhe
  in der Ruhepose. Die Fasern und Lochmuster werden im Fragmentshader
  abhängig von ihrer Bildschirmgröße ausgeblendet.

## Prüfung

Im Projektstamm prüft `npm test -- src/promenade-people src/portraits src/supporters`
die Geometrie, das Animationsbudget und die Rückfallstufen. Bei vorhandenem
Geländecache aktiviert `FERNRELIEF_CACHE` zusätzlich den Test auf den
Originaldreiecken des Geländes. Die Tests der Kleidung brauchen keine
binären Porträtdaten.
