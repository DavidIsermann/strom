"""Small survey for installations without stadt.bin: outline, eaves, ridge and roof shape."""

import argparse
import json
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry.polygon import orient

import styles
from amend import survey
from lod2 import ROOT, loop

TARGET = ROOT / "src/paderborn/buildings.json"
FLAT, GABLE, HIP, PYRAMID, LEAN = range(5)
SHAPES = {1000: FLAT, 2100: LEAN, 2200: LEAN, 3200: HIP, 3300: HIP, 3400: PYRAMID, 3500: PYRAMID, 3700: PYRAMID, 3900: PYRAMID}
HOUSE, CHURCH, PLAIN, CASTLE, WHITE, GLASS = range(6)


def wanted(solid):
    d, area, high = solid.distance, solid.footprint.area, solid.top - solid.base
    if d < 60:
        return area > 24 and high > 2.3
    if d < 130:
        return area > 42 and high > 3
    if d < 260:
        return area > 85 and high > 4.6
    # Church towers and the few high blocks that shape the skyline.
    return d < 700 and high > 27 and area > 20 or d < 450 and area > 900


def measured(solid):
    """Eaves and ridge of the main roof, and the direction of its ridge."""
    main = max(solid.roofs, key=lambda r: shapely.area(r))
    points = np.array(main.exterior.coords)[:-1]
    slope = np.linalg.lstsq(points[:, :2] - points[:, :2].mean(0), points[:, 2] - points[:, 2].mean(), rcond=None)[0]
    return float(points[:, 2].min()), solid.top, slope


def ring(shape, slope, lean):
    """Counter the outline so that its first edge runs along the ridge."""
    points = np.array(orient(shape, sign=-1).exterior.coords)[:-1, :2]
    edges = np.roll(points, -1, axis=0) - points
    length = np.linalg.norm(edges, axis=1)
    steep = np.linalg.norm(slope)
    if steep > 0.05:
        up = slope / steep
        score = np.abs(edges @ [-up[1], up[0]]) - 0.5 * np.abs(edges @ up)
        if lean:
            # Start on the high side of a lean-to.
            score = np.where((points + edges / 2 - points.mean(0)) @ up > 0, score, score - 1000)
    else:
        score = length
    return np.roll(points, -int(np.argmax(score)), axis=0)


def rows(solids, line, aerial):
    zone = line.simplify(0.3).buffer(styles.CLEAR, quad_segs=4)
    for solid in solids:
        if not wanted(solid):
            continue
        shape = shapely.force_2d(solid.footprint)
        if solid.distance < styles.CLEAR:
            shape = max(shapely.get_parts(shape.difference(styles.kerb(solid.footprint, line, zone))), key=lambda p: p.area, default=None)
            if shape is None or shape.area < 20:
                continue
        shape = shape.simplify(0.3 if solid.distance < 60 else 0.8)
        if shape.geom_type != "Polygon" or shape.area < 15 or shape.distance(line) < 4.9:
            continue
        eaves, ridge, slope = measured(solid)
        kind = SHAPES.get(solid.roof_type, GABLE) if ridge - eaves > 0.6 else FLAT
        height = ridge - solid.base
        family = styles.family(
            solid, shape.area, height, ridge - eaves, shape.centroid.x, shape.centroid.y, solid.parent
        )
        use = CHURCH if family == styles.CHURCH else PLAIN if family in (styles.FARM, styles.SHED) else HOUSE
        if shape.distance(shapely.Point(1335, 6752)) < 32 and shape.area > 200:
            use = CASTLE
        if solid.style == styles.PLASTER and solid.paint is not None:
            use = WHITE
        if solid.style == styles.OFFICE and solid.storeys:
            use = GLASS
        if use == CHURCH and height > 26 and shape.area < 260:
            kind = PYRAMID
        tint = aerial(solid.roofs)
        red = tint is not None and tint[0] > tint[2] + 20 and tint[0] > tint[1] + 10
        if solid.roof_colour:
            red = solid.roof_colour == "red"
        points = np.rint(ring(shape, slope, kind == LEAN) * 10).astype(int).ravel().tolist()
        yield [round(eaves * 10), round(ridge * 10), int(kind + 10 * use + 100 * bool(red)), solid.parent % 256, *points]


def save(target, result):
    source = "Land NRW, Geobasis NRW, LoD2, dl-de/zero-2-0. Selection and missing houses © OpenStreetMap contributors (ODbL 1.0)"
    text = json.dumps({"attribution": source, "buildings": result}, ensure_ascii=False, separators=(",", ":"))
    target.write_text(text.replace("],[", "],\n[") + "\n")
    print(len(result), "buildings,", target.stat().st_size, "bytes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument("work", type=Path)
    args = parser.parse_args()
    result = list(rows(survey(args.cache, args.work / "lod2"), loop(), styles.Aerial(args.cache / "dop")))
    save(TARGET, result)
