# Übergänge der fernen Ufer

Datenweg, Standorte und Szenenprüfung stehen in [tools/uferferne](../../tools/uferferne/README.md).
Diese Seite beschreibt, wie die Gruppen erscheinen und wieder verschwinden.

## Befund

Bis `5854e5a` lag im Übergang eine konstante Deckung über der ganzen Krone. Unter Alpha-to-Coverage
machen manche Grafikkarten daraus ein festes Punktraster. Gemessen auf der CPU alle 40 m der Großen
Rheinschleife (923 Stellen, Verfolgerkamera, 16∶9, Sichtlinie gegen DGM1):

| Messgröße | Vorher |
| --- | ---: |
| Stellen mit mindestens einer Gruppe in Teildeckung | 96,0 % |
| Stellen mit mehr als 1.000 Bildpunkten Rechteckfläche in Teildeckung (1.440 × 810) | 87,9 % |
| Anteil der Teildeckung an der Rechteckfläche aller sichtbaren Gruppen | 14,9 % |
| davon Auslauf / neben Nordgrün / übrige nahe Übergänge | 49 / 44 / 7 % |

Bäume, Häuser und Fahrer verdecken einen Teil davon. Die Messung berücksichtigt nur das Gelände.

## Lösung

- Die Gruppen wachsen vom Fuß aus, wie in [Fernhain](../fernhain/groves.ts). Die Wurzel aus der
  früheren Deckung erhält näherungsweise die Kronenfläche. Über Alpha entscheiden nur noch Blätter und Ufersaum.
- Anders als in Berlin reicht der Fuß ab 2.540 m bis unter den Pegel. Seine Verlängerung bezieht sich
  auf die aktuelle Höhe. Sonst stünden kleine Gruppen über dem Wasser.
- Nordgrün schrumpft ab 1.313 m. Mit den alten Grenzen wären dort beide Bestände zugleich klein,
  die Baumkante läge im Übergang um bis zu 23 % tiefer. Die Gruppen in diesem Streifen sind deshalb
  spätestens bei 1.313 m vollständig, vorher bei 1.432 m.
- Äußere Gruppen reichen bis auf 430 m an die Fahrlinie heran. Ihre Kronen sind ab 420 m
  vollständig. So schrumpfen sie aus der Fahrtperspektive auch dann nicht, wenn am nahen Ufer
  kein zweiter Baum ihre Stelle einnimmt.
- Lange Sichtweiten, Standorte, Farben, Atlas und der eine Zeichenaufruf bleiben gleich.

Die Wasserspiegelung passt ohne Änderung. Sie zeichnet eigene vereinfachte Ufer und hat diese Gruppen
nie enthalten. Eine Aufnahme würde einen weiteren Zeichenaufruf kosten.

[coverage.test.ts](coverage.test.ts) führt den Shaderteil auf der CPU aus und prüft Bewegung je Bild,
überlappende Baumhöhen, Pegel, Fläche und Farbe. Bei den getesteten Größen ändert sich die
Kronenfläche um −1 bis +7 %, am stärksten bei etwa fünf Bildpunkten. Der Fuß reicht weiterhin
bis unter den Pegel. Im fernen Auslauf zwischen 3.660 und 4.170 m ergibt das zusammen mit der Krone
rund 14 % mehr Fläche als die frühere Blende.

Das Größenverhältnis hilft nur dort, wo beide Bestände im Bild aufeinandertreffen. Bei einer
Stichprobe der Verfolgerkamera alle 80 m fehlte in 47 % der Bildspalten mit einer auslaufenden
Nordgrün-Krone eine passende ferne Gruppe. Die verbleibende Kante hängt dort von den tatsächlich
vermessenen Standorten ab.

## Stellen für den Bildvergleich

Verfolgerkamera, 1.440 × 810 bei DPR 1, Bildregion in Pixeln ab links oben. Die Region enthält jeweils
die größte Fläche, die vorher in Teildeckung stand.

| Kursmeter | Licht | Region x | Region y | Übergang |
| ---: | --- | --- | --- | --- |
| 360 | day | 1060–1300 | 340–352 | Auslauf, 2,5 bis 4,1 km |
| 5.000 | day | 360–600 | 351–375 | neben Nordgrün |
| 10.400 | day, sunset | 800–1040 | 333–356 | neben Nordgrün, größte Fläche |
| 11.680 | sunset | 740–980 | 333–357 | neben Nordgrün |
| 28.200 | day | 720–960 | 360–368 | Auslauf mit Fuß am Pegel |
| 28.720 | day, dusk | 900–1140 | 331–363 | nah, 520 bis 725 m |
| 36.440 | day | 1100–1340 | 305–355 | nah, größte Kronen |

```sh
export COURSES=long CAMERA=chase WIDTH=1440 HEIGHT=810 DPR=1
STATIONS="360 5000 10400 28720 36440" LIGHT=day npm run test:rides
STATIONS="10400 11680" LIGHT=sunset npm run test:rides
STATIONS="28200 28720" LIGHT=dusk npm run test:rides
```

Für den Vorher-Stand dieselben Aufrufe mit `src/uferferne/material.ts` aus `5854e5a`. Je Lauf einen
eigenen `STROM_REPORT` setzen. In Bewegung zeigen 10.200 bis 10.500 m und 28.600 bis 28.800 m,
ob die Gruppen ruhig wachsen.
