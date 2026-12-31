"""Compare ridges and roof shapes with the official LoD2 model.

A model file is either a stadt.bin, a buildings.json with surveyed heights or the
earlier one with estimated storeys. Everything is measured in absolute heights.
"""

import argparse
import gzip
import json
import struct
from pathlib import Path

import numpy as np
import shapely
from shapely import STRtree

from ground import Ground
from amend import survey
from lod2 import loop

REACH = 260


def estimated(row, ground):
    """Ridge of the earlier houses, as built by the old house() in town.ts and lakeTown.ts."""
    height, kind, *flat = row
    p = np.array(flat).reshape(-1, 2) / 10
    edges = np.roll(p, -1, axis=0) - p
    a, b = edges[np.argmax((edges**2).sum(1))]
    cross = p @ (np.array([-b, a]) / np.hypot(a, b))
    rise = 0 if kind == 0 else min(np.ptp(cross) * 0.27, 8 if kind == 2 else 4.7)
    return p, float(ground(*p.T).max()) + 0.21 + height / 10 + rise, rise > 0.3


def outlines(file, ground):
    data = json.loads(file.read_text())
    # Seentour ridges can lie below the local zero (100 m NHN).
    surveyed = "LoD2" in data["attribution"]
    for row in data["buildings"]:
        if surveyed:
            yield np.array(row[4:]).reshape(-1, 2) / 10, row[1] / 10, row[2] % 10 != 0
        else:
            yield estimated(row, ground)


def bundle(file):
    """Centre and highest corner of the walls and roofs of every packed building part."""
    data = gzip.decompress(file.read_bytes())
    _, count, size, light = struct.unpack_from("<4sIII", data)
    at = 16 + 36 * size * size * 4 + light * light
    for _ in range(count):
        _, _, parts, vertices, indices = struct.unpack_from("<iiIII", data, at)
        info = [struct.unpack_from("<hhIIII", data, at + 20 + 20 * k) for k in range(parts)]
        at += 20 + 20 * parts
        y = np.frombuffer(data, "<i2", 3 * vertices, at).reshape(-1, 3)[:, 1] / 50
        index = np.frombuffer(data, "<u4", indices, at + 24 * vertices)
        at += 24 * vertices + 4 * indices
        first = 0
        for x, z, _, core, detail, _ in info:
            yield x, z, float(y[index[first : first + core]].max())
            first += core + detail


def report(name, rows):
    rows = np.array(rows, float)
    for label, chosen in (("all", rows), ("< 20 m", rows[rows[:, 0] < 20])):
        off = np.abs(chosen[:, 1])
        print(
            f"{name:22} {label:7} n={len(off):5}  median {np.median(off):5.2f} m  "
            f"P95 {np.percentile(off, 95):5.2f} m  over 3 m {100 * (off > 3).mean():5.1f} %"
        )
    flat = rows[rows[:, 2] == 1]
    if rows.shape[1] > 3:
        print(f"{name:22} flat in LoD2, pitched here: {100 * flat[:, 3].mean():.0f} % of {len(flat)}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument("work", type=Path)
    parser.add_argument("models", type=Path, nargs="+")
    parser.add_argument("--seentour", action="store_true")
    args = parser.parse_args()
    ground = Ground(args.work / "ground.bin")
    line = loop(args.seentour)
    if args.seentour:
        from lake_city import buildings
        solids = buildings(args.cache, args.work, line)
    else:
        solids = survey(args.cache, args.work / "lod2")
    shapes = [shapely.force_2d(s.footprint) for s in solids]
    tree = STRtree(shapes)
    centres = {}
    for s, shape in zip(solids, shapes):
        c = shape.centroid
        centres.setdefault((round(c.x), round(c.y)), []).append(s)
    for file in args.models:
        rows = []
        if file.suffix == ".bin":
            for x, z, top in bundle(file):
                # A centre exactly between two metres may round either way.
                same = [s for i in (-1, 0, 1) for j in (-1, 0, 1) for s in centres.get((x + i, z + j), [])]
                s = min(centres.get((x, z)) or same, key=lambda s: abs(s.top - top))
                if s.distance < REACH and s.footprint.area >= 32:
                    rows.append((s.distance, top - s.top, s.roof_type == 1000))
        else:
            merged = "LoD2" not in file.read_text()[:200]
            for points, ridge, pitched in outlines(file, ground):
                plot = shapely.make_valid(shapely.Polygon(points))
                d = plot.distance(line)
                if d > REACH or plot.area < 32:
                    continue
                same = [
                    solids[i]
                    for i in tree.query(plot, predicate="intersects")
                    if plot.intersection(shapes[i]).area > 0.3 * min(plot.area, shapes[i].area)
                    and shapes[i].area > 12
                ]
                if not same:
                    continue
                main = max(same, key=lambda s: plot.intersection(shapely.force_2d(s.footprint)).area)
                # The old outlines merge parts, the new ones keep every part apart.
                top = max(s.top for s in same) if merged else main.top
                rows.append((d, ridge - top, main.roof_type == 1000, pitched))
        report(file.stem, rows)
