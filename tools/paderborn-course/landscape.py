# /// script
# requires-python = ">=3.12"
# dependencies = ["osmium==4.4.0", "numpy==2.5.5", "scipy==1.18.1", "rasterio==1.5.2", "pyproj==3.8.0", "shapely==2.2.0"]
# ///
"""Bake a lightweight survey for the Paderborn scene, independent of the release pack.
Trees and hedges come from plants.py, buildings from tools/paderborn-city."""

import argparse
import json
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


def read(cache, track, file="paderborn.osm.pbf", itinerary=WAYS, *, tree=None, building=None):
    source = (
        osm.FileProcessor(cache / file, thread_pool=osm.io.ThreadPool(1))
        .with_locations("sparse_mem_array")
        .with_areas(osm.filter.KeyFilter(*TYPES))
        .with_filter(osm.filter.KeyFilter(*TYPES, "highway"))
    )
    factory = osm.geom.WKBFactory()
    roads = track.buffer(88)
    geo.prepare(roads)
    way_ids = set(map(abs, itinerary))
    fields, streets = [], []
    for obj in source:
        if obj.is_node():
            if tree is not None and obj.tags.get("natural") == "tree":
                tree(project(obj.lon, obj.lat))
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
        is_building = obj.tags.get("building")
        cover = kind(obj.tags)
        if (is_building and building is None) or (not is_building and not cover):
            continue
        shape = affine_transform(
            geo.from_wkb(factory.create_multipolygon(obj)), [DX, 0, 0, -DZ, -LON * DX, LAT * DZ]
        )
        if is_building:
            building(obj, shape)
        elif shape.area > 100:
            fields.append((shape, cover))
    return fields, streets


def quantize(coords):
    return np.rint(np.array(coords) * 10).astype(int).ravel().tolist()


def build(cache, check):
    course = json.loads((ROOT / "src/paderborn-course/data.json").read_text())
    path = np.cumsum(np.array(course["deltas"]), axis=0)[:, :2] / 1000
    fields, streets = read(cache, geo.LinearRing(path))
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
    print(len(streets), "side roads")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    build(args.cache, args.check)
