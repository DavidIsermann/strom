"""Measure the distance from all packed triangles to the unsimplified ride line."""

import gzip
import json
import struct

import numpy as np
import shapely

from survey import MODEL, CACHE


def projected_tiles(bundle):
    magic, n_tiles, size, light = struct.unpack("<4sIII", bundle.read(16))
    if magic != b"NCT1":
        raise ValueError("Invalid NCT1")
    bundle.read(36 * size * size * 4 + light * light)
    for _ in range(n_tiles):
        x, z, parts, vertices, elements = struct.unpack("<iiIII", bundle.read(20))
        bundle.read(20 * parts)
        xyz = np.frombuffer(bundle.read(vertices * 6), dtype="<i2").reshape(-1, 3)
        bundle.read(vertices * 18)
        idx = np.frombuffer(bundle.read(elements * 4), dtype="<u4").reshape(-1, 3)
        xz = (xyz[:, [0, 2]] * 0.02 + [x, z])[idx]
        shapes = shapely.polygons(xz)
        vertical = shapely.area(shapes) < 1e-8
        shapes[vertical] = shapely.linestrings(xz[vertical])
        yield shapes


def verify():
    data = json.loads((CACHE / "course.json").read_text())
    line = np.array([[p["x"], p["z"]] for p in data["route"]])
    segments = shapely.linestrings(np.stack([line, np.roll(line, -1, axis=0)], axis=1))
    tree = shapely.STRtree(segments)
    minimum = float("inf")
    count = 0
    with gzip.open(MODEL, "rb") as file:
        for triangles in projected_tiles(file):
            count += len(triangles)
            _, distances = tree.query_nearest(triangles, max_distance=10, return_distance=True)
            if len(distances):
                minimum = min(minimum, distances.min())
    assert count > 0 and minimum >= 3.8
    nearest = f"{minimum:.3f}" if minimum <= 10 else ">10"
    print(f"{count} triangles before exclusions, minimum separation {nearest} m")


if __name__ == "__main__":
    verify()
