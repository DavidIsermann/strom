"""Audit the two committed tables against the full and lightweight city and the sight windows."""
import json
import sys

import numpy as np
import shapely as geo
from scipy.spatial import cKDTree

from extract import BERLIN, DEST, ROOT, track
from groves import planted, reservations

sys.path.insert(0, str(ROOT / "tools/havelwind"))
from sightlines import WINDOWS


def locations():
    for line in (DEST / "groves.csv").read_text().splitlines():
        ox, oz, group = line.split(",")
        for code in group.split():
            yield (int(ox) + int(code[:2], 16), int(oz) + int(code[2:4], 16),
                   int(code[6:8], 16)/2, int(code[8]) >= 4)


def check():
    route = track()
    path = geo.LineString(route[:, :2])
    arc = np.cumsum([0, *np.linalg.norm(np.diff(route, axis=0), axis=1)])
    city = json.loads((BERLIN / "havelstadt-footprints.json").read_text())
    lite = json.loads((ROOT / "src/havelstadt/lite.json").read_text())
    original = [geo.Polygon(obj["ring"], obj["holes"]) for obj in city]
    original += [geo.Polygon(np.reshape(b[2:], (-1, 2)) / 10) for b in lite]
    original.append(geo.Point(1910.5, -1671.6).buffer(32))
    near = geo.STRtree(original)
    new = json.loads((DEST / "roofs.json").read_text())
    shapes = [geo.Polygon(np.reshape(r[3:], (-1, 2))) for r in new]
    assert len(shapes) == 310 and geo.is_valid(shapes).all()
    assert near.query(shapes, predicate="intersects").size == 0
    far = geo.STRtree(shapes)
    for i, j in far.query(shapes, predicate="intersects").T:
        if i < j:
            assert shapes[i].intersection(shapes[j]).area <= .01
    clearance = geo.distance(path, shapes).min()
    assert clearance > 600
    print(f"{len(city)} full, {len(lite)} lite, {len(new)} far. Min. footprint margin {clearance:.2f} m")
    sites = np.array([[r["x"], r["z"], r["radius"]] for r in reservations()])
    ids, distances = far.query_nearest(geo.points(sites[:, :2]), return_distance=True)
    margin = (distances - sites[ids[0], 2]).min()
    assert margin > 0
    print(f"{len(sites)} reserved sites. Min. roof clearance {margin:.2f} m")

    x, z, radius, inner = np.array(list(locations())).T
    xy = np.column_stack((x, z))
    assert far.query(geo.points(xy), predicate="within").size == 0
    separation = cKDTree(list(planted())).query(xy)[0].min()
    assert separation > 4 and len(set(map(tuple, xy))) == len(x) == 17200
    print(f"Min. separation from Grunewald centres {separation:.2f} m")
    # Test the entire rotating width, even transparent portions, in plan.
    # No vertical assumption about terrain, cabins, deck heights or foliage.
    for m, east, south, _ in [*WINDOWS, (11165, -3616.85, 1314.08, 0)]:
        eye = np.array([np.interp(m, arc, values) for values in route.T[:2]])
        line = geo.LineString([eye, (east, south)])
        active = (inner == 0) | (np.linalg.norm(xy-eye, axis=1) > 480)
        intersect = geo.distance(geo.points(xy[active]), line) <= radius[active]
        assert not intersect.any() and not far.query(line, predicate="intersects").size, m
    print(f"Clear sight lines: {len(WINDOWS)} Havelwind and Grunewaldturm")


if __name__ == "__main__":
    check()
