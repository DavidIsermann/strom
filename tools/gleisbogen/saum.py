"""Tall shrubs on the bank south of Harbigstraße, km 20.206 to 20.505.

Reads the 2020 vegetation height map of the shared forest cache and writes
src/gleisbogen/saum.json. Run it in the environment of the Berlin cache.
Usage: saum.py BERLIN_CACHE FOREST_CACHE [--check]
"""
import json
import sys
from math import hypot
from pathlib import Path

import numpy as np
from PIL import Image
from pyproj import Transformer
from shapely import LineString, Point

berlin, forest = map(Path, sys.argv[1:3])
target = Path(__file__).resolve().parents[2] / "src/gleisbogen/saum.json"
wgs = Transformer.from_crs(25833, 4326, always_xy=True)

SPAN = (20210, 20500)
# The outlook onto the signal gantry stays open, see verge.ts.
OUTLOOK = (20272, 20342)
# Metres right of the ride. The fence runs at 7.1 to 8.2 m there.
BAND = (9.6, 11.6)
SPACING = 7.5
# Shrubs keep their foot in closed growth and stay below the young trees.
CLOSED, TALLEST = 3.8, 3.4
RAIL = 5

# Class colours of the height map, see tools/grunewald/survey.py.
HEIGHTS = {255: 0, 233: .1, 211: .6, 163: 1.8, 85: 3.8, 76: 7.5, 56: 12.5, 112: 17.5, 38: 22.5, 125: 27, 137: 27}
EAST, NORTH = 382000, 5818000
red = np.asarray(Image.open(forest / f"{EAST}_{NORTH}.png").convert("RGB"))[:, :, 0]


def measured(x, z):
    e, n = wgs.transform(13.25 + x / 67900, 52.49 - z / 111270, direction="INVERSE")
    col, row = int(e - EAST), int(NORTH + 2000 - n)
    assert 0 < col < 1999 and 0 < row < 1999
    return float(np.median([HEIGHTS[v] for v in red[row - 1:row + 2, col - 1:col + 2].ravel().tolist()]))


line = LineString([(p["x"], p["z"]) for p in json.loads((berlin / "course.json").read_text())["route"]])
rails = [LineString([p[:2] for p in t])
         for t in json.loads((target.parent / "tracks.json").read_text()).values()]
rng = np.random.default_rng(6109)
found = []
for _ in range(6000):
    s, r = rng.uniform(*SPAN), rng.uniform(*BAND)
    if OUTLOOK[0] < s < OUTLOOK[1]:
        continue
    a, b, p = line.interpolate(s - 1), line.interpolate(s + 1), line.interpolate(s)
    length = hypot(b.x - a.x, b.y - a.y)
    x, z = p.x - (b.y - a.y) / length * r, p.y + (b.x - a.x) / length * r
    height = measured(x, z)
    if height < CLOSED or min(t.distance(Point(x, z)) for t in rails) < RAIL:
        continue
    if any(hypot(x - c, z - d) < SPACING for _, c, d, _ in found):
        continue
    found.append((s, x, z, min(height, TALLEST) * rng.uniform(.8, 1)))
rows = [[round(x, 1), round(z, 1), round(h, 1)] for _, x, z, h in sorted(found)]
print(len(rows), "Sträucher bei", [round(s) for s, *_ in sorted(found)])
text = "[\n" + ",\n".join("  " + json.dumps(row) for row in rows) + "\n]\n"
if "--check" in sys.argv:
    assert target.read_text() == text, "saum.json weicht vom Datenbestand ab"
else:
    target.write_text(text)
