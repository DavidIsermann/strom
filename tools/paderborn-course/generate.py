# /// script
# requires-python = ">=3.12"
# dependencies = ["osmium==4.4.0", "numpy==2.5.5", "scipy==1.18.1", "rasterio==1.5.2", "pyproj==3.8.0", "shapely==2.2.0"]
# ///
"""Build the closed PB 3 centreline and sample its DGM1 profile."""

import argparse
import json
from pathlib import Path

import numpy as np
import osmium as osm
import rasterio
from itinerary import WAYS
from scipy.ndimage import gaussian_filter1d, maximum_filter1d, median_filter
from scipy.spatial import cKDTree
from shapely import LineString
from survey import DATUM, DX, DZ, LAT, LON, ROOT, Relief, project


# Deck heights read from DOM1 (2023) along the riding line, in metres above the datum.
# Each pair is a distance from the mapped start of the bridge and a height. Where trees hide
# the deck, as over the Alme at km 15.2, only the banks from DGM1 are used.
DECKS = [
    [(-1, 8.47), (4, 8.46)],  # Mühlenstraße, south
    [(-1, 8.42), (3, 8.42), (10, 8.11)],  # Mühlenstraße, north
    [(-4, 84.39), (58, 86.76)],  # Querweg
    [(-4, 29.64), (0, 30.05), (7, 30.82), (12, 31.18), (17, 31.1), (21, 30.6), (24, 30.18)],  # Altenau
    [(-7, 28.0), (18, 28.6)],  # Alme
    [(-21, 20.08), (-14, 20.25), (39, 20.24), (46, 20.15), (60, 20.08)],  # Alme beside the B 64
    [(-14, 23.86), (0, 24.06), (28, 24.03), (35, 23.94)],  # Heinz-Nixdorf-Ring
    [(-4, 6.36), (1, 6.12), (7, 6.17), (11, 6.24)],  # Pader
]
# DGM1 falls towards the water before the mapped start of these two bridges over the Alme.
LONGER = {4: -4, 5: -14}

# Between Markt and Grube the mapped way hugs the western wall and the rounded corner would
# cut through a house. LoD2 leaves a lane of 9 m, so ride in the middle of it.
# Anchor, metres before and after it where the shift fades in and out, metres to the right.
NUDGES = [((275.0, 565.9), (-29, -2, 27, 49), -2.7)]


def route_ways(source, order, clips=None, extra_surfaces=()):
    reader = osm.FileProcessor(source).with_locations("sparse_mem_array")
    ways = {}
    for w in reader.with_filter(osm.filter.EntityFilter(osm.osm.WAY)).with_filter(
        osm.filter.IdFilter(list(map(abs, order)))
    ):
        ways[w.id] = (dict(w.tags), [(n.ref, *project(n.lon, n.lat)) for n in w.nodes])
    for wid in order:
        t, points = ways[abs(wid)]
        if wid < 0:
            points = points[::-1]
        if clips and wid in clips:
            refs = [p[0] for p in points]
            a, b = clips[wid]
            points = points[refs.index(a) : refs.index(b) + 1]
            assert len(points) > 1, wid
        one = t.get("oneway:bicycle", t.get("oneway", "yes" if t.get("junction") == "roundabout" else None))
        assert one not in (("yes", "1", "true") if wid < 0 else ("-1",)), wid
        assert t["highway"] in {
            "track",
            "cycleway",
            "path",
            "pedestrian",
            "service",
            "unclassified",
            "tertiary",
            "secondary",
            "living_street",
            "residential",
            "footway",
        }, wid
        assert t.get("surface") in (None, "sett", "asphalt", "concrete", "paving_stones", "wood", *extra_surfaces), wid
        assert t.get("bicycle") not in ("no", "private", "dismount", "use_sidepath"), wid
        if t["highway"] in ("pedestrian", "footway") or t.get("access") in ("private", "no", "destination"):
            assert t.get("bicycle") in ("yes", "designated"), wid
        yield t, points


def itinerary(cache):
    nodes, bridges = [], []
    for t, points in route_ways(cache / "paderborn.osm.pbf", WAYS):
        if t.get("bridge") == "yes":
            bridges.append((points[0][0], points[-1][0]))
        if nodes:
            assert nodes[-1] == points[0], points[0][0]
        nodes.extend(points[bool(nodes) :])
    assert nodes[-1] == nodes[0]
    nodes.pop()
    assert len({n[0] for n in nodes}) == len(nodes)
    return {key: (x, z) for key, x, z in nodes}, bridges


def resample(line, spacing):
    loop = np.vstack([line, line[0]])
    distances = np.r_[0, np.cumsum(np.linalg.norm(np.diff(loop, axis=0), axis=1))]
    stations = np.linspace(0, distances[-1], round(distances[-1] / spacing), endpoint=False)
    return np.array([np.interp(stations, distances, v) for v in loop.T]).T


def smooth(line, sigma):
    return gaussian_filter1d(line, sigma, axis=0, mode="wrap")


def nudge(line):
    right = np.roll(line, -1, axis=0) - np.roll(line, 1, axis=0)
    right = right[:, ::-1] * [-1, 1] / np.linalg.norm(right, axis=1)[:, None]
    for anchor, stops, shift in NUDGES:
        centre = np.argmin(((line - anchor) ** 2).sum(axis=1))
        at = np.arange(stops[0], stops[-1] + 1)
        ramp = np.interp(at, stops, [0, 1, 1, 0])
        line[centre + at] += (shift * ramp**2 * (3 - 2 * ramp))[:, None] * right[centre + at]
    return resample(line, 1)


def profile(nodes, bridges, relief):
    raw = np.array(list(nodes.values()))
    line = resample(smooth(resample(raw, 1), 9), 1)
    line = resample(smooth(line, 6), 1)
    # Locally widen the sharp turns, especially the hairpin below the airfield.
    # Applying the same filter everywhere would cut through the old town.
    for _ in range(18):
        dx, dz = (np.roll(line, -1, axis=0) - line).T
        angle = np.arctan2(dz, dx)
        bends = np.abs(np.angle(np.exp(1j * (angle - np.roll(angle, 1)))))
        tight = maximum_filter1d(bends, 51, mode="wrap") > 1 / 13
        if not tight.any():
            break
        line = resample(line + smooth(tight.astype(float), 11)[:, None] * (smooth(line, 6) - line), 1)
    line = nudge(line)
    index = cKDTree(line)
    y = relief(line)
    near = np.zeros(len(line))
    for (a, _), knots in zip(bridges, DECKS, strict=True):
        start = index.query(nodes[a])[1]
        at = np.arange(knots[0][0], knots[-1][0] + 1)
        y[start + at] = np.interp(at, *np.transpose(knots))
        near[start + at[0] - 12 : start + at[-1] + 13] = 1
    y = median_filter(y, size=9, mode="wrap")
    # A long filter calms the noise of the terrain model but would level a humpback bridge.
    near = smooth(near, 8)
    y = near * smooth(y, 5) + (1 - near) * smooth(y, 19)
    path = resample(np.column_stack((line, y)), 3.5)
    assert LineString(np.vstack([path, path[0]])[:, :2]).is_ring
    # Start on the straight at the western end of Maspernplatz, past the bend.
    # This leaves room for riders passing one another across the lap seam.
    return np.roll(path, -9, axis=0)


def report(path):
    steps = np.roll(path, -1, axis=0) - path
    length = np.linalg.norm(steps, axis=1)
    stations = np.r_[0, length.cumsum()[:-1]]
    heading = np.arctan2(steps[:, 1], steps[:, 0])
    bend = np.angle(np.exp(1j * (heading - np.roll(heading, 1))))
    grade = 100 * steps[:, 2] / np.linalg.norm(steps[:, :2], axis=1)
    print(f"{len(path)} points, {length.sum():.2f} m, ascent {steps[:, 2].clip(min=0).sum():.2f} m")
    print(
        f"Grade {grade.min():.2f}% at {stations[grade.argmin()]:.0f}, {grade.max():.2f}% at {stations[grade.argmax()]:.0f}"
    )
    print(
        f"Min radius {min(length / np.maximum(np.abs(bend), 1e-10)):.1f} m at {stations[np.abs(bend).argmax()]:.0f}"
    )
    return stations


def river(cache, relief):
    """Paired Alme cross sections for the overview and the river in the valley."""
    ids = [909364078, 909364079, 817669599]
    reader = osm.FileProcessor(cache / "paderborn.osm.pbf").with_locations("sparse_mem_array")
    ways = {}
    for w in reader.with_filter(osm.filter.EntityFilter(osm.osm.WAY)).with_filter(osm.filter.IdFilter(ids)):
        ways[w.id] = [project(n.lon, n.lat) for n in w.nodes]
    axis = LineString([p for i in ids for p in ways[i]]).simplify(1.8).segmentize(15)
    xz = np.array(axis.coords)
    height = gaussian_filter1d(relief(xz), 2, mode="nearest")
    height = np.minimum.accumulate(height) - 0.25
    return np.rint(np.column_stack([xz, height]) * 10).astype(int).tolist()


def overpasses(cache, relief, path):
    """Both carriageways of the two A 33 bridges and the B 64 underpass."""
    pairs = [
        ((24721351,), (24721353, 61048935)),
        ((23855783,), (297939709,)),
        ((150747904,), (150747906,)),
    ]
    ids = [way for pair in pairs for side in pair for way in side]
    reader = osm.FileProcessor(cache / "paderborn.osm.pbf").with_locations("sparse_mem_array")
    ways = {}
    for way in reader.with_filter(osm.filter.EntityFilter(osm.osm.WAY)).with_filter(osm.filter.IdFilter(ids)):
        assert way.tags.get("bridge") == "yes"
        ways[way.id] = [project(n.lon, n.lat) for n in way.nodes]

    grids = {}

    def surface(x, z):
        e, n = relief.utm.transform(LON + x / DX, LAT - z / DZ)
        tile = f"dom1_32_{int(e // 1000)}_{int(n // 1000)}_1_nw_2023.tif"
        if tile not in grids:
            with rasterio.open(cache / "dom" / tile) as src:
                assert src.crs.to_epsg() == 25832
                grids[tile] = src.read(1)
        return grids[tile][999 - int(n % 1000), int(e % 1000)] - DATUM

    course = LineString(path[:, :2])
    lengths = [np.r_[0, np.cumsum(np.linalg.norm(np.diff(a, axis=0), axis=1))] for a in (path[:, :2], path)]
    crossings = []
    for pair in pairs:
        stations, axes = [], []
        for side in pair:
            line = LineString([p for way in side for p in ways[way]])
            cross = course.intersection(line)
            assert cross.geom_type == "Point" and not cross.is_empty
            stations.append(np.interp(course.project(cross), *lengths))
            # The median across the lane excludes most vehicles and edge barriers.
            samples = np.linspace(0, line.length, max(3, round(line.length / 16) + 1))
            points = np.array([line.interpolate(s).coords[0] for s in samples])
            right = np.gradient(points, axis=0)[:, ::-1] * [-1, 1]
            right /= np.linalg.norm(right, axis=1)[:, None]
            heights = [np.median([surface(*(p + j * r)) for j in range(-2, 3)]) for p, r in zip(points, right)]
            y = median_filter(heights, size=5, mode="nearest")
            assert np.all(np.abs(np.diff(y)) < 2)
            axes.append(np.rint(np.column_stack([points, y]) * 10).astype(int).tolist())
        crossings.append({"at": round(float(np.mean(stations)), 1), "axes": axes})
    return crossings


def encode(path, bridges, nodes, alme, crossings):
    # Round absolute coordinates before delta encoding, avoiding accumulated drift.
    millimetres = np.rint(path * 1000).astype(int)
    deltas = np.diff(millimetres, axis=0, prepend=[[0, 0, 0]])
    index = cKDTree(path[:, :2])
    decks = [index.query([nodes[a], nodes[b]])[1].tolist() for a, b in bridges]
    for i, metres in LONGER.items():
        decks[i][0] += round(metres / 3.5)
    return (
        json.dumps(
            {
                "attribution": "© OpenStreetMap contributors (ODbL 1.0), Geobasis NRW (dl-de/zero-2-0)",
                "decks": decks,
                "alme": alme,
                "overpasses": crossings,
                "deltas": deltas.tolist(),
            },
            ensure_ascii=False,
            separators=(",", ":"),
        ).replace("],[", "],\n[")
        + "\n"
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    nodes, bridges = itinerary(args.cache)
    relief = Relief(args.cache)
    path = profile(nodes, bridges, relief)
    report(path)
    output = ROOT / "src/paderborn-course/data.json"
    text = encode(path, bridges, nodes, river(args.cache, relief), overpasses(args.cache, relief, path))
    if args.check:
        if output.read_text() != text:
            raise SystemExit("Course has changed. Check splits, climbs, landmarks and the scene survey.")
    else:
        output.write_text(text)
