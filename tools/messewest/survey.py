"""Recheck the architectural anchors against OSM, DGM1 and the Berlin LoD2 cut.

This reads the shared inputs only. No rendered images or raw shapes are exported.
"""
import json
import sys
from functools import lru_cache
from math import floor, hypot
from pathlib import Path

import numpy as np
import osmium
from pyproj import Transformer
from pyproj.enums import TransformDirection
from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon

folder = Path(sys.argv[1])
wgs = Transformer.from_crs(25833, 4326, always_xy=True)
targets = {
    30926247: "Funkturm",
    26547325: "Eingang Süd",
    196694606: "CityCube",
    680746621: "Halle 27",
    681909464: "Tor 27",
    7645926: "AVUS-Tribüne",
    363618854: "S Messe Süd, Fußgängersteg",
    34611092: "AVUS-Turm",
    4706588: "ICC",
}
expected_parts = {
    "DEBE04YY50000FoY",  # entrance
    "DEBE3DaXxt3IZht3", "DEBE3DtPiRVp7XDi", "DEBE3DBRk2GOXBHp",
    "DEBE3Dlw4xgCDHsD", "DEBE3DVjCMgTP1x4",  # CityCube
    "DEBE3Do9xU6xeyzJ", "DEBE3DG3K8qx6Em9", "DEBE3DJgiPSwPqUG",  # hall 27
    "DEBE04AL5by00001", "DEBE04AL5by00000",  # gate
}


def local(lon, lat):
    return (lon - 13.25) * 67900, (52.49 - lat) * 111270


@lru_cache(maxsize=4)
def tile(x0, y0):
    return np.load(folder / f"dgm/DGM1_{x0}_{y0}.npy", mmap_mode="r")


def ground(x, z):
    e, n = wgs.transform(13.25 + x / 67900, 52.49 - z / 111270,
                         direction=TransformDirection.INVERSE)
    col, row = floor(e), floor(n)
    # Numpy arrays are south-to-north, samples lie at half-integer UTM points.
    a, b = local(*wgs.transform(col + .5, row + .5))
    assert hypot(x - a, z - b) < .75
    data = tile(2 * (col // 2000), 2 * (row // 2000))
    return float(data[row % 2000, col % 2000]) - 29.38


class Survey(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.shapes = {}
        self.flags = []

    def node(self, node):
        if 11271847029 <= node.id <= 11271847038 and node.tags.get("man_made") == "flagpole":
            self.flags.append(local(node.location.lon, node.location.lat))

    def way(self, way):
        if way.id in targets:
            self.shapes[way.id] = Polygon([local(p.lon, p.lat) for p in way.nodes])


def audit():
    route = json.loads((folder / "course.json").read_text())["route"]
    line = LineString([(p["x"], p["z"]) for p in [*route, route[0]]])
    discs = json.loads((folder / "messewest-exclusions.json").read_text())
    marks = [(Point(d["x"], d["z"]), d["radius"]) for d in discs]
    footprints = json.loads((folder / "havelstadt-footprints.json").read_text())
    shapes = [Polygon(f["ring"], f["holes"]) for f in footprints]
    tree = STRtree(shapes)
    removed = {footprints[i]["id"]: shapes[i] for point, radius in marks
               for i in tree.query(point, predicate="dwithin", distance=radius)}
    if removed.keys() != expected_parts:
        raise ValueError(f"Abweichende LoD2-Treffer: {removed.keys() ^ expected_parts}")
    print(f"{len(removed)} von {len(footprints)} LoD2-Grundrissen ersetzt")
    survey = Survey()
    survey.apply_file(str(folder / "berlin-west.osm.pbf"), locations=True)
    for way, name in targets.items():
        poly = survey.shapes[way]
        rect = poly.minimum_rotated_rectangle.exterior.coords
        a, b = sorted(hypot(x1-x2, z1-z2) for (x1, z1), (x2, z2) in zip(rect[:2], rect[1:3]))
        print(f"{name:28} {a:5.1f} × {b:5.1f} m · Abstand zur Linie {poly.distance(line):5.1f} m")
    assert len(survey.flags) == 10
    print("Masten [x, z] =", [[round(x, 2), round(z, 2)] for x, z in sorted(survey.flags)])
    for p, r in marks:
        if not any(poly.covers(p) for key, poly in survey.shapes.items()
                   if key not in (34611092, 4706588)) and not any(
                   poly.covers(p) for poly in removed.values()):
            raise ValueError(f"Ungültiger Anker {p}")
        print(f"({p.x:6.1f}, {p.y:7.1f}) r={r} DGM1 {ground(p.x, p.y):5.2f}")


if __name__ == "__main__":
    audit()
