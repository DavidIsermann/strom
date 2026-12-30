# /// script
# requires-python = ">=3.12"
# dependencies = ["osmium==4.4.0", "numpy==2.5.5", "scipy==1.18.1", "rasterio==1.5.2", "pyproj==3.8.0", "shapely==2.2.0", "pillow==13.0.0"]
# ///
"""PB 1 roadsides. Run against the read-only inputs of lakes.py."""

import argparse
import json
import re
from pathlib import Path

import numpy as np
import osmium as osm
import shapely as geo
from PIL import Image
from shapely.ops import substring
from scipy.spatial import cKDTree

from front_gardens import forecourts, hedges
from landscape import DEST, quantize
from life import Builder, Site, Survey, box, tenths, yaw
from riding_line import RidingLine
from seentour_ways import WAYS
from survey import ROOT, project
from survey_tiles import raster


def data(name):
    return json.loads((DEST / f"{name}.json").read_text())


# Station, carriageway width in decimetres, footways relative to travel
# (1 left, 2 right, 3 both, 4 flush paving), lane marking. OSM directed
# ways and DOP. Widths other than 60 at 2302 and 55 at 20506 are estimates.
# fmt: off
PROFILES = [
    [0, 40, 4, 0], [208, 40, 0, 0], [552, 40, 2, 0], [1223, 40, 0, 0],
    [1598, 40, 4, 0], [1856, 65, 3, 1], [2302, 60, 2, 0], [2399, 40, 0, 0],
    [4159, 50, 0, 0], [5590, 40, 0, 0], [7552, 45, 0, 0], [8834, 50, 0, 0],
    [9131, 54, 3, 0], [9158, 40, 0, 0], [9564, 55, 3, 0], [9822, 64, 3, 1],
    [10416, 66, 2, 1], [10478, 40, 0, 0], [10775, 66, 0, 0],
    [10791, 48, 2, 0], [11179, 48, 3, 0], [11296, 46, 0, 0],
    [12248, 40, 0, 0], [13336, 55, 0, 0], [13657, 55, 1, 0], [13844, 50, 0, 0],
    [13869, 40, 0, 0], [15622, 46, 0, 0], [15875, 40, 0, 0],
    [16000, 46, 0, 0], [16548, 40, 0, 0], [19324, 50, 0, 0],
    [20012, 56, 0, 0], [20506, 55, 2, 0], [20640, 40, 0, 0],
    [21407, 40, 4, 0], [21648, 70, 3, 1], [21687, 67, 1, 1],
    [21762, 40, 4, 0], [21951, 49, 3, 0], [22066, 40, 0, 0], [25754, 40, 4, 0],
]

# fmt: on


class Loop(RidingLine):
    def __init__(self):
        route = json.loads((ROOT / "src/paderborn-course/seen.json").read_text())
        xyz = np.cumsum(route["deltas"], axis=0) / 1000
        self.points = xyz[:, :2]
        self.ends = np.roll(self.points, -1, axis=0)
        self.flat = np.linalg.norm(self.ends - self.points, axis=1)
        self.dir = (self.ends - self.points) / self.flat[:, None]
        self.step = np.linalg.norm(np.roll(xyz, -1, axis=0) - xyz, axis=1)
        self.station = np.r_[0, np.cumsum(self.step)]
        self.length = self.station[-1]
        self.decks = [(self.station[a], self.station[b]) for a, b in route["decks"]]
        self.tree = cKDTree(self.points)


class Photos(Survey):
    """The northern survey has 1 m pixels and a different DOP filename."""

    def __init__(self, cache):
        super().__init__(cache)
        self.files["dop"] = {
            tuple(map(int, p.stem.split("_")[1:3])): p for p in (cache / "dop").glob("dop_*_2024*.jpg")
        }

        if len(self.files["dop"]) != 34 or len(self.files["dom"]) != 34 or len(self.files["dgm"]) != 70:
            raise ValueError("Use the full Seentour survey from prepare.py --seentour")

    def _tile(self, key):
        if key not in self.tiles:
            dom, dgm, dop = (self.files[k].get(key) for k in ("dom", "dgm", "dop"))
            height = raster(dom) - raster(dgm) if dom and dgm else None
            self.tiles[key] = (
                height,
                raster(dgm) if dgm else None,
                np.asarray(Image.open(dop)) if dop else None,
            )
        return self.tiles[key]

    def photo(self, points):
        return np.nan_to_num(self._read(points, 2, 1))

    def green(self, points):
        r, g, b = self._read(points, 2, 1).T
        return 2 * g - r - b


def coordinates(flat):
    return np.reshape(flat, (-1, 2)) / 10


def reserves(line):
    """Leave the existing finish crowd's entire placement strips clear."""
    text = (ROOT / "src/world/finishCrowd/zones.ts").read_text().split("seentour: {")[1].split("},")[0]
    for side, part in zip((-1, 1), text.split("right:")):
        changes = re.findall(r"(\d+):(-|\d+-\d+)", part)
        for (start, span), end in zip(changes, [int(s) for s, _ in changes[1:]] + [int(line.length) + 1]):
            if span == "-":
                continue
            near, far = map(int, span.split("-"))
            path = [
                line.place(s, side * (near + far) / 20)
                for s in np.linspace(int(start), end, 2 + (end - int(start)) // 2)
            ]
            yield geo.LineString(path).buffer((far - near) / 20 + 0.63)


class LakeSite(Site):
    def __init__(self, line, sites):
        self.line = line
        self.track = geo.LinearRing(line.points)
        geo.prepare(self.track)
        self.walls = geo.STRtree([geo.Polygon(coordinates(r[2:])).buffer(0) for r in sites["buildings"]])
        self.roads = [(geo.LineString(coordinates(r[1:])), r[0] / 2) for r in sites["streets"]]
        self.surfaces = geo.STRtree([axis.buffer(w) for axis, w in self.roads])
        stems = np.asarray(sites["trees"])[:, :2] / 10
        self.stems = geo.STRtree(geo.buffer(geo.points(stems[line.tree.query(stems)[0] < 60]), 0.35))
        fixed = list(reserves(line))
        for lake in data("lakes")["water"]:
            shell, *holes = map(coordinates, lake["rings"])
            fixed.append(geo.Polygon(shell, holes).buffer(0.7))
        crossing = data("lake-crossings")
        for s, r in crossing["lights"]:
            fixed.append(geo.Point(line.place(s, r / 10)).buffer(0.4))
        for over in crossing["overpasses"]:
            fixed.append(geo.Point(line.place(over["at"], 0)).buffer(over["width"] / 2 + 9))
        for a, b in line.decks:
            fixed.append(geo.LineString([line.place(s, 0) for s in np.linspace(a, b, 12)]).buffer(6))
        for x, z, _ in data("shores")["benches"]:
            fixed.append(geo.Point(x / 10, z / 10).buffer(1.6))
        signs = (DEST / "signs.ts").read_text().split("export const lakeSigns = [")[1].split("] as const")[0]
        for s, r in re.findall(r"\[(\d+), '[^']+', '[^']+'(?:, (-?[.\d]+))?\]", signs):
            fixed.append(geo.Point(line.place(int(s), float(r or 6.45))).buffer(1.8))
        # Schloss Neuhaus has its own hand-built wings, outside lake-sites.
        fixed.append(geo.Point(-2732.4, -2464.2).buffer(51))
        self.doorways = geo.STRtree(fixed)
        self.placed, self.fresh, self.tree = [], [], geo.STRtree([])

    def free(self, shape, margin=4.95):
        return (
            self.gap(shape) > margin
            and not self.blocked(shape, wall=0.65, thing=0.28)
            and not self.doorway(shape)
            and not len(self.surfaces.query(shape, "dwithin", 0.3))
        )


def objects(cache, line):
    reader = osm.FileProcessor(cache / "seentour.osm.pbf").with_locations("sparse_mem_array")
    for obj in reader.with_filter(osm.filter.KeyFilter("highway", "barrier", "amenity", "leisure")):
        if obj.is_node():
            p = project(obj.lon, obj.lat)
            if line.tree.query(p)[0] < 45:
                yield obj.id, dict(obj.tags), [p], [obj.id]
        elif obj.is_way() and len(obj.nodes) > 1:
            yield obj.id, dict(obj.tags), [project(n.lon, n.lat) for n in obj.nodes], [
                n.ref for n in obj.nodes
            ]


class Roadside(Builder):
    """Use the existing PB 3 recognition, keeping only sites outside the new exclusion areas."""

    def settle(self, what, p, depth, shape, **gaps):
        if self.site.free(shape(p)):
            return p

    def row(self, spots, share, out, tag):
        # Limit density and distance at the large parking areas. The map polygons
        # are clipped at 36 m, so the outside pair of tyres must remain inside.
        if not spots:
            return
        dist = self.line.tree.query(np.array([p for p, _ in spots]))[0]
        super().row([spot for spot, gap in zip(spots, dist) if 6 < gap < 34], share, out, tag)

    def car(self, at, d, out, tag):
        if not self.site.free(box(at, d, 5.1, 2.15), 5.1):
            return False
        return super().car(at, d, out, tag)


def gardens(b):
    front = [
        s
        for s in range(int(b.line.length))
        if any(
            a <= s < end
            for a, end in [
                (1856, 2399),
                (4160, 4780),
                (8834, 9158),
                (9564, 10478),
                (10791, 12248),
                (13336, 13844),
                (19324, 20012),
                (20506, 20640),
                (21762, 22066),
            ]
        )
        and not b.line.bridge(s, 5)
    ]
    rows = forecourts(b, np.empty((0, 4)), front)
    out = []
    for line, height in hedges(b, front[::3]):
        shape = line.buffer(0.48)
        if b.site.free(shape):
            b.site.reserve(shape)
            out.append([round(height * 10), *quantize(line.coords)])
    print(len(out), "hedges", sum(sum(r[2::4]) for r in rows), "m of forecourts")
    return rows, out


def junctions(b):
    # Intersect the actual side-road widths with the outer edges of PB 1.
    # A long parallel carriageway has no junction here.
    surfaces = geo.STRtree([axis.buffer(w) for axis, w in b.site.roads if w >= 2.5])
    s = np.arange(0, b.line.length, 0.5)
    pts = np.array([b.line.place(u, 0) for u in s])
    tangents = np.roll(pts, -1, axis=0) - np.roll(pts, 1, axis=0)
    normal = np.column_stack((-tangents[:, 1], tangents[:, 0]))
    out = []
    overpasses = data("lake-crossings")["overpasses"]
    for side in (-1, 1):
        inside = np.zeros(len(s), bool)
        inside[surfaces.query(geo.points(pts + normal * side * 4.65), "intersects")[0]] = True
        for start, end in np.flatnonzero(np.diff(np.r_[False, inside, False])).reshape(-1, 2):
            a, z = start / 2, end / 2
            if any(abs((a + z) / 2 - o["at"]) < o["width"] / 2 + 5 for o in overpasses):
                continue
            if 1.5 <= z - a <= 25 and not b.line.bridge((a + z) / 2, 5):
                out.append([side, a, z])
    return out


# Signalised transverse crossings in the OSM route and DOP. From/to describe
# the whole crossing, including short refuge islands omitted from the level strip.
CROSSINGS = [(1234, 1263), (2842, 2852), (3180, 3200), (3395, 3423), (4148, 4160), (25259, 25270)]


def signals(b):
    out = []
    for start, end in CROSSINGS + [(4707, 4716), (9969, 9977), (21676, 21696)]:
        for s, side in ((end + 1, 1), (start - 1, -1)):
            for extra in range(6):
                q = b.line.place(s + side * extra, side * 4.35)
                shape = geo.Point(q).buffer(0.44)
                if b.site.free(shape, 3.5):
                    b.site.reserve(shape)
                    out.append([*tenths(q), yaw(-side * b.line.at(s)[1])])
                    break
    return out


def parks(b):
    """Footpaths from the map, with short walks on the unobstructed stretches."""
    line = b.line
    paths, walks, lots = [], [], []
    keep = b.site.track.buffer(36)
    skip = set(map(abs, WAYS))
    stations = []
    for wid, t, p, refs in b.ways:
        if (
            t.get("amenity") == "parking"
            and refs[0] == refs[-1]
            and t.get("parking") in ("surface", "street_side", "lane")
        ):
            poly = geo.Polygon(p).buffer(0)
            for part in geo.get_parts(poly.intersection(keep)):
                if part.area > 12:
                    lots.append(quantize(part.simplify(0.3).exterior.coords[:-1]))
            continue
        if wid in skip or t.get("highway") not in ("path", "footway") or t.get("access") in ("private", "no"):
            continue
        if any(t.get(k) for k in ("bridge", "tunnel", "indoor", "area")) or t.get("footway") == "crossing":
            continue
        for part in geo.get_parts(geo.LineString(p).intersection(keep)):
            if part.length < 7 or part.distance(b.site.track) > 18:
                continue
            path = part.simplify(0.32)
            paths.append(quantize(path.coords))
            if path.length < 14:
                continue
            for u in np.arange(0, path.length - 13, 7):
                walk = substring(path, u, min(u + 32, path.length))
                s, _, gap = line.project(walk.centroid.coords[0])
                if gap > 23 or any(abs(s - old) < 70 for old in stations):
                    continue
                area = walk.buffer(0.65)
                if b.site.free(area, 5.1):
                    walks.append(quantize(walk.coords))
                    b.site.reserve(area)
                    stations.append(s)
                    break
    # Paths on the broad flush pavement at the start, on urban footways
    # and in the pedestrian streets. The metre ranges are design choices.
    outings = [
        (14, 56, 4),
        (73, 110, -4),
        (174, 202, 4),
        (635, 688, 4),
        (824, 868, 4),
        (1020, 1065, 4),
        (1160, 1205, 4),
        (1620, 1665, -4),
        (1760, 1810, 4),
        (9590, 9620, 4),
        (9700, 9740, 4),
        (9850, 9895, 4),
        (10015, 10055, 4),
        (10120, 10160, 4),
        (10280, 10320, 4),
        (10820, 10865, 4),
        (10960, 11000, 4),
        (21510, 21542, -4),
        (21560, 21603, 4),
        (21800, 21832, 4),
        (21890, 21918, -4),
        (21973, 22010, 4),
        (25790, 25823, -4),
        (25839, 25869, 4),
    ]
    promenade = []
    for start, end, r in outings:
        path = geo.LineString([line.place(s, r) for s in np.linspace(start, end, 16)])
        area = path.buffer(0.46)
        if b.site.free(area, 3.42):
            b.site.reserve(area)
            promenade.append([start, end, r])
    print(len(paths), "paths", len(walks), "walks", len(promenade), "on pavement", len(lots), "car parks")
    return dict(paths=paths, walks=walks, promenade=promenade, lots=lots)


def ground(b, yards, paths, lots, cars):
    """Planar differences avoid overlapping faces between the different surveys."""
    grass, paving = [], []
    for side, s, *row in yards:
        for i in range(0, len(row), 4):
            length, a, c, depth = row[i : i + 4]
            stations = np.linspace(s, s + length, 2 + length // 3)
            for near, far, dst in ((0, a, paving), (a, c, grass), (c, depth, paving)):
                if near >= far:
                    continue
                ring = [
                    b.line.place(u, side * (4.65 + r / 2))
                    for times, r in ((stations, near), (stations[::-1], far))
                    for u in times
                ]
                dst.append(geo.Polygon(ring).buffer(0))
            s += length
    parking = [geo.Polygon(coordinates(p)).buffer(0) for p in lots]
    for x, z, angle in cars:
        theta = np.radians(angle)
        parking.append(box(np.array([x, z]) / 10, np.array([np.sin(theta), np.cos(theta)]), 5.2, 2.45))
    footways = [
        geo.LineString(coordinates(p)).buffer(0.95, cap_style="flat", join_style="bevel") for p in paths
    ]
    water = [geo.Polygon(coordinates(w["rings"][0])).buffer(0.25) for w in data("lakes")["water"]]
    # Remove the mapped roads and the training strip. The road surface
    # sits 9 cm above the terrain and covers any small overlap at its edge.
    masks = geo.STRtree([*water, *b.site.surfaces.geometries, b.site.track.buffer(2.1)])
    out = []
    for kind, shapes in enumerate([parking, footways, paving, grass]):
        pieces = []
        for poly in geo.get_parts(geo.union_all(shapes, grid_size=0.1)):
            cut = masks.geometries[masks.query(poly, "intersects")]
            if len(cut):
                poly = geo.difference(poly, geo.union_all(cut), grid_size=0.1)
            for p in geo.get_parts(poly):
                if p.area < 1:
                    continue
                pieces.append(p)
                p = p.simplify(0.18)
                rings = [quantize(r.coords[:-1]) for r in [p.exterior, *p.interiors]]
                out.append([round(b.line.project(p.centroid.coords[0])[0]), kind, *rings])
        masks = geo.STRtree([*masks.geometries, *pieces])
    print(len(out), "ground patches")
    return out


def build(cache):
    line = Loop()
    sites = data("lake-sites")
    b = Roadside(line, LakeSite(line, sites), Photos(cache), list(objects(cache, line)))
    print(len(b.ways), "ways")
    openings = junctions(b)
    poles = signals(b)
    yards, leaves = gardens(b)
    cars = b.cars(set(map(abs, WAYS)))
    items = b.furniture(["bench", "bin", "stands", "bollard", "picnic"])
    park = parks(b)
    patches = ground(b, yards, park.pop("paths"), park.pop("lots"), cars)
    return dict(
        patches=patches,
        openings=openings,
        signals=poles,
        crossings=CROSSINGS,
        **park,
        attribution=sites["attribution"],
        profiles=PROFILES,
        hedges=leaves,
        cars=cars,
        **items,
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    output = DEST / "lakeLife/sites.json"
    text = (
        json.dumps(build(args.cache), ensure_ascii=False, separators=(",", ":")).replace("],[", "],\n[")
        + "\n"
    )
    if args.check:
        if text != output.read_text():
            raise SystemExit("Lake roadsides changed")
    else:
        output.write_text(text)
