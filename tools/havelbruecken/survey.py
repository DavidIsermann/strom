# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "osmium==4.4.0", "pyproj==3.8.0", "shapely==2.2.0"]
# ///
"""Generate metre coordinates for the four crossings, without shipping the PBF or raster."""

import argparse
import json
from functools import lru_cache
from pathlib import Path

import numpy as np
import osmium
from pyproj import Transformer
from pyproj.enums import TransformDirection
from shapely import LineString, Point, Polygon
from shapely.ops import substring

parser = argparse.ArgumentParser()
parser.add_argument("cache", type=Path)
parser.add_argument("--out", type=Path, default=Path(__file__).resolve().parents[2]
                    / "src/havelbruecken/survey.json")
parser.add_argument("--check", action="store_true")
args = parser.parse_args()
wgs = Transformer.from_crs(25833, 4326, always_xy=True)

# Signed way IDs in increasing chainage from Spandau towards Westkreuz.
# Track 1 is to the right of track 2, the platform lies between the two.
alignments = {
    "heer1": [403597628, 403597626, 208051248],
    "heer2": [-403597629, -403597627, -290880791],
    "heerSouth": [208051233],
    "heerNorth": [-4434431],
    "messe1": [208051248, 1236722195, 403614737, 1236722196, 401050611],
    "messe2": [-290880791, -1236722194, -403614735, -1236722197, -403614738],
    "messeSouth": [438533063, 4543383, 810776579, 438533061],
    "messeNorth": [-438533062, -12301431, -810776580, -438533060],
    "siding": [-440953022, -440953021, -32525115],
}
other = {
    "heerstrasse": [-4474790], "hillside": [494474344, 503816152], "passage": [-24561167, -11249790, -24408296, -24408295],
    "stairs": [47987912, -379986624], "bottom": [-403614743],
    "westSteps": [-437438604, -437438606, -24408294],
    "heerPlatform": [185315592], "messePlatform": [397859380],
    "heerRoof": [403597632], "westRoof": [363618855], "eastRoof": [363618853],
}
outlines = [376730239, 368562342, 1147445510, 438533058, 437438596]
edges = [185315592, 397859380, 860242627, 860243398, 11249790]
want = set(outlines + edges) | {abs(i) for ids in [*alignments.values(), *other.values()] for i in ids}
points = {}


class Extract(osmium.SimpleHandler):
    def way(self, way):
        if way.id in want:
            points[way.id] = [(round((n.lon - 13.25) * 67900, 2),
                               round((52.49 - n.lat) * 111270, 2)) for n in way.nodes]


def chain(ids):
    coords = []
    for key in ids:
        pts = points[abs(key)][::1 if key > 0 else -1]
        if coords:
            assert coords[-1] == pts[0], (ids, key, coords[-1], pts[0])
        coords.extend(pts[1:] if coords else pts)
    return LineString(coords)


@lru_cache(maxsize=6)
def tile(e, n):
    return np.load(args.cache / "dgm" / f"DGM1_{e}_{n}.npy", mmap_mode="r")


def sample(p):
    u, v = wgs.transform(13.25 + p.x / 67900, 52.49 - p.y / 111270,
                         direction=TransformDirection.INVERSE)
    # Pixel centres (e + .5, n + .5), rows ascending from the south-west.
    raster = tile(int(u // 2000) * 2, int(v // 2000) * 2)
    return float(raster[int(v % 2000), int(u % 2000)]) - 29.38


def railway(name, ids):
    line = chain(ids)
    heer = name.startswith("heer")
    # Include the entire visible platform and enough run-out behind each bridge.
    start = Point(592.64, -2046.19) if heer else Point(1282.27, -1063.10)
    end = Point(592.64, -2046.19) if heer else Point(1465.17, -929.76)
    lo, hi = line.project(start), line.project(end)
    part = substring(line, max(0, lo - (152 if heer else 132)), hi + (226 if heer else 148))
    # DGM interpolates across the road and sometimes onto buildings. A rolling
    # median and a grade-limited lower envelope continue the cut under each deck.
    s = np.linspace(0, part.length, int(part.length / 2) + 1)
    h = np.array([sample(part.interpolate(i)) for i in s])
    if not np.isfinite(h).all():
        raise ValueError(f"{name}: missing terrain sample")
    med = np.array([np.median(h[max(0, i-6):i+7]) for i in range(len(h))])
    grade = .012 if heer else .032
    cut = np.min(med[:, None] + grade * np.abs(s[:, None] - s), axis=0)
    # The covered portions have no usable observation. Interpolate between
    # observations to either side instead of climbing the embankment.
    station = part.project(end)
    gap = (station - (85 if heer else 18), station + (36 if heer else 99))
    outside = (s < gap[0]) | (s > gap[1])
    cut = np.interp(s, s[outside], cut[outside])
    heights = np.array([np.mean(cut[max(0, i-8):i+9]) for i in range(len(h))])
    samples = [part.project(Point(x, z)) for x, z in part.simplify(.06).coords]
    # Under the AVUS the raw DGM climbs onto the motorway. The terrain
    # module cuts the track bed to 17.58 m, slightly higher along the siding.
    # Keep ties above that surface, returning to the observed grade on exit.
    if name in ("messe2", "siding"):
        level = 17.89 if name == "siding" else 17.58
        west = part.project(Point(1482, -934))
        east = part.project(Point(1523, -918))
        heights = np.maximum(heights, level - grade * np.maximum.reduce(
            [west - s, s - east, np.zeros_like(s)]))
        for u in (west - 26, west, east, east + 26):
            if min(abs(u - v) for v in samples) > 2:
                samples.append(u)
    return [[round(p.x, 2), round(p.y, 2), round(float(np.interp(u, s, heights)), 2)]
            for u in sorted(samples) for p in (part.interpolate(u),)]


Extract().apply_file(str(args.cache / "berlin-west.osm.pbf"), locations=True)
data = {name: railway(name, ids) for name, ids in alignments.items()}
for name, ids in other.items():
    line = chain(ids)
    data[name] = list(line.coords)
# Vegetation is excluded from deck footprints, platforms and the entrance
# to the pedestrian tunnel. Preserve the buildings on the other side.
trees = []
for k in outlines:
    g = Polygon(points[k]).buffer(1.0)
    a, b, c, d = g.bounds
    for x in np.arange(a + 4, c + 3, 8):
        for z in np.arange(b + 4, d + 3, 8):
            if g.distance(Point(x, z)) < 3:
                trees.append([round(x, 2), round(z, 2), 6.2])
for k in edges:
    line = LineString(points[k])
    for s in np.arange(0, line.length, 7):
        p = line.interpolate(s)
        trees.append([round(p.x, 2), round(p.y, 2), 6.9])
data["trees"] = trees
rows = (f'  "{k}": ' + json.dumps(v, separators=(",", ":"), allow_nan=False)
        for k, v in data.items())
result = "{\n" + ",\n".join(rows) + "\n}\n"
if args.check:
    if result != args.out.read_text():
        raise SystemExit(f"{args.out}: survey differs")
    print(f"{len(alignments)} tracks, {len(trees)} clearances checked")
else:
    args.out.write_text(result)
