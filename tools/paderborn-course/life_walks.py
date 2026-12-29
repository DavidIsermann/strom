"""Who is out and about beside the loop. Chosen by hand, checked for free space by life.py.

Stations in metres along the riding line, sideways positive to the right. Places follow what
OSM shows there: shops and cafés at the Markt, parks, bus stops, benches and hiking trails.
How many people are there is an estimate."""

# walk or run, from, to, sideways, side by side
OUTINGS = [
    # Maspernplatz, Paderquellgebiet
    ("walk", 24393, 24443, 4.0, 2), ("walk", 24503, 24463, -4.2, 1), ("walk", 60, 20, 4.4, 1),
    ("walk", 84, 128, -4.0, 2), ("run", 205, 130, 3.8, 1), ("walk", 218, 262, -4.0, 1),
    # Michaelstraße, Markt, Grube
    ("walk", 330, 372, 3.5, 2), ("walk", 400, 356, -3.5, 1), ("walk", 420, 470, 3.5, 1),
    ("walk", 535, 580, 4.2, 1), ("walk", 596, 552, -5.0, 2),
    ("walk", 590, 625, -20.0, 2), ("walk", 640, 606, -5.6, 1), ("walk", 612, 648, 8.5, 1),
    ("walk", 596, 640, -12.0, 2), ("walk", 652, 612, -16.0, 1), ("walk", 640, 662, 13.0, 1),
    ("walk", 600, 632, -8.5, 1), ("walk", 668, 640, 10.5, 2), ("walk", 648, 676, -5.0, 1),
    ("walk", 690, 729, 3.6, 2), ("walk", 775, 738, -3.6, 1), ("walk", 771, 809, 3.6, 1),
    ("walk", 883, 843, 4.0, 2), ("walk", 905, 868, -4.4, 1),
    # Liboriberg, Rosentor, Südstadt
    ("walk", 1013, 1065, -4.2, 2), ("run", 1193, 1093, -4.2, 1), ("walk", 1265, 1243, 4.0, 1),
    ("walk", 1373, 1338, 4.0, 1), ("walk", 1563, 1523, 4.0, 1), ("walk", 1693, 1738, 4.0, 2),
    ("walk", 1908, 1873, 4.0, 1), ("walk", 2153, 2108, 4.0, 1), ("walk", 2433, 2478, 4.0, 1),
    ("walk", 2623, 2578, 4.0, 2), ("walk", 2903, 2948, 4.0, 1), ("walk", 3183, 3143, 4.0, 1),
    # Haxterberg and airfield
    ("walk", 3423, 3473, 3.5, 2), ("run", 3993, 3893, -3.4, 1), ("walk", 4908, 4873, 3.5, 2),
    ("run", 5453, 5353, 3.4, 1),
    # Haxtergrund
    ("walk", 6243, 6293, -3.4, 2), ("run", 6563, 6463, 3.4, 1), ("walk", 6903, 6949, 3.4, 1),
    ("run", 7333, 7443, 3.4, 2), ("walk", 7803, 7763, -3.4, 2),
    # Schloß Hamborn, Ellerbachtal, Dahlberg
    ("walk", 8523, 8563, 3.8, 1), ("walk", 8708, 8671, -4.2, 2), ("walk", 8763, 8798, 4.0, 1),
    ("walk", 9643, 9693, 3.4, 2), ("run", 10283, 10183, 3.4, 1), ("walk", 11483, 11443, -3.4, 2),
    ("walk", 12423, 12463, 3.4, 1), ("walk", 13063, 13018, 3.4, 2),
    # Borchen, Almetal, Wewer
    ("walk", 13743, 13783, -4.0, 1), ("walk", 14153, 14113, 4.0, 2), ("walk", 14423, 14458, 4.0, 1),
    ("walk", 15123, 15168, -3.6, 2), ("run", 15433, 15333, 3.4, 1), ("walk", 15743, 15793, -3.4, 2),
    ("walk", 15933, 15978, 3.4, 2), ("run", 16023, 15923, -3.4, 1), ("run", 16123, 16243, 3.4, 2), ("walk", 16563, 16513, 3.4, 1), ("walk", 16843, 16888, -3.4, 2),
    ("run", 17203, 17093, -3.4, 1), ("walk", 17433, 17393, 3.4, 1), ("walk", 17873, 17833, 3.6, 2),
    ("walk", 18063, 18103, 3.4, 1), ("run", 18833, 18743, 3.4, 1), ("walk", 19543, 19503, 3.6, 1),
    # Westfriedhof, Riemeke
    ("walk", 20803, 20845, -3.8, 1), ("walk", 21258, 21308, 3.5, 2), ("run", 21523, 21433, -3.5, 1),
    ("walk", 21703, 21663, -3.6, 1), ("walk", 21933, 21893, 4.0, 1), ("walk", 22133, 22178, 4.0, 2),
    ("walk", 22388, 22348, 4.0, 1), ("walk", 22603, 22648, 4.0, 1), ("walk", 22893, 22853, 4.0, 2),
    # Riemekepark
    ("walk", 23168, 23208, 3.8, 2), ("walk", 23273, 23228, -3.8, 1), ("run", 23323, 23213, 5.4, 1),
    ("walk", 23293, 23331, 3.8, 1), ("walk", 23315, 23353, 9.0, 2), ("walk", 23355, 23321, 14.0, 1),
    # Imadstraße, Westernmauer, back to Maspernplatz
    ("walk", 23523, 23483, 4.0, 1), ("walk", 23693, 23728, 4.0, 2), ("walk", 23908, 23948, 4.0, 1),
    ("walk", 24073, 24033, 4.0, 1), ("walk", 24143, 24188, -4.0, 2), ("run", 24333, 24233, 4.0, 1),
    ("walk", 24293, 24333, -4.2, 1),
]

# station, sideways, people, looking at each other or (alone) at the road or away from it
STANDING = [
    (112, 5.2, 2, ""), (300, 5.4, 2, ""), (640, -14.0, 2, ""), (584, -7.5, 2, ""), (606, -14.5, 3, ""), (618, 15.0, 2, ""), (632, -7.0, 2, ""), (654, 7.0, 2, ""), (628, 10.5, 2, ""),
    (646, -7.5, 1, "road"), (703, -4.0, 2, ""), (1319, 4.4, 1, "road"), (1489, 4.6, 2, ""),
    (2935, -4.4, 1, "road"), (4703, -4.6, 2, ""), (4803, -4.4, 1, "away"), (4829, -4.4, 2, ""),
    (6883, 4.2, 2, ""), (8603, 5.0, 2, ""), (8745, 6.0, 2, ""), (13797, 4.2, 1, "road"),
    (15086, -5.4, 2, ""), (17896, 5.4, 2, ""), (20778, 4.0, 1, "road"), (21909, 4.4, 1, "road"),
    (22049, -4.6, 1, "road"), (23248, 6.5, 2, ""), (23333, 6.0, 2, ""), (24423, 5.6, 2, ""),
]

# station of a measured bench, people sitting on it
BENCHES = [
    (140, 2), (223, 1), (441, 1), (604, 2), (821, 1), (1138, 2), (1263, 1), (3314, 1), (3975, 2),
    (6887, 1), (8771, 1), (10468, 1), (15161, 2), (17326, 1), (17838, 1), (21385, 1), (21658, 2),
]

# station, sideways: a dog on its lead with two people, Haxtergrund and Alme
DOGS = [(7063, 5.2), (15643, 5.0), (17213, 5.0)]

# Parasols that the aerial image shows although OSM does not mention them: 1 cream, 2 red
PARASOLS = {"Markt 5 Café": 1, "Bistro-Café Ostermann am Museum": 2}
