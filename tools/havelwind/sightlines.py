# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "shapely==2.2.0", "pyproj==3.8.0"]
# ///
"""Recheck the proposed Grunewald view corridors against track, DGM1 and LoD2."""
import argparse
import json
from functools import lru_cache
from pathlib import Path

import numpy as np
from pyproj import Transformer
from pyproj.enums import TransformDirection
import shapely as s

# Riding distance and target x, z, height above local water. Inspect a
# wheelhouse, the top of a hull or a rig depending on the riding position.
WINDOWS = [
    (8349, -4280, 3740, 4), (8495, -4210, 3570, 6),
    (9660, -3830, 2580, 4), (9795, -3799, 2486, 1.8), (9950, -3663, 2332, 1.2),
    (13460, -3505, -600, 10), (13720, -3240, -920, 4), (14010, -3180, -1110, 5),
    (14410, -2730, -1320, 4), (14620, -2650, -1380, 4), (14805, -2680, -1590, 5),
    (15135, -2540, -1900, 5), (15300, -2490, -2000, 2), (15410, -2490, -2110, 4),
]
PROJECTION = Transformer.from_crs(25833, 4326, always_xy=True)


@lru_cache(maxsize=6)
def tile(folder, i, j):
    return np.load(folder / f"DGM1_{i*2}_{j*2}.npy", mmap_mode="r")


def relief(folder, x, z):
    east, north = PROJECTION.transform(13.25 + x / 67900, 52.49 - z / 111270,
                                       direction=TransformDirection.INVERSE)
    u, v = east - .5, north - .5
    i, j = np.floor(u).astype(int), np.floor(v).astype(int)

    def sample(a, b):
        return np.array([tile(folder, e//2000, n//2000)[n % 2000, e % 2000]
                         for e, n in zip(a, b)])

    low = sample(i, j)*(1-(u-i)) + sample(i+1, j)*(u-i)
    high = sample(i, j+1)*(1-(u-i)) + sample(i+1, j+1)*(u-i)
    return low*(1-(v-j)) + high*(v-j) - 29.38


def inspect(cache):
    course = json.loads((cache / "course.json").read_text())
    path = np.array([[p["x"], p["z"], p["y"]] for p in course["route"]])
    arc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
    buildings = json.loads((cache / "havelstadt-footprints.json").read_text())
    tree = s.STRtree([s.Polygon(h["ring"], h["holes"]) for h in buildings])
    for m, east, south, height in WINDOWS:
        i = arc.searchsorted(m)
        x, z, y = [np.interp(m, arc, values) for values in path.T]
        dx, dz, _ = path[i] - path[i-1]
        a, b = east-x, south-z
        angle = np.degrees(np.arctan2(b*dx - a*dz, a*dx + b*dz))
        line = s.LineString([(x, z), (east, south)])
        t = np.linspace(0, 1, int(line.length*2)+1)
        ray = (y + 1.57)*(1-t) + height*t
        gap = (ray - relief(cache / "dgm", x+t*a, z+t*b)).min()
        for k in tree.query(line, predicate="intersects"):
            intersection = line.intersection(tree.geometries[k])
            for point in s.points(s.get_coordinates(intersection)):
                gap = min(gap, np.interp(line.project(point, normalized=True), t, ray) - buildings[k]["top"])
        print(f"{m:5} m   ({x:5.0f},{z:5.0f}) → ({east:5},{south:5})   "
              f"{angle:4.0f}°   {line.length:3.0f} m   Δh {gap:5.2f} m")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    inspect(parser.parse_args().cache)
