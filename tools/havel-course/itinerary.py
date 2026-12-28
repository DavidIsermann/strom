"""© OpenStreetMap contributors (ODbL 1.0). See src/havel-course/README.md."""

# Signed OSM ways in riding order. Negative means against node order.
# Rejoin at the common node where two adjacent ways meet mid-way.
# fmt: off
WAYS = [
    -28829858,  # Eichkampstraße, west exit of S Grunewald
    4420987, 4420986, 1047410015, 1030984133, 50830991,  # Königsweg / Krone
    -718809953, -31652071, -1286858554, -682466008, -682466002, -33078790,
    -345754464, -1286855005, -33079042, -4422232, -33079043, -1156365821,
    -132613373, -1529026518, -1430048499, -1590413824, -360677939,
    -1430048500, -1156361406,  # Havelchaussee north to Angerburger Allee
    66285900, 1430048504, 1176318421, 1430048506, 1430048505, 1176318423,
    1176318424, 1176318450, 4469400, 1176318473,  # south-east carriageway
    1120450842, 1120450845, 24348053, 29277705, 22955144,  # Schirwindter Allee
    624268785, 1120450847, 4694754, 1120450848, 1081891750, 1304070576,
    72175242,  # Heerstraße, southern service road
    23126650, 1304066807, 1304066809, 1304066808, 397859391, 32486910,
    1082401433, 1299294292, 1299294291, 1147445507, 1147445506, 1444357439,
    1299296225, 1299296224, 1590786945, 1590795507, 1216826806, 1216826805,
    1216826807, 1216826809, 1216826808, 1216717136,  # cycle tracks to Messe Süd
    26614075, 1069088216, 1117605677, 1117605675, -28829859,  # Eichkampstraße
]
# fmt: on

# Anchor each split to its original OSM node.
SEGMENTS = {
    139983491: "S Grunewald",
    26838149: "Königsweg",
    2332824356: "Kronprinzessinnenweg",
    27089512: "Havelchaussee",
    27143737: "Große Steinlanke",
    330928578: "Lieper Bucht",
    27143761: "Willi",
    3951426015: "Grunewaldturm",
    27143782: "Havelweg",
    11935278171: "Schildhorn",
    27143838: "Rupenhorn",
    598804020: "Stößenseebrücke",
    27143846: "Angerburger Allee",
    26943852: "Heerstraße",
    3404320767: "Jafféstraße",
    10676944461: "Messe Süd",
    266510060: "Eichkampstraße",
}

# First and last replaced node and centre-line radius in metres. Use the
# incoming/outgoing tangents, skipping kerb-level doglegs within the turn.
TURNS = [
    (8026011949, 8026011923, 30),  # southern fork
    (455585884, 7723492528, 26),  # Angerburger Allee
    (10743839316, 26943850, 29),
    (3944742173, 9915437379, 29),
    (275725786, 9919910369, 30),  # turn onto Jafféstraße
    (11274834931, 11274852580, 26),  # Messedamm
]

# The rider crosses on the deck. Separate from Stößenseebrücke overhead.
DECKS = [
    ("Heerstraßenbrücke", 4006475838, 365260538),
    ("Jafféstraße", 10676944461, 10676944411),
    ("Messedamm", 11274852580, 11274852581),
]

# Way centroids and named OSM nodes (ground locations, not roof heights).
PLACES = {
    23548151: "Bahnhof Grunewald",
    498781803: "Große Steinlanke",
    5219050: "Lindwerder",
    157043658: "Lieper Bucht",
    23722446: "Grunewaldturm",
    202274985: "Waldhaus",
    1531971641: "Yachthafen Schildhorn",
    26547325: "Messe Süd",
    30926247: "Funkturm",
}
NODES = {
    27215654: "S Grunewald",
    350625771: "Schildhorndenkmal",
    11919533835: "Rupenhorn",
    156850034: "Teufelsberg",
    26904717: "S Heerstraße",
    29030440: "S Messe Süd",
}

HAVEL = [158521683, 157043658, 190604560, 14662288]
LAKE = 20447324  # Stößensee
OVERPASS = 376730239  # Stößenseebrücke
