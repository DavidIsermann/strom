"""One-off crown detection. Uses 1 m pixels and works one tile at a time."""
from collections import defaultdict
import json
from pathlib import Path
import sys
import xml.etree.ElementTree as ET

import numpy as np
import osmium
from PIL import Image
import rasterio
from scipy import ndimage
from scipy.spatial import cKDTree
import shapely as sh

from sources import WORK, INVERSE, RADIUS, buildings, photo, tiles


def local(lon, lat):
    return (lon - 6.77) * 69700, (51.23 - lat) * 111250


def detect(e, n, pair):
    with rasterio.open(pair[0]) as dom, rasterio.open(pair[1]) as dgm:
        assert dom.transform == dgm.transform and dom.shape == dgm.shape == (1000, 1000)
        h = dom.read(1) - dgm.read(1)
    h[~np.isfinite(h) | (h < 0) | (h > 55)] = 0
    # Loosely spaced maxima, including clumps of shrubs. Keep the unsmoothed
    # crown height and test the neighbourhood for green pixels in the DOP.
    smooth = ndimage.gaussian_filter(h, 1.1)
    row, col = np.where((smooth > 1.25) & (smooth == ndimage.maximum_filter(smooth, 7)))
    height = ndimage.maximum_filter(h, 3)[row, col]
    shoulder = ndimage.uniform_filter(h, 7)[row, col]
    x, z = local(*INVERSE.transform(e * 1000 + col + .5, (n + 1) * 1000 - row - .5))

    west, south = e - e % 2, n - (n - 1) % 2
    with Image.open(photo(west, south)) as image:
        assert image.size == (2000, 2000)
        left, top = (e - west) * 1000, (south + 1 - n) * 1000
        rgb = image.crop((left, top, left+1000, top+1000))
        r, g, b = np.moveaxis(np.asarray(rgb, dtype=np.float32), -1, 0)
    green = ndimage.uniform_filter(g - .6*r - .4*b, 5)[row, col]
    return np.column_stack((x, z, height, shoulder, green))


def footprints(e, n):
    for _, node in ET.iterparse(buildings(e, n)):
        if node.tag.endswith("}GroundSurface"):
            for coords in node.findall(".//{*}exterior//{*}posList"):
                raw = list(map(float, coords.text.split()))
                lon, lat = INVERSE.transform(raw[::3], raw[1::3])
                yield sh.Polygon([local(a, b) for a, b in zip(lon, lat)])
        if node.tag.endswith("}Building"):
            node.clear()


def osm():
    shapes = defaultdict(list)
    trees = []
    factory = osmium.geom.WKBFactory()
    for feature in osmium.FileProcessor(str(WORK / "nord.pbf")).with_areas():
        t = feature.tags
        natural = t.get("natural")
        if feature.is_node() and natural == "tree":
            trees.append(local(feature.lon, feature.lat))
        elif feature.is_way():
            if natural == "tree_row":
                key = "row"
            elif t.get("barrier") == "hedge":
                key = "hedge"
            elif t.get("railway") == "rail" or t.get("highway") in {
                    "primary", "secondary", "tertiary", "motorway", "trunk", "unclassified", "residential"}:
                key = "road"
            elif "highway" in t:
                key = "trail"
            else:
                continue
            shapes[key].append(sh.LineString([local(p.lon, p.lat) for p in feature.nodes]))
        elif feature.is_area():
            land = t.get("landuse")
            if "building" in t or t.get("man_made") in {"bridge", "storage_tank", "silo"}:
                key = "building"
            elif natural == "water" or land == "basin":
                key = "water"
            elif natural == "wood" or land in {"forest", "orchard"}:
                key = "wood"
            elif natural in {"scrub", "shrubbery"}:
                key = "scrub"
            elif land in {"farmland", "meadow", "grass"} or natural == "grassland":
                key = "open"
            elif land in {"industrial", "railway", "commercial"}:
                key = "industrial"
            else:
                continue
            poly = sh.from_wkb(factory.create_multipolygon(feature))
            shapes[key].append(sh.transform(poly, local, interleaved=False))
    return shapes, np.asarray(trees)


def avenue(course, mapped):
    # Preserve the measured spacing of the double row at Golzheim. The
    # smoothed pair of lanes is wider here than the historic park path.
    axis = np.array([(p["x"], p["z"]) for p in course["sharedAxis"]])
    d, i = cKDTree(axis).query(mapped)
    keep = (d < 11) & (i > 0) & (i < len(axis)-1) & (mapped[:, 0] > -2550)
    i = i[keep]
    points = mapped[keep]
    tangent = axis[i + 1] - axis[i - 1]
    normal = np.column_stack((-tangent[:, 1], tangent[:, 0]))
    normal /= np.linalg.norm(normal, axis=1)[:, None]
    offset = np.sum((points - axis[i]) * normal, axis=1)
    # The physical avenue bends slightly inland at the exhibition halls.
    side = np.where((points[:, 0] < -1910) & (points[:, 0] > -2210), -3.8, 0)
    target = np.where(offset > side, 8.2, -8.2)
    return points + normal * (target - offset)[:, None]


def classify(course):
    shapes, mapped = osm()
    jobs = list(tiles(course))
    candidates = []
    for e, n, pair in jobs:
        shapes["building"].extend(footprints(e, n))
        candidates.append(detect(e, n, pair))
    x, z, height, shoulder, green = np.concatenate(candidates).T.copy()
    # Use surveyed trunk positions when available instead of overhanging crowns.
    nearest, ids = cKDTree(np.column_stack((x, z))).query(mapped)
    match = ids[nearest < 6]
    x[match], z[match] = mapped[nearest < 6].T
    tagged = np.zeros(len(x), bool)
    tagged[match] = True
    alley = avenue(course, mapped)
    dist, peak = cKDTree(np.column_stack((x, z))).query(alley)
    # For missing crowns, interpolate a typical height of the park trees.
    estimate = np.where(dist < 12, np.clip(height[peak], 9, 15), 12)
    x, z = np.concatenate((x, alley[:, 0])), np.concatenate((z, alley[:, 1]))
    height = np.concatenate((height, estimate))
    shoulder = np.concatenate((shoulder, estimate * .6))
    green = np.concatenate((green, green[peak]))
    tagged = np.concatenate((tagged, np.ones(len(alley), bool)))
    x, z = np.rint(x), np.rint(z)
    points = sh.points(x, z)
    road = np.array([(p["x"], p["z"]) for p in course["route"]])
    distance, _ = cKDTree(road).query(np.column_stack((x, z)))

    def near(key, radius):
        mask = np.zeros(len(x), bool)
        matches, _ = sh.STRtree(shapes[key]).query(points, predicate="dwithin", distance=radius)
        mask[matches] = True
        return mask

    valid = ((distance < RADIUS) & (distance > 5.5) & (height < 40) & (height > 1.45)
             & ~near("building", 3.8) & ~near("water", 2) & ~near("road", 3.5) & ~near("trail", 1.6))
    result = dict(x=x, z=z, h=height, shoulder=shoulder, green=green, mapped=tagged,
                  distance=distance, row=near("row", 4), hedge=near("hedge", 3),
                  wood=near("wood", 1), scrub=near("scrub", 1), meadow=near("open", 0),
                  industrial=near("industrial", 0))
    print("Crown candidates", len(x), "after masks", valid.sum(), "mapped trees", tagged[valid].sum())
    np.savez(WORK / "crowns.npz", **{k: v[valid] for k, v in result.items()})


if __name__ == "__main__":
    classify(json.loads(Path(sys.argv[1]).read_text()))
