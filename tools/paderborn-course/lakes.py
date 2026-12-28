# /// script
# requires-python = ">=3.12"
# dependencies = ["osmium==4.4.0", "numpy==2.5.5", "scipy==1.18.1", "rasterio==1.5.2", "pyproj==3.8.0", "shapely==2.2.0"]
# ///
"""PB 1. Survey the lakes north of Paderborn."""

import argparse
import json
import re
from pathlib import Path

import numpy as np
import osmium as osm
import shapely as geo
from imagery import Imagery
from landscape import DEST, quantize, read
from rasterio.features import rasterize
from rasterio.transform import Affine
from scipy.spatial import cKDTree
from seentour import BOUNDS, WAYS
from survey import Relief, project

X, Z, STEP, WIDTH, DEPTH = -7320, -5592, 24, 371, 278


def sites(cache, track, landmarks):
    # The southern loop uses the city's detailed buildings and its own crown survey.
    # Only the northern loop needs this OSM pass for footprints and individual trees.
    corridor = track.buffer(260)
    keep_free = track.buffer(5.5)
    geo.prepare(corridor)
    geo.prepare(keep_free)
    houses, trees = [], []

    def building(obj, shape):
        bldg = obj.tags.get("building")
        if obj.orig_id() in landmarks:
            # Hand-built sights still exclude treetops from the surface model.
            landmarks[obj.orig_id()] = shape
            return
        if bldg in ("roof", "greenhouse", "carport", "hut", "shed", "garages", "garage"):
            return
        if not corridor.intersects(shape):
            return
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

    fields, streets = read(
        cache, track, "seentour.osm.pbf", WAYS, tree=trees.append, building=building
    )
    return fields, houses, trees, streets


def grid(relief, fields, imagery):
    x, z = np.meshgrid(X + STEP * np.arange(WIDTH), Z + STEP * np.arange(DEPTH))
    heights = relief(np.column_stack((x.ravel(), z.ravel()))).reshape(x.shape)
    cover = rasterize(
        sorted(fields, key=lambda a: a[1]),
        out_shape=x.shape,
        dtype="uint8",
        transform=Affine(STEP, 0, X - STEP / 2, 0, STEP, Z - STEP / 2),
    )
    # Average DOP colours over the centre of each 24 m cell. Keep mapped
    # woods, parks and water even in the shadows of buildings.
    i, j = imagery.pixels(np.column_stack((x.ravel(), z.ravel())))
    rgb = np.mean(
        [imagery.rgb[i + dz, j + dx] for dz in range(-8, 9, 4) for dx in range(-8, 9, 4)], axis=0
    ).reshape(*x.shape, 3)
    r, g, b = rgb.transpose(2, 0, 1)
    grass = (g > r + 5) & (g > b + 8)
    cover[(cover == 4) & grass] = 1
    cover[(cover == 0) & (r > 120) & (b > 103) & ~grass] = 4
    cover[(cover == 4) & (g < 75) & (r < 90)] = 0
    cover[(cover == 2) & (r > g)] = 3
    cover[(cover == 0) & grass & (g < 68)] = 6
    cells = np.rint(heights * 10).astype(int) * 10 + cover
    return {"x": X, "z": Z, "step": STEP, "cells": cells.tolist()}


def pixel_centres(shape, step):
    x, z, right, bottom = shape.bounds
    cols = np.arange(np.ceil(x), right, step)
    rows = np.arange(np.ceil(z), bottom, step)
    a, b = np.meshgrid(cols, rows)
    keep = geo.contains_xy(shape, a, b)
    return np.column_stack((a[keep], b[keep]))


def watercourses(cache, track, fields):
    """Where the water is mapped as a line, use the channel width from
    DGM1 cross sections near each bridge. Avoid a second sheet over a lake."""
    channels = {
        26981092: 3,  # Rothebach
        33913989: 8,  # Lippe near the fish ponds
        132866295: 5,  # Thune, two separate crossings
        23576783: 10,  # Boker-Heide-Kanal
        # Leave the culvert 106287152 under the path and canal closed.
        # The open reaches of the Thune are about 1.9 m below the canal.
        33508575: 5,
        916863103: 5,
        1004066423: 3,  # Roter Bach
    }
    reader = osm.FileProcessor(cache / "seentour.osm.pbf").with_locations("sparse_mem_array")
    lines = []
    for obj in reader.with_filter(osm.filter.KeyFilter("waterway")):
        if obj.is_way() and obj.id in channels:
            assert not obj.tags.get("tunnel"), obj.id
            axis = geo.LineString([project(n.lon, n.lat) for n in obj.nodes])
            lines.append(axis.buffer(channels[obj.id] / 2, cap_style="flat"))
    assert len(lines) == len(channels)
    shores = geo.union_all([geo.make_valid(shape) for shape, cover in fields if cover == 7])
    visible = geo.union_all(lines).intersection(track.buffer(130))
    return visible.difference(shores)


def shorelines(fields, relief, path):
    """Keep the islands. Estimate each level from the bare ground *inside* the shore."""
    sheets = []
    track = geo.LinearRing(path[:, :2])
    loc = geo.points(path[:, :2])
    for shape, cover in fields:
        if cover != 7:
            continue
        for part in geo.get_parts(geo.make_valid(shape)):
            if part.geom_type != "Polygon" or part.area < 100:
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


def waterfront(cache, imagery, relief, path, water):
    """Piers and seating from OSM. Sample low vegetation along surveyed banks."""
    track = geo.LinearRing(path[:, :2])
    sheets = [
        geo.Polygon(
            np.reshape(b["rings"][0], (-1, 2)) / 10, [np.reshape(r, (-1, 2)) / 10 for r in b["rings"][1:]]
        )
        for b in water
    ]
    wet = geo.STRtree(sheets)
    piers, benches, berths, rushes = [], [], [], []
    reader = osm.FileProcessor(cache / "seentour.osm.pbf").with_locations("sparse_mem_array")
    for obj in reader.with_filter(osm.filter.KeyFilter("man_made", "amenity")):
        if obj.is_node() and obj.tags.get("amenity") == "bench":
            xy = project(obj.lon, obj.lat)
            p = geo.Point(xy)
            if not 5.2 < track.distance(p) < 18 or wet.query(p, "dwithin", distance=1.6).size:
                continue
            at = track.project(p)
            t = np.subtract(track.interpolate(at + 1).coords[0], track.interpolate(at - 1).coords[0])
            v = np.subtract(xy, track.interpolate(at).coords[0])
            side = np.sign(v[1] * t[0] - v[0] * t[1])
            benches.append([*quantize([xy]), round(float(np.arctan2(-t[1], t[0]) + (side < 0) * np.pi), 3)])
        if not obj.is_way() or obj.tags.get("man_made") != "pier":
            continue
        axis = geo.LineString([project(n.lon, n.lat) for n in obj.nodes])
        if axis.distance(track) > 145 or not axis.is_simple:
            continue
        i = wet.nearest(axis)
        if axis.distance(sheets[i]) > 1:
            continue
        shape = geo.Polygon(axis) if axis.is_ring else axis.buffer(0.65, cap_style="flat", join_style="mitre")
        if not shape.is_valid:
            continue
        level = water[i]["level"]
        piers.append({"level": level, "rim": quantize(shape.exterior.coords[:-1])})
        # The boats are illustrative. Keep them between the fingers of the
        # actual pontoons in the three marinas, on the water side only.
        at = track.project(geo.Point(geo.shortest_line(track, axis).coords[0]))
        if 15520 < at < 16100 and 5 < axis.length < 8 and not axis.is_ring:
            a, b = np.array(axis.coords)[[0, -1]]
            v = (b - a) / np.linalg.norm(b - a)
            candidate = (a + b) / 2 + np.array([-v[1], v[0]]) * 1.63
            if sheets[i].contains(geo.Point(candidate).buffer(3.1)):
                berths.append([*quantize([candidate]), level, round(float(np.arctan2(*v)), 3)])
    # Do not place simulated hulls on a pier, or in one another.
    occupied = [geo.Polygon(np.reshape(p["rim"], (-1, 2)) / 10) for p in piers]
    boats = []
    for x, z, y, angle in berths:
        hull = geo.box(-0.74, -2.85, 0.74, 2.85)
        c, s = np.cos(angle), np.sin(angle)
        outline = geo.affinity.affine_transform(hull, [c, s, -s, c, x / 10, z / 10])
        if not geo.intersects(occupied, outline).any():
            boats.append([x, z, y, angle])
            occupied.append(outline)
    protected = geo.STRtree(occupied)
    index = cKDTree(path[:, :2])
    for shape, lake in zip(sheets, water):
        if shape.area < 2000:
            continue
        ring = shape.exterior
        samples = geo.line_interpolate_point(ring, np.arange(0, ring.length, 2))
        positions = geo.get_coordinates(samples)
        gap = index.query(positions)[0]
        keep = (gap > 5.9) & (gap < 115)
        if not keep.any():
            continue
        xy = positions[keep]
        dom = imagery.surface(xy)
        h = dom - relief(xy)
        i, j = imagery.pixels(xy)
        red, green, blue = np.mean(
            [imagery.rgb[i + dz, j + dx] for dz in range(-2, 3) for dx in range(-2, 3)], axis=0
        ).T
        plants = ((h > 0.36) & (h < 3.8) | ((green > red + 4) & (green > blue + 9))) & (green > 38)
        isolated = protected.query_nearest(geo.points(xy), return_distance=True, all_matches=False)[1] > 4
        for p in xy[plants & isolated]:
            rushes.append([*quantize([p]), lake["level"]])
    print(len(piers), "piers,", len(boats), "boats,", len(rushes), "bank samples,", len(benches), "benches")
    return {"piers": piers, "boats": boats, "reeds": rushes, "benches": benches}


def lamppost(xy, course, horizontal, stations, exclusions):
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
        offsets = sorted(range(51, 131), key=lambda r: abs(r - 10 * abs(side)))
        for r in offsets:
            offset = r if side >= 0 else -r
            foot = geo.Point(centre + normal * offset / 10)
            if not len(exclusions.query(foot, predicate="dwithin", distance=0.6)):
                return [s, offset]
    return None


def crossings(cache, imagery, path, exclusions):
    # Groups of OSM road and railway alignments over PB 1 and estimated deck
    # widths. The A 33 and Heierswall include a tunnel on the lower alignment.
    decks = [
        ("Heierswall", [331213059], 18),
        ("B 1 Nord", [51863353], 13),
        ("Sennebahn", [26661782, 142300970], 10),
        ("A 33 Nord", [177895693, 177895694], 31),
        ("A 33 Süd", [25413184, 282081566], 31),
        ("B 1 Süd", [51863359], 13),
        ("Heinz-Nixdorf-Ring", [35464204, 20524306], 25),
        ("Heierswall West", [19894329], 14),
    ]
    ids = {i for _, ways, _ in decks for i in ways}
    axes, lights = {}, []
    course = geo.LinearRing(path[:, :2])
    loop = np.vstack((path, path[0]))
    stations = np.r_[0, np.cumsum(np.linalg.norm(np.diff(loop, axis=0), axis=1))]
    horizontal = np.r_[0, np.cumsum(np.linalg.norm(np.diff(loop[:, :2], axis=0), axis=1))]
    index = cKDTree(path[:, :2])
    reader = osm.FileProcessor(cache / "seentour.osm.pbf").with_locations("sparse_mem_array")
    for obj in reader.with_filter(osm.filter.KeyFilter("highway", "railway")):
        if obj.is_node() and obj.tags.get("highway") == "street_lamp":
            xy = np.array(project(obj.lon, obj.lat))
            if index.query(xy)[0] < 14:
                lamp = lamppost(xy, course, horizontal, stations, exclusions)
                if lamp is not None:
                    lights.append(lamp)
        if obj.is_way() and obj.id in ids:
            axes[obj.id] = geo.LineString([project(n.lon, n.lat) for n in obj.nodes])
    result = []
    for name, ways, width in decks:
        measurements = []
        for wid in ways:
            line = axes[wid]
            point = geo.intersection(line, course)
            assert point.geom_type == "Point" and not point.is_empty
            s = float(np.interp(course.project(point), horizontal, stations))
            u = line.project(point)
            samples = np.linspace(max(0, u - 7), min(line.length, u + 7), 15)
            p = np.array([line.interpolate(m).coords[0] for m in samples])
            dx, dz = p[-1] - p[0]
            measurements.append([s, np.arctan2(dx, dz) % np.pi, np.median(imagery.surface(p))])
        s, _, y = np.mean(measurements, axis=0)
        # Work modulo pi even for two carriageways on opposite sides of north.
        angle = np.angle(np.exp(2j * np.asarray(measurements)[:, 1]).mean()) / 2
        result.append(
            {
                "name": name,
                "at": round(s, 1),
                "bearing": round(angle, 3),
                "height": round(y, 1),
                "width": width,
            }
        )
    return result, sorted(lights)


def build(cache, check):
    course = json.loads((DEST.parent / "paderborn-course/seen.json").read_text())
    path = np.cumsum(np.array(course["deltas"]), axis=0) / 1000
    track = geo.LinearRing(path[:, :2])
    landmarks = {284292: None, 671228287: None}  # Schloss Neuhaus and the stadium roof
    fields, houses, trees, streets = sites(cache, track, landmarks)
    assert all(shape is not None for shape in landmarks.values())
    relief = Relief(cache, BOUNDS)
    imagery = Imagery(cache, relief)
    channels = watercourses(cache, track, fields)
    water = shorelines([*fields, (channels, 7)], relief, path)
    heights(houses, imagery, relief)
    exclusions = obstacles(houses, streets, water, landmarks)
    trees = wood(imagery, relief, track, trees, exclusions)
    overpasses, lights = crossings(cache, imagery, path, exclusions)
    print(len(water), "sheets of water,", len(lights), "lamps")
    for name, data in [
        ("lake-relief", grid(relief, fields, imagery)),
        ("lake-sites", {"buildings": houses, "trees": trees, "streets": streets}),
        ("lakes", {"water": water}),
        ("shores", waterfront(cache, imagery, relief, path, water)),
        ("lake-crossings", {"overpasses": overpasses, "lights": lights}),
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
    print(len(houses), "buildings,", len(trees), "trees,", len(streets), "side roads")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    build(args.cache, args.check)
