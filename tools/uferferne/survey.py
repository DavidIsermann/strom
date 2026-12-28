"""Measure peaks across full NRW squares. Supplement only mapped woods and rows."""
from collections import defaultdict
import json
from pathlib import Path
import subprocess
import sys

import numpy as np
import osmium
from scipy.spatial import cKDTree
import shapely as geo

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools/nordgruen"))
from crowns import detect, footprints, local
from sources import CACHE, FORWARD, tiles

TMP = CACHE / "strom-review/uferferne"


def mapping():
    shapes = defaultdict(list)
    factory = osmium.geom.WKBFactory()
    for feature in osmium.FileProcessor(str(CACHE / "fernkurs/local.pbf")).with_areas():
        if feature.is_node():
            continue
        t = feature.tags
        natural = t.get("natural")
        if feature.is_way():
            if natural == "tree_row":
                key = "row"
            elif "highway" in t or t.get("railway") == "rail":
                key = "road"
            else:
                continue
            shapes[key].append(geo.LineString([local(p.lon, p.lat) for p in feature.nodes]))
        elif feature.is_area():
            land = t.get("landuse")
            if "building" in t or t.get("man_made") in {"bridge", "storage_tank", "silo"}:
                key = "building"
            elif natural == "water" or land == "basin":
                key = "water"
            elif land == "forest" or natural == "wood":
                key = "wood"
            elif land in {"industrial", "railway", "commercial"}:
                key = "industry"
            else:
                continue
            poly = geo.from_wkb(factory.create_multipolygon(feature))
            shapes[key].append(geo.transform(poly, local, interleaved=False))
    return shapes


def mapped_sites(shapes, squares, path):
    # Outside the DOM coverage use only OSM woods and rows corroborated
    # by the orthoimage. Sample inside the actual polygons, including holes.
    woods = []
    region = geo.box(-10180, -16320, 1980, -60)
    for poly in shapes["wood"]:
        if not region.intersects(poly):
            continue
        x0, z0, x1, z1 = poly.bounds
        x, z = np.mgrid[x0+5:x1:12, z0+5:z1:12]
        inside = geo.contains_xy(poly, x, z)
        woods.extend(zip(x[inside], z[inside]))
    lines = []
    for line in shapes["row"]:
        if region.intersects(line):
            n = max(1, round(line.length / 11))
            lines.extend(geo.get_coordinates(geo.line_interpolate_point(
                line, (np.arange(n)+.5)/n, normalized=True)))
    sites = np.rint(np.array(woods + lines))
    x, z = sites.T
    valid = geo.contains_xy(region, x, z) & (path.query(sites)[0] < 2850)
    east, north = FORWARD.transform(x / 69700 + 6.77, 51.23 - z / 111250)
    valid &= ~np.isin((east//1000)*10000 + north//1000, [e*10000+n for e, n in squares])
    x, z = sites[valid].T.astype(int)
    photo = np.memmap(CACHE / "fernrelief/photo", dtype="u1", mode="r", shape=(3, 16385, 12289))
    rgb = np.zeros((3, len(x)))
    for i in [-2, 0, 2]:
        for j in [-2, 0, 2]:
            rgb += photo[:, z+16384+i, x+10240+j] / 9
    r, g, b = rgb
    return np.column_stack((x, z, np.zeros((len(x), 2)), g - .6*r - .4*b))


def survey(course):
    path = cKDTree([(p["x"], p["z"]) for p in course["route"]])
    shapes = mapping()
    print("OSM", {k: len(v) for k, v in shapes.items()}, flush=True)
    jobs = list(tiles(course))
    peaks = []
    for e, n, pair in jobs:
        shapes["building"].extend(footprints(e, n))
        peaks.append(detect(e, n, pair))
    extra = mapped_sites(shapes, [(e, n) for e, n, _ in jobs], path)
    x, z, h, shoulder, green = np.concatenate([*peaks, extra]).T
    x, z = np.rint(x), np.rint(z)
    points = geo.points(x, z)

    def near(key, radius):
        mask = np.zeros(len(x), bool)
        matches, _ = geo.STRtree(shapes[key]).query(points, predicate="dwithin", distance=radius)
        mask[matches] = True
        return mask

    row = near("row", 4)
    wood = near("wood", 1)
    measured = (h >= 7) & (h < 39) & (shoulder > .29*h)
    valid = (measured | (h == 0)) & ((green > 7) | ((wood | row) & (green > 3)))
    valid &= ~(near("building", 4) | near("water", 6) | near("road", 2.8))
    valid &= ~near("industry", 0) | (measured & (green > 12) & (shoulder > .45*h))
    # Missing DOM tiles get local height quantiles, never an inferred
    # continuation of a row across parcels, water or other land uses.
    for style in [row, wood & ~row]:
        select = style & valid & (h == 0)
        quantile = .35 + .43 * np.mod(x[select]*.217 + z[select]*.371, 1)
        h[select] = np.quantile(h[style & valid & measured], quantile)
    valid &= h > 0
    print(len(jobs), "DOM/DGM pairs,", (valid & measured).sum(), "peaks,",
          (valid & ~measured).sum(), "additional OSM/DOP samples")
    return np.column_stack((x, z, h, row, wood, measured))[valid]


if __name__ == "__main__":
    TMP.mkdir(exist_ok=True, parents=True)
    data = subprocess.check_output(["node", ROOT / "tools/uferferne/course.mjs"], cwd=ROOT)
    (TMP / "route.json").write_bytes(data)
    np.save(TMP / "peaks.npy", survey(json.loads(data)))
