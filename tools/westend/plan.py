"""Fit level entrances and planting strips to the existing public street scene."""
import argparse
import json
from pathlib import Path

import numpy as np
import osmium
from shapely import LineString, Point, Polygon, STRtree, union_all

ROOT = Path(__file__).resolve().parents[2]
TARGET = ROOT / 'src/westend/plots.json'

# Curated stretches between corners, in 3D metres. Positive = to the right.
# 0 cut bank, 1 open parkland, 2 officers' estate, 3 villas, 4 Eichkamp,
# 5 woodland edge. Vary setbacks at the transitions, keep terrace rows aligned.
STREETS = [
    (16171, 16212, -7.65, 0), (16213, 16263, -7.65, 0),
    (16268, 16288, 6.28, 5), (16269, 16290, -8.3, 0),
    (16294, 16310, -8.1, 0), (16311, 16349, -7.95, 0),
    (16317, 16349, 6.48, 0), (16350, 16395, -7.95, 0),
    (16350, 16395, 6.48, 0), (16396, 16441, -8.4, 0),
    (16396, 16441, 6.67, 0), (16451, 16491, 6.85, 1),
    (16477, 16548, -10.38, 0), (16511, 16527, 6.9, 1),
    (16543, 16606, 7.12, 1), (16549, 16589, -10.38, 1),
    (16618, 16633, 6.97, 1), (16615, 16666, -10.55, 1),
    (16670, 16772, -10.86, 1), (16672, 16734, 12.02, 1),
    (16735, 16790, 12.12, 1), (16801, 16871, 7.45, 1),
    (16801, 16866, -10.72, 1), (16870, 16932, -9.05, 1),
    (16894, 16949, 14.55, 1), (16951, 16979, 9.86, 1),
    (16946, 16978, -8.51, 1), (16993, 17008, 7.5, 1),
    (17046, 17074, 6.94, 1), (17060, 17103, -11.88, 3),
    (17091, 17105, 6.8, 1), (17192, 17218, 10.96, 1),
    (17245, 17270, 10.28, 1), (17271, 17300, 10.12, 1),
    (17301, 17554, 9.87, 2), (17555, 17594, 10.55, 1),
    (17596, 17646, 8.48, 1), (17684, 17856, 10.04, 3),
    (17879, 17971, 9.66, 3), (17994, 18102, 10.18, 3),
    (18143, 18200, 10.22, 5), (18204, 18257, 10.47, 3),
    (18267, 18348, 10.47, 3), (18370, 18509, 10.08, 3),
    (18522, 18622, 9.85, 3), (18656, 18715, 9.66, 5),
    (18729, 18846, 10.07, 3), (18861, 18902, 9.88, 3),
    (18915, 18930, 10.02, 5), (18955, 19012, 9.59, 5),
    (19017, 19057, 10.76, 5), (19069, 19110, 9.72, 5),
    (21024, 21141, 9.09, 4), (21163, 21202, 9.55, 4),
    (21203, 21268, 9.12, 4), (21276, 21307, 9.14, 4),
    (21310, 21331, 8.85, 5), (21355, 21416, 9.08, 4),
    (21419, 21488, 9.37, 4), (21516, 21545, 9.43, 4),
    (21546, 21676, 9.31, 4), (21679, 21703, 9.26, 4),
    (21734, 21774, 9.24, 4), (21776, 21817, 9.22, 4),
    (21824, 21863, 9.23, 4), (21870, 21914, 9.13, 4),
]


def read(path):
    return json.loads(path.read_text())


class Crossings(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.lines = []

    def way(self, way):
        road = way.tags.get('highway')
        if road not in ('service', 'footway', 'steps', 'path', 'cycleway', 'track', 'pedestrian'):
            return
        coords = [((n.lon - 13.25) * 67900, (52.49 - n.lat) * 111270)
                  for n in way.nodes if n.location.valid()]
        if len(coords) >= 2 and any(-2250 < x < 1500 and -2750 < z < 40 for x, z in coords):
            width = 2.12 if road in ('service', 'track') else 1.07
            self.lines.append(LineString(coords).buffer(width, quad_segs=3))


def streets():
    # Coordinates accumulate over all rings of a parcel, including its holes.
    pieces = []
    paving = read(ROOT / 'src/eichkamp/paving.json')
    for kind in ['mosaic', 'asphalt', 'sidewalk', 'motorway']:
        for rings, _ in paving[kind]:
            points = np.cumsum(np.concatenate(rings).reshape(-1, 2), axis=0) * .05
            rows = np.split(points, np.cumsum([len(x) // 2 for x in rings])[:-1])
            pieces.append(Polygon(rows[0], rows[1:]).buffer(0))
    return union_all(pieces)


def cm(p):
    return round(float(p) * 100)


def kerbs():
    # Eichkamp subdivides the parcel edge before sampling its height. On
    # embankments that chord can be well above or below the ground at a gate.
    edges = []
    for rings, _ in read(ROOT / 'src/eichkamp/paving.json')['sidewalk']:
        points = np.cumsum(np.concatenate(rings).reshape(-1, 2), axis=0) * .05
        for ring in np.split(points, np.cumsum([len(x) // 2 for x in rings])[:-1]):
            for a, b in zip(ring, np.roll(ring, -1, axis=0)):
                n = 1
                while np.linalg.norm(b-a) > n * 3.45:
                    n *= 2
                for j in range(n):
                    edges.append(LineString([a+(b-a)*j/n, a+(b-a)*(j+1)/n]))
    return STRtree(edges)


def run(cache, survey, check):
    route = np.array([[p['x'], p['z'], p['y']] for p in read(cache / 'course.json')['route']])
    distances = np.r_[0, np.cumsum(np.linalg.norm(np.diff(route, axis=0), axis=1))]

    def at(s, r):
        def pos(t):
            return np.array([np.interp(t, distances, axis) for axis in route.T[:2]])

        dx, dz = delta = pos(s + 3) - pos(s - 3)
        return np.round(pos(s) + r * np.array([-dz, dx]) / np.linalg.norm(delta), 2)

    walls = [Polygon(p['ring'], p['holes']).buffer(0)
             for p in read(cache / 'havelstadt-footprints.json')
             if -2400 < p['x'] < 1700 and -2900 < p['z'] < 140]
    homes = STRtree(walls)
    scene = read(survey)
    paving = streets()
    kerb = kerbs()
    paths = Crossings()
    paths.apply_file(str(cache / 'berlin-west.osm.pbf'), locations=True)
    hard = paths.lines + [Point(x, z).buffer(radius, quad_segs=6) for x, z, radius in scene['plants']]
    hard += [Point(x, z).buffer(1.34) for x, z in scene['lights']]
    hard += [Point(p['x'], p['z']).buffer(p['radius'] + .4) for p in scene['props']]
    approach = STRtree(hard[len(paths.lines):])
    for walk in scene['walks']:
        shape = LineString(walk) if len(walk) > 1 else Point(walk[0])
        hard.append(shape.buffer(1.32))
    obstacles = STRtree(hard)
    blocked = STRtree(hard + walls + [paving])
    entries = np.array(scene['doors'])
    rows = []
    for start, end, r, style in STREETS:
        side = 1 if r > 0 else -1
        a, b = at(start, r), at(end, r)
        line = LineString([a, b])
        axis = (b-a) / line.length
        normal = np.array([-axis[1], axis[0]]) * side

        def point(u, v):
            return a + axis * u + normal * v

        def area(l, h, near, far):
            return Polygon([point(l, near), point(h, near), point(h, far), point(l, far)])

        def clear(shape, tree=blocked):
            return not len(tree.query(shape, predicate='intersects'))

        # The outside of a pier can extend 33 cm, the clipped hedge a little
        # further into the garden. Clip first, then fit gates to the free span.
        neighbours = blocked.query(line, predicate='dwithin', distance=1.05)
        masks = [blocked.geometries[i].buffer(.51, quad_segs=4) for i in neighbours]
        free = line.difference(union_all(masks)) if masks else line
        local = entries[:, :2] - a
        u, v = local @ axis, local @ normal
        candidates = np.flatnonzero((u > 0) & (u < line.length) & (v > 1) & (v < 19)
                                    & (entries[:, 3:5] @ normal < -.78) & (entries[:, 5] < 14))
        for piece in getattr(free, 'geoms', [free]):
            if piece.length < 3.8:
                continue
            lo, hi = sorted((line.project(Point(p)) for p in (piece.coords[0], piece.coords[-1])))
            gates = []

            def access(mid, width, depth, sill=0):
                half = width / 2
                if mid - half < lo + 1.05 or mid + half > hi - 1.05:
                    return False
                if any(abs(g[0] - mid) < half + g[1] / 2 + 2.2 for g in gates):
                    return False
                # Measure the rear sidewalk edge at both corners of the apron.
                apron = []
                for off in (-half, half):
                    ray = LineString([point(mid + off, 0), point(mid + off, -6)])
                    hit = ray.intersection(paving)
                    if hit.is_empty:
                        return False
                    apron.append(Point(ray.coords[0]).distance(hit))
                if min(apron) < .44 or max(apron) > 3.6 or abs(apron[0]-apron[1]) > .46:
                    return False
                pad = area(mid-half-.1, mid+half+.1, -max(apron)-.02, depth)
                if not clear(pad, obstacles) or not clear(pad, homes):
                    return False
                if not sill and not clear(area(mid-half, mid+half, -6.5, 0), approach):
                    return False
                gates.append((mid, width, depth, *apron, sill))
                return True

            if style in (1, 2, 3, 4):
                for i in sorted(candidates, key=lambda i: v[i]):
                    if v[i] >= 1.38:
                        access(u[i], 1.22 if style == 4 else 1.43, v[i] - .67, entries[i, 2])
            if style in (2, 3, 4):
                # Driveways occupy a clear bay beside a house. Reserve an
                # approach through the parking lane as well as a full car depth.
                for i in candidates:
                    if not lo < u[i] < hi or any(not g[-1] and abs(g[0]-u[i]) < 22 for g in gates):
                        continue
                    for shift in (8.3, -8.3, 10.3, -10.3, 6.6, -6.6):
                        if access(u[i]+shift, 2.93, 6.85):
                            break

            # Keep a way through a fence even when a tree or an existing
            # path prevented a straight flight to the door.
            if style in (2, 3, 4):
                for i in candidates:
                    mid = u[i]
                    if (lo + 1.25 < mid < hi - 1.25 and
                            all(abs(g[0]-mid) > g[1] / 2 + 1.9 for g in gates)):
                        gates.append((mid, 1.56, 0, 0, 0, -1))
            gates.sort()
            # Split the planting strips at gates. Probe each strip in depth
            # to allow real returns and recessed beds without crossing trunks.
            spans = []
            cursor = lo
            for gate in gates + [(hi, 0)]:
                limit = gate[0] - gate[1] / 2
                length = limit - cursor
                if length > .5:
                    count = max(1, round(length / (7.5 if style == 4 else 14.5)))
                    for j in range(count):
                        l, h = cursor + length * j / count, cursor + length * (j + 1) / count
                        depth = next((d for d in (4.8, 3.2, 2.1, 1.38, .92)
                                      if clear(area(l+.1, h-.1, -.35, d+.05))), .43)
                        spans.append([cm(l-lo), cm(h-lo), cm(depth)])
                cursor = gate[0] + gate[1] / 2
            mid = (lo + hi) / 2
            station = round(start + (end-start) * mid / line.length)
            portals = []
            for mid, width, reach, left, right, sill in gates:
                # Deep gardens can accommodate a secondary planting along
                # the walk. Test its envelope clear of returns and other doors.
                bed = 0
                if reach > 7.6 and sill > 0:
                    for sign in (-1, 1):
                        x = mid + sign * (width / 2 + 1.15)
                        if x-1 < lo or x+1 > hi:
                            continue
                        if any(abs(x-g[0]) < g[1]/2+1 for g in gates):
                            continue
                        if clear(area(x-.98, x+.98, 4.9, reach-.34)):
                            bed = x-mid
                            break
                ends = []
                if sill >= 0:
                    for offset, apron in [(-width/2, left), (width/2, right)]:
                        corner = Point(point(mid+offset, -apron))
                        edge = kerb.geometries[kerb.nearest(corner)]
                        assert corner.distance(edge) < .001
                        ends.extend(cm(coord) for p in edge.coords for coord in p)
                portals.append([cm(mid-lo), *map(cm, (width, reach, left, right, sill, bed)), *ends])
            rows.append([station, style, side, *map(cm, point(lo, 0)), *map(cm, point(hi, 0)),
                         spans, portals])
    rows.sort()
    data = '[\n' + ',\n'.join(json.dumps(row, separators=(',', ':')) for row in rows) + '\n]\n'
    if check:
        assert data == TARGET.read_text(), 'Regenerate plots.json'
    else:
        TARGET.write_text(data)
    for style in range(6):
        group = [r for r in rows if r[1] == style]
        print(style, len(group), 'rows,', sum(len(r[-2]) for r in group), 'beds,',
              sum(g[5] > 0 for r in group for g in r[-1]), 'doors,',
              sum(g[5] == 0 for r in group for g in r[-1]), 'drives')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('cache', type=Path)
    parser.add_argument('survey', type=Path)
    parser.add_argument('--check', action='store_true')
    run(**vars(parser.parse_args()))
