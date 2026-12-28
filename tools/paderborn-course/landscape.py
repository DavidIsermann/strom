# /// script
# requires-python = ">=3.12"
# dependencies = ["osmium==4.4.0", "numpy==2.5.5", "scipy==1.18.1", "rasterio==1.5.2", "pyproj==3.8.0", "shapely==2.2.0"]
# ///
"""Bake a lightweight survey for the Paderborn scene, independent of the release pack.
Trees and hedges come from plants.py."""

import argparse
import json
import re
from pathlib import Path

import numpy as np
import osmium as osm
import shapely as geo
from itinerary import WAYS
from rasterio.features import rasterize
from rasterio.transform import Affine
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


def read(cache, track):
    source = (
        osm.FileProcessor(cache / "paderborn.osm.pbf", thread_pool=osm.io.ThreadPool(1))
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
    way_ids = set(map(abs, WAYS))
    fields, houses, streets = [], [], []
    for obj in source:
        if obj.is_node():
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
        if bldg in ("roof", "greenhouse", "carport", "hut", "shed", "garages", "garage"):
            continue
        if not corridor.intersects(shape) and obj.tags.get("aeroway") != "hangar":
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
            houses.append(
                [
                    round(np.clip(metres, 3.5, 28) * 10),
                    style,
                    *quantize(list(outline.exterior.coords)[:-1]),
                ]
            )
    return fields, houses, streets


def quantize(coords):
    return np.rint(np.array(coords) * 10).astype(int).ravel().tolist()


def build(cache, check):
    course = json.loads((ROOT / "src/paderborn-course/data.json").read_text())
    path = np.cumsum(np.array(course["deltas"]), axis=0)[:, :2] / 1000
    fields, houses, streets = read(cache, geo.LinearRing(path))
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
    for name, data in [
        ("relief", grid),
        ("buildings", {"buildings": houses}),
        ("streets", {"streets": streets}),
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
    print(len(houses), "buildings,", len(streets), "side roads")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    build(args.cache, args.check)
