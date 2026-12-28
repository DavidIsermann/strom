"""Generate compact, deterministic stands for the public Berlin circuit."""
from collections import Counter, defaultdict
from math import floor, pi
from pathlib import Path
import json
import random
import argparse

import numpy as np
from scipy.spatial import cKDTree
import shapely as geo
from sources import BERLIN, CACHE, sources, tiles
from survey import meters

DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz"


def kind(name):
    if any(v in name for v in ("Kiefer", "Lärche", "Douglasie", "Pinus", "Larix", "Picea")):
        return "K"
    if "Birke" in name or "Betula" in name:
        return "B"
    return "L"


def forest_data(path):
    polygons, stands = [], []
    for row in json.loads(path.read_text())["features"]:
        prop = row["properties"]
        layers = []
        for layer in ("s1", "s3"):
            trees = []
            for n in range(1, 6):
                tag = f"{layer}_{n}_"
                share = prop.get(tag + "misch")
                if share and prop.get(tag + "hoehe"):
                    trees.append((share, kind(prop[tag + "deuts"]), prop[tag + "hoehe"], prop[tag + "bhd"]))
            layers.append(trees)
        if layers[0]:
            polygons.append(geo.from_geojson(json.dumps(row["geometry"])))
            stands.append(layers)
    return geo.STRtree(geo.transform(polygons, meters, interleaved=False)), stands


def catalogue(paths):
    for path in paths:
        for row in json.loads(path.read_text())["features"]:
            p = row["properties"]
            diameter = (p["stammumfg"] or 0) / pi
            h = p["baumhoehe"]
            if not h and diameter:
                h = min(26, 5 + diameter * .32)
            if h and h >= 4:
                x, z = meters(*row["geometry"]["coordinates"][:2])
                species = kind(p.get("gattung") or "")
                if p.get("strname") == "Havelchaussee" and species == "L" and diameter >= 40:
                    species = "A"
                yield x, z, h, species, diameter


def draw(stand, height, lower, rng):
    if stand:
        mix = stand[1] if lower and stand[1] else stand[0]
        u = rng.random() * sum(b[0] for b in mix)
        for share, species, h, dbh in mix:
            u -= share
            if u <= 0:
                if lower:
                    height = min(11, .65 * height + .35 * h)
                else:
                    height = .76 * height + .24 * h
                return species, height, dbh * min(1.3, height / h)
    return ("B" if rng.random() < .12 else "L"), height, 0


def protected():
    obstacles = list(geo.get_parts(geo.from_wkb((CACHE / "protected.wkb").read_bytes())))
    # The tower and its sight lines are part of the planting design even
    # without runtime exclusions from the neighbouring landmark module.
    buildings = json.loads((BERLIN / "havelstadt-footprints.json").read_text())
    obstacles.extend(geo.Polygon(b["ring"], b["holes"]).buffer(2.85, quad_segs=3) for b in buildings)
    obstacles.append(geo.Point(650, 100).buffer(29))
    tower = (-3616.86, 1314.06)
    obstacles.extend([geo.Point(tower).buffer(29),
                      geo.LineString([tower, (-3539, 1267)]).buffer(16),
                      geo.LineString([tower, (-3500, 1437)]).buffer(18),
                      geo.LineString([(-3635, 1351), (-3526, 1410)]).buffer(16)])
    # Looking obliquely forward from the right lane, between groups of
    # waterside trees. Keep the opposite side of the road wooded.
    for start, end, width in [
        ((-4104, 3903), (-4280, 3740), 6),  # Große Steinlanke
        ((-4118, 3762), (-4210, 3570), 5),
        ((-3660, 2754), (-3830, 2580), 6),  # Lindwerder
        ((-3626, 2625), (-3799, 2486), 6),
        ((-3624, 2470), (-3658, 2333), 5),  # Lieper Bucht
        ((-3356, -471), (-3505, -600), 5),  # Schildhorn
        ((-3314, -686), (-3240, -920), 5),
        ((-3089, -865), (-3180, -1110), 6),
        ((-2803, -1145), (-2730, -1320), 5),  # Rupenhorn
        ((-2651, -1288), (-2650, -1380), 4),
        ((-2583, -1450), (-2680, -1590), 5),
        ((-2562, -1775), (-2540, -1900), 5),  # Stößensee
        ((-2482, -1917), (-2490, -2000), 4),
        ((-2456, -2022), (-2490, -2110), 4),
    ]:
        obstacles.append(geo.LineString([start, end]).buffer(width, cap_style="flat"))
    return geo.STRtree(obstacles)


def candidates(path, trees, rng):
    course = json.loads(path.read_text())
    route = course["route"]
    line = geo.LineString([(p["x"], p["z"]) for p in [*route, route[0]]])
    spine = cKDTree(geo.get_coordinates(geo.segmentize(line, 3)))
    positions = list(catalogue(trees))
    registered = np.array([a[:3] for a in positions])
    # The game corridor is offset from the OSM road axis. Preserve the
    # surveyed avenue spacing and shift only the conflicting stems outward
    # (at most 2.6 m); the subsequent OSM and LoD2 masks still apply.
    xy = np.array([(r["x"], r["z"]) for r in route])
    dist, nearest = cKDTree(xy).query(registered[:, :2])
    along = np.cumsum([0, *np.linalg.norm(np.diff(xy, axis=0), axis=1)])
    normal = np.roll(xy, -1, axis=0) - np.roll(xy, 1, axis=0)
    normal = np.column_stack((-normal[:, 1], normal[:, 0])) / np.linalg.norm(normal, axis=1)[:, None]
    for k in np.flatnonzero(dist < 11):
        j = nearest[k]
        section = next(s for s in course["sections"] if s["from"] <= along[j] <= s["to"])
        if section["kind"] != "chaussee":
            continue
        side = (registered[k, :2] - xy[j]) @ normal[j]
        verge = 1.86 + .56 * (k * .618 % 1)
        shift = min(0, -5.8 - verge - side) if side < -2.05 else max(0, 1.7 + verge - side)
        if abs(shift) <= 2.6:
            registered[k, :2] += normal[j] * shift
    dist = spine.query(registered[:, :2])[0]
    ok = np.where(dist < 175)[0]
    parts = [np.column_stack((registered[ok], dist[ok], ok))]
    for e, n in tiles():
        with np.load(CACHE / f"{e}_{n}.npz") as data:
            for layer, key in [(-1, "canopy"), (-2, "shoots")]:
                sites = data[key]
                dist = spine.query(sites[:, :2], distance_upper_bound=800)[0]
                x, z = sites[:, 0], sites[:, 1]
                if layer == -1:
                    # Sample the opposing Havel bank sparsely, beyond the
                    # woodland corridor, to retain a distant tree line.
                    shore = (x < -3240) & (x > -6350) & (z > -1700) & (dist < 780)
                    chance = np.interp(dist, [0, 48, 96, 165, 250], [1, 1, .73, .36, 0])
                    chance = np.maximum(chance, .13 * shore)
                else:
                    group = np.sin(.21*x + .18*z) + np.cos(.08*x - .14*z) + np.sin(.44*x - .31*z)
                    chance = np.interp(dist, [0, 18, 30, 55], [.47, .47, .32, 0]) * np.clip(.8 + group*.48, 0, 1.6)
                ok = rng.random(len(dist)) < chance
                parts.append(np.column_stack((sites[ok], dist[ok], np.full(ok.sum(), layer))))
                if layer == -2:
                    # An orthophoto only sees the upper storey. Sample additional
                    # understory patches *inside* the mapped forest stands.
                    edge = np.interp(dist, [0, 9, 21, 43, 88], [.17, .86, .84, .75, 0])
                    ok = (sites[:, 2] > 3) & (rng.random(len(dist)) < edge * np.clip(.88 - group*.31, 0, 1.65))
                    parts.append(np.column_stack((sites[ok], dist[ok], np.full(ok.sum(), -3))))
    all_sites = np.concatenate(parts)
    all_sites[:, :2] = np.round(all_sites[:, :2] * 4) / 4
    return all_sites, positions


def plan(course):
    forest, trees = sources()
    areas, stands = forest_data(forest)
    sites, registered = candidates(course, trees, np.random.default_rng(411))
    points = geo.points(sites[:, :2])
    okay = np.ones(len(points), bool)
    okay[protected().query(points, predicate="intersects")[0]] = False
    district = np.full(len(points), -1)
    i, j = areas.query(points, predicate="within")
    district[i] = j
    rng = random.Random(983042)
    grid = defaultdict(list)

    def occupy(x, z, separation):
        a, b = floor(x / 8), floor(z / 8)
        for ix in range(a-1, a+2):
            for iz in range(b-1, b+2):
                for px, pz in grid.get((ix, iz), ()):
                    if (x-px)**2 + (z-pz)**2 < separation**2:
                        return False
        grid[a, b].append((x, z))
        return True

    # Street locations win over raster maxima, then the tallest crowns.
    order = np.argsort(-sites[:, 2] - 100 * (sites[:, 4] >= 0), kind="stable")
    for idx in order:
        if not okay[idx]:
            continue
        x, z, height, dist, origin = sites[idx]
        stand = stands[district[idx]] if district[idx] >= 0 else None
        if origin >= 0:
            species, dbh = registered[int(origin)][3:]
            separation = 3.2
        elif origin == -3 and not stand:
            continue
        elif origin == -3 and rng.random() < .52:
            species, height, dbh = "S", rng.uniform(1.3, 3.48), 0
            separation = 1.68 + height * .32
        elif origin == -2 and (height < 3 or rng.random() < .69):
            if not stand and height > 3:
                continue
            species, height, dbh = "S", rng.uniform(.87, 2.85), 0
            separation = 1.35 + height * .37
        else:
            if origin <= -2:
                if not stand:
                    continue
                height = rng.uniform(3.8, 10)
            species, height, dbh = draw(stand, height, origin <= -2, rng)
            if origin == -3 and not stand[1]:
                species = "B" if rng.random() < .12 else "L"
            height += rng.uniform(-1.6, 1.6)
            separation = (2.65 if origin <= -2 else 4.65) + min(3, dist / 65)
        if occupy(x, z, separation):
            if species == "S":
                h = round(height * 10)
                girth = 0
            else:
                h = max(5, min(32, round(height)))
                diameter = dbh if dbh > 4 else height * (1.55 if species == "B" else 2)
                girth = max(4, min(35, round(diameter * rng.uniform(.44, .6))))
            yield int(x*4), int(z*4), species, h, girth, dist


def table(course):
    # At the perpendicular view (km 11.308) the tower used to disappear
    # behind a single foreground trunk. Open this last window after thinning
    # so that pruning here never changes the random sequence elsewhere.
    side_view = geo.LineString([(-3531.26, 1290.65), (-3616.85, 1314.08)]).buffer(10.5)
    geo.prepare(side_view)
    cells = defaultdict(list)
    counts, by_range = Counter(), Counter()
    for x, z, species, h, girth, dist in plan(course):
        if -3630 < x/4 < -3520 and geo.intersects_xy(side_view, x/4, z/4):
            continue
        a, u = divmod(x, 256)
        b, v = divmod(z, 256)
        cells[a, b].append(f"{u:02x}{v:02x}{species}{DIGITS[h]}{DIGITS[girth]}")
        counts[species] += 1
        by_range[int(dist/25)*25] += 1
    print(counts, len(cells), sum(counts.values()), sorted(by_range.items()))
    return "".join(f"{a*64},{b*64},{' '.join(sorted(entries))}\n"
                   for (a, b), entries in sorted(cells.items()))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--course", type=Path, default=BERLIN / "course.json")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    target = Path(__file__).resolve().parents[2] / "src/grunewald/stands.csv"
    result = table(args.course)
    if args.check:
        if result != target.read_text():
            raise SystemExit("Der erzeugte Bestand unterscheidet sich von stands.csv")
        print("Pflanzplan stimmt mit stands.csv überein.")
    else:
        target.write_text(result)
