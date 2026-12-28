# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "pyproj", "shapely>=2.1", "rasterio", "scipy", "osmium"]
# ///
"""Bake the road junction, the bridges and the railway at km 21 and the Alme bridge at km 19.

Usage: uv run src/paderborn/crossings/bake.py CACHE [--check]
CACHE holds dgm/*.tif, dom/*.tif (Geobasis NRW) and paderborn.osm.pbf and is only read.

Outlines and markings were drawn by hand from the official aerial image, in game metres (see
traces.py). Heights come from the DGM1, on the bridges from the DOM1. Tracks are OSM ways.
"""
import base64, json, sys
from functools import cache
from pathlib import Path

import numpy as np
import osmium
import rasterio
import rasterio.features
import shapely as geo
from pyproj import Transformer
from scipy.ndimage import gaussian_filter, median_filter
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

from traces import DECKS, ISLANDS, LINES, MASTS, ROADS, SPANS, WALKS

HERE = Path(__file__).parent
OUT = HERE / 'survey.json'
SRC = HERE.parents[1]
TO_UTM = Transformer.from_crs(4326, 25832, always_xy=True)
FINE = 3  # metres between the refined ground points, eight per relief cell
MESH = 6  # largest triangle of the carriageway
BLEND = 9  # the survey fades into the coarse relief over this distance
SINK = 0.2  # ground below the carriageway
BED = 0.35  # ground below the ballast
STRIP, SPAN = 1.95, 3.72  # half width of the riding surface that stays free, on ground and on bridges
LEVEL = 0.012  # the junction covers the grass verge of the riding strip
WINDOW = box(-2480, 1100, -1965, 1480)  # visible part of the railway


@cache
def tile(kind, i, j):
    path = next((CACHE / kind).glob(f'*1_32_{i}_{j}_1_nw_*.tif'))
    with rasterio.open(path) as r:
        a = r.read(1).astype(float)
        if kind == 'dom':
            a = median_filter(a, 5)  # cars, railings
        return gaussian_filter(a, 1) if kind == 'dgm' else a, r.transform


def survey(kind, x, z):
    """Bilinear height above the datum of the game."""
    x, z = np.broadcast_arrays(np.asarray(x, float), np.asarray(z, float))
    shape = x.shape
    x, z = np.atleast_1d(x), np.atleast_1d(z)
    e, n = TO_UTM.transform(8.751818 + x / 69130, 51.723106 - z / 111260)
    out = np.empty(x.shape)
    ids = np.stack((e // 1000, n // 1000), -1).astype(int)
    for i, j in np.unique(ids.reshape(-1, 2), axis=0):
        a, t = tile(kind, i, j)
        m = (ids == (i, j)).all(-1)
        u = ((e[m] - t.c) / t.a - 0.5).clip(0, a.shape[1] - 1.001)
        v = ((n[m] - t.f) / t.e - 0.5).clip(0, a.shape[0] - 1.001)
        c, l = u.astype(int), v.astype(int)
        u, v = u - c, v - l
        out[m] = (a[l, c] * (1 - u) + a[l, c + 1] * u) * (1 - v) + (a[l + 1, c] * (1 - u) + a[l + 1, c + 1] * u) * v
    return out.reshape(shape) - 100


# -- the course, the coarse relief ------------------------------------------------------------
course = json.loads((SRC / 'paderborn-course/data.json').read_text())
line = np.cumsum(course['deltas'], axis=0) / 1000  # x, z, y
relief = json.loads((SRC / 'paderborn/relief.json').read_text())
WEST, NORTH, STEP = relief['x'], relief['z'], relief['step']
CELLS = np.floor(np.array(relief['cells']) / 10) / 10


def coarse(x, z):
    u, v = (np.asarray(x) - WEST) / STEP, (np.asarray(z) - NORTH) / STEP
    i = np.floor(u).astype(int).clip(0, CELLS.shape[1] - 2)
    j = np.floor(v).astype(int).clip(0, CELLS.shape[0] - 2)
    u, v = u - i, v - j
    return (CELLS[j, i] * (1 - u) + CELLS[j, i + 1] * u) * (1 - v) + (CELLS[j + 1, i] * (1 - u) + CELLS[j + 1, i + 1] * u) * v


near = (line[:, 0] > -3300) & (line[:, 0] < -1900) & (line[:, 1] > 1000) & (line[:, 1] < 3400)
near |= (line[:, 0] > -2720) & (line[:, 0] < -2490) & (line[:, 1] > 5830) & (line[:, 1] < 6030)
stretches = np.split(np.flatnonzero(near), np.flatnonzero(np.diff(np.flatnonzero(near)) > 1) + 1)
rides = [LineString(line[s, :2]) for s in stretches if len(s) > 1]
heights = [line[s, 2] for s in stretches if len(s) > 1]


def ride(x, z):
    """Distance to the riding line and its height there."""
    p = Point(x, z)
    d, k = min((r.distance(p), k) for k, r in enumerate(rides))
    s = rides[k].project(p)
    along = np.concatenate(([0], np.cumsum(np.hypot(*np.diff(np.array(rides[k].coords), axis=0).T))))
    return d, float(np.interp(s, along, heights[k]))


decks = [LineString(line[a : b + 1, :2]) for a, b in course['decks'] if near[a] and near[b]]
strip = unary_union([r.buffer(STRIP, cap_style='flat') for r in rides])
strip = strip.union(unary_union([d.buffer(SPAN, cap_style='flat') for d in decks]))


# -- railway ----------------------------------------------------------------------------------
def railway():
    tracks = []
    source = osmium.FileProcessor(CACHE / 'paderborn.osm.pbf').with_locations().with_filter(osmium.filter.KeyFilter('railway'))
    for way in source:
        if not way.is_way() or way.tags.get('railway') != 'rail':
            continue
        axis = LineString([((n.lon - 8.751818) * 69130, (51.723106 - n.lat) * 111260) for n in way.nodes])
        for part in geo.get_parts(axis.intersection(WINDOW)):
            if part.geom_type == 'LineString' and part.length > 8:
                tracks.append((way.id, part, way.tags.get('electrified') == 'contact_line'))
    return sorted(tracks, key=lambda t: (t[0], t[1].coords[0]))


CACHE = Path(sys.argv[1]).expanduser()
tracks = railway()
bed = unary_union([t.buffer(4.2, cap_style='flat') for _, t, _ in tracks]).buffer(-1.7).simplify(0.4)
bed = max(geo.get_parts(bed), key=lambda g: g.area) if bed.geom_type == 'MultiPolygon' else bed
roads = {name: Polygon(p).buffer(0) for name, p in ROADS.items()}
paved = unary_union(list(roads.values()))
spans = {name: Polygon(p) for name, p in SPANS.items()}

# -- refined ground ---------------------------------------------------------------------------
wanted = unary_union([paved.buffer(13), bed.buffer(3), *[Polygon(p) for p in [
    # the wooded slopes between both bridges
    [(-2245, 1330), (-2150, 1390), (-2190, 1500), (-2245, 1450)],
]]])
# Both banks beside the riding line at km 15.18
wanted = wanted.union(LineString([(-2650, 5958), (-2560, 5884)]).buffer(12))
patched = []
x0, z0, x1, z1 = wanted.bounds
for j in range(int((z0 - NORTH) // STEP), int((z1 - NORTH) // STEP) + 1):
    for i in range(int((x0 - WEST) // STEP), int((x1 - WEST) // STEP) + 1):
        if box(WEST + i * STEP, NORTH + j * STEP, WEST + (i + 1) * STEP, NORTH + (j + 1) * STEP).intersection(wanted).area > 12:
            patched.append((i, j))
area = unary_union([box(WEST + i * STEP, NORTH + j * STEP, WEST + (i + 1) * STEP, NORTH + (j + 1) * STEP) for i, j in patched])
rim = area.boundary


def target(x, z):
    """Survey, fading into the coarse relief at the rim of the refined cells."""
    x, z = np.asarray(x, float), np.asarray(z, float)
    w = (geo.distance(rim, geo.points(x, z)) / BLEND).clip(0, 1)
    w = w * w * (3 - 2 * w) * geo.intersects_xy(area, x, z)
    return coarse(x, z) * (1 - w) + survey('dgm', x, z) * w, w


# -- the Alme ---------------------------------------------------------------------------------
river = np.array(course['alme']) / 10


def alme():
    """Water as flat ground around the river line in the DGM1, one stretch per site."""
    found = []
    for x0, z0, x1, z1 in [(-3110, 2980, -2890, 3220), (-2690, 5860, -2520, 6000)]:
        own = river[(river[:, 0] > x0) & (river[:, 0] < x1) & (river[:, 1] > z0) & (river[:, 1] < z1)]
        middle = LineString(own[:, :2])
        s = np.arange(0, middle.length, 2)
        # The lowest ground within six metres of the mapped line is the water.
        level = []
        for d in s:
            q, r = middle.interpolate(d), np.arange(-6, 7)
            level.append(survey('dgm', q.x + r[:, None], q.y + r).min())
        level = np.minimum.accumulate(median_filter(level, 9))
        x, z = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(z0, z1) + 0.5)
        along = geo.line_locate_point(middle, geo.points(x, z))
        wet = survey('dgm', x, z) < np.interp(along, s, level) + 0.14
        wet &= geo.distance(middle, geo.points(x, z)) < 14
        shapes = rasterio.features.shapes(wet.astype('uint8'), wet, transform=rasterio.Affine(1, 0, x0, 0, 1, z0))
        shape = max((geo.geometry.shape(g) for g, _ in shapes), key=lambda g: g.area)
        shape = Polygon(shape.exterior).buffer(1.5).buffer(-1.8).union(middle.buffer(2.7))
        # The mapped line cuts a corner of the path once. The bank there stays dry.
        dry = unary_union([r.buffer(3.4) for r in rides]).difference(unary_union([d.buffer(9, cap_style='flat') for d in decks]))
        shape = shape.difference(dry).simplify(0.6).intersection(area)
        shape = max(geo.get_parts(shape), key=lambda g: g.area)
        found.append((shape, middle, s, level, own[:, 2]))
    return found


waters = alme()


def water(x, z):
    p = Point(x, z)
    _, middle, s, level, mapped = min(waters, key=lambda w: w[1].distance(p))
    d = middle.project(p)
    at = np.concatenate(([0], np.cumsum(np.hypot(*np.diff(np.array(middle.coords), axis=0).T))))
    w = float(target(x, z)[1])
    return float(np.interp(d, s, level)) * w + float(np.interp(d, at, mapped)) * (1 - w) - 0.02


hidden = paved.buffer(2.9)


def slabs():
    """One smooth surface per bridge, through the DOM1 of the open deck and the DGM1 of both ramps."""
    fits = {}
    for name, hole in spans.items():
        lane = roads['alme' if name == 'alme' else 'ring'].buffer(-1.5)
        x0, z0, x1, z1 = hole.buffer(14).bounds
        x, z = (v.ravel() for v in np.meshgrid(np.arange(x0, x1), np.arange(z0, z1)))
        keep = geo.intersects_xy(lane, x, z) & (geo.distance(hole, geo.points(x, z)) < 14)
        x, z = x[keep], z[keep]
        away = geo.distance(hole, geo.points(x, z))
        y = np.where(away > 3, survey('dgm', x, z), survey('dom', x, z))
        # The B 64 covers the middle of the Alme bridge in the surface model.
        ok = y < 26
        x, z, y = x[ok], z[ok], y[ok]
        cx, cz = hole.centroid.x, hole.centroid.y
        for _ in range(4):
            u, v = (x - cx) / 30, (z - cz) / 30
            basis = np.stack([np.ones_like(u), u, v, u * u, u * v, v * v], 1)
            c, *_ = np.linalg.lstsq(basis, y, rcond=None)
            off = np.abs(basis @ c - y)
            keep = off < max(0.12, 2.5 * np.median(off))
            if keep.all():
                break
            x, z, y = x[keep], z[keep], y[keep]
        print(f'{name}: deck fitted to {len(y)} points, median deviation {np.median(off):.3f} m')
        fits[name] = lambda x, z, c=c, cx=cx, cz=cz: float(
            c @ [1, (x - cx) / 30, (z - cz) / 30, ((x - cx) / 30) ** 2, (x - cx) * (z - cz) / 900, ((z - cz) / 30) ** 2]
        )
    return fits


def ease(t):
    t = min(1, max(0, t))
    return t * t * (3 - 2 * t)


deck = slabs()


def road(x, z):
    """Height of the finished carriageway."""
    y, w = target(x, z)
    y = float(y) + 0.06 * (1 - float(w))
    p = Point(x, z)
    for name, hole in spans.items():
        gap = hole.distance(p)
        if gap < 9:
            t = ease((gap - 3) / 6)
            y = deck[name](x, z) * (1 - t) + y * t
    d, level = ride(x, z)
    if d < 9:
        # Where the cycle path leaves the embankment, the road keeps its own height.
        t = max(ease((d - 5) / 4), ease((d - 3) / 2) * ease((abs(level - y) - 0.3) / 0.4))
        y = (level + LEVEL) * (1 - t) + y * t
    return y


def nodes(i, j):
    k = np.arange(9) * FINE
    x, z = np.meshgrid(WEST + i * STEP + k, NORTH + j * STEP + k)
    y, w = target(x, z)
    for at in np.ndindex(x.shape):
        p = Point(x[at], z[at])
        if w[at] <= 0 and min(m.distance(p) for _, m, *_ in waters) > 3.5:
            continue
        if hidden.intersects(p):
            q = p if paved.intersects(p) else Point(geo.shortest_line(p, paved).coords[1])
            y[at] = min(y[at], road(q.x, q.y) - SINK * w[at])
        if min(d.distance(p) for d in decks) < 5.5:
            # Stay below the slab of the cycle bridge where the bank reaches up to it.
            y[at] = min(y[at], ride(p.x, p.y)[1] - 0.5)
        for shape, middle, *_ in waters:
            if shape.contains(p) or (w[at] < 1 and middle.distance(p) < 3.5):
                y[at] = min(y[at], water(p.x, p.y) - 0.75)
        if bed.buffer(1.5).intersects(p):
            y[at] -= BED * w[at]
    return y


# -- meshes -----------------------------------------------------------------------------------
class Mesh:
    def __init__(self):
        self.points, self.index, self.triangles = [], {}, []

    def vertex(self, x, z, y):
        key = round(x * 100), round(z * 100)
        if key not in self.index:
            self.index[key] = len(self.points)
            self.points.append((*key, round(y(x, z) * 1000)))
        return self.index[key]

    def add(self, shape, y, size=MESH):
        a, b, c, d = shape.bounds
        for i in range(int(a // size), int(c // size) + 1):
            for j in range(int(b // size), int(d // size) + 1):
                piece = shape.intersection(box(i * size, j * size, (i + 1) * size, (j + 1) * size))
                for part in geo.get_parts(piece):
                    if part.geom_type != 'Polygon' or part.area < 0.02:
                        continue
                    for t in geo.get_parts(geo.constrained_delaunay_triangles(part)):
                        if t.area < 0.004:
                            continue
                        ids = [self.vertex(*p, y) for p in geo.normalize(t).exterior.coords[:3]]
                        if len(set(ids)) == 3:
                            u, v, w = (self.points[k] for k in ids)
                            # Counter-clockwise seen from above.
                            if (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]) > 0:
                                ids = [ids[0], ids[2], ids[1]]
                            self.triangles += ids

    def pack(self):
        """Origin, then differences from point to point, which stay short in the file."""
        p = np.array(self.points)
        return {'points': np.diff(p, axis=0, prepend=np.zeros((1, 3), int)).ravel().tolist(), 'triangles': self.triangles}


def ring(p, y, lift=0):
    return [[round(x * 100), round(z * 100), round((y(x, z) + lift) * 1000)] for x, z in p]


def bake():
    surface = {}
    for name, shape in {
        'ring': unary_union([s for n, s in roads.items() if n != 'alme']),
        'alme': roads['alme'],
    }.items():
        m = Mesh()
        m.add(shape.difference(strip), road)
        surface[name] = m.pack()
    stream = Mesh()
    for shape, *_ in waters:
        stream.add(shape.buffer(1.4), water, 9)
    islands = []
    keep = paved.difference(unary_union([r.buffer(2.75) for r in rides]))
    for paint, p in ISLANDS + WALKS:
        for part in geo.get_parts(Polygon(p).buffer(0).intersection(keep)):
            if part.geom_type == 'Polygon' and part.area > 1.5:
                part = part.simplify(0.05).segmentize(8)
                islands.append([paint, ring(part.exterior.coords[:-1], road)])
    ballast = Mesh()
    level = lambda x, z: float(target(x, z)[0]) - 0.02
    ballast.add(bed, level, 9)
    rails = []
    for _, t, wire in tracks:
        t = LineString(t.simplify(0.05).segmentize(9).coords)
        rails.append([int(wire), ring(t.coords, level)])
    masts = []
    for x, z, given in MASTS:
        masts.append([round(x * 100), round(z * 100), round(float(target(x, z)[0]) * 1000), round(given * 100)])
    ground = np.concatenate([np.round(nodes(i, j) * 1000).ravel() for i, j in patched])
    # Unsigned, because the slope above the Alme is higher than 32.767 m.
    assert 0 <= ground.min() and ground.max() < 65536
    ground = ground.astype('<u2')
    return {
        'attribution': 'Geobasis NRW (dl-de/zero-2-0), © OpenStreetMap contributors (ODbL 1.0)',
        'cells': [v for c in patched for v in c],
        'ground': base64.b64encode(ground.tobytes()).decode(),
        'surface': surface,
        'islands': islands,
        'lines': [[kind, [[round(x * 100), round(z * 100)] for x, z in p]] for kind, p in LINES],
        'decks': [
            [name, round(depth * 100), ring(p, road)] for name, (depth, p) in DECKS.items()
        ],
        'water': stream.pack(),
        'ballast': ballast.pack(),
        'rails': rails,
        'masts': masts,
    }


if __name__ == '__main__':
    data = bake()
    text = json.dumps(data, separators=(',', ':')) + '\n'
    print(len(patched), 'refined cells,', {k: len(v['triangles']) // 3 for k, v in data['surface'].items()}, 'road triangles,',
          len(data['ballast']['triangles']) // 3, 'ballast,', len(tracks), 'track pieces', round(sum(t.length for _, t, _ in tracks)), 'm,', len(text), 'bytes')
    if '--check' in sys.argv:
        if json.loads(OUT.read_text()) != data:
            raise SystemExit('survey.json has changed.')
    else:
        OUT.write_text(text)
