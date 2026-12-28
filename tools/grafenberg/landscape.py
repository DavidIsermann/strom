# /// script
# requires-python = ">=3.12"
# dependencies = ["osmium==4.4.0", "numpy==2.5.5", "scipy==1.18.1", "rasterio==1.5.2", "pyproj==3.8.0", "shapely==2.2.0"]
# ///
"""Bake a lightweight survey for the Grafenberg scene, independent of the release pack."""

import argparse
import json
import re
from pathlib import Path

import numpy as np
import shapely as geo
from itinerary import WAYS
from rasterio.features import rasterize
from rasterio.transform import Affine
from scipy.spatial import cKDTree
from features import objects
from imagery import Imagery
from survey import ROOT, Relief

DEST = ROOT / "src/grafenberg"
STEP = 16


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


def quantize(coords):
    return np.rint(np.array(coords) * 10).astype(int).ravel().tolist()


def pixel_centres(shape, step):
    x, z, right, bottom = shape.bounds
    cols = np.arange(np.ceil(x), right, step)
    rows = np.arange(np.ceil(z), bottom, step)
    a, b = np.meshgrid(cols, rows)
    keep = geo.contains_xy(shape, a, b)
    return np.column_stack((a[keep], b[keep]))


def shorelines(fields, relief, path):
    """Keep the islands. Estimate each level from the bare ground *inside* the shore."""
    sheets = []
    track = geo.LinearRing(path[:, :2])
    loc = geo.points(path[:, :2])
    for shape, cover in fields:
        if cover != 7:
            continue
        for part in geo.get_parts(geo.make_valid(shape)):
            if part.geom_type != "Polygon" or part.area < 30:
                continue
            if not geo.dwithin(part, track, 410 if part.area > 35000 else 195):
                continue
            bank = geo.set_precision(part.simplify(0.65), 0.1)
            if bank.is_empty or bank.geom_type != "Polygon":
                continue
            interior = part.buffer(-2)
            step = max(2, round(np.sqrt(part.area / 3000)))
            points = pixel_centres(interior if not interior.is_empty else part, step)
            if len(points) < 3:
                continue
            y = np.median(relief(points))
            # Smoothed bridge approaches have to clear the deck slab. Narrow
            # streams, unlike lakes, often include one bank in DGM1.
            near = geo.dwithin(bank, loc, 4)
            if near.any():
                y = min(y, path[near, 2].min() - 0.78)
            rings = [bank.exterior, *bank.interiors]
            sheets.append(
                {
                    "level": round(float(y) * 10),
                    "rings": [quantize(r.coords[:-1]) for r in rings],
                }
            )
    return sheets


def heights(houses, imagery, relief):
    """Prefer a measured cornice. Skip poorly covered or tree-obscured roofs."""
    measured = 0
    for row in houses:
        building = geo.Polygon(np.reshape(row[2:], (-1, 2)) / 10)
        pixels = pixel_centres(building, 1.6)
        if len(pixels) < 12:
            continue
        dom = imagery.surface(pixels)
        valid = np.isfinite(dom)
        if valid.mean() < 0.8:
            continue
        elevation = dom[valid] - np.median(relief(pixels[valid]))
        eave, top = np.percentile(elevation, [24, 83])
        if eave < 3 or eave > 38 or top - eave > 10:
            continue
        row[0] = round(eave * 10)
        if row[1] < 2:
            row[1] = int(top - eave > 1.2)
        measured += 1
    print(measured, "buildings with DOM1 heights")


def obstacles(houses, streets, water, landmarks):
    return geo.STRtree(
        list(landmarks.values())
        + [geo.Polygon(np.reshape(row[2:], (-1, 2)) / 10) for row in houses]
        + [geo.LineString(np.reshape(line[1:], (-1, 2)) / 10).buffer(line[0] / 2) for line in streets]
        + [
            geo.Polygon(
                np.reshape(lake["rings"][0], (-1, 2)) / 10,
                [np.reshape(r, (-1, 2)) / 10 for r in lake["rings"][1:]],
            )
            for lake in water
        ]
    )


def wood(imagery, relief, track, trees, exclusions):
    """Use crown maxima close to the track, OSM tree nodes in gaps in the imagery."""
    crowns = np.vstack(list(imagery.crowns(relief)))
    missing = np.array(trees)
    missing = missing[geo.dwithin(track, geo.points(missing), 170)]
    far = cKDTree(crowns[:, :2]).query(missing)[0] > 4
    hints = missing[far]
    # The species and height at an OSM-only point are unknown.
    plants = np.vstack([crowns, np.column_stack([hints, np.full(len(hints), 10)])])
    plants = np.rint(plants * 10).astype(int)
    points = geo.points(plants[:, :2] / 10)
    path = cKDTree(np.array(track.coords))
    gap = path.query(plants[:, :2] / 10)[0]
    rng = np.random.default_rng(1168)
    distance = exclusions.query_nearest(points, return_distance=True, all_matches=False)[1]
    near = (gap > np.where(plants[:, 2] < 40, 6, 8.5)) & (distance > 1.6)
    thin = rng.random(len(plants)) < np.minimum(1, (140 / np.maximum(gap, 1)) ** 1.6)
    keep = near & thin & (gap < 510) & (plants[:, 2] < 330)
    return plants[keep].tolist()


# Overall building outlines replaced by hand-built landmarks, keyed by OSM type and id.
LANDMARKS = {
    "w146536154",  # ARAG tower
    "w146786343",  # Eisstadion an der Brehmstraße
    "w127958723", "w127958727", "w606149338",  # racecourse stands and canopy
    "w24659036", "w1499574042",  # St. Margareta with its crossing tower
}
ROADS = {
    "cycleway": 3, "pedestrian": 3, "residential": 5, "living_street": 4,
    "unclassified": 5, "tertiary": 6, "secondary": 7, "primary": 8,
    "track": 3, "service": 3,
}


def read(cache, track):
    """Use unsimplified shapes for exclusions. Never cut a facade to make a bend fit."""
    corridor = track.buffer(260)
    roads = track.buffer(102)
    close = track.buffer(4.0)
    for area in (corridor, roads, close):
        geo.prepare(area)
    itinerary = {"w" + str(abs(w)) for w in WAYS}
    fields, houses, trees, streets = [], [], [], []
    fixtures, landmarks = [], {}
    for ref, tags, shape in objects(cache):
        if shape.geom_type == "Point":
            if tags.get("natural") == "tree":
                trees.append(shape.coords[0])
            elif roads.contains(shape):
                fixtures.append((tags, shape))
            continue
        if shape.geom_type == "LineString":
            if ref in ("w146786401", "w22397991"):
                # The outer branch of the Düssel already has an area. On the
                # inner branch use its mapped width. Estimate 2 m on Pillebach.
                width = float(tags.get("width", "2"))
                for part in geo.get_parts(shape.intersection(roads)):
                    if part.length > 10:
                        fields.append((part.buffer(width / 2, cap_style="flat"), 7))
            width = ROADS.get(tags.get("highway"))
            if not width or ref in itinerary or not roads.intersects(shape):
                continue
            if tags.get("bridge") or tags.get("tunnel") or tags.get("area") == "yes":
                continue
            for part in geo.get_parts(shape.intersection(roads)):
                if part.length > 6:
                    streets.append([width, *quantize(part.simplify(0.55).coords)])
            continue
        if tags.get("shelter_type") == "public_transport" and roads.intersects(shape):
            fixtures.append((tags, shape.centroid))
            continue
        bldg = tags.get("building")
        if not bldg:
            cover = kind(tags)
            if cover and shape.area > 80:
                fields.append((shape, cover))
            continue
        if ref in LANDMARKS:
            landmarks[ref] = shape
            continue
        if bldg in ("roof", "greenhouse", "carport", "hut", "shed", "garages", "garage"):
            continue
        if not corridor.intersects(shape) or shape.area < 30:
            continue
        distance = shape.distance(track)
        if distance > 110 and shape.area < 160:
            continue
        simple = shape.simplify(0.36 if distance < 75 else 1.5)
        if simple.geom_type != "Polygon":
            continue
        if close.intersects(simple):
            simple = shape
            if close.intersects(simple):
                raise ValueError(f"Building in riding corridor: {ref}")
        floors = tags.get("building:levels", "")
        height = re.match(r"[0-9]+(?:[.][0-9]+)?", tags.get("height", ""))
        high = bldg in ("church", "cathedral", "chapel")
        flat = tags.get("roof:shape") == "flat" or bldg in ("industrial", "commercial", "warehouse")
        levels = int(floors) if floors.isdigit() else 3 if shape.area > 240 and not flat else 2
        metres = float(height.group()) if height else 15 if high else levels * 3.25 + 0.5
        houses.append([round(np.clip(metres, 3.5, 85) * 10), 2 if high else 0 if flat else 1,
                       *quantize(list(simple.exterior.coords)[:-1])])
    if set(landmarks) != LANDMARKS:
        raise ValueError(f"Missing landmark footprints: {LANDMARKS - set(landmarks)}")
    return fields, houses, trees, streets, fixtures, landmarks


def grid(relief, fields, imagery, path):
    """Low-frequency terrain plus four-metre DGM samples in the road corridor."""
    west, north = np.maximum([800, -7168], np.floor((path.min(axis=0) - 800) / STEP) * STEP).astype(int)
    east, south = np.minimum([9376, 1424], np.ceil((path.max(axis=0) + 800) / STEP) * STEP).astype(int)
    x, z = np.meshgrid(np.arange(west, east + 1, STEP), np.arange(north, south + 1, STEP))
    sample = np.column_stack((x.ravel(), z.ravel()))
    heights = relief(sample).reshape(x.shape)
    cover = rasterize(
        sorted(fields, key=lambda a: a[1]),
        out_shape=x.shape, dtype="uint8",
        transform=Affine(STEP, 0, west - STEP / 2, 0, STEP, north - STEP / 2),
    )
    i, j = imagery.pixels(sample)
    # Choose a palette entry from the DOP average. In shadows or beyond the
    # imagery corridor keep the mapped cover, particularly water and woods.
    rgb = np.mean(
        [imagery.rgb[i + dz, j + dx] for dz in range(-6, 7, 3) for dx in range(-6, 7, 3)], axis=0
    ).reshape(*x.shape, 3)
    r, g, b = rgb.transpose(2, 0, 1)
    grass = (g > r + 5) & (g > b + 8)
    cover[(cover == 4) & grass] = 1
    cover[(cover == 0) & (r > 120) & (b > 103) & ~grass] = 4
    cover[(cover == 2) & (r > g)] = 3
    cover[(cover == 0) & grass & (g < 68)] = 6
    cells = np.rint(heights * 10).astype(int) * 10 + cover

    # Sixteen additional samples in each selected cell. The next cell owns
    # the east and south edge, so neighbours always interpolate the same edge.
    gap = cKDTree(path).query(sample + STEP / 2)[0]
    indices = np.flatnonzero(gap < 56)
    u, v = np.meshgrid(np.arange(4), np.arange(4))
    points = sample[indices, None, :] + np.stack([u.ravel(), v.ravel()], axis=1) * (STEP / 4)
    detail = np.rint(relief(points.reshape(-1, 2)) * 10).astype(int).reshape(-1, 16)
    detail -= detail[:, :1].copy()
    patches = np.column_stack([indices, detail[:, 1:]])
    return {"x": int(west), "z": int(north), "step": STEP, "cells": cells.tolist(), "detail": patches.tolist()}


def on_verge(xy, course, horizontal, stations, exclusions, shelter=False):
    """Project onto the actual road segment. Reproduce Path.at's six-metre
    tangent and keep the nearest clear spot on the mapped side of the road."""
    p = geo.Point(xy)
    if course.distance(p) >= 13:
        return None
    metre = round(float(np.interp(course.project(p), horizontal, stations)))

    def point(s):
        return np.array(course.interpolate(np.interp(s % stations[-1], stations, horizontal)).coords[0])

    for shift in (0, 1, -1, 2, -2, 3, -3, 4, -4):
        s = metre + shift
        centre = point(s)
        a = point(s + 3) - point(s - 3)
        normal = np.array([-a[1], a[0]]) / np.linalg.norm(a)
        side = np.dot(xy - centre, normal)
        offsets = sorted(range(59 if shelter else 51, 131), key=lambda r: abs(r - 10 * abs(side)))
        for r in offsets:
            offset = r if side >= 0 else -r
            foot = geo.Point(centre + normal * offset / 10)
            if not len(exclusions.query(foot, predicate="dwithin", distance=2 if shelter else 0.6)):
                return [s, offset]
    return None


def roadside(path, fixtures, exclusions):
    loop = np.vstack((path, path[0]))
    line = geo.LineString(loop[:, :2])
    steps = np.diff(loop, axis=0)
    horizontal = np.r_[0, np.cumsum(np.linalg.norm(steps[:, :2], axis=1))]
    stations = np.r_[0, np.cumsum(np.linalg.norm(steps, axis=1))]
    lamps, benches, stops, shelters = [], [], [], []
    for tags, p in fixtures:
        shelter = tags.get("shelter_type") == "public_transport"
        if tags.get("highway") == "street_lamp" or shelter:
            site = on_verge(p.coords[0], line, horizontal, stations, exclusions, shelter)
            if site:
                (shelters if shelter else lamps).append(site)
            continue
        if not 5.2 < line.distance(p) < 23 or len(exclusions.query(p, "dwithin", distance=0.9)):
            continue
        at = line.project(p)
        t = np.subtract(line.interpolate(at + 1).coords[0], line.interpolate(at - 1).coords[0])
        v = np.subtract(p.coords[0], line.interpolate(at).coords[0])
        side = np.sign(v[1] * t[0] - v[0] * t[1])
        target = stops if tags.get("highway") == "bus_stop" else benches
        target.append([*quantize(p.coords), round(float(np.arctan2(-t[1], t[0]) + (side < 0) * np.pi), 3)])
    return sorted(lamps), benches, stops, sorted(shelters)


def build(cache, check):
    course = json.loads((DEST.parent / "grafenberg-course/route.json").read_text())
    path = np.cumsum(course["deltas"], axis=0) / 1000
    track = geo.LinearRing(path[:, :2])
    fields, houses, trees, streets, fixtures, landmarks = read(cache, track)
    relief = Relief(cache)
    imagery = Imagery(cache, relief)
    heights(houses, imagery, relief)
    water = shorelines(fields, relief, path)
    exclusions = obstacles(houses, streets, water, landmarks)
    plants = wood(imagery, relief, track, trees, exclusions)
    lamps, benches, stops, shelters = roadside(path, fixtures, exclusions)
    sites = {"buildings": houses, "trees": plants, "streets": streets, "benches": benches, "stops": stops, "shelters": shelters}
    layers = [
        ("relief", grid(relief, fields, imagery, path[:, :2])),
        ("sites", sites),
        ("ponds", {"water": water}),
        ("lights", {"lamps": lamps}),
    ]
    for name, data in layers:
        dest = DEST / (name + ".json")
        source = {"source": course["source"], **data}
        text = json.dumps(source, ensure_ascii=False, separators=(",", ":")).replace("],[", "],\n[") + "\n"
        if check:
            if text != dest.read_text():
                raise SystemExit(f"{name} has changed. Check the scenery and the road clearance.")
        else:
            dest.write_text(text)
        print(name, dest.stat().st_size)
    print("counts", {label: len(items) for label, items in sites.items()}, len(lamps), "lights,", len(water), "ponds")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    build(args.cache, args.check)
