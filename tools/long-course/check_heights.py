"""Compare the simulated road and deck profiles with local DGM1 and DOM1 tiles."""

import argparse
import json
from pathlib import Path
import sys

import numpy as np
from pyproj import Transformer
import rasterio

CACHE = Path.home() / ".cache"
DEFAULTS = [CACHE / "fernkurs/nrw", CACHE / "rheinkurs", CACHE / "strom-relief/nrw"]
UTM = Transformer.from_crs(4326, 25832, always_xy=True)


def sample(directories, product, x, z):
    east, north = UTM.transform(6.77 + x / 69700, 51.23 - z / 111250)
    tx, ty = east.astype(int) // 1000, north.astype(int) // 1000
    values = np.full(x.shape, np.nan)
    for i, j in sorted(set(zip(tx.ravel(), ty.ravel()))):
        pattern = f"{product}_32_{i}_{j}_1_nw_*.tif"
        files = [file for directory in directories for file in directory.glob(pattern)]
        if not files:
            raise FileNotFoundError(f"Missing tile {pattern}")
        match = (tx == i) & (ty == j)
        with rasterio.open(files[0]) as src:
            rows, cols = rasterio.transform.rowcol(src.transform, east[match], north[match])
            values[match] = src.read(1, masked=True).filled(np.nan)[rows, cols]
    return values


def geometry(points):
    xyz = np.array([[p["x"], p["z"], p["y"]] for p in points])
    distance = np.cumsum(np.linalg.norm(np.diff(xyz, axis=0), axis=1))
    return np.r_[0, distance], xyz.T


def report(name, delta):
    median, p95 = np.nanpercentile(np.abs(delta), [50, 95])
    print(f"{name:25} n={np.isfinite(delta).sum():5d}   median={median:.2f} m   p95={p95:.2f} m")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("tiles", nargs="*", type=Path, default=DEFAULTS)
    dirs = parser.parse_args().tiles
    course = json.load(sys.stdin)
    north, nhn = np.array(course["waterProfile"]).T

    s, xyz = geometry(course["route"])
    ground = np.ones(s.shape, dtype=bool)
    for span in course["spans"]:
        ground &= (s < span["from"] - 1e-6) | (s > span["to"] + 1e-6)
    x, z, y = xyz[:, ground]
    report("DGM1", sample(dirs, "dgm1", x, z) - np.interp(-z, north, nhn) - y)

    # Off-axis samples exclude the central pylons. Vehicles, cables and
    # returns from the water below the bridge can still affect the DOM.
    for bridge in course["bridges"]:
        s, xyz = geometry(bridge["points"])
        stations = np.arange(5, s[-1] - 5, 4)
        x, z, y = [np.interp(stations, s, column) for column in xyz]
        dx, dz = np.gradient(x), np.gradient(z)
        across = [-8, -6, -4, 4, 6, 8] if bridge["name"] == "Flughafenbrücke" else [-3, -2, 0, 2, 3]
        offsets = np.array(across)[:, None] / np.hypot(dx, dz)
        readings = sample(dirs, "dom1", x - dz * offsets, z + dx * offsets)
        report(bridge["name"], np.nanmedian(readings, axis=0) - np.interp(-z, north, nhn) - y)


if __name__ == "__main__":
    main()
