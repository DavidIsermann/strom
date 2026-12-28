# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "shapely==2.2.0", "osmium==4.4.0"]
# ///
"""Generate the small Berlin pier layout and verify the full swept water areas.

Geodata © OpenStreetMap contributors, ODbL 1.0. See README.md.
"""
import argparse
from math import floor
from pathlib import Path
from random import Random

import numpy as np
import osmium
import shapely as s
from shapely.affinity import affine_transform

ROOT = Path(__file__).resolve().parents[2]
TARGET = ROOT / "src/havelwind/layout.ts"
# OSM axes in riding order. Short connectors are retained even without berths.
GROUPS = {
    "Große Steinlanke": [41691062],
    "Lindwerder und Lieper Bucht": [33907690, 33907695, 33907697, 33907709, 182869719, 182869720, 127347612],
    "Am Karlsberg": [41691664],
    "Schildhorn": [96311611, 96311635, 96311645, 1531971639, 1531971640],
    "Havelchaussee": [454703680, 96311650, 1517487813, 33907760, 96311644, 33907742,
                      96311642, 96311614, 96311646, 96311652, 96311659],
    "Rupenhorn": [33907761, 1468489817, 1468489818, 197344111, 197344113, 197344110, 197344116],
    "Großer Stößensee": [990464052, 96311656, 27150508, 27150507, 27150506],
    "Vereinsstege": [27150509, 96311613, 27150510, 27150511, 96311643, 96311609, 96311640],
    "Am Bootshaus": [27150515, 27150516, 27150517, 27150518, 46907677, 96305688, 990464060, 990464061],
    "Heerstraßendamm": [27150512, 27150513, 27150485, 27150514, 358275483, 990464062],
    "Kleiner Stößensee": [33907739, 201557137, 33907710],
}
FERRY = 746137571
# Straight axes with two semicircular turns. Radius zero is the double-ended ferry.
# x,z start, x,z end, turning radius, speed m/s, distance offset m.
LANES = [
    ("salon", -4460, 3920, -4360, 3200, 90, 3.65, 173),
    ("sail", -4270, 3820, -4150, 3270, 31, 2.15, 190),
    ("sail", -4035, 2780, -3855, 2690, 35, 1.82, 155),
    ("ferry", -3729, 2493, -3889, 2476, 0, 1.7, 0),
    ("skiff", -3748, 2255, -3642, 2183, 18, 2.5, 58),
    ("salon", -3620, -970, -3250, -1150, 72, 3.28, 189),
    ("sail", -3350, -809, -3050, -1105, 24, 2.32, 132),
    ("skiff", -2640, -2015, -2528, -2045, 21, 2.73, 91),
]
CLEARANCE = {"salon": 19, "ferry": 5, "sail": 7, "skiff": 5}


def survey(pbf):
    factory = osmium.geom.WKBFactory()
    areas, ways = [], {}
    wanted = {i for ids in GROUPS.values() for i in ids} | {FERRY}
    osm = osmium.osm
    objects = osmium.FileProcessor(pbf).with_areas().with_filter(
        osmium.filter.EntityFilter(osm.AREA | osm.WAY))

    def local(wkb):
        return affine_transform(s.from_wkb(wkb), [67900, 0, 0, -111270, -13.25*67900, 52.49*111270])

    for obj in objects:
        if obj.is_area() and obj.orig_id() in (4578498, 158521683, 157043658, 20447324):
            areas.append(local(factory.create_multipolygon(obj)))
        elif obj.is_way() and obj.id in wanted:
            ways[obj.id] = local(factory.create_linestring(obj))
    assert wanted == ways.keys() and len(areas) == 4
    return s.union_all(areas), ways


def check_masks(folder, track, margin):
    # Every point of the centreline is within 0.5 m of a sample. Leave
    # another metre for the closest raster cell and chord approximation.
    points = s.line_interpolate_point(track, np.arange(0, track.length, .5))
    for mode in ("dgm", "base"):
        mask = np.fromfile(folder / f"havel-terrain-{mode}-water.bin", np.uint8)
        wet = np.unpackbits(mask, bitorder="little").reshape(10752, 6144)
        offsets = np.arange(-margin-1, margin+2)
        dx, dz = np.meshgrid(offsets, offsets)
        inside = np.hypot(dx, dz) <= margin+1.5
        dx, dz = dx[inside], dz[inside]
        for x, z in np.unique(np.rint(s.get_coordinates(points)).astype(int), axis=0):
            assert wet[z+3584+dz, x+7168+dx].all(), (mode, x, z)


def lanes(water, ways, masks):
    corridors = []
    for kind, x, z, x1, z1, radius, *_ in LANES:
        axis = s.LineString([(x, z), (x1, z1)])
        track = axis.buffer(radius, quad_segs=128).exterior if radius else axis
        # The maximum chord error is 0.002 m. Allow an extra metre including
        # the buffer approximation. Circle around the hull covers every yaw.
        swept = track.buffer(CLEARANCE[kind] + 1, quad_segs=32)
        assert swept.within(water) and all(swept.disjoint(p) for p in corridors)
        assert all(swept.disjoint(g) for k, g in ways.items() if k != FERRY)
        if kind == "salon":
            # 34 m hull, 62 m wake plus the outboard corners of the foam sheet.
            assert track.distance(water.boundary) > 86
        if kind == "ferry":
            assert axis.within(ways[FERRY].buffer(9))
        if masks:
            check_masks(masks, track, 85 if kind == "salon" else CLEARANCE[kind])
        corridors.append(swept)
        print(f"{kind:6s} {x:5} {z:5}   Wasser bis zum Ufer ≥ {track.distance(water.boundary)-.01:.1f} m")
    return corridors


def docks(ways):
    groups = {}
    for name, ids in GROUPS.items():
        rows = []
        for i in ids:
            axis = ways[i].simplify(1.05)
            # Clip landward paths back to the gangway.
            if i in (41691062, 127347612):
                trim = 11 if i == 41691062 else 6
                ends = list(axis.coords)
                ends[0 if i == 41691062 else 1] = axis.interpolate(trim if i == 41691062 else -trim)
                axis = s.LineString(ends)
            points = np.round(axis.coords, 1)
            rows.extend((i, a, b) for a, b in zip(points, points[1:]) if np.linalg.norm(b-a) > 1)
        if name == "Lindwerder und Lieper Bucht":
            # Gangways from the two mapped ferry stops to the ends of the crossing.
            for k, tip in [(0, [-3723.8, 2493.6]), (-1, [-3894.2, 2475.5])]:
                rows.append((FERRY, np.round(ways[FERRY].coords[k], 1), np.array(tip)))
        groups[name] = rows
    return groups


def generate(water, ways, masks):
    groups = docks(ways)
    obstacles = lanes(water, ways, masks)
    obstacles += [s.LineString([a, b]).buffer(1.04) for rows in groups.values() for _, a, b in rows]
    s.prepare(water)
    out = ["// Generated by tools/havelwind/generate.py · © OpenStreetMap contributors, ODbL 1.0",
           "// prettier-ignore", "export const lanes = ["]
    for kind, *params in LANES:
        out.append(f"  ['{kind}', {', '.join(map(str, params))}],")
    out += ["] as const", "", "// x,z → x,z · berths to either side in order along the pier",
            "// prettier-ignore", "export const harbours = ["]
    rng = Random(5413)
    count = 0
    for name, rows in groups.items():
        out.append(f"  ['{name}', [")
        for i, a, b in rows:
            length = np.linalg.norm(b-a)
            along = (b-a)/length
            n = floor(length/4.7)
            slots = []
            for side in (-1, 1):
                order = ""
                across = side*np.array([-along[1], along[0]])
                for j in range(n):
                    origin = a + along*(j+.5)*length/n
                    # Keep landing heads open. Test full slip, including fenders and outer piles.
                    berth = s.Polygon([origin + along*u + across*v
                                       for u, v in [(-1.92, 1.1), (1.92, 1.1), (1.92, 12.5), (-1.92, 12.5)]])
                    empty = i in (FERRY, 41691664, 127347612, 182869720)
                    if (empty or rng.random() < (.38 if name in ("Schildhorn", "Am Bootshaus") else .58) or not water.contains(berth.buffer(.85))
                            or any(berth.intersects(p) for p in obstacles)):
                        order += "-"
                        continue
                    obstacles.append(berth)
                    order += rng.choice("sssm" if name == "Schildhorn" else "sssjjjmm")
                    count += 1
                slots.append(order if order.strip("-") else "")
            nums = ", ".join(map(str, [*a, *b]))
            out.append(f"    [{nums}, '{slots[0]}', '{slots[1]}'],")
        out.append("  ]],")
    print(f"{count} Liegeplätze")
    return "\n".join(out + ["] as const", ""])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pbf", type=Path)
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--water", type=Path, help="directory with havel-terrain-*-water.bin")
    args = parser.parse_args()
    result = generate(*survey(args.pbf), args.water)
    if args.check:
        assert TARGET.read_text() == result, "Layout erneut erzeugen"
    else:
        TARGET.write_text(result)
