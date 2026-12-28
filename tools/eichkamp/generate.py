"""Small, offline street survey for the urban end of the Grunewald circuit."""

from pathlib import Path
import json
import random
import argparse

import numpy as np
import osmium
import shapely as geo
from shapely import LineString, Point, Polygon

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("cache", type=Path)
parser.add_argument("--check", action="store_true", help="compare regenerated data without writing")
options = parser.parse_args()
CACHE = options.cache.expanduser()
OUTPUT = Path(__file__).resolve().parents[2] / "src/eichkamp"
course = json.loads((CACHE / "course.json").read_text())
route = np.array([[p["x"], p["y"], p["z"]] for p in course["route"]])
route = np.vstack([route, route[0]])
points = route[:, [0, 2]]
distance = np.r_[0, np.cumsum(np.linalg.norm(np.diff(route, axis=0), axis=1))]
length = distance[-1]
start = course["sections"][-1]["from"] + 25
finish = length + course["sections"][0]["to"]
spans = [(s["from"] - 15.3, s["to"] + 15.3) for s in course["spans"]]


def xy(m):
    return np.stack([np.interp(m % length, distance, a) for a in points.T], axis=-1)


def offset(m, side):
    v = xy(m + 3) - xy(m - 3)
    return xy(m) + np.stack([-v[..., 1], v[..., 0]], axis=-1) * np.expand_dims(
        side / np.linalg.norm(v, axis=-1), -1
    )


def band(a, b, left, right):
    stations = np.linspace(a, b, int((b - a) / 3) + 2)
    return Polygon(np.vstack([offset(stations, left), offset(stations, right)[::-1]])).buffer(0)


axis = LineString(xy(np.arange(start - 50, finish + 50, 2))).simplify(0.04)
corridor = axis.buffer(59)
# At the Messedamm the inside of a bend is closer to the deck than to a
# parallel road. Partition by nearest station rather than by a straight box.
stations = np.arange(start - 85, finish + 85, 0.5)
cells = geo.voronoi_polygons(geo.multipoints(xy(stations)), ordered=True)
keep = (stations >= start) & (stations < finish)
for a, b in spans:
    keep &= (stations < a) | (stations > b)
area = geo.union_all(geo.get_parts(cells)[keep]).intersection(corridor).simplify(0.04)
geo.prepare(area)

roads = {}
platforms = {}
gantries = []
source = osmium.FileProcessor(str(CACHE / "berlin-west.osm.pbf")).with_locations()
for w in source.with_filter(osmium.filter.EntityFilter(osmium.osm.WAY)).with_filter(
    osmium.filter.KeyFilter("highway", "gantry")
):
    if w.tags.get("gantry") == "lanes" and all(n.location.valid() for n in w.nodes):
        beam = LineString([((n.lon - 13.25) * 67900, (52.49 - n.lat) * 111270) for n in w.nodes])
        if area.contains(beam) and beam.distance(axis) > 4:
            gantries.append(np.round([*beam.coords[0], *beam.coords[-1]], 2).tolist())
    kind = w.tags.get("highway")
    if kind not in (
        "motorway",
        "primary",
        "secondary",
        "tertiary",
        "unclassified",
        "residential",
        "living_street",
        "service",
        "platform",
    ):
        continue
    if (
        (w.tags.get("bridge") and w.id not in (4546297, 4546300))
        or w.tags.get("tunnel")
        or len(w.nodes) < 2
    ):
        continue
    # Global input is WGS84. Keep sub-decimetre precision until the final mesh.
    if not all(n.location.valid() for n in w.nodes):
        continue
    line = LineString([((n.lon - 13.25) * 67900, (52.49 - n.lat) * 111270) for n in w.nodes])
    if not area.intersects(line):
        continue
    if kind == "platform":
        if w.tags.get("bus") == "yes":
            platforms[w.id] = (line, dict(w.tags))
        continue
    if w.tags.get("name") == "Pappelplatz":
        continue
    if kind == "service" and (line.distance(axis) > 5 or w.tags.get("service") == "fuel"):
        continue
    if kind == "unclassified" and line.distance(axis) > 35:
        continue
    if kind == "motorway" and w.tags.get("name") != "AVUS":
        continue
    roads[w.id] = (line, dict(w.tags))


def parts(g):
    if g.geom_type in ("GeometryCollection", "MultiPolygon", "MultiLineString"):
        for member in g.geoms:
            yield from parts(member)
    elif not g.is_empty:
        yield g


def pavement_width(tags):
    if "width" in tags and tags["width"].replace(".", "").isdigit():
        return float(tags["width"])
    kind = tags["highway"]
    if kind == "motorway":
        return 12
    if kind in ("primary", "secondary", "tertiary"):
        return 3.17 * int(tags.get("lanes", "2")) + 0.4
    if kind == "service":
        return 6.4 if tags.get("bus") else 3.7
    return 5.7 if tags.get("oneway") == "yes" else 6.4


def shells(shapes, fillet):
    # Round off the *inside* of side-street mouths like a lowered granite kerb.
    merged = geo.union_all(shapes, grid_size=0.02)
    return merged.buffer(fillet, quad_segs=3).buffer(-fillet, quad_segs=3).simplify(0.085)


def footprints():
    buildings = []
    for item in json.loads((CACHE / "havelstadt-footprints.json").read_text()):
        shape = Polygon(item["ring"], item["holes"]).buffer(0)
        if area.intersects(shape):
            buildings.append(shape)
    return geo.union_all(buildings, grid_size=0.02)


buildings = footprints()
asphalt = [band(start - 1, finish + 1, -4.25, 2.77)]
setts = []
freeway = []
side_streets = []
markings = []
# Measured parking:lane or half_on_kerb. Breaks at driveways, stops and
# crossings are deliberately longer than the width of the crossing.
parking = [
    (16477, 16578, -1),
    (16625, 16668, -1),
    (16678, 16780, 1),
    (16801, 16874, -1),
    (16891, 16984, 1),
    (17000, 17022, -1),
    (17267, 17589, 1),
    (17673, 17856, 1),
    (17878, 17971, 1),
    (17994, 18096, 1),
    (18136, 18345, 1),
    (18369, 18620, 1),
    (18648, 18932, 1),
    (18957, 19141, 1),
    (21010, 21142, 1),
    (21165, 21316, 1),
    (21352, 21474, 1),
    (21517, 21692, 1),
    (21737, 22004, 1),
]
for a, b, side in parking:
    asphalt.append(band(a, b, -6.5 if side < 0 else 0, 5.92 if side > 0 else 0))

# The two trimming envelopes apply to every eligible way.
clip = area.buffer(-0.5).difference(axis.buffer(3.9))
motor_area = band(20881, length + 365, -51, -12)
for key, (line, tags) in roads.items():
    kind = tags["highway"]
    width = pavement_width(tags)
    if kind == "motorway":
        # Separate bridge models and ramps take over at both ends.
        line = line.intersection(motor_area)
        if line.is_empty:
            continue
        freeway.append(line.buffer(width / 2, cap_style="flat"))
    elif tags.get("bus") == "yes" or key in (828836632, 828836631, 5095043, 1117578975):
        setts.append(line.buffer(width / 2, quad_segs=4))
    else:
        asphalt.append(line.buffer(width / 2, quad_segs=4))
    if kind in ("primary", "secondary", "motorway") and tags.get("lanes"):
        # Stay off the simulated asphalt and all deck approaches.
        for seg in parts(line.intersection(clip)):
            if seg.length > 12:
                markings.append(
                    [
                        int(tags["lanes"]),
                        kind == "motorway",
                        *np.rint(np.array(seg.simplify(0.12).coords).flatten() * 10)
                        .astype(int)
                        .tolist(),
                    ]
                )
    if kind in ("residential", "unclassified", "service") and line.distance(axis) < 4:
        # Keep parked cars away from actual access roads (including angled ones).
        side_streets.append(line.difference(axis.buffer(3.2)).buffer(width / 2 + 1))

# The western bus loop, its central island and a walking connection to the forest.
setts.append(LineString([(651, 108.33), (634, 130.3), (600, 174)]).buffer(1.02))
lane = shells(asphalt + setts, 1.65)
island = lane.buffer(2.42, quad_segs=3).simplify(0.14).difference(lane)
# Restrict the asphalt to the outside of the rider's granite. The overlap
# hides segment chords and rounding even at the tightest corner.
margin = band(start - 10, finish + 10, -3.58, 2.08).simplify(0.065)
# At the last urban junction the course changes section halfway across the
# Auerbachstraße. Finish the southern kerb on the left of the player.
auer = np.array(roads[531719484][0].coords)
forward = auer[-1] - auer[0]
depth = np.linalg.norm(forward)
forward /= depth
right = np.array([-forward[1], forward[0]])


def access(a, b):
    return Polygon(
        [
            auer[0] + f * forward + r * right
            for f, r in [(a, -6.5), (b, -6.5), (b, 6.5), (a, 6.5)]
        ]
    )


mask = area.union(access(-9, 45)).difference(margin).difference(buildings.buffer(0.22))
stone = geo.union_all(setts).intersection(lane).intersection(mask)
motor = geo.union_all(freeway).buffer(0.25).buffer(-0.25).intersection(mask)
# The access road passes underneath the A115. Only its mouth is visible from
# the cycle lane. The DGM contains a filled embankment under the actual bridge.
portal = roads[828836632][0].coords
origin = np.array(portal[0])
direction = np.array(portal[-1]) - origin
direction = direction / np.linalg.norm(direction)
perp = np.array([-direction[1], direction[0]])
cut = Polygon(
    [
        origin + f * direction + r * perp
        for f, r in [(11.85, -6.8), (44, -6.8), (44, 6.8), (11.85, 6.8)]
    ]
)

cut = cut.union(access(-0.2, depth))
stone = stone.difference(cut)
drive = lane.intersection(mask).difference(stone).difference(motor).difference(cut)
walk = island.intersection(mask).difference(motor).difference(cut)


def encode(geometry):
    # Coarse constrained triangles retain all holes, kerb returns and islands.
    # Shared 5 cm grid, delta-coded rings; refinement against ground() runs in TS.
    result = []
    for piece in parts(geo.set_precision(geometry, 0.05)):
        if piece.area < 0.65:
            continue
        shape = piece.segmentize(14)
        ids = {}
        rings = []
        last = np.zeros(2, dtype=int)
        for ring in [shape.exterior, *shape.interiors]:
            commands = []
            for v in np.rint(np.array(ring.coords[:-1]) * 20).astype(int):
                ids[tuple(v)] = len(ids)
                commands.extend((v - last).tolist())
                last = v
            rings.append(commands)
        indices = []
        for tri in geo.constrained_delaunay_triangles(shape).geoms:
            for v in np.rint(np.array(tri.exterior.coords[:3]) * 20).astype(int):
                indices.append(ids[tuple(v)])
        result.append([rings, indices])
    return result


def emit(data, name):
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    target = OUTPUT / (name + ".json")
    content = (text + "\n").encode("utf-8")
    if options.check:
        if target.read_bytes() != content:
            raise RuntimeError(f"Different survey: {target}")
    else:
        target.write_bytes(content)
    print(name, len(content), "bytes")


def unit(v):
    return v / np.linalg.norm(v)


def context():
    """Surveyed platforms & named junctions, composed props, synthetic parking."""
    rng = random.Random(253)
    motifs = []
    parking_spaces = []
    occupied = []
    keepout = geo.union_all(
        [
            Point(q["x"], q["z"]).buffer(q["radius"])
            for src in ("havelbruecken-trees", "messewest-tree-exclusions")
            for q in json.loads((CACHE / f"{src}.json").read_text())
        ]
        + [buildings.buffer(1.42), axis.buffer(3.64)]
    )
    geo.prepare(keepout)
    geo.prepare(walk)
    geo.prepare(drive)

    def place(kind, label, base, direction, radius, depth=0.4, shift=1, on_walk=True):
        # Frame points along the road, facing the rider. Positive side = right.
        v = unit(direction)
        perp = np.array([-v[1], v[0]])
        offsets = [0, 0.35, -0.35, 0.7, -0.7, 1.15, -1.15, 1.6, -1.6, 2.2, -2.2, 2.8, -2.8]
        search = (0, 1.5, -1.5, 3, -3) if kind in ("street", "signal") else (0,)
        for dt, dr in ((d, r) for d in search for r in offsets[:shift]):
            c = base + perp * dr + v * dt
            corners = [
                c + v * radius * a + perp * depth * b
                for a, b in [(-1, -1), (-1, 1), (1, 1), (1, -1)]
            ]
            outline = Polygon(corners)
            foot = Point(c).buffer(0.14) if kind in ("street", "wayfinding") else outline
            if on_walk and not walk.covers(foot):
                continue
            if (
                not area.contains(outline)
                or keepout.intersects(outline)
                or any(outline.distance(other) < 0.5 for other in occupied)
            ):
                continue
            occupied.append(outline)
            motifs.append([kind, label, *np.round(c, 2).tolist(), *np.round(v, 4).tolist()])
            return
        print("omitted", kind, label, np.round(base, 1))

    for key, (line, tags) in platforms.items():
        name = tags["name"]
        if key in (391880781, 391880784, 428859981):
            continue  # these platform centre lines would obstruct the player
        v = unit(np.array(line.coords[-1]) - line.coords[0])
        base = np.array(line.centroid.coords[0])
        if key == 392462873:
            base = np.array([650.36, 115.61])
        shelter = tags.get("shelter") == "yes"
        place(
            "shelter" if shelter else "stop",
            name,
            base,
            v,
            2.68 if shelter else 0.43,
            0.7 if shelter else 0.5,
            13,
        )

    # Offset cross-street blades onto the downstream kerb. The wide illuminated
    # name box is perpendicular to the player. A smaller blade names the approach.
    for m, r, cross, road in [
        (14, 4.65, "Schmetterlingsplatz", "Eichkampstraße"),
        (371, -5.2, "Auerbachstraße", "Eichkampstraße"),
        (16466, 4.9, "Glockenturmstraße", "Angerburger Allee"),
        (16616, -5.4, "Tharauer Allee", "Angerburger Allee"),
        (17029, -6.5, "Schirwindter Allee", "Angerburger Allee"),
        (17133, 5.2, "Heerstraße", "Schirwindter Allee"),
        (17199, 5.1, "Am Postfenn", "Heerstraße"),
        (17670, 5.2, "Ragniter Allee", "Heerstraße"),
        (17876, 5.2, "Shawweg", "Heerstraße"),
        (17991, 4.95, "Byronweg", "Heerstraße"),
        (18132, 5.3, "Kranzallee", "Heerstraße"),
        (18367, 4.9, "Rauschener Allee", "Heerstraße"),
        (18646, 5.2, "Ortelsburger Allee", "Heerstraße"),
        (18954, 4.94, "Insterburgallee", "Heerstraße"),
        (19167, 5.1, "Teufelsseestraße", "Heerstraße"),
        (19399, 4.8, "Heerstraße", "Jafféstraße"),
        (20202, 4.7, "Harbigstraße", "Jafféstraße"),
        (20737, 4.9, "Messedamm", "Jafféstraße"),
        (20943, 4.85, "Waldschulallee", "Eichkampstraße"),
        (21163, 5.12, "Lärchenweg", "Eichkampstraße"),
        (21349, 5.3, "Maikäferpfad", "Eichkampstraße"),
        (21512, 4.95, "Kiefernweg", "Eichkampstraße"),
        (21730, 5, "Alte Allee", "Eichkampstraße"),
        (22066, 4.8, "Dauerwaldweg", "Eichkampstraße"),
    ]:
        place("street", cross + "|" + road, offset(m, r), xy(m + 2) - xy(m - 2), 0.92, 0.91, 13)

    for m, side in [
        (16442, 1),
        (16468, -1),
        (17110, 1),
        (17132, -1),
        (17142, 1),
        (17650, -1),
        (18104, 1),
        (18137, -1),
        (18625, 1),
        (18649, -1),
        (19186, 1),
        (19386, 1),
        (20179, 1),
        (20205, 1),
        (20703, 1),
        (20945, -1),
    ]:
        place("signal", "", offset(m, side * 4.85), (xy(m + 2) - xy(m - 2)) * side, 0.33, 0.29, 13)
    for m, r in [(17696, 7.05), (18939, -44.6), (17159, 27.9)]:
        place("column", "", offset(m, r), xy(m + 2) - xy(m - 2), 0.83, 0.83, 9, m == 17696)
    # Pedestrian wayfinding at the forest-side exit from the loop. The
    # S-Bahn entrance is back along Eichkampstraße, towards Dauerwaldweg.
    place("wayfinding", "Grunewald", offset(7.5, 4.65), xy(9) - xy(6), 0.25, 0.92, 9)
    # OSM node 254992634, the route module owns paint on the rider's road.
    for m, r in [(22062, 5.75), (22065, -5.7)]:
        place("crossing", "Zebra", offset(m, r), xy(m + 2) - xy(m - 2), 0.27, 0.42, 13)
    for m, r, label in [
        (28, 4.27, "30"),
        (16214, -5.03, "30"),
        (16712, 6.6, "P"),
        (17320, 6.55, "P"),
        (17912, 6.6, "P"),
        (18433, 6.6, "P"),
        (18823, 6.6, "P"),
        (21003, 4.5, "30"),
        (21219, 6.55, "P"),
        (21572, 6.65, "P"),
        (21952, 6.6, "P"),
    ]:
        place("regulatory", label, offset(m, r), xy(m + 1) - xy(m - 1), 0.2, 0.38, 9)

    # The waiting bus follows OSM 14370305. No vehicle on the rider's road.
    place(
        "bus",
        "S Grunewald",
        np.array([671.3, 89.38]),
        np.array([-31.73, 7.76]),
        6.05,
        1.38,
        1,
        False,
    )

    avoid = geo.union_all(side_streets + occupied)
    geo.prepare(avoid)
    for a, b, side in parking:
        m = a + 3.9
        while m < b - 3.4:
            r = (4.84 if side > 0 else -5.32) + rng.uniform(-0.08, 0.06)
            bay = band(m - 2.65, m + 2.65, r - 1.11, r + 1.11)
            if (
                drive.covers(bay)
                and not keepout.intersects(bay)
                and not avoid.intersects(bay)
                and rng.random() < 0.72
            ):
                parking_spaces.append(
                    [round(m, 1), round(r, 2), *np.round(offset(m, r), 2).tolist()]
                )
            m += rng.uniform(6.5, 8.35)
    print("placed", len(motifs), "props and", len(parking_spaces), "cars")

    # The primary carriageway is digitised east-to-west. Keep its reversible
    # centre lane free. Opposing streams use the adjacent through lanes.
    paths = []
    for ids in [
        (331762100, 331762097, 340966773, 340966774, 340966772, 340966775),
        (4067883, 33053044),
        (8788060, 81629730, 4546300, 10755385, 81629702),
        (4480590, 4546297, 4546298, 1304693239, 92093047, 81629721, 35357724),
    ]:
        track = geo.line_merge(geo.MultiLineString([roads[i][0] for i in ids]), directed=True)
        assert track.geom_type == "LineString"
        paths.append(
            np.rint(np.array(track.simplify(0.1).coords).flatten() * 10).astype(int).tolist()
        )
    return dict(
        props=motifs,
        spaces=parking_spaces,
        paths=paths,
        gantries=gantries,
        portal=[*origin.round(2).tolist(), *direction.round(5).tolist()],
        auerbach=[*auer[0].round(2).tolist(), *forward.round(5).tolist(), round(depth, 2)],
    )


if __name__ == "__main__":
    emit(context(), "streets")
    print(len(roads), "roads", len(platforms), "platforms")
    emit(
        dict(
            asphalt=encode(drive),
            sidewalk=encode(walk),
            mosaic=encode(stone),
            motorway=encode(motor),
            markings=markings,
        ),
        "paving",
    )
