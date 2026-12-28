# /// script
# requires-python = ">=3.12"
# dependencies = ["osmium==4.4.0", "numpy==2.5.5", "scipy==1.18.1", "rasterio==1.5.2", "pyproj==3.8.0", "shapely==2.2.0"]
# ///
"""Bake a lightweight survey for the Paderborn scene, independent of the release pack."""

import argparse
import json
import re
from pathlib import Path

import numpy as np
import osmium as osm
import rasterio
import shapely as geo
from itinerary import WAYS
from rasterio.features import rasterize
from rasterio.transform import Affine
from scipy.ndimage import gaussian_filter, maximum_filter
from scipy.spatial import cKDTree
from shapely.affinity import affine_transform
from survey import DX, DZ, LAT, LON, ROOT, Relief, project

DEST = ROOT / "src/paderborn"
X, Z, STEP, WIDTH, DEPTH = -4560, -1440, 24, 349, 385
TYPES = ("natural", "landuse", "leisure", "building", "aeroway", "waterway")


def kind(tags):
    land, natural = tags.get("landuse"), tags.get("natural")
    if natural == "water" or tags.get("waterway") == "riverbank":
        return 7
    if natural == "wood" or land == "forest":
        return 6
    if land in ("residential", "commercial", "retail", "industrial", "railway"):
        return 4
    if land == "farmland":
        return 2 if tags.get("crop") != "maize" else 3
    if tags.get("aeroway") == "aerodrome":
        return 5
    if tags.get("leisure") in ("park", "garden", "playground") or land in ("cemetery", "allotments"):
        return 1
    return 0


def read(cache, track, file="paderborn.osm.pbf", itinerary=WAYS, landmarks=None, airfield=True):
    source = (
        osm.FileProcessor(cache / file, thread_pool=osm.io.ThreadPool(1))
        .with_locations("sparse_mem_array")
        .with_areas(osm.filter.KeyFilter(*TYPES))
        .with_filter(osm.filter.KeyFilter(*TYPES, "highway"))
    )
    factory = osm.geom.WKBFactory()
    corridor = track.buffer(260)
    roads = track.buffer(88)
    keep_free = track.buffer(5.5)
    for area in (corridor, roads, keep_free):
        geo.prepare(area)
    way_ids = set(map(abs, itinerary))
    fields, houses, trees, streets = [], [], [], []
    for obj in source:
        if obj.is_node():
            if obj.tags.get("natural") == "tree":
                trees.append(project(obj.lon, obj.lat))
            continue
        if obj.is_way():
            road = obj.tags.get("highway")
            if obj.id in way_ids or road not in (
                "residential",
                "tertiary",
                "unclassified",
                "secondary",
                "living_street",
                "primary",
                "cycleway",
                "pedestrian",
            ):
                continue
            if obj.tags.get("bridge") or obj.tags.get("tunnel") or obj.tags.get("area") == "yes":
                continue
            line = geo.LineString([project(n.lon, n.lat) for n in obj.nodes])
            if not roads.intersects(line):
                continue
            width = (
                3 if road in ("cycleway", "pedestrian") else 7 if road in ("primary", "secondary") else 5
            )
            for part in geo.get_parts(line.intersection(roads)):
                if part.length > 6:
                    streets.append([width, *quantize(part.simplify(0.65).coords)])
            continue
        if not obj.is_area():
            continue
        bldg = obj.tags.get("building")
        cover = kind(obj.tags)
        if not bldg and not cover:
            continue
        shape = affine_transform(
            geo.from_wkb(factory.create_multipolygon(obj)), [DX, 0, 0, -DZ, -LON * DX, LAT * DZ]
        )
        if not bldg:
            if shape.area > 100:
                fields.append((shape, cover))
            continue
        if landmarks is not None and obj.orig_id() in landmarks:
            # Hand-built sights still exclude treetops from the surface model.
            landmarks[obj.orig_id()] = shape
            continue
        if bldg in ("roof", "greenhouse", "carport", "hut", "shed", "garages", "garage"):
            continue
        if not corridor.intersects(shape) and not (airfield and obj.tags.get("aeroway") == "hangar"):
            continue
        for part in shape.geoms:
            if part.area < 32 or not part.is_valid:
                continue
            distance = part.distance(track)
            if distance > 110 and part.area < 150:
                continue
            if keep_free.intersects(part):
                # Clip the occasional projecting facade where an indoor bend was rounded.
                part = max(geo.get_parts(part.difference(keep_free)), key=lambda g: g.area, default=None)
                if part is None or part.area < 36:
                    continue
            outline = part.simplify(0.52 if distance < 75 else 1.6)
            if outline.geom_type != "Polygon" or outline.distance(track) < 4.9:
                continue
            floors = obj.tags.get("building:levels", "")
            height = re.match(r"[0-9.]+", obj.tags.get("height", ""))
            high = bldg in ("church", "cathedral", "chapel")
            flat = obj.tags.get("roof:shape") == "flat" or bldg in ("industrial", "commercial", "warehouse")
            levels = int(floors) if floors.isdigit() else 3 if part.area > 240 and not flat else 2
            metres = float(height.group()) if height else 15 if high else levels * 3.25 + 0.5
            style = 2 if high else 0 if flat else 1
            if obj.from_way() and obj.orig_id() == 101340973:
                # Schloß Hamborn. DOM1 puts the eaves at 11–12 m and the ridge at 16–17 m.
                metres, style = 11.5, 3
            if obj.from_way() and obj.orig_id() in (127169137, 127169138, 160826374, 173566716):
                # Reithalle, Marstall and Schlosswache in the Neuhaus park.
                style = 4 if obj.tags.get("roof:colour") == "grey" else 5
            houses.append(
                [
                    round(np.clip(metres, 3.5, 28) * 10),
                    style,
                    *quantize(list(outline.exterior.coords)[:-1]),
                ]
            )
    return fields, houses, trees, streets


def quantize(coords):
    return np.rint(np.array(coords) * 10).astype(int).ravel().tolist()


def airfield_verge(cache, relief, route):
    """Tree crowns along the west side of the airfield, away from buildings."""
    # The western approach has scattered trees and a gap in the middle.
    # Match the peaks in the 1 m canopy to the nearest point of the riding line.
    index = cKDTree(route)
    metres = np.r_[0, np.cumsum(np.linalg.norm(np.diff(route, axis=0), axis=1))]
    tops = {}
    for e, n in [(483, 5725), (483, 5726), (484, 5725)]:
        tile = f"1_32_{e}_{n}_1_nw_2023.tif"
        with rasterio.open(cache / "dom" / ("dom" + tile)) as dom, rasterio.open(
            cache / "dgm" / ("dgm" + tile)
        ) as dgm:
            assert dom.crs == dgm.crs and dom.transform == dgm.transform
            canopy = gaussian_filter(dom.read(1) - dgm.read(1), 0.85)
        y, x = np.nonzero((maximum_filter(canopy, 7) == canopy) & (canopy > 4))
        lon, lat = relief.utm.transform(
            e * 1000 + x + 0.5, (n + 1) * 1000 - y - 0.5, direction="INVERSE"
        )
        points = np.column_stack(project(lon, lat))
        gaps, indices = index.query(points)
        for i, gap, p, h in zip(indices, gaps, points, canopy[y, x]):
            if 4660 < metres[i] < 5500 and 1 < gap < 15 and (i not in tops or h > tops[i][2]):
                # Keep the measured station and side, leaving room for the cycling cameras.
                pos = route[i] + (p - route[i]) * max(1, 9.5 / gap)
                tops[i] = (*pos, h)
    return list(tops.values())


def plants(fields, trees, route, houses, streets, crowns, alme):
    """Sample actual tree nodes, then fill the woods, parks and hedgerows beside the track."""
    rng = np.random.default_rng(1069752)
    index = cKDTree(route)
    xy = np.array(trees)
    gap = index.query(xy)[0]
    xy = xy[(gap > 7.6) & (gap < 140)]
    height = rng.uniform(7, 15, len(xy))
    batches = [np.column_stack((xy, height))]
    for shape, cover in fields:
        if cover not in (1, 6):
            continue
        x1, z1, x2, z2 = shape.bounds
        if x1 > 3200 or z1 > 8100 or x2 < -4450 or z2 < -1200:
            continue
        density = 42 if cover == 6 else 165
        points = rng.uniform((x1, z1), (x2, z2), (min(80000, round((x2 - x1) * (z2 - z1) / density)), 2))
        points = points[geo.contains_xy(shape, *points.T)]
        dist = index.query(points)[0]
        keep = (dist > 8.5) & (dist < 500) & (rng.random(len(points)) < np.minimum(1, (95 / dist) ** 1.5))
        h = rng.uniform(8, 18, keep.sum())
        batches.append(np.column_stack((points[keep], h)))
    # An irregular hedge interspersed with occasional trees, leaving the summit open.
    for sign in (-1, 1):
        p = route[::3]
        tangent = np.roll(p, -1, axis=0) - np.roll(p, 1, axis=0)
        right = tangent[:, ::-1] * [-1, 1] / np.linalg.norm(tangent, axis=1)[:, None]
        d = np.arange(len(p)) * 10.5
        rural = (
            ((d > 3660) & (d < 4660))
            | ((d > 6100) & (d < 8080))
            | ((d > 9550) & (d < 13350))
            | ((d > 15300) & (d < 17600))
            | ((d > 18100) & (d < 20200))
        )
        is_tree = rng.random(len(p)) < 0.29
        gap = np.where(is_tree, rng.uniform(9, 17, len(p)), rng.uniform(6, 8, len(p)))
        h = np.where(is_tree, rng.uniform(7, 14, len(p)), rng.uniform(1, 2.8, len(p)))
        # Tall shrubs spread laterally at the height of the photo camera
        # and the crowd. Reserve the full verge, including on tight bends.
        room = np.where(is_tree, 8, 5.1 + 1.45 * h)
        q = p + right * sign * np.maximum(gap, room + 0.2)[:, None]
        mask = rural & (np.sin(d / 106 + sign * 2) > -0.34) & (index.query(q)[0] > room)
        batches.append(np.column_stack((q[mask], h[mask])))
    # In the built-up stretches plant small groups in open gardens. Leave
    # room for the pavement and entrances, including on the inside of a bend.
    occupied = geo.STRtree(
        [geo.Polygon(np.array(row[2:]).reshape(-1, 2) / 10) for row in houses]
        + [geo.LineString(np.array(line[1:]).reshape(-1, 2) / 10).buffer(line[0] / 2) for line in streets]
        + [geo.LineString(np.array(alme)[:, :2] / 10).buffer(4.5)]
    )
    for sign in (-1, 1):
        p = route[::4]
        d = np.arange(len(p)) * 14
        built = (
            (d < 3560)
            | ((d > 8140) & (d < 9220))
            | ((d > 13420) & (d < 15160))
            | ((d > 17100) & (d < 18100))
            | (d > 20500)
        )
        tangent = np.roll(p, -1, axis=0) - np.roll(p, 1, axis=0)
        right = tangent[:, ::-1] * [-1, 1] / np.linalg.norm(tangent, axis=1)[:, None]
        q = p + right * sign * rng.uniform(8.5, 23, len(p))[:, None]
        q = q[built & (index.query(q)[0] > 8.5)]
        distance = occupied.query_nearest(geo.points(q), return_distance=True, all_matches=False)[1]
        q = q[distance > 3]
        batches.append(np.column_stack((q, rng.uniform(5, 11, len(q)))))
    # Apply the same exclusion to the entire scene, including woodland and roadside hedges.
    # Test rounded positions so the coordinates sent to the renderer still clear the asphalt.
    wood = np.rint(np.vstack([*batches, crowns]) * 10).astype(int)
    gaps = occupied.query_nearest(geo.points(wood[:, :2] / 10), return_distance=True, all_matches=False)[1]
    return wood[gaps > np.where(wood[:, 2] < 40, 1.6, 0.65)].tolist()


def build(cache, check):
    course = json.loads((ROOT / "src/paderborn-course/data.json").read_text())
    path = np.cumsum(np.array(course["deltas"]), axis=0)[:, :2] / 1000
    fields, houses, trees, streets = read(cache, geo.LinearRing(path))
    relief = Relief(cache)
    x, z = np.meshgrid(X + STEP * np.arange(WIDTH), Z + STEP * np.arange(DEPTH))
    heights = relief(np.column_stack((x.ravel(), z.ravel()))).reshape(x.shape)
    cover = rasterize(
        sorted(fields, key=lambda a: a[1]),
        out_shape=x.shape,
        dtype="uint8",
        transform=Affine(STEP, 0, X - STEP / 2, 0, STEP, Z - STEP / 2),
    )
    # Paved market and old town. Leave mapped parks and water intact.
    square = (x > 145) & (x < 400) & (z > 415) & (z < 860)
    cover[square & (cover == 0)] = 4
    table = np.rint(heights * 10).astype(int) * 10 + cover
    grid = {"x": X, "z": Z, "step": STEP, "cells": table.tolist()}
    crowns = airfield_verge(cache, relief, path)
    wood = plants(fields, trees, path, houses, streets, crowns, course["alme"])
    for name, data in [
        ("relief", grid),
        ("sites", {"buildings": houses, "trees": wood, "streets": streets}),
    ]:
        dest = DEST / (name + ".json")
        source = {"attribution": course["attribution"], **data}
        text = json.dumps(source, ensure_ascii=False, separators=(",", ":")).replace("],[", "],\n[") + "\n"
        if check:
            if text != dest.read_text():
                raise SystemExit(f"{name} has changed. Check the scenery and the road clearance.")
        else:
            dest.write_text(text)
        print(name, dest.stat().st_size)
    print(len(houses), "buildings,", len(wood), "plants,", len(streets), "side roads")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    build(args.cache, args.check)
