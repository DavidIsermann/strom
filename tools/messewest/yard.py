"""Survey of the Messe rail yard beside Jafféstraße, km 19.57 to 20.18, and of the
young trees on the bank to the right of it.

Reads the shared Berlin cache only and writes src/messewest/jaffe.json.
Usage: yard.py BERLIN_CACHE FOREST_CACHE [--check]
"""
import json
import sys
from math import cos, hypot, sin
from pathlib import Path

import numpy as np
import osmium
from PIL import Image
from pyproj import Transformer
from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon

berlin, forest = map(Path, sys.argv[1:3])
target = Path(__file__).parents[2] / "src/messewest/jaffe.json"
wgs = Transformer.from_crs(25833, 4326, always_xy=True)

FENCE = 31695823
# Ballasted throat between the turnouts and the paved yard. The older sidings
# further west lie in the cutting, hidden behind its retaining wall.
TRACKS = [290886108, 7736012, 7736014, 290886118, 779331862]
# Lamp nodes. The first group carries the tall floodlights in the aerial view,
# the second one the row of short lamps along the service court.
MASTS = [1221498982, 1221498995, 1221499007, 1221499006, 1221499009, 1221498998,
         1221498964, 1221498988, 1221499014, 1221498978, 1221498975]
POSTS = [11271791163, 11271791162, 11271791161, 11271791159]
# Outlines and loads digitised in truedop_2025_sommer (10 cm per pixel, about ± 0.5 m).
APRON = [(1013.3, -1733.1), (1015.4, -1709.2), (1028.5, -1706), (1040.8, -1666), (1041.9, -1631.2),
         (1043.7, -1613.3), (1047.7, -1592.3), (1052, -1578.5), (1059.4, -1560.7), (1071.4, -1541),
         (1078.1, -1533.2), (1106.2, -1507.3), (1121, -1495.7), (1151.5, -1475.9), (1192, -1530),
         (1180, -1592), (1123.2, -1677.2), (1097.5, -1703.6), (1077.7, -1722.2), (1056.7, -1759.6)]
SCRUB = [
    # Bank of the cutting, then the verge below the service court.
    [(945.4, -1851), (974.2, -1840.7), (992.6, -1824.1), (1006.5, -1806), (1002.1, -1802.8),
     (984.7, -1816.9), (967.9, -1831), (955.2, -1839.2)],
    [(1006.5, -1806), (1023.3, -1794.4), (1044.8, -1775.9), (1056.1, -1763.1), (1054.1, -1760.6),
     (1042.9, -1768.8), (1023.5, -1785.9), (1004.6, -1801.9)],
    # Between the ballasted tracks and behind the fence.
    [(1005.5, -1764.9), (1011, -1764), (1024.5, -1743.4), (1017.7, -1737.2), (1010.4, -1750)],
    [(1019, -1764.7), (1024, -1764.4), (1035.4, -1749.6), (1028.5, -1744.5)],
    [(988.6, -1779.5), (992.7, -1777.6), (1000.2, -1757.8), (1010.6, -1739), (1012.7, -1734.1),
     (1006.2, -1733.9), (998.9, -1749.7), (993, -1765.6)],
    # The dense bank in front of the apron, on both sides of the footpath gate.
    [(1015.9, -1708.2), (1027.3, -1705.4), (1034, -1684.1), (1038.8, -1669.2), (1040.4, -1645.2),
     (1040.9, -1627.2), (1040, -1610), (1036, -1610), (1036.4, -1627.1), (1029.8, -1649),
     (1025.3, -1670.9), (1019.8, -1690.7)],
    [(1045, -1592), (1049, -1577), (1060.5, -1556.8), (1069.9, -1541), (1058, -1535.7),
     (1054.3, -1544.6), (1047, -1577)],
    [(1059.6, -1532.7), (1065.1, -1531.9), (1067.4, -1520.9), (1074, -1495.1), (1078.3, -1484.2),
     (1078.1, -1472.1), (1070.3, -1484), (1064.8, -1504.8), (1061.4, -1520.8)],
    [(1076.7, -1466.1), (1082.8, -1464.3), (1089.9, -1458.4), (1081, -1455.2), (1077.3, -1461.1)],
]
# Parked on 2025 imagery: kind, x, z, length, bearing. Widths and heights are typical values.
LOADS = [
    ["skip", 994.1, -1821.9, 9.9, 1.02, "slate"], ["skip", 997.7, -1815.8, 3.6, .9, "yellow"],
    ["skip", 1005, -1810.1, 8.2, .93, "rust"], ["lift", 1008.8, -1805, 3.1, .67, "red"],
    ["van", 1023.9, -1793.5, 5.7, .7, "white"], ["box", 1035.7, -1784, 3.8, .63, "white"],
    ["box", 1039.8, -1781.2, 3.1, .65, "white"], ["truck", 1044.5, -1777.9, 7.4, .62, "white"],
    ["box", 1050.7, -1773.1, 5.2, .72, "grey"], ["van", 1055.3, -1769.2, 5.5, .74, "white"],
    ["van", 1006.6, -1838.6, 5.1, -.92, "blue"], ["truck", 1103.9, -1713.8, 6.5, -.9, "white"],
    ["box", 1114.2, -1700.5, 7.7, -.92, "red"], ["box", 1109.2, -1696.6, 7.5, .62, "white"],
    ["box", 1118.8, -1689.1, 7.3, .62, "grey"], ["box", 1083.5, -1484.5, 7.1, .66, "white"],
    ["box", 1090.3, -1484.4, 7.5, -.85, "white"], ["box", 1085.4, -1478.3, 5.7, -.81, "white"],
]

# Young trees on the right bank, between the pavement fence and the rail cutting.
# Metres right of the ride, see src/gleisbogen/verge.ts for the fence.
BANK = (19600, 20165)
BANK_FENCE = 5.84
BANK_SPACING = 11
# Widest crown of a forest oak with a stem of 1.7 % of its height, per metre of height.
BANK_CROWN = .42
# Half a vehicle plus sway, and the trunk clearance beside the ballast.
RAIL_ENVELOPE, RAIL_TRUNK = 2.15, 5

# Class colours of the 2020 vegetation height map, see tools/grunewald/survey.py.
HEIGHTS = {255: 0, 233: .1, 211: .6, 163: 1.8, 85: 3.8, 76: 7.5, 56: 12.5, 112: 17.5, 38: 22.5, 125: 27, 137: 27}


def local(lon, lat):
    return (lon - 13.25) * 67900, (52.49 - lat) * 111270


def utm(x, z):
    return wgs.transform(13.25 + x / 67900, 52.49 - z / 111270, direction="INVERSE")


class Survey(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.ways, self.nodes = {}, {}

    def node(self, node):
        if node.id in (*MASTS, *POSTS):
            self.nodes[node.id] = local(node.location.lon, node.location.lat)

    def way(self, way):
        if way.id in (FENCE, *TRACKS):
            self.ways[way.id] = [local(p.lon, p.lat) for p in way.nodes]


def rounded(points):
    return [[round(x, 1), round(z, 1)] for x, z in points]


def build():
    route = json.loads((berlin / "course.json").read_text())["route"]
    line = LineString([(p["x"], p["z"]) for p in route])

    def place(x, z):
        s = line.project(Point(x, z))
        a, b = line.interpolate(s), line.interpolate(s + 2)
        side = (b.x - a.x) * (z - a.y) - (b.y - a.y) * (x - a.x)
        return s, (1 if side > 0 else -1) * hypot(x - a.x, z - a.y)

    survey = Survey()
    survey.apply_file(str(berlin / "berlin-west.osm.pbf"), locations=True)
    assert len(survey.ways) == 1 + len(TRACKS) and len(survey.nodes) == len(MASTS + POSTS)
    fence = [p for p in survey.ways[FENCE] if -30 < place(*p)[1] < 0 and 19560 < place(*p)[0] < 20115]
    fence.sort(key=lambda p: place(*p)[0])

    # The street oaks. Keep the registered height and stem, everything west of
    # the Harbigstraße lights and outside the enlarged riding lane.
    oaks = {}
    for file in ("strassenbaeume", "anlagenbaeume"):
        for f in json.loads((forest / f"{file}-376000,5816000,384000,5822000.json").read_text())["features"]:
            x, z = local(*wgs.transform(*f["geometry"]["coordinates"][:2]))
            if not (860 < x < 1110 and -1905 < z < -1385):
                continue
            s, r = place(x, z)
            tree = f["properties"]
            if 19605 < s < 20162 and -24 < r < -15 and tree.get("baumhoehe"):
                girth = tree.get("stammumfg") or 50
                oaks[round(x, 1), round(z, 1)] = [round(x, 1), round(z, 1), round(tree["baumhoehe"]), int(girth)]
    oaks = sorted(oaks.values(), key=lambda t: place(*t[:2])[0])

    # Dart throwing in the mapped scrub, denser and higher where the 2020
    # height map shows closed bushes. A fixed seed keeps the table stable.
    east, north = 382000, 5818000
    red = np.asarray(Image.open(forest / f"{east}_{north}.png").convert("RGB"))[:, :, 0]
    rng = np.random.default_rng(1936)
    keep = [LineString(survey.ways[t]).buffer(2.6) for t in TRACKS] + [Polygon(APRON).buffer(.8)]
    scrub, grove = [], []
    for ring in SCRUB:
        area = Polygon(ring)
        assert area.is_valid
        x0, z0, x1, z1 = area.bounds
        for _ in range(int(area.area * 6)):
            x, z = rng.uniform(x0, x1), rng.uniform(z0, z1)
            if not area.contains(Point(x, z)) or any(g.contains(Point(x, z)) for g in keep):
                continue
            e, n = utm(x, z)
            col, row = int(e - east), int(north + 2000 - n)
            assert 0 < col < 1999 and 0 < row < 1999
            measured = float(np.median([HEIGHTS[v] for v in red[row - 1:row + 2, col - 1:col + 2].ravel().tolist()]))
            if measured > 5:
                # Young trees rising from the bank, class 5 to 10 m.
                if all(hypot(x - a, z - b) > 4.6 for a, b, _ in grove):
                    grove.append((x, z, rng.uniform(6, 8)))
                continue
            # Closed cover on the 2025 image is partly younger than the height map.
            h = min(3.2, max(1.5, measured) * rng.uniform(.88, 1.12))
            if all(hypot(x - a, z - b) > .8 * (h + c) + .2 for a, b, c in scrub):
                scrub.append((x, z, h))
    scrub = sorted([round(x, 1), round(z, 1), round(h, 1)] for x, z, h in scrub)
    grove = sorted([round(x, 1), round(z, 1), round(h)] for x, z, h in grove)

    # The map shows closed growth of 5 to 10 m on the right bank. Keep a loose
    # selection whose crowns fit between the fence and the nearest track.
    rails = [LineString([p[:2] for p in t]) for t in json.loads(
        (target.parents[1] / "gleisbogen/tracks.json").read_text()).values()]
    rng = np.random.default_rng(1928)
    bank = []
    for _ in range(9000):
        s, r = rng.uniform(*BANK), rng.uniform(8, 11)
        a, b = line.interpolate(s - 1), line.interpolate(s + 1)
        p, length = line.interpolate(s), hypot(b.x - a.x, b.y - a.y)
        x, z = p.x - (b.y - a.y) / length * r, p.y + (b.x - a.x) / length * r
        e, n = utm(x, z)
        col, row = int(e - east), int(north + 2000 - n)
        measured = float(np.median([HEIGHTS[v] for v in red[row - 1:row + 2, col - 1:col + 2].ravel().tolist()]))
        rail = min(t.distance(Point(x, z)) for t in rails)
        room = min(place(x, z)[1] - BANK_FENCE - .25, rail - RAIL_ENVELOPE) / BANK_CROWN
        h = min(measured, room, 7.5) * rng.uniform(.88, 1)
        if measured < 5 or h < 4.8 or rail < RAIL_TRUNK or any(hypot(x - a, z - b) < BANK_SPACING for a, b, _ in bank):
            continue
        bank.append((x, z, h))
    bank = [[round(x, 1), round(z, 1), round(h, 1)] for x, z, h in sorted(bank, key=lambda t: place(*t[:2])[0])]

    footprints = [Polygon(f["ring"]) for f in json.loads((berlin / "havelstadt-footprints.json").read_text())]
    index = STRtree(footprints)
    assert Polygon(APRON).is_valid and not len(index.query(Polygon(APRON), "intersects")), "Hof trifft Gebäude"
    for kind, x, z, length, angle, _ in LOADS:
        u = length / 2
        axis = LineString([(x - u * cos(angle), z - u * sin(angle)), (x + u * cos(angle), z + u * sin(angle))])
        assert not len(index.query(axis.buffer(1.3), "intersects")), f"{kind} {x} {z} trifft Gebäude"
    data = {
        "fence": rounded(fence),
        "tracks": [rounded(p for p in survey.ways[t]) for t in TRACKS],
        "masts": rounded(survey.nodes[n] for n in MASTS),
        "posts": rounded(survey.nodes[n] for n in POSTS),
        "apron": [list(p) for p in APRON],
        "loads": LOADS,
        "oaks": oaks,
        "grove": grove,
        "scrub": scrub,
        "bank": bank,
    }
    everything = [*data["fence"], *sum(data["tracks"], []), *data["masts"], *data["apron"],
                  *[t[:2] for t in oaks], *[t[:2] for t in grove + scrub], *[load[1:3] for load in LOADS]]
    print("Kleinster Abstand der linken Seite zur Fahrlinie", round(min(-place(*p)[1] for p in everything), 1), "m")
    print({k: len(v) for k, v in data.items()})
    return "{\n" + ",\n".join(f'  "{k}": {json.dumps(v)}' for k, v in data.items()) + "\n}\n"


text = build()
if "--check" in sys.argv:
    assert target.read_text() == text, "jaffe.json weicht vom Datenbestand ab"
else:
    target.write_text(text)
