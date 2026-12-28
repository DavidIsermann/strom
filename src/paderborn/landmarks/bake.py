# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "pyproj", "shapely", "lxml", "rasterio"]
# ///
"""Turn the official LoD2 buildings of the landmarks into compact shells.

Usage: uv run src/paderborn/landmarks/bake.py CACHE [--check]
CACHE holds lod2/*.gml and dom/*.tif from Geobasis NRW and is only read.

Footprints and roof shapes come from LoD2. Eaves and ridges are then fitted to the DOM1
surface model, because the LoD2 roofs in Paderborn run up to 17 m too low on the towers.
Lengths in shells.json are centimetres relative to the origin of each site.
"""
import json, sys
from functools import cache
from pathlib import Path

import numpy as np
import rasterio
from lxml import etree
from pyproj import Transformer
from shapely import Point, Polygon, contains_xy

ROOT = Path(sys.argv[1]).expanduser()
OUT = Path(__file__).with_name('shells.json')
TO_UTM = Transformer.from_crs(4326, 25832, always_xy=True)
TO_WGS = Transformer.from_crs(25832, 4326, always_xy=True)
GML_ID = '{http://www.opengis.net/gml}id'

# Site, tile, ids of the replaced buildings. "at" finds a building by a point inside it.
SITES = [
    ('dom', '483_5729', ['0000khWR'], []),
    ('gaukirche', '483_5729', ['0000kidZ', '0000kidY'], []),
    ('markt', '483_5729', [], [(272, 575), (263, 575), (252, 575), (290, 567), (239, 512), (216, 562), (218, 572)]),
    ('abdinghof', '482_5729', ['0000kin9'], []),
    ('michaelskloster', '482_5729', ['0000kj34'], []),
    ('alexius', '482_5729', ['0000kj2k'], []),
    ('bartholomaeus', '483_5729', ['0000khXb'], []),
    ('marktkirche', '482_5729', ['0000kimp'], []),
    ('busdorf', '483_5729', ['0000ki6L'], []),
    ('herzjesu', '482_5729', ['0000kFu2'], []),
    ('hamborn', '484_5723', [], [(1326, 6765), (1342, 6753)]),
    ('nordborchen', '480_5724', ['00008j5g'], []),
    ('kirchborchen', '481_5723', ['0000iir7'], []),
    ('wewer', '479_5726', ['0000fPvo'], []),
]
# Modelled by hand from the DOM1 profile: cathedral tower, corner caps and ridge turret,
# the lantern of the Busdorf church, the turrets of Schloß Hamborn, the helms in Wewer and Nordborchen.
DROP = {'60e0', 'd834', 'fba5', 'b332', 'b9ab', 'a239', '6d82', 'd49e', '5a7b', '878b', 'b7c5',
        'ae13', '89f3', '7202', '90b8'}
# Eaves and ridge read from the DOM1 where a tower is too slender for the fit.
FIXED = {
    '750a': (41.5, 47.4), 'ee06': (41.5, 47.4),  # round stair towers of the cathedral
    '5684': (37.4, 44.1), '2636': (37.3, 44.2), '2fdd': (37.8, 44.1), '2ae7': (37.9, 44.2),
    '0e10': (27.2, 31), '07ba': (27.2, 31), 'e4d4': (27.2, 31), 'db5b': (27.2, 31),
    '9e66': (50.2, 60.6), 'c283': (35.2, 41.5),  # octagon of the Gaukirche, nave next to it
    '0da1': (45.4, 50.3), '9cc3': (45.4, 50.3), 'd56e': (37, 41),  # west front of the Abdinghof
    '01f7': (57.5, 64.6), '7475': (57.5, 64.6), '66ed': (40.5, 45.5), '6a23': (24.4, 27),
    'aa75': (52.5, 56), 'a0c9': (54, 78),  # tower and helm of Herz Jesu
    'e7e4': (32.5, 38.9), '324d': (59.4, 59.4),  # choir and facade gable of the Marktkirche
    'kiqv': (33.4, 33.4),  # Markt 6, flat in LoD2, its mansard is modelled by hand
    '580c': (22.3, 27.9), '5875': (48.5, 54),
}


def project(e, n):
    lon, lat = TO_WGS.transform(e, n)
    return (np.asarray(lon) - 8.751818) * 69130, (51.723106 - np.asarray(lat)) * 111260


@cache
def raster(i, j):
    path = next((ROOT / 'dom').glob(f'dom1_32_{i}_{j}_1_nw_*.tif'), None)
    if not path:
        return None
    with rasterio.open(path) as file:
        return file.read(1), file.transform


def surface(x, z):
    """DOM1 height above the 100 m datum. NaN outside the tiles."""
    e, n = TO_UTM.transform(8.751818 + x / 69130, 51.723106 - z / 111260)
    out = np.full(len(x), np.nan)
    for i, j in set(zip((e // 1000).astype(int), (n // 1000).astype(int))):
        if not (tile := raster(i, j)):
            continue
        data, t = tile
        m = (e // 1000 == i) & (n // 1000 == j)
        col = ((e[m] - t.c) / t.a).astype(int).clip(0, data.shape[1] - 1)
        row = ((n[m] - t.f) / t.e).astype(int).clip(0, data.shape[0] - 1)
        out[m] = data[row, col] - 100
    return out


@cache
def tile(name):
    path = ROOT / 'lod2' / f'LoD2_32_{name}_1_NW.gml'
    root = etree.parse(str(path), etree.XMLParser(huge_tree=True)).getroot()
    return [read(b) for b in root.iter('{*}Building')]


def read(building):
    parts = []
    for part in [building, *building.iter('{*}BuildingPart')]:
        ground, roof = [], []
        for kind, rings in (('GroundSurface', ground), ('RoofSurface', roof)):
            for face in part.iter('{*}' + kind):
                if face.getparent().getparent() is not part:
                    continue
                for ring in face.iter('{*}posList'):
                    p = np.array(ring.text.split(), float).reshape(-1, 3)[:-1]
                    x, z = project(p[:, 0], p[:, 1])
                    rings.append(np.column_stack([x, p[:, 2] - 100, z]))
        if ground and roof:
            shape = Polygon(ground[0][:, [0, 2]]).buffer(0)
            parts.append(dict(id=part.get(GML_ID)[-4:], shape=shape, base=ground[0][0, 1], roof=roof))
    return dict(id=building.get(GML_ID), parts=parts)


def plane(face):
    """Least squares height over x and z. None for upright faces."""
    m = np.column_stack([face[:, 0], face[:, 2], np.ones(len(face))])
    c, _, rank, _ = np.linalg.lstsq(m, face[:, 1], rcond=None)
    return c if rank == 3 else None


def fit(part):
    """Move eaves and ridge onto the DOM1. Robust against trees, turrets and 1 m edges."""
    h = np.concatenate([f[:, 1] for f in part['roof']])
    low, high = h.min(), h.max()
    rise = high - low
    x0, z0, x1, z1 = part['shape'].bounds
    x, z = (g.ravel() for g in np.meshgrid(np.arange(x0, x1, 0.5), np.arange(z0, z1, 0.5)))
    dom = surface(x, z)
    x, z, dom = (a[dom > part['base'] + 3] for a in (x, z, dom))
    t, y = [], []
    for face in part['roof']:
        c = plane(face)
        if c is None:
            continue
        inside = contains_xy(Polygon(face[:, [0, 2]]).buffer(-0.6), x, z)
        t.extend(((c[0] * x + c[1] * z + c[2])[inside] - low) / rise if rise > 0.3 else np.zeros(inside.sum()))
        y.extend(dom[inside])
    t, y = np.array(t), np.array(y)
    if part['id'] in FIXED:
        a, b = FIXED[part['id']]
    elif len(y) < 16:
        return part | dict(fit=[low, high, low, high, None, 0])
    elif rise < 0.3:
        a = b = np.median(y)
    else:
        m, w = np.column_stack([1 - t, t]), np.ones(len(y))
        for _ in range(12):
            a, b = np.linalg.lstsq(m * w[:, None], y * w, rcond=None)[0]
            w = 1 / np.sqrt(np.maximum(0.25, np.abs(y - m @ (a, b))))
        if b < a:
            a = b = np.median(y)
    left = np.median(np.abs(y - (a + (b - a) * t))) if len(y) else None
    roof = [np.column_stack([f[:, 0], a + (b - a) * (f[:, 1] - low) / max(rise, 0.3), f[:, 2]]) for f in part['roof']]
    return part | dict(roof=roof, fit=[low, high, a, b, left, len(y)])


def height(part, x, z):
    best = -99
    for face in part['roof']:
        c = plane(face)
        if c is not None and Polygon(face[:, [0, 2]]).buffer(0.05).contains(Point(x, z)):
            best = max(best, c[0] * x + c[1] * z + c[2])
    return best


def walls(part, others):
    """One panel below each free roof edge. Party walls inside neighbouring parts are left out."""
    count = {}
    key = lambda p: (round(p[0], 1), round(p[2], 1))
    for face in part['roof']:
        for a, b in zip(face, np.roll(face, -1, 0)):
            count.setdefault(frozenset((key(a), key(b))), []).append((a, b))
    for pair in count.values():
        if len(pair) > 1:
            continue
        a, b = pair[0]
        length = np.hypot(b[0] - a[0], b[2] - a[2])
        if length < 0.06:
            continue
        nx, nz = (b[2] - a[2]) / length, (a[0] - b[0]) / length
        if part['shape'].buffer(0.02).contains(Point((a[0] + b[0]) / 2 + nx * 0.2, (a[2] + b[2]) / 2 + nz * 0.2)):
            nx, nz = -nx, -nz
        floor, hidden = 1e9, True
        for t in (0.04, 0.25, 0.5, 0.75, 0.96):
            p = a + (b - a) * t
            x, z = p[0] + nx * 0.25, p[2] + nz * 0.25
            cover = max((height(o, x, z) for o in others if o['shape'].contains(Point(x, z))), default=-99)
            floor = min(floor, cover)
            hidden &= cover >= p[1] - 0.12
        if hidden:
            continue
        # Order the ends so that a viewer outside sees a on the left.
        if nx * (a[2] - b[2]) + nz * (b[0] - a[0]) < 0:
            a, b = b, a
        base = min(max(floor - 0.4, part['base'] - 3), min(a[1], b[1]) - 0.05)
        yield [a[0], a[2], b[0], b[2], base, a[1], b[1]]


def bake():
    everything, report = {}, []
    for name, where, ids, points in SITES:
        found = [b for b in tile(where) if b['id'][-8:] in ids or any(
            p['shape'].contains(Point(q)) for p in b['parts'] for q in points)]
        parts = [fit(p) for b in found for p in b['parts'] if p['id'] not in DROP]
        dropped = [p for b in found for p in b['parts'] if p['id'] in DROP]
        x0, z0, x1, z1 = Polygon(np.concatenate(
            [np.array(p['shape'].convex_hull.exterior.coords) for p in parts + dropped])).convex_hull.bounds
        ox, oz = round((x0 + x1) / 2, 1), round((z0 + z1) / 2, 1)
        cm = lambda values, origin: [round((v - origin[i % len(origin)]) * 100) for i, v in enumerate(values)]
        rows = []
        for p in parts:
            others = [o for o in parts if o is not p]
            faces = [f for f in p['roof'] if plane(f) is not None]
            row = dict(id=p['id'], roof=[cm(f.ravel(), (ox, 0, oz)) for f in faces],
                       walls=[cm(w, (ox, oz, ox, oz, 0, 0, 0)) for w in walls(p, others)])
            if len(faces) > 20:  # round towers have about fifty facets in LoD2
                centre, eaves = p['shape'].centroid, p['fit'][2]
                r = float(np.median([np.hypot(q[0] - centre.x, q[2] - centre.y) for f in faces for q in f if q[1] < eaves + 0.3]))
                row = dict(id=p['id'], round=cm((centre.x, centre.y, r, p['base'] - 3, eaves, p['fit'][3]), (ox, oz, 0, 0, 0, 0)))
            rows.append(row)
            low, high, a, b, left, n = p['fit']
            report.append(f"{name:16}{p['id']} {p['shape'].area:6.0f} m2  LoD2 {low:5.1f}-{high:5.1f}  DOM1 {a:5.1f}-{b:5.1f}"
                          + (f'  residual {left:.2f} m, n={n}' if left is not None else '  not fitted'))
        circles = []
        for b in found:
            shape = [p['shape'] for p in b['parts']]
            area = sum(s.area for s in shape)
            c = np.array([sum(s.centroid.x * s.area for s in shape), sum(s.centroid.y * s.area for s in shape)]) / area
            r = max(np.hypot(*(np.array(s.centroid.coords[0]) - c)) for s in shape) + 1.5
            near = [o for o in tile(where) if o not in found and o['parts']]
            clear = min((np.hypot(*(np.array(p['shape'].centroid.coords[0]) - c)) for o in near for p in o['parts']), default=99)
            spots = [(c, r)] if r < clear - 0.5 else [(np.array(s.centroid.coords[0]), 1.5) for s in shape] + [(c, 1.5)]
            circles += [[round(q[0], 1), round(q[1], 1), round(k, 1)] for q, k in spots]
        everything[name] = dict(x=ox, z=oz, base=round(min(p['base'] for p in parts), 2), circles=circles, parts=rows)
        if not found:
            raise SystemExit('No building found for ' + name)
    return everything, report


if __name__ == '__main__':
    shells, report = bake()
    text = '{\n' + ',\n'.join(f'"{k}": {json.dumps(v, separators=(",", ":"))}' for k, v in shells.items()) + '\n}\n'
    print('\n'.join(report))
    if '--check' in sys.argv:
        if json.loads(OUT.read_text()) != json.loads(text):
            raise SystemExit('shells.json is not up to date')
    else:
        OUT.write_text(text)
    print(len(text) // 1024, 'KiB')
