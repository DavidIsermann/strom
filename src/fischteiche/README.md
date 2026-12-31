# Fischteiche und Paderauen

Die PB 1 durchquert die Fischteiche ab km 2,84. Der Kahnteich liegt bei km 3,13 rund 24 m links der Fahrspur. Am Habichtsee ist das Wasser rechts neben dem Rad. Auf der Rückfahrt am Padersee liegt es links. Die Bänke und Uferpflanzen dieses Moduls begleiten auch die übrigen Seen.

## Daten und Darstellung

- Die [Uferdaten](../paderborn/shores.json) enthalten 36 Bänke aus OSM und 6.408 Vegetationspunkte aus der Auswertung von DOM1 und DOP. [lakes.py](../../tools/paderborn-course/lakes.py) nimmt alle zwei Meter Proben an größeren Gewässern, zwischen 5,9 und 115 m neben der Fahrlinie. Es prüft Grünanteil oder Bewuchshöhe und lässt Stege und Liegeplätze frei.
- Die Seitenlage der Bänke ist kartiert. Ausrichtung, Holzlatten und Stützen sind angenähert. Die niedrigen Pflanzen werden als Gruppen von Halmen gezeichnet. Art, Halmlänge und Gruppierung sind gestalterische Annahmen. Die Gruppen folgen dem jeweiligen Wasserstand. Bei größeren Abständen als `reedRange` zum Rand der Gruppe entfallen sie.
- Sichtvergleich bei 3.035, 9.420, 23.655 und 23.860 m mit den NRW-Luftbildern 481/5732, 481/5734 vom 06.04.2024 und 481/5731 vom 25.06.2024. Die [Aufnahmen der Fischteiche](https://www.wanderbares-deutschland.de/pois/fischteiche-ac6387a1f1), der [Seen in Neuhaus](https://www.teutoburgerwald.de/natur/in-der-natur/tour/spazierwanderung-paderborn-drei-seen-weg-bei-schloss-neuhaus) und des [Padersees von Süden](https://commons.wikimedia.org/wiki/File:Paderborn_Padersee_von_S%C3%BCden.jpg) zeigen die Sichtlücken zwischen den Baumreihen. Bei der Aprilbefliegung standen viele Bäume noch ohne Laub. Die Höhenstruktur des DOM1 ergänzt dort die Farberkennung.

[Quellen, Nutzungsrechte, Aufnahmedaten und Nachbau](../paderborn-course/Seentour.md#quellen) · [Test](index.test.ts)
