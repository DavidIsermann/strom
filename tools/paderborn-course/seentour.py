# /// script
# requires-python = ">=3.12"
# dependencies = ["osmium==4.4.0", "numpy==2.5.5", "scipy==1.18.1", "rasterio==1.5.2", "pyproj==3.8.0", "shapely==2.2.0"]
# ///
"""PB 1. Build the closed loop, the deck profile and the surface changes."""

import argparse
import json
from pathlib import Path

import numpy as np
import osmium as osm
import shapely as geo
from generate import report, resample, route_ways, smooth
from scipy.ndimage import maximum_filter1d, median_filter
from scipy.spatial import cKDTree
from seentour_ways import CLIPS, WAYS
from shapely import LineString
from shapely.affinity import affine_transform
from survey import DX, DZ, LAT, LON, ROOT, Relief

BOUNDS = 475, 5729, 485, 5736
LOOSE = {"compacted", "gravel", "fine_gravel", "ground"}


def itinerary(cache):
    nodes, changes, decks = [], [], []
    source = cache / "seentour.osm.pbf"
    for tags, points in route_ways(source, WAYS, CLIPS, (*LOOSE, "paved")):
        a, b = points[0][0], points[-1][0]
        if tags.get("bridge") == "yes":
            if decks and decks[-1][1] == a:
                decks[-1][1] = b  # Four connected ways on the Franz Dirksmeyer-Brücke.
            else:
                decks.append([a, b])
        surface = tags.get("surface")
        if surface == "wood":
            kind = 3
        elif surface in LOOSE:
            kind = 2
        else:
            kind = int(surface in ("sett", "paving_stones"))
        if not changes or changes[-1][1] != kind:
            changes.append((a, kind))
        if nodes:
            assert nodes[-1] == points[0], a
        nodes.extend(points[bool(nodes) :])
    assert nodes.pop() == nodes[0]
    ids = [p[0] for p in nodes]
    assert len(ids) == len(set(ids))
    raw = np.array([p[1:] for p in nodes])
    assert LineString(np.vstack([raw, raw[0]])).is_ring
    return ids, raw, changes, decks


def riding_line(ids, raw):
    # Round off the end of the parallel paths at Maspernplatz. Filtering the
    # tight reversal would collapse the two legs on top of each other.
    theta = np.linspace(1.33, -1.82, 21)
    arc = [108, -48] + 20 * np.column_stack((np.cos(theta), np.sin(theta)))
    approx = np.vstack((raw[: ids.index(420149731) + 1], arc, raw[ids.index(8849822708) :]))
    axis = resample(approx, 1)
    t = np.roll(axis, -3, axis=0) - np.roll(axis, 3, axis=0)
    right = t[:, ::-1] * [-1, 1] / np.linalg.norm(t, axis=1)[:, None]
    line = resample(smooth(axis + 0.7 * right, 10), 1)
    for _ in range(24):
        dx, dz = (np.roll(line, -1, axis=0) - line).T
        angle = np.arctan2(dz, dx)
        bend = np.abs(np.angle(np.exp(1j * (angle - np.roll(angle, 1)))))
        tight = maximum_filter1d(bend, 57, mode="wrap") > 1 / 20
        tight[:220] = False  # Keep the turning arc.
        if not tight.any():
            break
        line = resample(line + smooth(tight.astype(float), 11)[:, None] * (smooth(line, 6) - line), 1)

    # Local clearance around buildings on the inside of a bend. Station on the
    # unmodified itinerary, displacement east/south and falloff, all in metres.
    corrections = [
        (2375, -1, -1, 26),
        (8988, 1, 6, 36),
        (21870, 3.8, -1.7, 30),
        (21958, 1.9, -1, 40),
        (22058, 1.3, -1.3, 20),
        (22325, -6.2, -0.2, 11),
        (22347, -5, 6.8, 25.4),
        (22370, 4.7, -3.7, 11),
        (22418, -1.3, 1.1, 13.1),
        (22440, 3.4, -2.9, 25.9),
    ]
    reference = LineString(np.vstack([raw, raw[0]]))
    curve = LineString(np.vstack([line, line[0]]))
    u = np.arange(len(line))
    for station, x, z, width in corrections:
        at = curve.project(reference.interpolate(station))
        line += np.exp(-0.5 * ((u - at) / width) ** 2)[:, None] * [x, z]
    return line


def profile(cache):
    ids, raw, changes, spans = itinerary(cache)
    line = riding_line(ids, raw)
    ref = LineString(np.vstack([raw, raw[0]]))
    index = cKDTree(line)

    def at(metres):
        return index.query(ref.interpolate(metres).coords[0])[1]

    nodes = dict(zip(ids, index.query(raw)[1]))
    decks = [(nodes[a], nodes[b]) for a, b in spans]
    # The DGM1 follows the Thune through culvert 106287152. PB 1 stays on
    # path 20849485 above it. Interpolate the bank across that cut without
    # adding the transverse, pedestrian-only footbridge 33294102 to the ride.
    culvert = at(15534), at(15547)
    relief = Relief(cache, BOUNDS)
    y = relief(line)
    # DGM1 shows the bed, or the road above an underpass. Use the approaches
    # for short bridges. Retain the crowns visible in DOM1 on both long spans.
    for a, b in [*decks, culvert]:
        assert 0 < a < b < len(y)
        lo, hi = a - 9, b + 8
        if b - a > 100:
            y[a - 15 : b + 8] = np.interp(
                np.arange(a - 15, b + 8),
                [a - 15, a, (a + b) / 2, b, b + 8],
                [-2.7, -2.1, -1.2, -1.5, -2.5],
            )
        elif b - a > 40:
            y[lo:hi] = np.interp(np.arange(lo, hi), [lo, a, (a + b) / 2, b, hi], [1, 2.2, 2.8, 2.4, 2.2])
        else:
            y[lo:hi] = np.linspace(np.median(y[lo - 5 : lo]), np.median(y[hi : hi + 5]), hi - lo)
    # The Pader flows between the two short decks north of the B 1.
    a, b = at(23708), at(23779)
    y[a:b] = 4.5
    # The rounder bend at Maspernplatz moves the riding line up the sides
    # of the ramps. Sample the ramps on the original path, not their banks.
    for a, b in [(69, 128), (164, 218)]:
        lo, hi = at(a), at(b)
        samples = [ref.interpolate(m).coords[0] for m in np.linspace(a, b, hi - lo)]
        y[lo:hi] = relief(np.asarray(samples))
    for a, b, start, end in [(128, 164, 4.7, 5.4), (26294, 26331, 6.7, 5.8)]:
        lo, hi = at(a), at(b)
        y[lo:hi] = np.linspace(start, end, hi - lo)
    y = smooth(median_filter(y, size=9, mode="wrap"), 23)
    path = resample(np.column_stack((line, y)), 3.8)
    assert LineString(np.vstack([path, path[0]])[:, :2]).is_ring
    ix = cKDTree(path[:, :2]).query(line)[1]
    surfaces = [[int(ix[nodes[i]]), kind] for i, kind in changes]
    assert surfaces[0][0] == 0 and surfaces == sorted(surfaces)
    return path, ix[decks].tolist(), surfaces


def basins(cache):
    """Lightweight shore outlines for map sound, independent of the scenery."""
    lakes = {
        324061,
        5709780,
        22921481,
        22921482,
        11214934,
        23295692,
        172030125,
        308408,
        19073040,
        19073041,
        20473253,
    }
    source = osm.FileProcessor(cache / "seentour.osm.pbf").with_locations("sparse_mem_array")
    areas = source.with_areas(osm.filter.KeyFilter("natural", "water"))
    factory = osm.geom.WKBFactory()
    result = []
    for area in areas.with_filter(osm.filter.EntityFilter(osm.osm.AREA)):
        if area.orig_id() not in lakes:
            continue
        shape = geo.from_wkb(factory.create_multipolygon(area))
        p = affine_transform(shape, [DX, 0, 0, -DZ, -LON * DX, LAT * DZ])
        ring = p.geoms[0].simplify(3).exterior.coords[:-1]
        result.append(np.rint(ring).astype(int).tolist())
    assert len(result) == len(lakes)
    return result


def encode(path, decks, surfaces, lakes):
    mm = np.rint(path * 1000).astype(int)
    deltas = np.diff(mm, axis=0, prepend=[[0, 0, 0]])
    data = {
        "attribution": "© OpenStreetMap contributors (ODbL 1.0), Geobasis NRW (dl-de/zero-2-0)",
        "decks": decks,
        "surfaces": surfaces,
        "basins": lakes,
        "deltas": deltas.tolist(),
    }
    return json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("],[", "],\n[") + "\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    path, decks, surfaces = profile(args.cache)
    report(path)
    output = ROOT / "src/paderborn-course/seen.json"
    text = encode(path, decks, surfaces, basins(args.cache))
    if args.check:
        if output.read_text() != text:
            raise SystemExit("Course changed. Check splits, crossings, landmarks and the scene survey.")
    else:
        output.write_text(text)
