"""Find crown groups on occupied patches and sample Berlin relief for the horizon."""
import json
import subprocess
import numpy as np
from scipy.spatial import cKDTree
import shapely as geo
from rasterio.features import rasterize
from rasterio import Affine

from extract import BERLIN, ROOT, CACHE, TMP, Dgm, crowns, forest_data, protected, track

# 8 m grid used only for offline visibility. Solid near roofs are occluders.
ORIGIN = (-7168, -5120)
STEP = 8


def terrain(dgm):
    x, z = np.meshgrid(np.arange(-7168, 5120, STEP), np.arange(-5120, 9216, STEP))
    relief = dgm.height(x, z)
    roofs = []
    for house in json.loads((BERLIN / "havelstadt-footprints.json").read_text()):
        shape = geo.Polygon(house["ring"], house["holes"])
        if shape.area > 95 and house["top"] - house["y"] > 5:
            roofs.append((shape, house["top"] - 3))
    roofs.sort(key=lambda pair: pair[1])
    blocked = rasterize(roofs, out_shape=x.shape, dtype="float32",
                        transform=Affine.translation(-7172, -5124) * Affine.scale(STEP))
    return np.maximum(relief, 0), blocked


def planted():
    for line in (ROOT / "src/grunewald/stands.csv").read_text().splitlines():
        x, z, group = line.split(",")
        for code in group.split():
            if code[4] != "S":
                yield int(x) + int(code[:2], 16)/4, int(z) + int(code[2:4], 16)/4


def reservations():
    return json.loads(subprocess.check_output(["node", ROOT / "tools/fernhain/masks.mjs"]))


def clusters(dgm):
    sites = crowns()
    sites = sites[sites[:, 2] >= 10]
    # The route wraps. Find the closest passage, even if a different side
    # of the lake or the final kilometre is closer than the current view.
    path = track()
    tree = cKDTree(path[::4, :2])
    d = tree.query(sites[:, :2])[0]
    print("Crown maxima", len(sites))
    parts = []
    for low, high, pitch in [(34, 196, 24), (196, 490, 19), (490, 1080, 29), (1080, 3080, 43)]:
        row = sites[(d >= low) & (d < high)]
        x, z, h = row.T
        a, b = np.floor(x/pitch), np.floor(z/pitch)
        # Use a measured maximum near the middle of the cell. An average
        # position can land on roofs or in the river between two banks.
        weight = h - .38 * np.hypot(x - pitch*(a+.5), z - pitch*(b+.5))
        order = np.argsort(-weight, kind="stable")
        _, choice, count = np.unique((a*4096 + b)[order], return_index=True, return_counts=True)
        x, z, h = row[order[choice]].T
        density = np.minimum(1, count * 83 / pitch**2)
        width = np.clip(np.sqrt(count)*11.5, 11, 1.57*pitch)
        parts.append(np.column_stack((x, z, h, width, density)))
    group = np.concatenate(parts)
    group[:, :2] = np.rint(group[:, :2])
    x, z = group[:, :2].T
    dist = cKDTree(path[:, :2]).query(group[:, :2])[0]
    p = geo.points(x, z)
    ok = (dist > 34) & (dist < 3080) & (x > -7110) & (z > -5060)
    # Reserve existing planted centres, the LoD2 footprints, road/rail
    # corridors, tower and the Grunewald sight lines towards the water.
    ok &= cKDTree(list(planted())).query(group[:, :2])[0] > 4
    print("Before masks", len(group), ok.sum())
    ok[protected().query(p, predicate="intersects")[0]] = False
    mask = geo.STRtree([geo.Point(r["x"], r["z"]).buffer(r["radius"] + 2) for r in reservations()])
    ok[mask.query(p, predicate="intersects")[0]] = False
    group = group[ok]
    x, z, h, w, density = group.T
    areas, stands = forest_data(CACHE / "c_hauptbaumarten-374000,5808000,384000,5822000.json")
    pine = np.zeros(len(x), bool)
    i, j = areas.query(geo.points(x, z), predicate="within")
    pine[i] = [max(stands[k][0])[1] == "K" for k in j]
    y = dgm.height(x, z)
    # Keep a generous horizontal lane through the inner corridor. These
    # groups will only be drawn at long range down the road or across a bay.
    # Include rounding of the integer span and the distance between
    # consecutive course samples when bounding the full footprint.
    limit = np.where(dist[ok] < 196, 18, 180)
    w = np.minimum(w, np.floor(2 * (dist[ok] - limit - .1)))
    return np.column_stack((x, z, y, h, w, density, pine, dist[ok]))[y > .15]


if __name__ == "__main__":
    TMP.mkdir(exist_ok=True, parents=True)
    dgm = Dgm(BERLIN / "dgm")
    groups = clusters(dgm)
    print("Screened groups", len(groups))
    dem, roofs = terrain(dgm)
    np.savez(TMP / "groves.npz", groups=groups, dem=dem, roofs=roofs)
