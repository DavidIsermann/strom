# /// script
# requires-python = ">=3.12"
# dependencies = ["osmium==4.4.0", "numpy==2.5.5", "scipy==1.18.1", "rasterio==1.5.2", "pyproj==3.8.0", "shapely==2.2.0", "pillow==13.0.0"]
# ///
"""Lamps, street furniture, fences, parked cars, signs and walks beside the Haxterberg loop.

Usage: uv run --python 3.12 tools/paderborn-course/life.py CACHE WORK [--check]
CACHE holds detmold.osm.pbf, lod2/, dgm/, dom/ and dop/ and is only read. The doors and steps
of the houses come from public/paderborn/stadt.bin, see tools/paderborn-city. WORK keeps the
footprints and the OSM extract between runs. Everything lands in src/paderborn/life/life.json.

Positions come from OpenStreetMap. Whatever would stand in the riding corridor moves outwards
at a right angle to the road, and is dropped if a house, a trunk or another object is in the way.
"""

import argparse
import json
import math
import pickle
import re
import time
from collections import Counter
from pathlib import Path

import numpy as np
import osmium as osm
import shapely as geo
from scipy.spatial import cKDTree

import front_gardens
from crossing import crossing
from life_walks import BENCHES, DOGS, OUTINGS, PARASOLS, STANDING
from riding_line import EDGE, RidingLine
from survey import ROOT, project
from survey_tiles import _footprints, local, names, photo, raster, utm

DEST = ROOT / "src/paderborn/life/life.json"
BOX = (8.64, 51.62, 8.83, 51.76)
KEYS = (
    "highway", "amenity", "barrier", "leisure", "information", "traffic_sign", "outdoor_seating",
    "natural", "parking:both", "parking:left", "parking:right",
)
# Half the width that finish banners, free camera and oncoming bikes need beside the riding line.
FREE = 3.1
# Neptune fountain, see src/paderborn/landmarks/markt.ts
FOUNTAIN = (235.95, 552.95)
REACH = {"furniture": 34, "lamp": 40, "barrier": 38, "car": 48, "sign": 24}
SHIFT = 3.2  # furthest move outwards in metres
CAR = (4.45, 1.8)


class Survey:
    """Height above ground and greenness from the 1 m survey and the aerial image."""

    def __init__(self, cache):
        self.files = {k: names(cache, k) for k in ("dom", "dgm", "dop")}
        self.tiles = {}

    def _tile(self, key):
        if key not in self.tiles:
            dom, dgm, dop = (self.files[k].get(key) for k in ("dom", "dgm", "dop"))
            height = raster(dom) - raster(dgm) if dom and dgm else None
            self.tiles[key] = height, raster(dgm) if dgm else None, photo(dop) if dop else None
        return self.tiles[key]

    def _read(self, points, layer, scale):
        e, n = utm(*np.asarray(points, float).T)
        out = np.full((len(e), 3) if layer == 2 else len(e), np.nan)
        for key in map(tuple, np.unique(np.column_stack((e, n)) // 1000, axis=0).astype(int).tolist()):
            data = self._tile(key)[layer]
            if data is None:
                continue
            at = (e // 1000 == key[0]) & (n // 1000 == key[1])
            col = ((e[at] - key[0] * 1000) * scale).astype(int).clip(0, 1000 * scale - 1)
            row = (((key[1] + 1) * 1000 - n[at]) * scale).astype(int).clip(0, 1000 * scale - 1)
            out[at] = data[row, col]
        return out

    def height(self, points):
        return self._read(points, 0, 1)

    def ground(self, points):
        return self._read(points, 1, 1)

    def photo(self, points):
        return np.nan_to_num(self._read(points, 2, 2))

    def green(self, points):
        r, g, b = self._read(points, 2, 2).T
        return 2 * g - r - b


def fetch(cache, work):
    """The tagged objects around the loop, and the LoD2 ground surfaces in local metres."""
    store = work / "life-osm.pickle"
    if not store.exists():
        reader = (
            osm.FileProcessor(cache / "detmold.osm.pbf", thread_pool=osm.io.ThreadPool(1))
            .with_locations("flex_mem")
            .with_filter(osm.filter.KeyFilter(*KEYS))
        )
        found = []
        for o in reader:
            if o.is_node():
                if BOX[0] < o.lon < BOX[2] and BOX[1] < o.lat < BOX[3]:
                    found.append((o.id, dict(o.tags), [project(o.lon, o.lat)], [o.id]))
            elif o.is_way():
                nodes = [n for n in o.nodes if n.location.valid()]
                if len(nodes) > 1 and any(BOX[0] < n.lon < BOX[2] and BOX[1] < n.lat < BOX[3] for n in nodes):
                    points = [project(n.lon, n.lat) for n in nodes]
                    found.append((o.id, dict(o.tags), points, [n.ref for n in nodes]))
        store.write_bytes(pickle.dumps(found))
    houses = work / "life-houses.pickle"
    if not houses.exists():
        line = geo.LineString(RidingLine().points[::20]).buffer(420)
        shapes = []
        for path in sorted((cache / "lod2").glob("LoD2_32_*_1_NW.gml")):
            e, n = map(int, path.stem.split("_")[2:4])
            corners = [local(e * 1000 + a, n * 1000 + b) for a in (0, 1000) for b in (0, 1000)]
            if line.intersects(geo.MultiPoint(corners).envelope):
                for shape in _footprints(path):
                    x, z = local(*np.array(shape.exterior.coords).T)
                    shapes.append(geo.to_wkb(geo.Polygon(np.column_stack((x, z)))))
                _footprints.cache_clear()
        houses.write_bytes(pickle.dumps(shapes))
    return pickle.loads(store.read_bytes()), geo.from_wkb(pickle.loads(houses.read_bytes()))


def trunks():
    """Stems and shrubs of src/paderborn/trees.json: x, z, radius to keep clear."""
    survey = json.loads((ROOT / "src/paderborn/trees.json").read_text())
    out = []
    for a, b, codes in survey["trees"]:
        for i in range(0, len(codes), 8):
            x, z, h = (int(codes[i + k : i + k + 2], 36) / 10 for k in (0, 2, 4))
            shrub = codes[i + 7] in "HS"
            out.append((a * survey["block"] + x, b * survey["block"] + z, 0.5 * h if shrub else 0.45))
    return np.array(out)


class Site:
    """Free ground beside the road, minus everything placed so far."""

    def __init__(self, line, houses, streets, ground):
        self.line = line
        self.track = geo.LinearRing(line.points)
        geo.prepare(self.track)
        near = self.track.buffer(80)
        geo.prepare(near)
        scene = json.loads((ROOT / "src/paderborn/buildings.json").read_text())["buildings"]
        drawn = [geo.Polygon(np.array(row[4:]).reshape(-1, 2) / 10).buffer(0) for row in scene]
        walls = [h.buffer(0) for h in [*houses, *drawn] if near.intersects(h)]
        stems = trunks()
        gap = line.tree.query(stems[:, :2])[0]
        stems = stems[gap < 80]
        self.walls = geo.STRtree(walls)
        self.doors, steps = front_gardens.drawn(ROOT / "public/paderborn/stadt.bin", ground)
        steps = steps[line.tree.query(steps[:, 0])[0] < 52]
        far = np.ones(steps.shape[:2], bool).ravel()
        far[self.walls.query(geo.points(steps.reshape(-1, 2)), "dwithin", 0.06)[0]] = False
        steps = steps[far.reshape(-1, 3).any(axis=1)]
        steps = geo.buffer(geo.convex_hull(geo.multipoints(steps)), 0.02, quad_segs=1)
        # The junctions and bridges of src/paderborn/crossings. An island there is free ground.
        self.crossing = crossing()
        taken = [part for k in ("road", "track", "mast", "rail") for part in geo.get_parts(self.crossing[k])]
        self.walls = geo.STRtree([*walls, *steps, *taken])
        near = self.doors[line.tree.query(self.doors[:, :2])[0] < 52]
        # Nobody parks or puts a bin in front of a door.
        self.doorways = geo.STRtree([box(d[:2] + 0.75 * d[2:], d[2:], 1.5, 1.2) for d in near])
        self.stems = geo.STRtree(geo.buffer(geo.points(stems[:, :2]), stems[:, 2]))
        self.roads = [
            (geo.LineString(np.array(row[1:]).reshape(-1, 2) / 10), row[0] / 2) for row in streets
        ]
        self.surfaces = geo.STRtree([r.buffer(half) for r, half in self.roads])
        self.placed = []
        self.tree = geo.STRtree([])
        self.fresh = []

    def reserve(self, shape):
        """The tree takes new shapes in batches, building it is what costs time."""
        self.placed.append(shape)
        self.fresh.append(shape)
        if len(self.fresh) > 40:
            self.tree, self.fresh = geo.STRtree(self.placed), []

    def blocked(self, shape, wall=0.2, thing=0.15, stem=0.1):
        def close(tree, gap):
            return len(tree.query(shape, "dwithin", gap)) > 0

        return (
            close(self.walls, wall)
            or close(self.stems, stem)
            or close(self.tree, thing)
            or bool(self.fresh and geo.dwithin(self.fresh, shape, thing).any())
        )

    def doorway(self, shape):
        return len(self.doorways.query(shape, "intersects")) > 0

    def gap(self, shape):
        return self.track.distance(shape)

    def on_street(self, point, margin=0.2):
        return len(self.surfaces.query(geo.Point(point), "dwithin", margin)) > 0


def box(at, d, length, width):
    """Oriented rectangle, `length` along the direction."""
    d = np.asarray(d) * length / 2
    s = np.array([-d[1], d[0]]) / length * width
    return geo.Polygon([at + d + s, at + d - s, at - d - s, at - d + s])


def yaw(d):
    """Rotation about Y that turns local -Z into this direction, like the people."""
    return round(math.degrees(math.atan2(-d[0], -d[1])))


def compass(text):
    try:
        a = math.radians(float(text))
    except (TypeError, ValueError):
        return None
    return np.array([math.sin(a), -math.cos(a)])


class Builder:
    def __init__(self, line, site, survey, objects):
        self.line, self.site, self.survey = line, site, survey
        self.nodes = [(t, np.array(p[0])) for _, t, p, r in objects if len(r) == 1]
        self.ways = [(i, t, np.array(p), r) for i, t, p, r in objects if len(r) > 1]
        self.ways = [w for w in self.ways if line.tree.query(w[2])[0].min() < 400]
        self.moves = []
        self.tried = set()
        self.dropped = {}

    def pavement(self, s, side):
        """Where the carriageway and its kerb end."""
        kind, left, right, walks = self.line.lane(s)
        if kind == "square":
            return 0
        edge = left if side < 0 else right
        return edge + (0.42 if walks and (side > 0 or walks == 2) else 0.15)

    def settle(self, what, p, depth, shape, **gaps):
        """Move a measured place outwards until its shape is clear of road and houses."""
        s, right, gap = self.line.project(p)
        side = 1 if right >= 0 else -1
        if self.line.bridge(s, 2):
            return self.drop(what)
        need = max(FREE, self.pavement(s, side)) + depth
        _, d = self.line.at(s)
        out = np.array([-d[1], d[0]]) * side
        start = max(0.0, need - gap)
        for extra in np.arange(start, SHIFT + 0.01, 0.2):
            q = p + out * extra
            if self.site.gap(shape(q)) < FREE - 0.02 or self.site.blocked(shape(q), **gaps) or self.site.doorway(shape(q)):
                continue
            self.moves.append(extra)
            return q
        return self.drop(what)

    def level_with(self, p, road, step=1.2):
        """Not down in a cutting or up on a bank."""
        a, b = self.survey.ground(np.array([p, road]))
        return abs(a - b) < step

    def drop(self, what):
        self.dropped[what] = self.dropped.get(what, 0) + 1

    def facing(self, p):
        s, right, _ = self.line.project(p)
        d = self.line.at(s)[1]
        return np.array([-d[1], d[0]]) * (-1 if right >= 0 else 1)

    # -- lamps ------------------------------------------------------------------

    def style(self, s):
        kind = self.line.lane(s)[0]
        return 0 if kind == "square" else 2 if kind in ("park", "trail", "lane") else 1

    def lamps(self, lit):
        found, estimated = [], 0
        disc = lambda q: geo.Point(q).buffer(0.2)
        for t, p in self.nodes:
            if t.get("highway") != "street_lamp" or t.get("support") == "wall_mounted":
                continue
            s, right, gap = self.line.project(p)
            if gap > REACH["lamp"]:
                continue
            q = self.settle("lamp", p, 0.2, disc)
            if q is not None:
                found.append((q, s, right, self.style(s)))
                self.site.reserve(disc(q))
        # A lit way without mapped lamps gets one row at the usual distance.
        for a, b in lit:
            style = self.style((a + b) / 2)
            pitch = (26, 38, 32)[style]
            n = max(1, round((b - a) / pitch))
            for i in range(n):
                s = a + (b - a) * (i + 0.5) / n
                q0 = self.line.at(s)[0]
                if any(np.hypot(*(q0 - f[0])) < 0.86 * pitch and abs(f[2]) < 16 for f in found):
                    continue
                for side in (-1, 1) if style != 0 or i % 2 else (1, -1):
                    before = dict(self.dropped)
                    q = self.settle("lamp", self.line.place(s, side * 3.3), 0.2, disc)
                    self.dropped = before
                    if q is not None and not self.site.on_street(q) and self.level_with(q, q0):
                        found.append((q, s, side * 3.3, style))
                        self.site.reserve(disc(q))
                        estimated += 1
                        break
        rows = [[*tenths(q), style, yaw(self.facing(q))] for q, _, _, style in found]
        print(len(rows), "lamps,", estimated, "of them spaced along ways tagged lit=yes")
        return rows

    # -- furniture ----------------------------------------------------------------

    def furniture(self, order):
        out = {k: [] for k in order}
        size = {"bench": (0.75, 1.9), "bin": (0.5, 0.5), "bollard": (0.25, 0.25), "board": (0.3, 1.3),
                "picnic": (1.7, 1.9), "post": (0.5, 0.6)}
        kinds = []
        for t, p in self.nodes:
            a, b, info = t.get("amenity"), t.get("barrier"), t.get("information")
            kind = (
                "stop" if t.get("highway") == "bus_stop"
                else {"bench": "bench", "waste_basket": "bin", "bicycle_parking": "stands", "post_box": "post"}.get(a)
                or ("bollard" if b == "bollard" else "gate" if b == "lift_gate" else None)
                or ("board" if info in ("board", "map") else None)
                or ("picnic" if t.get("leisure") == "picnic_table" else None)
            )
            if kind:
                kinds.append((kind, t, p))
        for _, t, p, _ in self.ways:
            if t.get("amenity") in ("bench", "bicycle_parking"):
                kinds.append(({"bench": "bench"}.get(t["amenity"], "stands"), t, p.mean(axis=0)))
        for kind, t, p in sorted((k for k in kinds if k[0] in order), key=lambda k: order.index(k[0])):
            s, right, gap = self.line.project(p)
            if gap > REACH["furniture"] or (kind == "bollard" and gap < 1.6):
                continue
            face = compass(t.get("direction")) if kind == "bench" else None
            face = self.facing(p) if face is None else face
            extra = []
            if kind == "stop":
                shelter = t.get("shelter") == "yes"
                q = self.stop(p, shelter)
                if q is None:
                    continue
                q, face = q
                extra = [int(shelter), t.get("name", "")]
            elif kind == "stands":
                # Hoops 0.9 m apart, one for two bikes.
                n = min(10, max(2, round(int(re.match(r"\d*", t.get("capacity", "")).group() or 6) / 2)))
                along = np.array([-face[1], face[0]])
                shape = lambda q, n=n: box(q, along, 0.9 * n + 0.5, 1.9)
                q = None
                while q is None and n >= 2:
                    before = dict(self.dropped)
                    q = self.settle(kind, p, 0.95, lambda q, n=n: box(q, along, 0.9 * n + 0.5, 1.9))
                    if q is None and n > 2:
                        self.dropped = before
                        n -= 1
                    elif q is None:
                        break
                if q is None:
                    continue
                self.site.reserve(shape(q, n))
                extra = [n]
            elif kind == "gate":
                if gap < 6:
                    continue  # Across the loop itself. The app keeps it open.
                road = self.nearest_road(p)
                q, face = p, road
                extra = [30]
                self.site.reserve(box(p, np.array([-road[1], road[0]]), 3.4, 0.3))
            else:
                depth, width = size[kind]
                along = np.array([-face[1], face[0]])
                shape = lambda q: box(q, along, width, depth)
                q = self.settle(kind, p, depth / 2, shape)
                if q is None:
                    continue
                self.site.reserve(shape(q))
                if kind == "bench":
                    extra = [int(t.get("backrest") != "no"), {"metal": 1, "concrete": 2}.get(t.get("material"), 0)]
                if kind == "board":
                    extra = [int(t.get("information") == "map")]
            out[kind].append([*tenths(q), yaw(face), *extra])
        print({k: len(v) for k, v in out.items()})
        return out

    def nearest_road(self, p):
        best = (9e9, np.array([1.0, 0.0]))
        q = geo.Point(p)
        for _, t, points, _ in self.ways:
            if t.get("highway") in ROADS and np.abs(points - p).max(axis=1).min() < 200:
                line = geo.LineString(points)
                gap = line.distance(q)
                if gap < best[0]:
                    at = line.project(q)
                    d = np.subtract(
                        line.interpolate(at + 1).coords[0], line.interpolate(max(0, at - 1)).coords[0]
                    )
                    best = (gap, d / np.hypot(*d))
        return best[1]

    def stop(self, p, shelter):
        """Shelters stand back from the kerb and open towards their own road."""
        road = self.nearest_road(p)
        side = np.array([-road[1], road[0]])
        s, right, gap = self.line.project(p)
        if gap < 7:
            side = self.facing(p)
        else:
            near = min((geo.LineString(w).distance(geo.Point(p + side * k)), k)
                       for _, t, w, _ in self.ways if t.get("highway") in ROADS and np.abs(w - p).min() < 60
                       for k in (-2, 2))
            side = side * np.sign(near[1])
        along = np.array([-side[1], side[0]])
        depth, width = (1.6, 4.2) if shelter else (0.5, 0.9)
        shape = lambda q: box(q, along, width, depth)
        q = self.settle("stop", p, depth / 2 + 0.05, shape)
        if q is None and shelter:
            for k in (-4, 4, -8, 8):
                q = self.settle("stop", p + along * k, depth / 2 + 0.05, shape)
                if q is not None:
                    break
        if q is None:
            return None
        self.site.reserve(shape(q))
        return q, side

    # -- crossings ------------------------------------------------------------------

    def crossings(self):
        """Zebra stripes and signal posts. Only on surfaces that the scene draws."""
        zebra, signals = [], []
        ways = {}
        for _, t, points, refs in self.ways:
            if t.get("highway") in ROADS:
                for k, ref in enumerate(refs):
                    ways.setdefault(ref, []).append((t, points, k))
        for t, p in self.nodes:
            lights = t.get("crossing") == "traffic_signals"
            stripes = "zebra" in (t.get("crossing", ""), t.get("crossing:markings", ""))
            if t.get("highway") != "crossing" or not (lights or stripes):
                continue
            s, right, gap = self.line.project(p)
            if gap > 26 or self.line.bridge(s, 2):
                continue
            if gap < 1.5:
                q, d = self.line.at(s)
                _, left, to, _ = self.line.lane(s)
                span = (-left + 0.1, to - 0.1)
            else:
                hit = min(((r.distance(geo.Point(p)), i) for i, (r, _) in enumerate(self.site.roads)), default=(9, 0))
                if hit[0] > 1.6:
                    continue
                r, half = self.site.roads[hit[1]]
                at = r.project(geo.Point(p))
                q = np.array(r.interpolate(at).coords[0])
                d = np.subtract(r.interpolate(min(r.length, at + 1)).coords[0], r.interpolate(max(0, at - 1)).coords[0])
                d = d / np.hypot(*d)
                span = (-half, half)
                if self.site.gap(geo.Point(q)) < 6:
                    continue
            side = np.array([-d[1], d[0]])
            on = int(gap < 1.5)
            road = self.site.crossing["road"]
            if road.contains(geo.Point(q)):
                # Its markings are traced from the aerial image. The posts go to the kerbs.
                across = geo.LineString([q - side * 16, q + side * 16]).intersection(road)
                part = min(geo.get_parts(across), key=lambda g: g.distance(geo.Point(q)))
                span = sorted(float((np.array(c) - q) @ side) for c in part.coords)
            else:
                zebra.append([*tenths(q), yaw(d), round(span[0] * 10), round(span[1] * 10), int(stripes), on])
            if not lights:
                continue
            for k, edge in ((-1, span[0]), (1, span[1])):
                mast = q + side * (edge + k * 0.6) - d * k * 2.1
                disc = lambda v: geo.Point(v).buffer(0.25)
                mast = self.settle("signal", mast, 0.25, disc)
                if mast is None or any(np.hypot(mast[0] - m[0] / 10, mast[1] - m[1] / 10) < 3 for m in signals):
                    continue
                self.site.reserve(disc(mast))
                # The lights look at the traffic that comes from behind the post.
                signals.append([*tenths(mast), yaw(-d * (1 if k > 0 else -1))])
        print(len(zebra), "crossings,", len(signals), "signal posts")
        return zebra, signals

    # -- front gardens -----------------------------------------------------------------

    def hedges(self):
        """Measured hedges, open in front of every door and clear of trunks and furniture."""
        out, length = [], 0
        stations = [s for s in np.arange(0, self.line.length, 3) if self.line.lane(s)[0] == "street"]
        half = 0.35
        # The drawn pavement is wider than some real ones, so a hedge may move behind its edge.
        rim = EDGE + 0.05 + half
        room = self.site.track.buffer(rim - 0.25)  # A chord cuts the inside of a bend.
        doors = self.site.doors
        paths = geo.STRtree([box(d[:2] + 6 * d[2:], d[2:], 12, 1.5) for d in doors])
        fences = geo.STRtree([g for g in self.site.placed if g.length > 2.4 and g.area / g.length < 0.09])
        for line, height in front_gardens.hedges(self, stations):
            # On the squares these lines are planters and café chairs, not hedges.
            if any(self.line.lane(self.line.project(p)[0])[0] == "square" for p in line.coords):
                continue
            points = []
            for p in geo.segmentize(line, 2).coords:
                s, right, gap = self.line.project(p)
                near = rim - 1.7 < gap < rim
                points.append(self.line.place(s, math.copysign(rim, right)) if near else p)
            line = geo.LineString(points).simplify(0.12)
            holes = [paths.geometries[i] for i in paths.query(line, "intersects")]
            # Shrubs of the vegetation may grow into a hedge, trunks may not.
            holes += [
                self.site.stems.geometries[i].buffer(half)
                for i in self.site.stems.query(line, "dwithin", half)
                if self.site.stems.geometries[i].area < 0.7
            ]
            # A mapped wall or fence wins over the greenery measured along it.
            holes += [fences.geometries[i].buffer(1.3, cap_style="flat") for i in fences.query(line, "dwithin", 1.3)]
            holes += [g.buffer(half + 0.1) for g in self.site.placed if g.distance(line) < half + 0.1]
            holes += [self.site.walls.geometries[i].buffer(half) for i in self.site.walls.query(line, "dwithin", half)]
            for part in geo.get_parts(line.difference(geo.unary_union([room, *holes]))):
                if part.geom_type == "LineString" and part.length > 1.5:
                    out.append([round(10 * min(2.1, height)), *[v for p in part.coords for v in tenths(p)]])
                    self.site.reserve(part.buffer(half))
                    length += part.length
        print(len(out), "hedges,", round(length), "m")
        return out

    def forecourts(self):
        stations = [s for s in range(int(self.line.length)) if self.line.lane(s)[0] == "street" and not self.line.bridge(s, 3)]
        rows = front_gardens.forecourts(self, self.site.doors, stations)
        print(len(rows), "forecourts,", sum(sum(r[2::4]) for r in rows), "m")
        return rows

    # -- walls and fences ---------------------------------------------------------------

    def barriers(self):
        """Lines clipped to the free ground. Wall heights from the surface model."""
        out = []
        kinds = {"fence": 0, "wall": 1, "retaining_wall": 2, "guard_rail": 3}
        room = self.site.track.buffer(REACH["barrier"]).difference(self.site.track.buffer(FREE + 0.1))
        roads = geo.unary_union([r.buffer(half + 0.2) for r, half in self.site.roads if self.site.gap(r) < 60])
        length = 0
        for _, t, points, _ in self.ways:
            kind = kinds.get(t.get("barrier"))
            if kind is None or "building" in t or t.get("location") == "underground":
                continue
            # Noise barriers on a bridge belong to its deck, see src/paderborn/places.ts
            if t.get("layer", "0") not in ("0", "") or t.get("bridge"):
                continue
            line = geo.LineString(points)
            if self.site.gap(line) > REACH["barrier"]:
                continue
            line = line.simplify(0.2).intersection(room).difference(roads)
            line = line.difference(self.site.crossing["rail"].buffer(1.5))  # The same railing, drawn there
            near = [self.site.walls.geometries[i] for i in self.site.walls.query(line)]
            line = line.difference(geo.unary_union(near).buffer(0.25)) if near else line
            for part in geo.get_parts(line):
                if part.geom_type != "LineString" or part.length < 1.2:
                    continue
                # A trunk or a bench in the line opens a gap.
                hit = [self.site.stems.geometries[i] for i in self.site.stems.query(part, "dwithin", 0.1)]
                hit += [g for g in self.site.placed if g.distance(part) < 0.15]
                for piece in geo.get_parts(part.difference(geo.unary_union(hit).buffer(0.2)) if hit else part):
                    if piece.geom_type != "LineString" or piece.length < 1.2:
                        continue
                    height = self.height(kind, piece, t)
                    material = {"wood": 1, "metal": 2, "stone": 3, "brick": 4}.get(t.get("material"), 0)
                    out.append([kind, material, height, *[v for p in piece.coords for v in tenths(p)]])
                    self.site.reserve(piece.buffer(0.08))
                    length += piece.length
        print(len(out), "walls and fences,", round(length), "m")
        return out

    def height(self, kind, line, tags):
        """Decimetres above the ground."""
        given = re.match(r"[\d.]+", tags.get("height", ""))
        if given:
            return round(min(4, float(given.group())) * 10)
        if kind in (0, 3):
            return (12, 0, 0, 8)[kind]
        at = np.array([line.interpolate(d).coords[0] for d in np.arange(0.5, line.length, 1)] or [line.coords[0]])
        if kind == 1:
            # The 1 m raster rarely meets the crown of a thin wall. Take the upper third.
            tops = self.survey.height(np.vstack([at + [dx, dz] for dx in (-0.5, 0, 0.5) for dz in (-0.5, 0, 0.5)]))
            tops = tops[(tops > 0.4) & (tops < 3.4)]
            return round(10 * float(np.quantile(tops, 0.67))) if len(tops) > 8 else 14
        ends = np.array(line.coords)
        d = ends[-1] - ends[0]
        side = np.array([-d[1], d[0]]) / (np.hypot(*d) or 1) * 1.6
        step = np.abs(self.survey.ground(at + side) - self.survey.ground(at - side))
        step = float(np.nanmedian(step)) if np.isfinite(step).any() else 0.6
        return round(10 * min(2.6, max(0.4, step)))

    # -- parked cars ------------------------------------------------------------------------

    def seen(self, at, d, size=CAR):
        """Share of each car's outline that stood 0.6 to 2.3 m above the ground during the flight."""
        u = np.linspace(-size[0] / 2 + 0.3, size[0] / 2 - 0.3, 8)
        v = np.linspace(-size[1] / 2 + 0.25, size[1] / 2 - 0.25, 4)
        a, b = (g.reshape(1, -1, 1) for g in np.meshgrid(u, v))
        side = np.column_stack((-d[:, 1], d[:, 0]))
        points = at[:, None] + a * d[:, None] + b * side[:, None]
        n = len(at)
        h = self.survey.height(points.reshape(-1, 2)).reshape(n, -1)
        green = self.survey.green(points.reshape(-1, 2)).reshape(n, -1)
        return ((h > 0.6) & (h < 2.3)).mean(axis=1), green.mean(axis=1)

    def row(self, spots, share, out, tag):
        """Greedy choice along one row of possible places, best evidence first."""
        if not spots:
            return
        at, d = (np.array(v, float) for v in zip(*spots))
        gap = self.line.tree.query(at)[0]
        # Beyond the kerb of the loop a car stays where it was seen, so test all places at once.
        far = gap >= 9
        shapes = geo.polygons(
            at[:, None] + np.stack([
                d * a * (CAR[0] / 2 + 0.275) + np.column_stack((-d[:, 1], d[:, 0])) * b * (CAR[1] / 2 + 0.06)
                for a, b in ((1, 1), (1, -1), (-1, -1), (-1, 1))
            ], axis=1)
        )
        bad = gap > REACH["car"]
        bad[self.site.walls.query(shapes, "dwithin", 0.35)[0]] |= True
        bad[self.site.stems.query(shapes, "dwithin", 0.05)[0]] |= True
        if tag != "street":
            bad[self.site.surfaces.query(geo.points(at), "dwithin", 0.7)[0]] |= True
        keep = ~(bad & far)
        at, d = at[keep], d[keep]
        if not len(at):
            return
        seen, green = self.seen(at, d)
        open_ = (seen >= share) & (green < 26)
        for i in np.argsort(-seen, kind="stable"):
            if open_[i] and self.car(at[i], d[i], out, tag):
                # No second car can stand with its middle inside this one.
                open_ &= np.linalg.norm(at - at[i], axis=1) > 1.8

    def car(self, at, d, out, tag):
        if tag != "bay" and self.junctions.query(at)[0] < 7.5:
            return False
        s, right, gap = self.line.project(at)
        if gap > REACH["car"] or self.line.bridge(s, 6):
            return False
        q, half = at, CAR[1] / 2 + 0.06
        if gap < 9:
            # Next to the loop a car keeps its station and lines up with the kerb.
            along = self.line.at(s)[1]
            place = round(4 * s), right > 0, abs(along @ d) > 0.8, round(5 * max(gap, FREE + 0.9))
            if place in self.tried:
                return False
            self.tried.add(place)
            if abs(along @ d) > 0.8:
                d = along * np.sign(along @ d)
            else:
                half = CAR[0] / 2 + 0.275
            # Bends need a little more than the straight.
            for more in (0.02, 0.12, 0.3):
                q = self.line.place(s, math.copysign(max(gap, FREE + half + more), right))
                shape = box(q, d, CAR[0] + 0.55, CAR[1] + 0.12)
                if self.site.gap(shape) >= FREE - 0.02:
                    break
        shape = box(q, d, CAR[0] + 0.55, CAR[1] + 0.12)
        if np.hypot(*(q - at)) > 2.8 or self.site.gap(shape) < FREE - 0.02:
            return False
        if self.site.blocked(shape, wall=0.35, thing=0.1, stem=0.05) or self.site.doorway(shape):
            return False
        if tag != "street" and self.site.on_street(q, 0.7):
            return False
        self.site.reserve(shape)
        out.append((q, d, tag))
        return True

    def cars(self, itinerary):
        out = []
        # Nobody parks in the mouth of a junction.
        arms, where = Counter(), {}
        for _, t, points, refs in self.ways:
            if t.get("highway") in ROADS and t["highway"] not in ("service", "pedestrian"):
                for k, ref in enumerate(refs):
                    arms[ref] += 1 if k in (0, len(refs) - 1) else 2
                    where[ref] = points[k]
        self.junctions = cKDTree([where[ref] for ref, n in arms.items() if n > 2])
        # Mapped bays and small car parks: rows along the longer side.
        for _, t, points, refs in self.ways:
            if t.get("amenity") != "parking" or refs[0] != refs[-1] or t.get("parking") not in ("surface", "street_side", "lane"):
                continue
            shape = geo.Polygon(points).buffer(0)
            if shape.is_empty or self.site.gap(shape) > REACH["car"]:
                continue
            frame = np.array(shape.minimum_rotated_rectangle.exterior.coords)
            a, b = frame[1] - frame[0], frame[2] - frame[1]
            if np.hypot(*a) < np.hypot(*b):
                a, b = b, a
            long, wide = np.hypot(*a), np.hypot(*b)
            a, b = a / long, b / wide
            mid = np.array(shape.minimum_rotated_rectangle.centroid.coords[0])
            spots = []
            across = wide >= 4.2
            for v in np.arange(-wide / 2 + (2.4 if across else 1), wide / 2 - (2 if across else 0.6), 0.6) if wide > 2.4 else [0]:
                for u in np.arange(-long / 2 + (1.1 if across else 2.3), long / 2 - 0.9, 0.5):
                    at = mid + a * u + b * v
                    if shape.contains(geo.Point(at)):
                        spots.append((at, b if across else a))
                        if across and wide < 9:
                            spots.append((at, a))
            self.row(spots, 0.6, out, "bay")
        # Kerbs of the loop and of the side streets where OSM allows parking or the survey saw cars.
        for wid, t, points, refs in self.ways:
            if t.get("highway") not in ("residential", "living_street", "unclassified", "service", "tertiary"):
                continue
            line = geo.LineString(points)
            if self.site.gap(line) > REACH["car"] or t.get("tunnel") or t.get("bridge"):
                continue
            both = t.get("parking:both")
            tags = {side: t.get("parking:" + name, both) for side, name in ((-1, "left"), (1, "right"))}
            for side in (-1, 1):
                if tags[side] in ("no", "separate"):
                    continue
                tagged = tags[side] in ("lane", "street_side", "yes", "half_on_kerb", "on_kerb")
                if not tagged and t["highway"] in ("service", "tertiary"):
                    continue
                spots = []
                for u in np.arange(6, line.length - 6, 0.75):
                    c = np.array(line.interpolate(u).coords[0])
                    d = np.subtract(line.interpolate(u + 1).coords[0], line.interpolate(u - 1).coords[0])
                    d = d / np.hypot(*d)
                    for v in (2.0, 2.5, 3.0, 3.5, 4.0):
                        spots.append((c + side * v * np.array([-d[1], d[0]]), d * side))
                self.row(spots, 0.5 if tagged else 0.62, out, "kerb" if wid in itinerary else "street")
        keep = [(q, d, tag) for q, d, tag in out]
        print(len(keep), "parked cars", {k: sum(t == k for *_, t in keep) for k in ("bay", "kerb", "street")})
        return [[*tenths(q), yaw(d)] for q, d, _ in keep]

    # -- cafés, signs ------------------------------------------------------------------------

    def terraces(self):
        """Tables in front of the houses whose café or restaurant has outdoor seating."""
        out, guests = [], []
        for t, p in self.nodes:
            if t.get("outdoor_seating", "no") == "no" or t.get("amenity") not in ("cafe", "restaurant", "fast_food", "bar", "pub"):
                continue
            s, right, gap = self.line.project(p)
            if gap > 30 or self.line.lane(s)[0] == "lane" or t.get("opening_hours") == "off":
                continue
            to = self.facing(p)
            along = np.array([-to[1], to[0]])
            tables = []
            for v in np.arange(0, 9, 0.4):
                for u in (0, 2.4, -2.4, 4.8, -4.8):
                    q = p + to * v + along * u
                    shape = box(q, along, 2.2, 1.2)
                    if len(tables) == 4 or self.site.gap(shape) < FREE + 0.15:
                        continue
                    if self.site.blocked(shape, wall=0.45, thing=0.5, stem=0.4):
                        continue
                    self.site.reserve(shape)
                    tables.append(q)
            parasol = PARASOLS.get(t.get("name"), int(t.get("weather_protection") == "parasol"))
            print("terrace", round(s), t.get("name"), len(tables))
            out += [[*tenths(q), yaw(along), parasol] for q in tables]
            # Two guests at one table per corner, chairs as in src/paderborn/life/street.ts
            if tables and all(np.hypot(*(tables[0] - np.array(g[2:4]) / 100)) > 30 for g in guests):
                for side in (-1, 1):
                    at = tables[0] + along * side * 0.7
                    guests.append(["b", 3000 + len(guests), *[round(100 * v) for v in at], yaw(-along * side)])
        return out, guests

    def signs(self):
        """Town signs and the cycle signposts whose wording is recorded in OSM."""
        towns, posts = [], []
        for t, p in self.nodes:
            s, right, gap = self.line.project(p)
            town = t.get("traffic_sign") == "city_limit" and t.get("name")
            arms = {k[10:]: v for k, v in t.items() if k.startswith("direction_") and k[10:] in WINDS}
            if gap > REACH["sign"] or not (town or (t.get("information") == "guidepost" and (arms or "ref" in t))):
                continue
            width = 1.1 if town else 0.3
            d = self.line.at(s)[1]
            shape = lambda q: box(q, np.array([-d[1], d[0]]), width, 0.3)
            q = self.settle("sign", p, width / 2 + 0.05, shape)
            if q is None:
                continue
            self.site.reserve(shape(q))
            if town:
                road = self.nearest_road(p)
                side = np.array([-road[1], road[0]])
                # Signs stand on the right of the traffic that enters the place.
                line = min(
                    (geo.LineString(w) for _, h, w, _ in self.ways if h.get("highway") in ROADS and np.abs(w - p).min() < 80),
                    key=lambda w: w.distance(geo.Point(p)),
                )
                near = np.array(line.interpolate(line.project(geo.Point(p))).coords[0])
                enter = road if (p - near) @ side >= 0 else -road
                towns.append([*tenths(q), yaw(-enter), t["name"]])
            elif arms:
                texts = [[WINDS[k], [x.strip() for x in v.split(";") if x.strip()][:3]] for k, v in sorted(arms.items())]
                posts.append([*tenths(q), texts])
            else:
                posts.append([*tenths(q), []])
        print(len(towns), "town signs,", len(posts), "signposts,", sum(bool(p[2]) for p in posts), "with recorded wording")
        return towns, posts

    # -- people ---------------------------------------------------------------------------------

    def walks(self, benches):
        """Paths that stay clear of road, houses, trunks and everything placed above."""
        dogs = []
        out = []
        water = [geo.Polygon(p).buffer(0) for _, t, p, r in self.ways if t.get("natural") == "water" and r[0] == r[-1] and len(p) > 3]
        water = geo.STRtree(water or [geo.Point(1e7, 0)])
        river = self.site.crossing["water"]

        def clear(shape, thing=0.45):
            return (
                self.site.gap(shape) >= FREE + 0.12
                and not self.site.blocked(shape, wall=0.5, thing=thing, stem=0.35)
                and not len(water.query(shape, "dwithin", 0.6))
                and (river.distance(shape) > 0.3 or dry(shape))
            )

        def dry(shape):
            """The sheet of the Alme runs on below its banks."""
            at = geo.get_coordinates(geo.segmentize(shape, 2))
            return all(self.level_with(p, self.line.at(self.line.project(p)[0])[0], 0.7) for p in at)

        for group, (action, a, b, right, size) in enumerate(OUTINGS):
            choice = None
            # Where one side is taken over the whole stretch, the walk uses the other one.
            for sign, cut, shift in ((sign, *k) for sign in (1, -1) for k in ((1, 0), (0.8, 0), (0.8, 8), (0.8, -8), (0.62, 0), (0.62, 14), (0.62, -14), (0.45, 0), (0.45, 20), (0.45, -20))):
                mid, half = (a + b) / 2 + shift, (b - a) / 2 * cut
                n = max(2, round(abs(2 * half) / 2.5))
                for move in (0, 0.3, -0.3, 0.6, -0.6, 1, -1, 1.5, 2.2, 3, 4, 5.5):
                    r = sign * (right + math.copysign(1, right) * move)
                    if abs(r) < FREE + 0.12:
                        continue
                    lanes = [r + math.copysign(0.95, r) * k for k in range(size)]
                    lines = [
                        [self.line.place(mid - half + 2 * half * i / n, lane) for i in range(n + 1)] for lane in lanes
                    ]
                    if not any(self.line.bridge(s, 1) for s in (a, b)) and all(clear(geo.LineString(l)) for l in lines):
                        choice = lines
                        break
                if choice:
                    break
            if not choice:
                print("  no room for", action, a, b, right)
                continue
            for line in choice:
                out.append([action[0], group, *[round(100 * v) for p in line for v in p]])
                self.site.reserve(geo.LineString(line).buffer(0.3))
        for group, (s, right, count, look) in enumerate(STANDING, 1000):
            for move in (0, 0.5, -0.5, 1, 1.6, 2.4, -1.2, 3.4):
                r = right + math.copysign(1, right) * move
                centre = self.line.place(s, r)
                spots = [centre + 0.62 * np.array([math.cos(i * 2 * math.pi / count + 0.4), math.sin(i * 2 * math.pi / count + 0.4)]) * (count > 1) for i in range(count)]
                if all(clear(geo.Point(p).buffer(0.28), 0.2) for p in spots):
                    break
            else:
                print("  no room to stand", s, right)
                continue
            for p in spots:
                face = centre - p if count > 1 else self.facing(p) if look == "road" else -self.facing(p)
                out.append(["s", group, *[round(100 * v) for v in p], yaw(face)])
                self.site.reserve(geo.Point(p).buffer(0.3))
        # A dog with its owner and somebody they met, see src/rheinpark/hound.ts
        for s, right in DOGS:
            for move in np.arange(0, 6, 0.4):
                p = self.line.place(s, right + math.copysign(move, right))
                along = self.line.at(s)[1]
                spot = box(p - along * 0.95, along, 3.5, 2.2)
                if clear(spot, 0.2):
                    dogs.append([*tenths(p), yaw(along)])
                    self.site.reserve(spot)
                    break
            else:
                print("  no room for the dog", s, right)
        # Somebody on a few of the measured benches.
        rows = [(self.line.project((x / 10, z / 10))[0], x, z, h, back) for x, z, h, back, _ in benches]
        for group, (s, count) in enumerate(BENCHES, 2000):
            at, x, z, h, _ = min(rows, key=lambda r: abs(r[0] - s))
            if abs(at - s) > 30:
                print("  no bench near", s)
                continue
            c, k = math.cos(math.radians(h)), math.sin(math.radians(h))
            for u in ((-0.45, 0.42) if count > 1 else (0.2,)):
                out.append(["b", group, x * 10 + round(100 * u * c), z * 10 - round(100 * u * k), h])
        print(len(out), "people", {k: sum(r[0] == k for r in out) for k in "wrsb"})
        return out, dogs


ROADS = ("primary", "secondary", "tertiary", "unclassified", "residential", "living_street", "service", "pedestrian")
WINDS = {
    "north": 0, "northeast": 45, "east": 90, "southeast": 135,
    "south": 180, "southwest": 225, "west": 270, "northwest": 315,
}


def tenths(p):
    return [round(10 * float(v)) for v in p]


def lit_stretches(line, ways):
    """Stations where the ridden way itself is tagged lit=yes."""
    from itinerary import WAYS

    tags = {i: t for i, t, _, _ in ways}
    ends = {i: (p[0], p[-1]) for i, _, p, _ in ways}
    runs, last = [], 0.0
    stations = [line.project(ends[abs(w)][0 if w > 0 else 1])[0] for w in WAYS] + [line.length]
    for k, w in enumerate(WAYS):
        a, b = stations[k], stations[k + 1]
        if b < a - 1 and k < len(WAYS) - 1:
            a = 0.0  # The first way starts just before the seam.
        if tags[abs(w)].get("lit") == "yes" and b > a:
            if runs and abs(runs[-1][1] - a) < 1:
                runs[-1][1] = b
            else:
                runs.append([a, b])
    return runs


def build(cache, work, check):
    began = time.monotonic()

    def lap(name):
        print(f"[{time.monotonic() - began:.0f} s] {name}", flush=True)

    work.mkdir(parents=True, exist_ok=True)
    line = RidingLine()
    objects, houses = fetch(cache, work)
    streets = json.loads((ROOT / "src/paderborn/streets.json").read_text())["streets"]
    survey = Survey(cache)
    site = Site(line, houses, streets, survey.ground)
    site.reserve(geo.Point(*FOUNTAIN).buffer(5))
    b = Builder(line, site, survey, objects)
    lit = lit_stretches(line, b.ways)
    print("lit=yes:", " ".join(f"{a:.0f}-{z:.0f}" for a, z in lit))
    from itinerary import WAYS

    # The order decides who gives way: hedges and cars go before benches and bins.
    lap("site")
    furniture = b.furniture(("stop", "stands", "gate"))
    lamps = b.lamps(lit)
    towns, posts = b.signs()
    crossings, signals = b.crossings()
    lap("hedges and barriers")
    barriers = b.barriers()
    hedges = b.hedges()
    lap("cars")
    cars = b.cars(set(map(abs, WAYS)))
    furniture |= b.furniture(("picnic", "bench", "board", "post", "bollard", "bin"))
    lap("terraces and people")
    tables, guests = b.terraces()
    people, dogs = b.walks(furniture["bench"])
    data = {
        "attribution": "© OpenStreetMap contributors (ODbL 1.0), Geobasis NRW (dl-de/zero-2-0)",
        "lamps": lamps, **furniture, "towns": towns, "posts": posts, "crossings": crossings,
        "signals": signals, "barriers": barriers, "hedges": hedges, "yards": b.forecourts(), "cars": cars, "tables": tables, "people": people + guests, "dogs": dogs,
    }
    print("moved outwards: mean %.2f m, %d of %d by more than 1 m" % (np.mean(b.moves), sum(m > 1 for m in b.moves), len(b.moves)))
    print("left out:", b.dropped)
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("],[", "],\n[") + "\n"
    if check:
        if text != DEST.read_text():
            raise SystemExit("life.json has changed.")
    else:
        DEST.parent.mkdir(exist_ok=True)
        DEST.write_text(text)
    print(len(text.encode()), "bytes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument("work", type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    build(args.cache, args.work, args.check)
