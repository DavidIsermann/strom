# /// script
# requires-python = ">=3.12"
# dependencies = [
#   "numpy==2.5.5", "osmium==4.4.0", "pyproj==3.8.0",
#   "scipy==1.18.1", "shapely==2.2.0",
# ]
# ///
"""Rebuild the offline Havel course from the shared OSM and DGM1 cache."""

import argparse
from pathlib import Path

import numpy as np
import osmium
from pyproj import Transformer
from scipy.ndimage import gaussian_filter1d, median_filter, spline_filter1d
from shapely import LineString, Polygon, unary_union
from shapely.ops import split

from itinerary import DECKS, HAVEL, LAKE, NODES, OVERPASS, PLACES, SEGMENTS, TURNS, WAYS

ROOT = Path(__file__).resolve().parents[2]
CACHE = Path.home() / ".cache/strom-review/berlin-data"
DATUM = 29.38
CRS = Transformer.from_crs(25833, 4326, always_xy=True)


def project(node):
    return (node.lon - 13.25) * 67900, (52.49 - node.lat) * 111270


def read_osm(pbf):
    outlines = set(PLACES) | set(HAVEL) | {LAKE, OVERPASS}
    streets = set(map(abs, WAYS))
    wanted = streets | outlines
    ways, coords = {}, {}
    objects = (
        osmium.FileProcessor(pbf)
        .with_locations()
        .with_filter(osmium.filter.IdFilter(wanted | set(NODES)))
    )
    for obj in objects:
        if obj.is_node() and obj.id in NODES:
            coords[obj.id] = project(obj)
        if not obj.is_way() or obj.id not in wanted:
            continue
        if obj.id in streets:
            tags = obj.tags
            direction = tags.get("oneway:bicycle", tags.get("oneway"))
            if (
                tags.get("highway")
                not in {"path", "service", "residential", "tertiary", "cycleway"}
                or tags.get("bicycle") in {"no", "use_sidepath", "private", "dismount"}
                or tags.get("access") in {"private", "no"}
                or tags.get("surface")
                not in {"asphalt", "concrete", "concrete:plates", "paving_stones"}
                or (direction in {"yes", "1", "true"} and -obj.id in WAYS)
                or (direction == "-1" and obj.id in WAYS)
            ):
                raise ValueError(f"Check access or direction of way {obj.id}")
        ways[obj.id] = [n.ref for n in obj.nodes]
        for n in obj.nodes:
            coords[n.ref] = project(n)

    if missing := wanted - ways.keys():
        raise ValueError(f"Missing OSM ways: {missing}")

    def junction(a, b):
        (node,) = set(ways[abs(a)]).intersection(ways[abs(b)])
        return node

    path = []
    for i, way in enumerate(WAYS):
        nodes = ways[abs(way)]
        if way < 0:
            nodes = nodes[::-1]
        first = nodes.index(junction(WAYS[i - 1], way))
        last = nodes.index(junction(way, WAYS[(i + 1) % len(WAYS)]))
        if last <= first:
            raise ValueError(f"Check direction of way {way}")
        path.extend(nodes[first:last])
    if len(set(path)) != len(path) or path[0] != next(iter(SEGMENTS)):
        raise ValueError("Check lap closure and start")
    if missing := SEGMENTS.keys() - set(path):
        raise ValueError(f"Missing split nodes: {missing}")
    shapes = {i: Polygon([coords[n] for n in ways[i]]) for i in outlines}
    return path, coords, shapes


def terrain(folder, points):
    """Sample pixel centres of the south-to-north NPY tiles, including seams."""
    xz = np.asarray(points)
    e, n = CRS.transform(13.25 + xz[:, 0] / 67900, 52.49 - xz[:, 1] / 111270, direction="INVERSE")
    grid = np.column_stack((e, n)) - 0.5
    base = np.floor(grid).astype(int)
    fraction = grid - base
    tiles = {}
    height = np.zeros(len(xz))
    for offset in ((0, 0), (1, 0), (0, 1), (1, 1)):
        cells = base + offset
        blocks, indices = np.unique(cells // 2000, axis=0, return_inverse=True)
        weight = np.prod(np.where(offset, fraction, 1 - fraction), axis=1)
        for index, (x, y) in enumerate(blocks):
            if (x, y) not in tiles:
                file = folder / f"DGM1_{2*x}_{2*y}.npy"
                tiles[x, y] = np.load(file, mmap_mode="r")
            select = indices == index
            ix, iy = (cells[select] % 2000).T
            height[select] += tiles[x, y][iy, ix] * weight[select]
    if not np.all(np.isfinite(height)):
        raise ValueError("Missing DGM1 cells")
    return height - DATUM


def stations(points):
    return np.r_[0, np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))]


def resample(s, distance, points):
    return np.column_stack([np.interp(s, distance, v) for v in points.T])


def smooth(values, sigma):
    return gaussian_filter1d(values, sigma, axis=0, mode="wrap")


def round_turns(nodes, coords):
    """Fillets between straight tangents at the six tight urban/forest turns."""
    result = []
    cursor = 0
    points = np.array([coords[n] for n in nodes])
    for start, end, radius in TURNS:
        i, j = nodes.index(start), nodes.index(end)
        result.extend(points[cursor:i])
        a, b = points[i - 1], points[j + 1]
        u = points[i] - a
        v = b - points[j]
        u /= np.linalg.norm(u)
        v /= np.linalg.norm(v)
        cross = u[0] * v[1] - u[1] * v[0]
        angle = np.arctan2(cross, u @ v)
        along, out = np.linalg.solve(np.column_stack([u, v]), b - a)
        cut = radius * np.tan(abs(angle) / 2)
        if min(along, out) < cut:
            raise ValueError(f"Short tangents for turn at {start}: {along}, {out}, {cut}")
        normal = np.sign(angle) * np.array([-u[1], u[0]])
        center = a + (along - cut) * u + radius * normal
        t = np.linspace(0, abs(angle), int(np.ceil(radius * abs(angle))) + 1)
        result.extend(center + radius * (np.outer(np.sin(t), u) - np.outer(np.cos(t), normal)))
        cursor = j + 1
    result.extend(points[cursor:])
    result.append(points[0])
    return np.array(result)


def ride_line(nodes, coords):
    axis = round_turns(nodes, coords)
    dist = stations(axis)
    s = np.linspace(0, dist[-1], round(dist[-1]), endpoint=False)
    middle = smooth(resample(s, dist, axis), 10)

    def at(node):
        return np.linalg.norm(middle - coords[node], axis=1).argmin()

    # Make room for the simulated track next to the car wash (way 333314874).
    middle[:, 0] += 5.2 * np.exp(-0.5 * ((s - s[at(9919910369)]) / 34) ** 2)
    tangent = np.roll(middle, -1, axis=0) - np.roll(middle, 1, axis=0)
    right = tangent[:, ::-1] * [-1, 1] / np.linalg.norm(tangent, axis=1)[:, None]

    # Centre of [-5.8, 1.7] / [-3.15, 1.65] / [-3, 1.5] relative to the rider.
    start, end = at(27089512), at(27143846)
    blend = np.clip(np.minimum(s - s[start], s[end] - s) / 50 + 0.5, 0, 1)
    lateral = 0.75 + 1.30 * blend**2 * (3 - 2 * blend)
    rider = middle + lateral[:, None] * right
    loop = np.vstack([rider, rider[0]])
    distances = stations(loop)
    return resample(
        np.linspace(0, distances[-1], round(distances[-1]), endpoint=False), distances, loop
    )


def profile(dgm, line, coords):
    raw = terrain(dgm, line)

    def at(node):
        return np.linalg.norm(line - coords[node], axis=1).argmin()

    # The rounded bend cuts the sloping island at Angerburger Allee. Use
    # the grade between the two road approaches instead of the bank face.
    bend = at(27143846)
    raw[bend - 50 : bend + 41] = np.linspace(raw[bend - 50], raw[bend + 40], 91)

    # The DGM contains the tracks or underpass. Tie the three decks to stable
    # samples beyond each abutment before applying the periodic filters.
    for _, first, last in DECKS:
        a, b = at(first) - 10, at(last) + 12
        raw[a : b + 1] = np.linspace(
            np.median(raw[a - 2 : a + 3]), np.median(raw[b - 2 : b + 3]), b - a + 1
        )
    return smooth(median_filter(raw, size=9, mode="wrap"), 24)


def control_points(line, heights):
    points = np.column_stack([line, heights])
    loop = np.vstack([points, points[0]])
    dist = stations(loop)
    count = round(dist[-1] / 10.8)
    values = resample(np.linspace(0, dist[-1], count, endpoint=False), dist, loop)
    coeff = spline_filter1d(values, order=3, axis=0, mode="grid-wrap")
    return np.rint(coeff * [100, 100, 1000]).astype(int), dist


def water(shapes):
    # Split off the inlet east of Schildhorn. A single outermost intersection
    # per latitude would otherwise submerge the peninsula and its monument.
    water = unary_union([shapes[i] for i in HAVEL])
    cut = LineString([(-3700, -760), (-2900, -760)])
    bay, river = sorted(split(water, cut).geoms, key=lambda p: p.area)
    banks = []
    for z in [-1552, *range(-1540, -760, 40), -760, -759, *range(-740, 5501, 40)]:
        row = river.intersection(LineString([(-10500, z), (-2000, z)]))
        a, _, b, _ = row.bounds
        banks.append((round(a), z, round(b)))

    def outline(polygon):
        return np.rint(polygon.simplify(5).exterior.coords[:-1]).astype(int).tolist()

    # Straighten the opening of Stößensee against the northernmost cross section.
    lake = [(x, -1552 if z >= -1562 else z) for x, z in outline(shapes[LAKE])]
    # Match the slight southward slope of the chord across the bay entrance.
    inlet = [(x, -759 if z == -760 and x < -3500 else z) for x, z in outline(bay)]
    return banks, lake, inlet


def landmarks(dgm, coords, shapes):
    places = [(name, shapes[i].centroid.coords[0]) for i, name in PLACES.items()]
    places += [(name, coords[i]) for i, name in NODES.items()]
    heights = terrain(dgm, [p for _, p in places])
    return [
        (name, round(x, 2), round(z, 2), round(float(h), 2) if name != "Lieper Bucht" else 0)
        for ((name, (x, z)), h) in zip(places, heights)
    ]


def rows(name, kind, data):
    return (
        f"export const {name}: {kind}[] = [\n"
        + "".join("  [" + ", ".join(map(repr, row)) + "],\n" for row in data)
        + "]\n"
    )


def generate(cache):
    nodes, coords, shapes = read_osm(cache / "berlin-west.osm.pbf")
    dgm = cache / "dgm"
    line = ride_line(nodes, coords)
    heights = profile(dgm, line, coords)
    knots, distances = control_points(line, heights)
    banks, lake, bay = water(shapes)
    places = landmarks(dgm, coords, shapes)

    # Carry survey markers into the final near-uniform 3D sampling grid.
    def station(loc):
        nearest = np.linalg.norm(line - loc, axis=1).argmin()
        return round(distances[nearest] * (len(knots) * 3) / distances[-1])

    splits = [(label, station(coords[node])) for node, label in SEGMENTS.items()]
    decks = [(label, station(coords[a]), station(coords[b])) for label, a, b in DECKS]
    crossing = LineString(line).intersection(shapes[OVERPASS])
    under = [station(crossing.coords[0]), station(crossing.coords[-1])]
    starts = [station(coords[node]) for node in (26838149, 27089512, 27143846)]
    source = "\n".join(
        [
            "// © OpenStreetMap contributors (ODbL 1.0), Berlin DGM1 (dl-de/zero-2-0). See README.md.\n"
            "// Generated by tools/havel-course/generate.py. Periodic cubic B-spline coefficients.",
            rows("controls", "[xCm: number, zCm: number, yMm: number]", knots.tolist()),
            rows("splits", "[string, number]", splits),
            rows("decks", "[string, number, number]", decks),
            f"export const underpass = {under} as const",
            f"export const roadStarts = {starts} as const\n",
            rows("places", "[string, number, number, number]", places),
            rows("banks", "[number, number, number]", banks),
            rows("lake", "[number, number]", lake),
            rows("bay", "[number, number]", bay),
        ]
    )
    print(f"{len(knots)*3} points, {len(WAYS)} OSM ways")
    return source


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=CACHE)
    parser.add_argument("--check", action="store_true", help="compare without writing")
    args = parser.parse_args()
    output = ROOT / "src/havel-course/data.ts"
    data = generate(args.cache)
    if args.check:
        if data != output.read_text(encoding="utf-8"):
            raise SystemExit("Local inputs produce different data.ts")
    else:
        output.write_text(data, encoding="utf-8")
