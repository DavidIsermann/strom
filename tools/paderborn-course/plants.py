# /// script
# requires-python = ">=3.12"
# dependencies = ["osmium==4.4.0", "numpy==2.5.5", "scipy==1.18.1", "rasterio==1.5.2", "pyproj==3.8.0", "shapely==2.2.0", "pillow==13.0.0"]
# ///
"""Turn the measured crowns into the planting plan of the app, src/paderborn/trees.json.

Every plant stands for one crown in DOM1 minus DGM1. Nothing is scattered. Reads crowns.npz and
cover.npz from the work folder.
"""

import argparse
import json
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import shapely as geo
from scipy.spatial import cKDTree

from cover import BUILT, CELL, FIELD, PAVED, WATER, WOOD, X, Z
from crossing import crossing
from survey import ROOT
from survey_tiles import footprints, local, mapped, names, track

TARGET = ROOT / "src/paderborn/trees.json"
DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz"
BLOCK = 128  # metres. Offsets inside a block take two base 36 digits in decimetres.

# Free width beside the riding line. Spectators stand 5.5 to 6.3 m away from it. The app
# tests the same limits again (src/paderborn/vegetation/plan.ts).
TRUNK = 7.1
SAPLING = 7.6
SHRUB = (6.2, 1.25)  # metres, plus this share of the height
WALL = 0.7  # metres between a stem and a wall
SHIFT = 5.5  # farthest move of a crown that hangs over the road
CARRY = 1 / 0.34765625  # metres between two places where a tree stays visible longest
CARRY_FROM = 30  # metres. Trees further away than this move there, see carry().
FULL = 120  # every crown up to here, thinned out in the woods behind

CONIFERS = {"Pinus", "Picea", "Abies", "Larix", "Taxus", "Thuja", "Pseudotsuga", "Chamaecyparis", "Cedrus", "Metasequoia"}
AVENUE = {"Tilia", "Platanus", "Acer", "Aesculus", "Quercus", "Liquidambar", "Corylus", "Robinia"}


def height_need(kind, h):
    """Distance from the riding line to the middle of a plant."""
    if kind in "SH":
        return SHRUB[0] + SHRUB[1] * h
    return SAPLING if h < 11 else TRUNK


def carry(x, z):
    """As in src/paderborn/vegetation/plan.ts: the app moves a broadleaf tree by up to 1.44 m."""
    seed = x * 0.34765625 + z * 0.12890625
    return x + (np.modf(0.95 - (seed - np.floor(seed)) + 0.5)[0] - 0.5) * CARRY


class Route:
    def __init__(self, line):
        self.points = line
        self.lines = geo.linestrings(np.stack([line, np.roll(line, -1, axis=0)], axis=1))
        self.tree = geo.STRtree(self.lines)

    def nearest(self, xy):
        i = self.tree.nearest(geo.points(xy))
        a, b = self.points[i], self.points[(i + 1) % len(self.points)]
        d = b - a
        t = np.clip(((xy - a) * d).sum(1) / (d * d).sum(1), 0, 1)
        foot = a + d * t[:, None]
        away = xy - foot
        gap = np.linalg.norm(away, axis=1)
        normal = np.column_stack((-d[:, 1], d[:, 0])) / np.linalg.norm(d, axis=1)[:, None]
        away = np.where(gap[:, None] > 0.4, away / np.maximum(gap, 1e-6)[:, None], normal)
        return gap, foot, away


def surveyed(cache, cover):
    """Mapped trees with their genus, rows, hedges and the ground a stem cannot stand on."""
    trees, rows, hedges, blocked = [], [], [], []
    inner = lambda shape: geo.transform(shape, lambda p: np.column_stack(local(*p.T)))
    from crowns import ROADS

    for tags, shape in mapped(cache):
        road = tags.get("highway")
        if tags.get("natural") == "tree" and shape.geom_type == "Point":
            genus = (tags.get("genus") or tags.get("species") or tags.get("taxon") or "").split(" ")[0]
            genus = {"birch": "Betula", "oak": "Quercus"}.get(genus, genus)
            leaf = tags.get("leaf_type")
            trees.append((*local(*shape.coords[0]), genus, leaf))
        elif tags.get("natural") == "tree_row":
            rows.append(inner(shape))
        elif tags.get("barrier") == "hedge":
            hedges.append(inner(shape))
        elif road in ROADS and shape.geom_type == "LineString" and tags.get("tunnel") in (None, "no"):
            blocked.append(inner(shape).buffer(ROADS[road] - 0.4))
        elif tags.get("railway") in ("rail", "siding") and shape.geom_type == "LineString" and tags.get("tunnel") in (None, "no"):
            blocked.append(inner(shape).buffer(2.6, cap_style="flat"))
        elif "building" in tags and "Polygon" in shape.geom_type:
            blocked.append(inner(shape).buffer(WALL))
    seen = set()
    for e, n in names(cache, "dom"):
        for shape in footprints(cache, e, n):
            key = tuple(np.round(shape.bounds, 1))
            if key not in seen:
                seen.add(key)
                blocked.append(inner(shape).buffer(WALL))
    # The houses as drawn. Some were added after LoD2, see tools/paderborn-city/amend.py
    for row in json.loads((ROOT / "src/paderborn/buildings.json").read_text())["buildings"]:
        blocked.append(geo.Polygon(np.array(row[4:]).reshape(-1, 2) / 10).buffer(0).buffer(WALL))
    # The app keeps this distance from the junctions and tracks as well, see `exclusions` there.
    site = crossing()
    for name, margin in (("road", 4), ("island", 4), ("deck", 4), ("track", 4.4), ("water", 2.4)):
        blocked += geo.get_parts(site[name].buffer(margin)).tolist()
    # The two motorways on their decks
    for deck in json.loads((ROOT / "src/paderborn-course/data.json").read_text())["overpasses"]:
        blocked += [geo.LineString(np.array(axis)[:, :2] / 10).buffer(6.5, cap_style="flat") for axis in deck["axes"]]
    streets = json.loads((ROOT / "src/paderborn/streets.json").read_text())["streets"]
    for width, *coords in streets:
        blocked.append(geo.LineString(np.array(coords).reshape(-1, 2) / 10).buffer(width / 2 + 0.4))
    return trees, rows, hedges, geo.STRtree(blocked)


def at(cover, xy):
    i = np.clip(((xy[:, 1] - Z) / CELL).astype(int), 0, cover.shape[0] - 1)
    j = np.clip(((xy[:, 0] - X) / CELL).astype(int), 0, cover.shape[1] - 1)
    return cover[i, j]


def beside(shapes, xy, distance):
    mask = np.zeros(len(xy), bool)
    if shapes:
        mask[geo.STRtree(shapes).query(geo.points(xy), predicate="dwithin", distance=distance)[0]] = True
    return mask


def select(crowns, cover, trees, rows):
    """Species and thinning of everything from four metres."""
    x, z, h, w, green, gaps, light, far = crowns.T
    xy = crowns[:, :2].copy()
    cell = at(cover, xy)
    wood = cell == WOOD
    # Dormers, chimneys and cranes are small, high and never green.
    seen = np.isfinite(green) & (light > 1)
    ok = ~seen | (green > 0.075) | ((green > 0.02) & (w > 5.5)) | (wood & (green > -0.02) & (w > 4))
    ok &= w > 2.6
    genus = np.full(len(x), "", object)
    leaf = np.full(len(x), "", object)
    nodes = np.array([t[:2] for t in trees])
    # Assign each mapped tree to the nearest crown, nearest pairs first.
    d, i = cKDTree(xy[ok]).query(nodes)
    index = np.flatnonzero(ok)[i]
    known = np.zeros(len(x), bool)
    for k in np.argsort(d):
        if d[k] > 4.5:
            break
        if not known[index[k]]:
            known[index[k]] = True
            xy[index[k]] = nodes[k]
            genus[index[k]], leaf[index[k]] = trees[k][2] or "", trees[k][3] or ""
    row = beside(rows, xy, 4)
    # Local crowding tells an inner forest tree from one at the edge that everybody sees.
    near, who = cKDTree(xy[ok]).query(xy, k=20, distance_upper_bound=24)
    points = np.vstack([xy[ok], [np.inf, np.inf]])[who] - xy[:, None]
    sector = np.floor(np.arctan2(points[..., 1], points[..., 0]) / (np.pi / 3)).astype("f4")
    real = np.isfinite(near) & (near > 0.1)
    inside = np.all([((sector == k) & real).any(1) for k in range(-3, 3)], axis=0)
    kind = np.full(len(x), "L", "U1")
    needles = (gaps <= 0.025) & (light < 72) & (h > 11) & wood & seen
    # One dark crown proves little. Needles need a neighbour of the same sort.
    if needles.any():
        support = cKDTree(xy[needles]).query_ball_point(xy, 9, return_length=True)
        needles &= support >= 3
    kind[needles] = "K"
    # A column poplar is slim and stands clear of anything higher. Splinters of a wide crown do not.
    slender = (h > 15) & (h / np.maximum(w, 1) > 3.6) & ~inside & ~needles & ok
    close = cKDTree(xy[ok]).query(xy[slender], k=6)
    slender[np.flatnonzero(slender)[((close[0] < 6.5) & (h[ok][close[1]] > h[slender][:, None] + 0.5)).any(1)]] = False
    kind[slender] = "P"
    urban = np.isin(cell, (PAVED, BUILT))
    kind[~wood & ~slender & (h >= 11) & (row | (known & urban)) & (kind == "L")] = "T"
    kind[np.isin(genus, list(AVENUE)) & (h >= 11) & ~wood] = "T"
    kind[np.isin(genus, ["Betula"])] = "B"
    kind[np.isin(genus, list(CONIFERS)) | (leaf == "needleleaved")] = "K"
    kind[(genus == "Populus") & (h / np.maximum(w, 1) > 2.6)] = "P"
    # Trees at the edge of a wood and in the open carry the view. The app keeps them visible longer.
    kind[(kind == "L") & inside & (far > 30)] = "I"
    # Reproducible thinning. A fraction derived from the position never changes with the order.
    dice = np.modf(np.abs(np.sin(x * 12.9898 + z * 78.233)) * 43758.5453)[0]
    chance = np.where(inside, np.clip(FULL / far, 0, 1) ** 2.1, np.clip(330 / far, 0, 1) ** 1.6)
    chance[known | (far < FULL)] = 1
    ok &= dice < chance
    ok &= ~(cell == WATER) | (far < FULL)
    return ok, xy, kind, known, inside


def low(shrubs, cover, hedges, tall):
    x, z, h, share, green, far = shrubs.T
    xy = shrubs[:, :2]
    cell = at(cover, xy)
    hedge = beside(hedges, xy, 1.8)
    friends = cKDTree(xy).query_ball_point(xy, 4.2, return_length=True)
    ok = np.where(np.isfinite(green), green, 0) > np.where(hedge, 0.0, 0.055)
    ok &= hedge | ~np.isin(cell, (PAVED, BUILT, WATER))
    ok &= (cell != FIELD) | (friends >= 4)
    ok &= hedge | (friends >= 2) | (share >= 9)
    ok &= cKDTree(tall).query(xy)[0] > 1.6
    kind = np.where(cell == WOOD, "S", "H")
    return ok & (h <= 4.6), kind, hedge


def settle(route, blocked, table, alme):
    """Move stems out of the road, streets, houses and the river. Drop what finds no place."""
    placed, grid = [], defaultdict(list)
    xy = np.array([row[:2] for row in table], float)
    need = np.array([height_need(row[3], row[2]) + 0.2 for row in table])
    moved = np.zeros(len(table))
    for _ in range(4):
        gap, foot, away = route.nearest(xy)
        short = gap < need
        step = np.where(short, need - gap, 0)
        xy += away * step[:, None]
        moved += step
        # Out of a street or a wall by the shortest way.
        points = geo.points(xy)
        hit, which = blocked.query(points, predicate="intersects")
        first = dict(zip(hit[::-1].tolist(), which[::-1].tolist()))
        for i, j in first.items():
            shape = blocked.geometries[j]
            edge = shape.exterior if shape.geom_type == "Polygon" else shape.boundary
            near = edge.interpolate(edge.project(points[i]))
            v = np.array([near.x, near.y]) - xy[i]
            size = np.hypot(*v)
            xy[i] += v * (1 + 0.15 / max(size, 0.15))
            moved[i] += size
        wet = geo.distance(geo.points(xy), alme)
        for i in np.flatnonzero(wet < 4.2):
            near = alme.interpolate(alme.project(geo.Point(xy[i])))
            v = xy[i] - [near.x, near.y]
            size = max(np.hypot(*v), 0.05)
            xy[i] += v / size * (4.3 - size)
            moved[i] += 4.3 - size
    gap = route.nearest(xy)[0]

    def clear(points):
        free = np.ones(len(points), bool)
        free[blocked.query(geo.points(points), predicate="intersects")[0]] = False
        return free

    xy = xy.round(1)  # As stored
    # The app moves these sideways once more. Where that ends in a wall, take the next such place.
    sort = np.array([row[3] for row in table])
    for step in (0, -CARRY, CARRY, None):
        drawn = np.column_stack((carry(*xy.T), xy[:, 1]))
        stuck = np.flatnonzero((sort == "L") & (gap > CARRY_FROM - 1) & clear(xy) & ~clear(drawn))
        if step is None:
            moved[stuck] = np.inf
        elif step:
            place = drawn[stuck] + [step, 0]
            good = clear(place)
            moved[stuck[good]] += np.abs(place[good, 0] - xy[stuck[good], 0])
            xy[stuck[good]] = place[good].round(1)
        print("moved into a wall by the app", len(stuck))
    free = clear(xy)
    ok = free & (gap >= need - 0.05) & (moved <= SHIFT)
    order = sorted(np.flatnonzero(ok), key=lambda i: (moved[i] > 0, -table[i][2]))
    for i in order:
        x, z = xy[i]
        h, kind = table[i][2:4]
        room = 1.2 if kind in "SH" else 1.6 + 0.05 * h
        a, b = int(x // 8), int(z // 8)
        near = (p for u in (-1, 0, 1) for v in (-1, 0, 1) for p in grid[a + u, b + v])
        if any((x - p[0]) ** 2 + (z - p[1]) ** 2 < min(room, p[2]) ** 2 for p in near):
            continue
        grid[a, b].append((x, z, room))
        placed.append((x, z, h, kind, table[i][4], i, moved[i]))
    return placed


def encode(placed):
    """x and z in decimetres, height in decimetres, crown width in half metres, species."""
    pair = lambda n: DIGITS[n // 36] + DIGITS[n % 36]
    blocks = defaultdict(list)
    for x, z, h, kind, w, *_ in placed:
        u, v = round(x * 10), round(z * 10)
        a, du = divmod(u, BLOCK * 10)
        b, dv = divmod(v, BLOCK * 10)
        blocks[a, b].append(pair(du) + pair(dv) + pair(round(h * 10)) + DIGITS[min(35, round(w * 2))] + kind)
    return [[a, b, "".join(sorted(codes))] for (a, b), codes in sorted(blocks.items())]


def build(cache, work, check):
    line, course = track(ROOT)
    data = np.load(work / "crowns.npz")
    cover = np.load(work / "cover.npz")["cover"]
    crowns, shrubs = data["tall"], data["low"]
    trees, rows, hedges, blocked = surveyed(cache, cover)
    ok, xy, kind, known, inside = select(crowns, cover, trees, rows)
    bush, sort, hedge = low(shrubs, cover, hedges, xy[ok])
    table = [(*xy[i], crowns[i, 2], kind[i], crowns[i, 3], i) for i in np.flatnonzero(ok)]
    table += [(*shrubs[i, :2], shrubs[i, 2], sort[i], 0, -1 - i) for i in np.flatnonzero(bush)]
    alme = geo.LineString(np.array(course["alme"])[:, :2] / 10)
    placed = settle(Route(line), blocked, table, alme)
    text = json.dumps(
        {"attribution": course["attribution"], "block": BLOCK, "trees": encode(placed)},
        ensure_ascii=False, separators=(",", ":"),
    ).replace("],[", "],\n[") + "\n"
    if check:
        if text != TARGET.read_text():
            raise SystemExit("trees.json has changed. Check the road clearance.")
    else:
        TARGET.write_text(text)
    moved = np.array([p[6] for p in placed])
    print(len(placed), "plants", dict(Counter(str(p[3]) for p in placed)), TARGET.stat().st_size, "bytes")
    print("moved", (moved > 0).sum(), "median", np.median(moved[moved > 0]).round(2), "m")
    print("mapped trees matched to a crown", known.sum(), "of", len(trees))
    print("candidates", len(table), "crowns", ok.sum(), "shrubs", bush.sum(), "hedge", (bush & hedge).sum())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument("work", type=Path, help="Folder of crowns.py and cover.py")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    build(args.cache, args.work, args.check)
