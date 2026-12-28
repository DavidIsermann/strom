"""Generate site.ts from the shared, read-only Berlin cache. See README.md."""
import argparse
import json
import math
from pathlib import Path

import numpy as np
import osmium
from pyproj import Transformer
from shapely import Polygon

parser = argparse.ArgumentParser()
parser.add_argument("cache", type=Path, nargs="?", default=Path.home() / ".cache/strom-review/berlin-data")
modes = parser.add_mutually_exclusive_group()
modes.add_argument("--preview", action="store_true", help="print a DGM sample for preview.mjs")
modes.add_argument("--exclusions", action="store_true", help="print only the forest clearances as JSON")
args = parser.parse_args()
pbf = args.cache / "berlin-west.osm.pbf"

# Only read the mapped reference points, never import building meshes.
SHAFT, TERRACE, STAIRS, CROWN, CHAIN = 1535209536, 1535209533, 1540043983, 1535209537, 1539101389
WAYS = (SHAFT, TERRACE, STAIRS, CROWN, CHAIN, 23722446, 109902354)
LANTERNS = (14014977295, 14014977296, 14014977297, 14014977298, 14014977299, 14024189712)
features = {}
tower_height = None


def local(lon, lat):
    return np.array([(lon - 13.25) * 67900, (52.49 - lat) * 111270])

for obj in osmium.FileProcessor(pbf).with_locations().with_filter(osmium.filter.IdFilter([*WAYS, *LANTERNS])):
    if obj.is_way() and obj.id in WAYS:
        if obj.id == 23722446:
            tower_height = int(obj.tags["height"])
        features[obj.id] = np.array([local(p.lon, p.lat) for p in obj.nodes])
    if obj.is_node() and obj.id in LANTERNS:
        features[obj.id] = local(obj.location.lon, obj.location.lat)

centre = np.array(Polygon(features[SHAFT]).centroid.coords[0])
assert np.linalg.norm(centre - Polygon(features[CROWN]).centroid.coords[0]) < 0.1
edge = features[STAIRS][2] - features[STAIRS][1]
# Local +Z points to the staircase, +X points north-west.
right = -edge / np.linalg.norm(edge)
front = np.array([-right[1], right[0]])
axes = np.column_stack((right, front))
assert np.dot(front, np.mean(features[STAIRS], axis=0) - centre) > 15

# Keep a conspicuous failure if the site is remapped around this model.
podium = (features[TERRACE]-centre) @ axes
restaurant = (features[109902354]-centre) @ axes
assert np.max(abs(np.ptp(podium, axis=0)-[24, 24.2])) < .1
assert np.max(abs(np.ptp(restaurant, axis=0)-[43.8, 25.4])) < .3

# Interpolate at the shaft centre in the actual half-metre-centred DGM grid.
to_wgs = Transformer.from_crs(25833, 4326, always_xy=True)
e, n = to_wgs.transform(13.25 + centre[0] / 67900, 52.49 - centre[1] / 111270, direction="INVERSE")
x0, y0 = int(e//2000)*2000, int(n//2000)*2000
grid = np.load(args.cache / "dgm" / f"DGM1_{x0//1000}_{y0//1000}.npy", mmap_mode="r")
height = 0
for j in range(math.floor(n-.5), math.floor(n-.5)+2):
    for i in range(math.floor(e-.5), math.floor(e-.5)+2):
        sample = local(*to_wgs.transform(i+.5, j+.5))
        assert np.linalg.norm(sample-centre) < 1.5
        height += float(grid[j-y0, i-x0]) * (1 - abs(e-i-.5)) * (1 - abs(n-j-.5))
assert abs(height-78) < 1 and tower_height == 55

if args.preview:
    from scipy.ndimage import map_coordinates

    left, top, width, depth = -3700, 1220, 240, 300
    x, z = np.meshgrid(left+np.arange(width+1), top+np.arange(depth+1))
    e, n = to_wgs.transform(13.25 + x / 67900, 52.49 - z / 111270, direction="INVERSE")
    values = map_coordinates(grid, [n - y0 - 0.5, e - x0 - 0.5], order=1, cval=np.nan)
    assert np.isfinite(values).all()
    print(json.dumps(dict(left=left, top=top, width=width, depth=depth,
                          heights=np.round(values.astype(float)-29.38, 2).tolist())))
    raise SystemExit

# Small overlapping discs protect the masonry, café and two narrow views from
# the approach, following the clearing along the two cobbled access paths.
zones = [
    (*centre,22), (-3599,1303,16), (-3582,1295,11), (-3568,1284,10), (-3555,1274,10),
    (-3544,1268,8), (-3608,1335,14), (-3627,1332,15), (-3645,1348,14),
    (-3642,1308,12), (-3654,1313,13), (-3610,1286,10), (-3621,1347,10),
    (-3600,1331,13), (-3585,1347,14), (-3570,1363,14), (-3555,1379,14),
    (-3540,1395,14), (-3525,1411,14), (-3510,1427,12), (-3594,1321,12),
    (-3578,1334,12), (-3562,1345,12), (-3546,1356,12), (-3530,1366,12), (-3516,1375,10),
]
if args.exclusions:
    print(json.dumps([dict(x=round(x,2),z=round(z,2),radius=r) for x, z, r in zones], indent=2))
    raise SystemExit


def coords(name, points):
    print(f"export const {name}: [number, number][] = [")
    for x, z in (points - centre) @ axes:
        print(f"  [{round(float(x),2)}, {round(float(z),2)}],")
    print("]\n")

print("""// tools/karlsberg/survey.py · © OpenStreetMap contributors (ODbL), Geoportal Berlin DGM1
import type { XYZ } from '../world/path'
""")
print(f"export const karlsberg: XYZ = {{ x: {centre[0]:.2f}, y: {round(height - 29.38, 2)}, z: {centre[1]:.2f} }}")
print(f"export const yaw = {math.atan2(front[0],front[1]):.8f}")
print(f"export const height = {tower_height}\n")
coords("lanterns", [features[i] for i in LANTERNS])
coords("posts", features[CHAIN])
print("export const exclusions: { x: number; z: number; radius: number }[] = [")
for x, z, r in zones:
    print(f"  {{ x: {round(x,2)}, z: {round(z,2)}, radius: {r} }},")
print("]")
