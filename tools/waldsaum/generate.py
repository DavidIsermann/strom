# /// script
# requires-python = ">=3.12"
# dependencies = ["osmium==4.4.0", "numpy==2.5.5", "shapely==2.2.0"]
# ///
"""Fit selected Grunewald junctions and furniture to the shared riding line."""
import json
import math
import sys
from pathlib import Path

import numpy as np
import osmium
from shapely import LineString, Point
from shapely.ops import substring

# Approximate course metre (selects the arm of e.g. a through track),
# signed design width (right positive), finish, length, ordered OSM ways.
# Use the actual nearest point / pavement intersection, not the hint, in game.
ARMS = [
    (382, 4.2, 'tar', 23, 4678386),  # Pappelplatz
    (783, .96, 'sand', 25, 25307226),
    (1100, 2.8, 'soil', 36, 858318877),
    (1477, 3.1, 'soil', 37, 23438899),
    (1765, 2.9, 'soil', 31, 23105734),
    (1855, 3.4, 'grit', 39, 23105736),
    (1992, 2.55, 'soil', 33, 32799233),
    (2233, 1.15, 'sand', 30, 25306992),
    (2326, 1, 'sand', 32, 108295502),
    (2681, 3.5, 'grit', 36, 992230880, 1046138946),  # Teltower Weg
    (2700, -4.8, 'slab', 18, 4392637, 1056666081),
    (2700, 4.8, 'slab', 20, 5019818),  # Hüttenweg
    (2766, 3.7, 'grit', 16, 50830995),
    (2992, 3.45, 'grit', 39, 23093971),
    (3365, 3, 'soil', 36, 23105555),
    (3748, -3.25, 'tar', 24, 1193310807),
    (3748, 3.65, 'tar', 40, 59265664),
    (4120, 2.75, 'soil', 37, 23105554),
    (4505, 3, 'soil', 34, 23129820),
    (4882, -3.1, 'tar', 26, 1090021883),  # Fischerhüttenweg
    (4882, 3.5, 'soil', 39, 37719326),
    (5069, 1.15, 'sand', 28, 1442160681),
    (5263, 2.8, 'soil', 34, 14666986),
    (5646, 2.9, 'soil', 39, 1009140729),
    (5784, 2.6, 'soil', 34, 35051619),
    (6059, 3.9, 'grit', 34, 35051618),
    (6393, 1.6, 'sand', 30, 23549538),
    (6633, -4.9, 'tar', 37, 50830991),  # Krone continues outside the bend
    (6833, -1.05, 'sand', 24, 1286928947),
    (7052, 3.2, 'grit', 34, 248066472),
    (7052, -1, 'sand', 24, 1442160677),
    (7151, 1.5, 'soil', 28, 23549538),
    (7151, -1.7, 'soil', 23, 23549537),
    (7536, -3, 'grit', 32, 1412988602, 25450169),
    (7536, 3.15, 'grit', 36, 1412988602),
    (7696, -2.85, 'soil', 34, 34940864),
    (7860, -4.4, 'tar', 35, 1434379345, 1434379346, 718809952),
    (7875, 1.12, 'sand', 25, 35266257),
    (8084, -1.5, 'soil', 24, 35266071),
    (8284, 1.7, 'soil', 31, 965162086, 115649939),  # Havelhöhenweg
    (8308, -4.6, 'tar', 28, 79883413),
    (8402, -1.12, 'sand', 17, 35266103),
    (8450, -1.28, 'sand', 21, 35266098),
    (8495, -1.07, 'sand', 24, 35266097),
    (8785, -1.55, 'sand', 27, 35266084),
    (8785, 3.1, 'grit', 38, 878878717),
    (9016, -1.25, 'sand', 24, 35266068),
    (9343, 1, 'sand', 28, 1411773585),
    (9609, 1, 'sand', 28, 1411771339),
    (9940, -4.5, 'tar', 34, 35237484, 486395721),  # Lindwerder
    (9940, 1.35, 'soil', 23, 30046868),
    (10065, -1.45, 'sand', 29, 987181799),
    (10119, -4.15, 'tar', 21, 22790907, 79882276),  # Lieper Bucht
    (10127, 2.6, 'soil', 35, 593916737),
    (10179, 2.3, 'soil', 26, 593917074),
    (10179, 2.6, 'soil', 34, 176697445),
    (10447, 1.25, 'sand', 28, 25186605),
    (10777, -3.5, 'grit', 34, 72390687, 79882273),
    (10777, 3.15, 'soil', 36, 608151349),
    (10944, 2.95, 'soil', 38, 14666979),
    # Leave the approach, sight triangle and foot of the tower to Karlsberg.
    (11640, -1.55, 'soil', 29, 25667582),
    (12061, -3.3, 'grit', 26, 25667594),
    (12263, 1, 'sand', 25, 23080558),
    (12280, -1.35, 'sand', 27, 66286184, 32963036),
    (12280, 3.1, 'soil', 32, 23080559),
    (12453, -2.6, 'soil', 27, 23105560),
    (12453, 2.6, 'soil', 32, 23105560),
    (12819, 3.65, 'tar', 31, 861144390, 604763417),  # Schwarzer Weg
    (13046, -3.5, 'grit', 35, 4693048),  # Havelweg
    (13046, 3.6, 'grit', 39, 51244063),  # Schildhornweg
    (13214, 2.65, 'soil', 32, 23080231),
    (13293, 3.05, 'grit', 40, 32962981),
    (13438, 1.15, 'sand', 25, 1442165813),
    (13567, -5.3, 'sett', 37, 22936905),  # Straße am Schildhorn
    (13668, 2.8, 'soil', 29, 32962905),
    (13668, -3.4, 'sett', 18, 220388444),
    (13835, -1.45, 'soil', 11, 1189951078),
    (14053, 3, 'soil', 35, 19748388),
    (14053, -1.55, 'sand', 13, 815639081),
    (14365, 3.5, 'tar', 33, 23753364),
    (14365, -1.5, 'sand', 25, 1189951076),
    (14424, -1.4, 'sand', 21, 1189951075),
    (14434, 1.1, 'soil', 22, 435638266),
    (14519, 6, 'tar', 31, 1156369991),  # Am Postfenn
    (14519, -3.1, 'sett', 21, 39825249),
    (15004, -3.35, 'grit', 26, 225032660),
    (15232, 1.85, 'sett', 5.85, 65089743),
]

# Map objects, facing relative to the rider (0 = back to the course).
# Optional adjusted signed distance then shift along the road for clearance.
NODES = [
    (1142506668, 'seat', 0, -5.25),
    (648259576, 'map', 142, 20.7, -1.6),
    (9505529198, 'seat', 178, 4.55),
    (13627145939, 'mile', 119),
    (410058281, 'bench', 173),
    (11935850560, 'gate', 0, 6.4),
    (11935850537, 'gate', 0, 5.8),
    (8026011934, 'cycle', 6),
    (4570925091, 'bar', 0),
    (4570925092, 'bar', 0),
    (8026011962, 'bar', 0),
    (8026011953, 'bar', 0),
    (8026011948, 'bar', 0),
    (14409863118, 'bollard', 0),
    (14409863117, 'bollard', 0),
    (5664751521, 'havelMap', 154, 4.65),
    (8026011920, 'cycle', 7, -8.3),
    (8026011941, 'bar', 0),
    (14409863113, 'bollard', 0),
    (14409863112, 'bollard', 0),
    (4210841301, 'postbox', 47),
    (8026011918, 'cycle', 8),
    (14409863110, 'bollard', 0),
    (14409863111, 'bollard', 0),
    (10300451762, 'bin', 10),
    (8026011939, 'bar', 0, 6.9),
    (8026011927, 'bar', 0),
    (8026011971, 'bar', 0),
    (8026011973, 'bench', 180),
    (8026011951, 'bar', 0),
    (8026011924, 'bar', 0),
    (8027443155, 'cycle', 7, -8.6),
    (14159243861, 'wood', 114, 4.9),
    (8027443138, 'bar', 0, 6.2),
    (350626099, 'map', 158),
    (8027443153, 'bar', 0, 7.5),
    (14159243860, 'wood', 101, 5.05),
    (11328983432, 'bench', 177),
    (11328983434, 'bench', 178),
    (11328983433, 'bench', 180),
    (8027443139, 'bar', 0),
    (8027443136, 'bar', 0, 5.7),
    (13376455225, 'bar', 0, 6.1),
    (8027443141, 'cycle', 175, 4.55),
    (8027443145, 'cycle', 8, -8.5),
]
# Art direction anchored to ways (as opposed to surveyed individual nodes).
# No buildings or changes to the carriageway.
DRESSING = [
    (4420987, 'shared', 395, 4.18, 99),
    (23438899, 'stone', 1481.3, 4.55, 116),
    (23105736, 'timber', 1847, 6.9, 93),
    # Post on the southern island, airborne laser scan. The square itself is paved.
    (4420987, 'cross', 2709.1, -7, 102),
    (1030984133, 'shared', 2772, 4.12, 100),
    (1030984133, 'trunk', 2778, 4.64, 93),
    (23093971, 'bollard', 2989.9, 4.59, 0),
    (23093971, 'bollard', 2994.8, 4.36, 0),
    (23105555, 'stone', 3361.8, 4.49, 102),
    (59265664, 'trunk', 3754, 4.75, 91),
    (23129820, 'timber', 4512.5, 6.65, 96),
    (37719326, 'fischer', 4886.5, 4.32, 105),
    (1009140729, 'stone', 5649.4, 4.31, 122),
    (23549538, 'trunk', 6386.4, 4.8, 88),
    (50830991, 'krone', 6618, 4.56, 106),
    (248066472, 'stone', 7051.9, 5.4, 128),
    (35266257, 'trunk', 7875, 4.24, 90),
    (35266071, 'trail', 8086, -8.18, 48),
    (35266084, 'trail', 8788, -8.25, 61),
    (35237484, 'ferry', 9930.8, -9.25, 63),
    (987181799, 'trail', 10069, -8.23, 53),
    (593917074, 'stone', 10172, 4.8, 123),
    (25667582, 'trail', 11637, -8, 38),
    (861144390, 'schwarz', 12823, 4.68, 111),
    (22936905, 'schildhorn', 13557.7, -17.4, 104.2),
    (19748388, 'stone', 14049, 4.87, 126),
    (1156369991, 'postfenn', 14515, 5.5, 105),
    (65089743, 'trail', 15235, 4.4, 113),
]


def read_osm(file):
    selection = {i for arm in ARMS for i in arm[4:]} | {p[0] for p in NODES} | {231671970}
    ways, nodes = {}, {}

    def local(loc):
        return np.array([(loc.lon - 13.25) * 67900, (52.49 - loc.lat) * 111270])

    objects = osmium.FileProcessor(str(file)).with_locations()
    for obj in objects.with_filter(osmium.filter.IdFilter(list(selection))):
        if obj.is_way():
            ways[obj.id] = np.array([local(n.location) for n in obj.nodes])
        elif obj.is_node():
            nodes[obj.id] = local(obj.location)
    return ways, nodes


def unit(v):
    return v / np.linalg.norm(v)


def right(v):
    return np.array([-v[1], v[0]])


class Course:
    def __init__(self, data):
        route = np.array([[p['x'], p['z'], p['y']] for p in data['route']])
        self.m = np.r_[0, np.cumsum(np.linalg.norm(np.diff(route, axis=0), axis=1))]
        self.xz = route[:, :2]
        self.sections = data['sections']

    def at(self, s):
        i = np.searchsorted(self.m, s)
        t = (s - self.m[i-1]) / (self.m[i] - self.m[i-1])
        return self.xz[i-1] * (1-t) + self.xz[i] * t

    def axis(self, s):
        return unit(self.at(s+3) - self.at(s-3))

    def project(self, p):
        i = np.argmin(((self.xz - p)**2).sum(axis=1))
        s = self.m[i]
        for _ in range(5):
            s += (p-self.at(s)) @ self.axis(s)
        return s, (p-self.at(s)) @ right(self.axis(s))

    def edge(self, s, side):
        widths = {'krone': (-3.15, 1.65), 'chaussee': (-5.8, 1.7), 'urban': (-3, 1.5)}
        value = widths['urban'][side > 0]
        for section in self.sections:
            target = widths[section['kind']][side > 0]
            t = np.clip((s - section['from'] + 25) / 50, 0, 1)
            value += (target-value) * t*t*(3-2*t)
        return value


def fit(course, ways, hint, width, finish, length, *ids):
    side = math.copysign(1, width)
    origin = course.at(hint)
    normal = right(course.axis(hint)) * side
    raw = ways[ids[0]]
    # Select the segment crossing the asphalt (one OSM way can cross twice).
    line = LineString(raw)
    closest = line.project(Point(origin))
    if (np.array(line.interpolate(closest + 1).coords[0]) -
            np.array(line.interpolate(max(0, closest-1)).coords[0])) @ normal < 0:
        raw = raw[::-1]
    for i in ids[1:]:
        extra = ways[i]
        if np.array_equal(extra[-1], raw[-1]):
            extra = extra[::-1]
        assert np.array_equal(raw[-1], extra[0]), ids
        raw = np.concatenate([raw, extra[1:]])
    # Extend short connections starting on the parallel sidewalk to the edge.
    line = LineString([raw[0] - 12 * unit(raw[1]-raw[0]), *raw])
    s = hint
    for _ in range(12):
        edge = course.edge(s, side)
        f = course.axis(s)
        p = course.at(s) + right(f) * edge
        d = line.project(Point(p))
        q = np.array(line.interpolate(d).coords[0])
        v = unit(np.array(line.interpolate(d+.1).coords[0]) - q)
        s += (q-p) @ f - ((q-p) @ right(f)) * (v @ f) / (v @ right(f))
    assert np.linalg.norm(p-q) < .02 and abs(s-hint) < 20, (ids, hint, s, p, q)
    axis = substring(line, d, d+length).simplify(.22)
    assert axis.length >= 5, (hint, axis)
    return [ids[0], s, edge, abs(width), finish, *axis.coords]


def main(cache):
    course = Course(json.loads((cache / 'course.json').read_text()))
    ways, nodes = read_osm(cache / 'berlin-west.osm.pbf')
    arms = [fit(course, ways, *entry) for entry in ARMS]
    places = []
    for node, kind, rotation, *offset in NODES:
        p = nodes[node]
        s, r = course.project(p)
        if offset:
            r = offset[0]
            if len(offset) > 1:
                s += offset[1]
            p = course.at(s) + r * right(course.axis(s))
        if kind in ('bar', 'gate'):
            candidates = [arm for arm in arms if np.sign(arm[2]) == np.sign(r)]
            arm = min(candidates, key=lambda a: LineString(a[5:]).distance(Point(p)))
            line = LineString(arm[5:])
            d = line.project(Point(p))
            a = np.array(line.interpolate(max(d-1.6, 0)).coords[0])
            b = np.array(line.interpolate(d+1.6).coords[0])
            p = np.array(line.interpolate(d).coords[0])
            yaw = math.atan2(*(b-a)[::-1]) + math.pi/2
            size = max(2.1, arm[3]+.28)
        else:
            yaw = math.atan2(*course.axis(s)[::-1]) + math.radians(rotation)
            size = 0
        places.append([node, kind, s, *p, yaw, size])
    for way, kind, s, r, rotation in DRESSING:
        f = course.axis(s)
        yaw = math.atan2(*f[::-1]) + math.radians(rotation)
        places.append([way, kind, s, *(course.at(s) + r*right(f)), yaw, 0])
    places.sort(key=lambda p: p[2])
    stairs = [ways[231671970][::-1], ways[65089743][1:3]]

    def number(x):
        if isinstance(x, (list, tuple, np.ndarray)):
            return '[' + ','.join(map(number, x)) + ']'
        if isinstance(x, str):
            return repr(x)
        return str(round(float(x), 2)) if not isinstance(x, int) else str(x)

    with (Path(__file__).resolve().parents[2] / 'src/waldsaum/sites.ts').open('w') as f:
        print('// © OpenStreetMap contributors, ODbL 1.0. Generated by tools/waldsaum/generate.py.', file=f)
        print("import type { Arm, Place, Flight } from './types'", file=f)
        for name, kind, rows in [('arms', 'Arm', arms), ('places', 'Place', places), ('stairs', 'Flight', stairs)]:
            print(f'\n// prettier-ignore\nexport const {name}: {kind}[] = [', file=f)
            for row in rows:
                print('  ' + number(row) + ',', file=f)
            print(']', file=f)


if __name__ == '__main__':
    main(Path(sys.argv[1]))
