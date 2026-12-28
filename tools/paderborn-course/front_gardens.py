"""Hedges and the ground between the pavement and the houses.

Lines of 0.4 to 2.3 m in DOM1 minus DGM1 are hedges where the aerial image shows green. The image
also tells paving from planting. The baked houses add their doors and steps."""

import gzip
import math

import numpy as np
import shapely as geo
from scipy.ndimage import uniform_filter
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components, dijkstra

from survey_tiles import local, utm

LOW, HIGH = 0.4, 2.3  # Metres above the ground that count as a hedge
TREE = 2.7
NEAR = 26  # Furthest hedge from the riding line in metres
YARD = 21  # Furthest facade that gets a front garden
RIM = 4.65  # Outer edge of the drawn pavement, EDGE in src/paderborn/lanes.ts
CELL = 0.5
ROADS = {"primary": 4, "secondary": 4, "tertiary": 3, "unclassified": 2.8, "residential": 2.8, "living_street": 2.5}


def drawn(path, ground):
    """Doors, and whatever sticks out of the walls below 2.6 m, from the bundle the app draws."""
    data = gzip.decompress(path.read_bytes())
    _, tiles, size, light = np.frombuffer(data, "<u4", 4)
    at = 16 + 36 * size * size * 4 + light * light
    doors, parts = [], []
    for _ in range(tiles):
        x, z, n_parts, n, m = (int(v) for v in np.frombuffer(data, "<i4", 5, at))
        at += 20 + 20 * n_parts
        xyz = np.frombuffer(data, "<i2", 3 * n, at).reshape(-1, 3) * 0.02 + [x, 0, z]
        surface = np.frombuffer(data, "u1", 4 * n, at + 20 * n).reshape(-1, 4)
        tri = np.frombuffer(data, "<u4", m, at + 24 * n).reshape(-1, 3)
        at += 24 * n + 4 * m
        floor = ground(xyz[:, [0, 2]]) - 100  # The course counts from 100 m above sea level.
        above = (xyz[:, 1] - floor)[tri]
        low = (above.max(axis=1) > 0.06) & (above.min(axis=1) < 2.6)
        parts.append(xyz[tri[low]][:, :, [0, 2]])
        # The two buried corners of a wall panel with a door, from left to right seen from outside.
        first = np.flatnonzero((surface[:, 0] & 192) == 192)[::2]
        a, b = xyz[first][:, [0, 2]], xyz[first + 1][:, [0, 2]]
        along = (b - a) / np.maximum(np.linalg.norm(b - a, axis=1), 0.01)[:, None]
        doors.append(np.column_stack(((a + b) / 2, -along[:, 1], along[:, 0])))
    return np.vstack(doors), np.vstack(parts)


def greenness(rgb):
    """Green against the other two channels, independent of light and shade."""
    r, g, b = rgb.T
    return (2 * g - r - b) / np.maximum(r + g + b, 30)


def corridor(line, stations, reach):
    """Middles of the 1 m survey pixels beside these stations, as UTM metres and course metres."""
    at = np.array([line.at(s)[0] for s in stations])
    e, n = utm(*at.T)
    d = np.mgrid[-reach : reach + 1, -reach : reach + 1].reshape(2, -1).T
    d = d[np.hypot(*d.T) <= reach]
    cells = np.floor(np.column_stack((e, n)))[:, None] + d[None]
    cells = np.unique(cells.reshape(-1, 2).astype(int), axis=0)
    return cells, np.column_stack(local(*(cells + 0.5).T))


def runs(cells, height):
    """Longest path through each group of touching pixels, then through what is left of it."""
    index = {tuple(c): i for i, c in enumerate(cells.tolist())}
    pairs = [
        (i, index[x + dx, y + dy], math.hypot(dx, dy) + 0.2 * abs(height[i] - height[index[x + dx, y + dy]]))
        for (x, y), i in index.items()
        for dx, dy in ((1, 0), (0, 1), (1, 1), (1, -1))
        if (x + dx, y + dy) in index
    ]
    if not pairs:
        return
    a, b, w = zip(*pairs)
    graph = coo_matrix((w, (a, b)), shape=(len(cells),) * 2).tocsr()
    _, group = connected_components(graph, directed=False)
    for k in np.flatnonzero(np.bincount(group) >= 4):
        members = np.flatnonzero(group == k)
        queue = [members]
        while queue:
            part = queue.pop()
            sub = graph[part][:, part]
            far = dijkstra(sub, directed=False, indices=0)
            start = int(np.argmax(np.where(np.isfinite(far), far, -1)))
            reach, back = dijkstra(sub, directed=False, indices=start, return_predecessors=True)
            end = int(np.argmax(np.where(np.isfinite(reach), reach, -1)))
            if reach[end] < 3:
                continue
            path = [end]
            while path[-1] != start:
                path.append(int(back[path[-1]]))
            path = part[path]
            yield path
            gone = np.abs(cells[part][:, None] - cells[path][None]).max(axis=2).min(axis=1) <= 1
            rest = part[~gone]
            if len(rest) >= 4:
                sub = graph[rest][:, rest]
                n, label = connected_components(sub, directed=False)
                queue += [rest[label == j] for j in range(n) if (label == j).sum() >= 4]


def hedges(b, stations):
    """Measured hedges as lines with a height."""
    site, survey = b.site, b.survey
    cells, at = corridor(b.line, stations, NEAR)
    height = survey.height(at)
    low = (height > LOW) & (height < HIGH)
    tall = geo.points(at[height > TREE])
    # A crown or a facade spills into the pixel beside it.
    keep = np.flatnonzero(low)
    points = geo.points(at[keep])
    bad = np.zeros(len(keep), bool)
    bad[geo.STRtree(tall).query(points, "dwithin", 1.1)[0]] = True
    bad[site.walls.query(points, "dwithin", 0.9)[0]] = True
    bad[site.surfaces.query(points, "dwithin", 0.4)[0]] = True
    roads = [
        geo.LineString(p).buffer(ROADS[t["highway"]])
        for _, t, p, _ in b.ways
        if t.get("highway") in ROADS and len(p) > 1
    ]
    parking = [
        geo.Polygon(p).buffer(0.3)
        for _, t, p, r in b.ways
        if t.get("amenity") == "parking" and r[0] == r[-1] and len(p) > 3
    ]
    bad[geo.STRtree(roads + parking).query(points, "intersects")[0]] = True
    keep = keep[~bad]
    cells, at, height = cells[keep], at[keep], height[keep]
    spread = np.array([(dx, dz) for dx in (-0.4, 0, 0.4) for dz in (-0.4, 0, 0.4)])
    green = greenness(survey.photo((at[:, None] + spread).reshape(-1, 2))).reshape(len(at), -1)
    out = []
    for path in runs(cells, height):
        p = at[path]
        # Two pixels side by side make a zigzag. The middle of each three is the line.
        p[1:-1] = (p[:-2] + p[1:-1] + p[2:]) / 3
        shape = geo.LineString(p).simplify(0.35)
        if shape.length < 3:
            continue
        near = np.unique(geo.STRtree(geo.points(at)).query(shape, "dwithin", 1.2))
        width = len(near) / (shape.length + 1)
        # In the shade a hedge still has green specks. A row of parked cars has none.
        specks = float((green[path] > 0.02).mean())
        if width < 2.3 and specks > (0.15 if shape.length > 6 else 0.35):
            out.append((shape, float(np.quantile(height[path], 0.6))))
    return out


def split(green):
    """Paving, planting, paving: the two borders that contradict the fewest cells."""
    n = len(green)
    count = np.r_[0, np.cumsum(green)]
    best = (count[n], n, n)
    for a in range(n - 1):
        for b in range(a + 2, n + 1):
            wrong = count[a] + (b - a) - (count[b] - count[a]) + count[n] - count[b]
            best = min(best, (wrong + 0.4, a, b))
    return best[1:]


def forecourts(b, doors, stations):
    """What lies between the pavement and the facades: per side and metre the borders of the
    planting and the depth, in cells of 0.5 m from the edge of the pavement."""
    site, line = b.site, b.line
    n = round((YARD - RIM) / CELL)
    near = doors[line.tree.query(doors[:, :2])[0] < YARD + 1]
    rows, stations = [], sorted(int(s) for s in stations)
    blocks = np.split(stations, np.flatnonzero(np.diff(stations) > 1) + 1)
    for side in (-1, 1):
        paths = {}
        for x, z, u, v in near:
            s, right, gap = line.project((x, z))
            d = line.at(s)[1]
            if right * side > 0 and (np.array([-d[1], d[0]]) * -side) @ (u, v) > 0.7:
                paths[round(s)] = gap
        for block in blocks:
            at = np.array([[line.place(s, side * (RIM + (k + 0.5) * CELL)) for k in range(n)] for s in block])
            points = geo.points(at.reshape(-1, 2))
            house, street = np.zeros((2, len(points)), bool)
            house[site.walls.query(points, "intersects")[0]] = True
            street[site.surfaces.query(points, "dwithin", 0.25)[0]] = True
            house, street = house.reshape(-1, n), street.reshape(-1, n)
            green = greenness(b.survey.photo(at.reshape(-1, 2))).reshape(-1, n)
            green = uniform_filter(green, (3, 3), mode="nearest") > 0.018
            front = np.where(house.any(axis=1), house.argmax(axis=1), -1)
            # A gap between two houses is a drive or a side garden.
            known = np.flatnonzero(front >= 0)
            for i, j in zip(known[:-1], known[1:]):
                if 1 < j - i <= 11:
                    front[i + 1 : j] = min(n, max(front[i], front[j]) + 3)
            cut = np.where(street.any(axis=1), street.argmax(axis=1), n)
            depth = np.minimum(front, cut)
            bands = np.array([(*(split(green[i, :d]) if d > 1 else (max(d, 0),) * 2), max(d, 0)) for i, d in enumerate(depth)])
            bands = np.array([np.median(bands[max(0, i - 2) : i + 3], axis=0) for i in range(len(bands))]).astype(int)
            bands[:, 2] = np.where(depth > 0, np.minimum(np.maximum(bands[:, 2], depth), cut), 0)
            bands[:, :2] = np.minimum(bands[:, :2], bands[:, 2:])
            for i, s in enumerate(block):
                if int(s) in paths or int(s) + 1 in paths:
                    bands[i, :2] = bands[i, 2]
            row = []
            for i, band in enumerate(bands.tolist()):
                if band[1] - band[0] < 2:
                    band[:2] = band[2], band[2]
                last = row[-1] if row else None
                if last and max(abs(p - q) for p, q in zip(last[1:], band)) <= (0 if 0 in (last[3], band[2]) else 1) and (
                    (last[1] == last[3]) == (band[0] == band[2])
                ):
                    last[0] += 1
                else:
                    row.append([1, *band])
            # Leave out what has no depth at either end, and stretches without any.
            start = int(block[0])
            piece = None
            for count, *band in row:
                if band[2] == 0:
                    piece = None
                else:
                    if piece is None:
                        rows.append(piece := [side, start])
                    piece += [count, *band]
                start += count
    return rows
