# /// script
# requires-python = ">=3.12"
# dependencies = ["osmium==4.4.0", "numpy==2.5.5", "scipy==1.18.1", "rasterio==1.5.2", "pyproj==3.8.0", "shapely==2.2.0", "pillow==13.0.0"]
# ///
"""Measure crowns, hedges and shrubs along the loop: DOM1 minus DGM1, one kilometre at a time.

Buildings (LoD2 and OSM), bridges and traffic areas are masked. Writes crowns.npz into a work folder.
"""

import argparse
from pathlib import Path

import numpy as np
import shapely as geo
from rasterio.features import rasterize
from rasterio.transform import from_origin
from scipy import ndimage as ndi
from scipy.spatial import cKDTree

from survey import ROOT
from survey_tiles import MARGIN, footprints, local, mapped, names, photo, track, utm, window

TREE = 4.0  # metres. Lower vegetation counts as a shrub or a hedge.
SHRUB = 1.0
REACH = 900  # metres to the riding line
LOW_REACH = 150
SIDE = 1000 + 2 * MARGIN

ROADS = {
    "motorway": 12, "motorway_link": 6, "trunk": 9, "trunk_link": 5, "primary": 5, "secondary": 4.5, "tertiary": 4,
    "unclassified": 3, "residential": 3.5, "living_street": 3, "service": 2.5, "pedestrian": 3, "track": 1.5,
}  # half widths


def masks(cache):
    """UTM shapes that are never vegetation (solid), and where cars stand (traffic)."""
    solid, traffic = [], []
    for tags, shape in mapped(cache):
        road = tags.get("highway")
        bridge = tags.get("bridge") not in (None, "no") or tags.get("man_made") == "bridge"
        if bridge and shape.geom_type != "Point":
            solid.append(shape.buffer(ROADS.get(road, 2) + 2) if shape.geom_type == "LineString" else shape.buffer(1))
        elif "building" in tags and shape.geom_type != "Point":
            solid.append(shape.buffer(0.5))
        elif tags.get("man_made") in ("tower", "mast", "storage_tank", "silo", "chimney"):
            solid.append(shape.buffer(6 if shape.geom_type == "Point" else 2))
        elif road in ROADS and shape.geom_type == "LineString" and tags.get("tunnel") in (None, "no"):
            traffic.append(shape.buffer(ROADS[road]))
        elif tags.get("amenity") in ("parking", "fuel") and "Polygon" in shape.geom_type:
            traffic.append(shape)
    return geo.STRtree(solid), geo.STRtree(traffic)


def burn(shapes, transform):
    shapes = [s for s in shapes if not s.is_empty]
    if not shapes:
        return np.zeros((SIDE, SIDE), bool)
    return rasterize(shapes, out_shape=(SIDE, SIDE), transform=transform, dtype="uint8").astype(bool)


def suppress(points, height, radius):
    """Keep the highest maximum inside the radius of a typical crown."""
    order = np.argsort(-height, kind="stable")
    tree = cKDTree(points)
    alive = np.ones(len(points), bool)
    for i in order:
        if alive[i]:
            near = tree.query_ball_point(points[i], radius[i])
            alive[near] = False
            alive[i] = True
    return np.flatnonzero(alive)


def detect(cache, files, tile, trees):
    e, n = tile
    dom = window(files["dom"], e, n)
    dgm = window(files["dgm"], e, n)
    h = dom - dgm
    h[~np.isfinite(h) | (h < 0) | (h > 48)] = 0
    transform = from_origin(e * 1000 - MARGIN, (n + 1) * 1000 + MARGIN, 1, 1)
    frame = geo.box(e * 1000 - MARGIN, n * 1000 - MARGIN, (e + 1) * 1000 + MARGIN, (n + 1) * 1000 + MARGIN)
    solid, traffic = (t.geometries[t.query(frame)] for t in trees)
    lod2 = [s.buffer(1.2) for s in footprints(cache, e, n) if s.is_valid]
    built = burn([*solid, *lod2], transform)
    cars = burn(traffic, transform)
    # A cable is one pixel wide in the surface model, a crown is not.
    solid_h = np.where(built, 0, h)
    solid_h = np.minimum(solid_h, ndi.maximum_filter(ndi.minimum_filter(solid_h, 2), 3) + 1.5)

    rgb = window(files["dop"], e, n, read=photo, scale=2)
    if rgb is None:
        green = light = np.full((SIDE, SIDE), np.nan, "f4")
    else:
        r, g, b = (rgb[..., k].reshape(SIDE, 2, SIDE, 2).mean((1, 3)) for k in range(3))
        total = r + g + b
        green = np.where(total > 0, (2 * g - r - b) / np.maximum(total, 40), 0)
        green = np.where(total > 0, ndi.uniform_filter(green, 3), np.nan)
        light = ndi.uniform_filter(total / 3, 5)

    # The survey was flown before the leaves came out. Close the gaps between the twigs first.
    closed = ndi.grey_closing(solid_h, 3)
    # In winter the laser falls through bare twigs, but not through needles.
    # Share of pixels around each point that drop at least 2.5 m below their neighbours.
    gaps = ndi.uniform_filter(((closed - solid_h > 2.5) & (closed > TREE)).astype("f4"), 7)
    smooth = ndi.gaussian_filter(closed, 0.9)
    peaks = (smooth == ndi.maximum_filter(smooth, 3)) & (smooth > 0.7 * TREE)
    row, col = np.nonzero(peaks)
    top = ndi.maximum_filter(solid_h, 3)[row, col]
    keep = top >= TREE
    row, col, top = row[keep], col[keep], top[keep]
    points = np.column_stack((col, row)).astype(float)
    chosen = suppress(points, top, 1.3 + 0.13 * top)
    points, top = points[chosen], top[chosen]
    # Crown area: pixels nearest to this peak that belong to its upper two thirds.
    rows, cols = np.nonzero(closed > 2)
    spread = np.zeros(len(points))
    if len(points):
        d, owner = cKDTree(points).query(np.column_stack((cols, rows)), distance_upper_bound=9)
        ok = np.isfinite(d)
        ok[ok] &= closed[rows[ok], cols[ok]] > 0.35 * top[owner[ok]]
        spread = np.bincount(owner[ok], minlength=len(points)).astype(float)
    ix, iy = points.astype(int).T if len(points) else (np.empty(0, int),) * 2
    crown = np.column_stack((points[:, 0], points[:, 1], top, 2 * np.sqrt(spread / np.pi), green[iy, ix], gaps[iy, ix], light[iy, ix]))

    # Hedges and shrubs. Cars, fences and garden sheds are neither green nor wide enough.
    low = np.where((h > 0.7) & (h < TREE) & ~built & ~cars, h, 0)
    big = ndi.maximum_filter(closed, 5) >= TREE + 1
    low[big] = 0
    low = ndi.gaussian_filter(low, 0.6)
    width = ndi.uniform_filter((low > 0.6).astype("f4"), 5) * 25
    row, col = np.nonzero((low == ndi.maximum_filter(low, 3)) & (low >= 0.8 * SHRUB) & (width >= 5))
    height = ndi.maximum_filter(np.where(built | cars, 0, h), 3)[row, col]
    points = np.column_stack((col, row)).astype(float)
    ok = (height >= SHRUB) & (height < TREE + 0.6)
    points, height, row, col = points[ok], height[ok], row[ok], col[ok]
    chosen = suppress(points, height, np.full(len(points), 1.75))
    points, height = points[chosen], height[chosen]
    shrub = np.column_stack((points, height, width[row[chosen], col[chosen]], green[row[chosen], col[chosen]]))

    result = []
    for table in (crown, shrub):
        x, y = table[:, 0] - MARGIN, table[:, 1] - MARGIN
        table = table[(x >= 0) & (x < 1000) & (y >= 0) & (y < 1000)]
        table[:, 0] += e * 1000 - MARGIN + 0.5
        table[:, 1] = (n + 1) * 1000 + MARGIN - table[:, 1] - 0.5
        result.append(table)
    return result


def main(cache, work):
    line, _ = track(ROOT)
    route = cKDTree(np.column_stack(utm(*line.T)))
    files = {k: names(cache, k) for k in ("dom", "dgm", "dop")}
    trees = masks(cache)
    tall, low = [], []
    for tile in files["dom"]:
        if tile not in files["dgm"]:
            print("No terrain for", tile)
            continue
        crown, shrub = detect(cache, files, tile, trees)
        for table, target, reach in ((crown, tall, REACH), (shrub, low, LOW_REACH)):
            d = route.query(table[:, :2])[0]
            near = d < reach
            x, z = local(*table[near, :2].T)
            target.append(np.column_stack((x, z, table[near, 2:], d[near])))
        print(tile, len(tall[-1]), "crowns,", len(low[-1]), "shrubs", flush=True)
    np.savez(work / "crowns.npz", tall=np.concatenate(tall), low=np.concatenate(low))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument("work", type=Path)
    args = parser.parse_args()
    args.work.mkdir(parents=True, exist_ok=True)
    main(args.cache, args.work)
