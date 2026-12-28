# /// script
# requires-python = ">=3.12"
# dependencies = [
#   "numpy==2.5.5", "osmium==4.4.0", "pyproj==3.8.0",
#   "scipy==1.18.1", "shapely==2.2.0",
# ]
# ///
"""Check the TypeScript JSON on stdin against the local surveys, without writing."""

import argparse
import json
import sys
from pathlib import Path

import numpy as np
import osmium
import shapely
from shapely import LineString, Polygon

from generate import CACHE, project, read_osm, stations, terrain
from itinerary import HAVEL, LAKE


def motorway_distance(pbf, line):
    ways = (
        osmium.FileProcessor(pbf)
        .with_locations()
        .with_filter(osmium.filter.EntityFilter(osmium.osm.WAY))
        .with_filter(osmium.filter.TagFilter(("highway", "motorway"), ("highway", "motorway_link")))
    )
    return min(line.distance(LineString([project(n) for n in w.nodes])) for w in ways)


def check(course, cache, footprints):
    pbf = cache / "berlin-west.osm.pbf"
    nodes, coords, shapes = read_osm(pbf)
    axis = LineString([coords[n] for n in nodes + [nodes[0]]])
    xyz = np.array([(p["x"], p["z"], p["y"]) for p in course["route"]])
    loop = np.vstack([xyz, xyz[0]])
    line = LineString(loop[:, :2])
    if not line.is_ring:
        raise ValueError("Self-intersection")
    s = stations(loop)
    rise = np.diff(loop[:, 2])
    grade = rise * 100 / np.linalg.norm(np.diff(loop[:, :2], axis=0), axis=1)
    print(
        f"{s[-1]:.2f} m, ascent {rise.clip(min=0).sum():.2f} m, grade {grade.min():+.2f} to {grade.max():+.2f} %"
    )

    lateral = shapely.distance(axis, shapely.points(xyz[:, :2]))
    road = motorway_distance(pbf, line)
    shore = min(line.distance(shapes[i]) for i in [*HAVEL, LAKE])
    print(f"To OSM axis: P95 {np.percentile(lateral,95):.2f}, max {lateral.max():.2f} m")
    print(f"Minimum separation: motorway axes {road:.2f} m, water {shore:.2f} m")
    if road < 10 or shore < 6 or np.percentile(lateral, 95) > 3 or lateral.max() > 20:
        raise ValueError("Review road alignment")

    residual = xyz[:, 2] - terrain(cache / "dgm", xyz)
    ground = np.ones(len(xyz), dtype=bool)
    for span in course["spans"]:
        # Allow for differences in floating-point accumulation by Path and NumPy.
        deck = (s[:-1] >= span["from"] - 1e-5) & (s[:-1] <= span["to"] + 1e-5)
        ground[deck] = False
        lift = residual[deck].max()
        print(f"{span['name']}: up to {lift:.2f} m above DGM1")
        if lift < 3 or np.max(np.abs(grade[deck])) > 2:
            raise ValueError(f"Check deck: {span['name']}")
    median, p95, peak = np.percentile(np.abs(residual[ground]), [50, 95, 100])
    print(
        f"DGM1 outside spans ({ground.sum()} points): median {median:.3f}, P95 {p95:.3f}, max {peak:.3f} m"
    )
    if p95 > 0.25 or peak > 1.8:
        raise ValueError("Review vertical alignment")

    if footprints:
        buildings = json.loads(footprints.read_text(encoding="utf-8"))
        nearest, key = min(
            (line.distance(Polygon(b["ring"], b["holes"])), b["id"]) for b in buildings
        )
        print(f"Closest of {len(buildings)} LoD2 footprints: {nearest:.2f} m ({key})")
        if nearest < 5:
            raise ValueError("Review clearance")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=CACHE)
    parser.add_argument("--footprints", type=Path, help="optional havelstadt-footprints.json")
    args = parser.parse_args()
    check(json.load(sys.stdin), args.cache, args.footprints)
