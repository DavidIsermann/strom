"""Thin measured crowns for the two budgets of the Rhine north circuit."""
from collections import Counter, defaultdict
import json
from pathlib import Path
import sys

import numpy as np
import shapely as sh

from sources import WORK, OUT


def xy(point):
    return point["x"], point["z"]


def vistas(course):
    """Clear the sweep of the view as the rider passes, including crown width."""
    places = {p["name"]: xy(p["point"]) for p in course["landmarks"]}
    spans = {b["name"]: list(map(xy, b["pylons"])) for b in course["bridges"]}
    arena = places["MERKUR SPIEL-ARENA"]
    a44 = spans["Flughafenbrücke"]
    steel = spans["Rheinbrücke Uerdingen"]
    xyz = np.asarray([[p["x"], p["y"], p["z"]] for p in course["route"]])
    along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(xyz, axis=0), axis=1))]

    def fan(start, end, *targets):
        # Distances in metres on the smoothed course, including bends in the ramps.
        section = xyz[(along >= start) & (along <= end)][:, [0, 2]]
        return sh.MultiPoint(np.vstack((section, targets))).convex_hull.buffer(14)

    return sh.union_all([
        # Stockum, looking inland on both legs.
        fan(1300, 1980, (arena[0]-108, arena[1]), (arena[0]+108, arena[1])),
        fan(4000, 4690, *a44),
        fan(30600, 31450, *a44),
        # Krefeld, including the tank farm, mills, swing bridge and quay crane.
        fan(14060, 14920, (-6327, -11553)),
        fan(15000, 15950, (-6432, -12097)),
        fan(16100, 16740, (-7535, -12580)),
        fan(16450, 16740, (-7643, -13055)),
        fan(16500, 17980, *steel),
        fan(18800, 19180, *steel),
        # Across from the industrial peninsula on the way back.
        fan(20950, 21850, (-6432, -12097)),
        fan(25580, 26030, places["St. Remigius"]),
        fan(27980, 28280, places["St. Suitbertus"]),
        fan(28020, 28470, places["Kaiserpfalz"]),
    ])


def select(course, data):
    x, z, h, shoulder, green, d = (data[key] for key in ("x", "z", "h", "shoulder", "green", "distance"))
    mapped, row, wood, scrub, hedge, open_field, industrial = (
        data[key] for key in ("mapped", "row", "wood", "scrub", "hedge", "meadow", "industrial"))
    # Corroborate the aerial photo with OSM cover. Suppress masts, roof
    # edges and parked vehicles, especially on the harbour peninsula.
    low = (h < 5.4) | ((h < 7.5) & (scrub | hedge))
    green_enough = ((green > 6) | ((wood | row | scrub | hedge) & (green > .5)) | mapped)
    valid = (green_enough & ((shoulder > .19*h) | mapped | row)
             & (~industrial | ((green > 11) & (shoulder > .42*h)))
             & (~open_field | (h > 7) | hedge | scrub | (green > 12))
             & (~low | ((d < 95) & (d > 7.4) & (scrub | hedge | (green > 9)))))
    # Tall crowns in the floodplains and columns of trees aligned on the
    # dikes take the slender form. This models habit, not botanical species.
    poplar = ((h > 26) | ((h > 17) & row)
              | ((h > 16) & (x < -3530) & (x > -4300) & (z < -3520) & (z > -4910) & (d < 32))
              | ((h > 16) & (x < -3000) & (z < -6700) & (z > -10500) & (d < 58))
              | ((h > 19) & (x > -4050) & (z < -5740) & (z > -7440) & (d < 90)))
    kind = np.where(low, "bush", np.where(poplar, "poplar", "plane"))
    height = np.where(low, np.clip(.55*h, 1, 3.1),
                      np.where(poplar, np.clip(.84*h, 14, 29), np.clip(.86*h, 7.5, 20)))
    water = sh.Polygon(list(map(xy, course["eastBank"] + course["westBank"][::-1])))
    blocked = [vistas(course), water.buffer(4)]
    blocked.extend(sh.Polygon(list(map(xy, ring))).buffer(4) for ring in course["basins"])
    for bridge in course["bridges"]:
        width = {"Flughafenbrücke": 34, "Drehbrücke": 15, "Rheinbrücke Uerdingen": 26}[bridge["name"]]
        blocked.append(sh.LineString(list(map(xy, bridge["points"]))).buffer(width))
    mask = sh.union_all(blocked)
    sh.prepare(mask)
    valid &= ~sh.intersects_xy(mask, x, z)

    # Suppress weaker local maxima. Increase spacing in the distance and
    # leave room for the wide plane crowns, especially along open fields.
    spacing = np.where(low, 3.7, np.where(poplar, 8, 8.5 + .21 * height))
    spacing[mapped | row] = 8.3
    spacing += np.clip((d - 70) / 28, 0, 10)
    score = 35*mapped + 12*row + 6*hedge + 2*wood + .4*h + np.minimum(green, 20)*.4
    cells = defaultdict(list)
    result = []
    for i in np.argsort(-score, kind="stable"):
        if not valid[i]:
            continue
        a, b = int(x[i]), int(z[i])
        key = a // 24, b // 24
        neighbours = (j for cx in range(key[0]-1, key[0]+2) for cz in range(key[1]-1, key[1]+2)
                      for j in cells.get((cx, cz), ()))
        if any((x[j]-a)**2 + (z[j]-b)**2 < ((spacing[i]+spacing[j])*.5)**2 for j in neighbours):
            continue
        cells[key].append(i)
        result.append((a, b, str(kind[i]), round(10*height[i]), d[i]))
    return sorted(result, key=lambda p: (p[1], p[0]))


def write(path, records):
    with path.open("w") as out:
        print("x,z,kind,height_dm", file=out)
        for x, z, kind, height, _ in records:
            print(x, z, kind, height, sep=",", file=out)
    print(path, len(records), "sites", Counter(r[2] for r in records))


if __name__ == "__main__":
    course = json.loads(Path(sys.argv[1]).read_text())
    plan = select(course, np.load(WORK / "crowns.npz"))
    OUT.mkdir(exist_ok=True, parents=True)
    # Keep the tall silhouettes visible on the opposite dike even without the cache.
    base, extra = [], []
    for site in plan:
        (base if site[4] < 135 or site[2] == "poplar" else extra).append(site)
    write(Path("src/nordgruen/sites.csv"), base)
    write(OUT / "groves.csv", extra)
