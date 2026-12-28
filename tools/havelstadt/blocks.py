"""Westend / Eichkamp typologies. Surveyed roofs, one palette per building."""

from collections import defaultdict
from functools import lru_cache
from zlib import crc32

import numpy as np
from PIL import Image
from shapely import Polygon
from shapely.affinity import affine_transform
from shapely.geometry.polygon import orient
from shapely.ops import nearest_points

from survey import CACHE, UTM, WATER
from buildings import Building


def metres(x, z):
    return UTM.transform(13.25 + x / 67900, 52.49 - z / 111270)


@lru_cache(maxsize=12)
def dop(x, y):
    # Reuse Terrain's summer WMS cache, 4 km with 2 m pixels. Read only.
    path = CACHE.parent / f"havel-terrain/dop/{x}-{y}.jpg"
    if path.exists():
        with Image.open(path) as image:
            if image.size == (2000, 2000):
                return np.asarray(image.convert("RGB"))


def roof_tint(roofs):
    p = max(roofs, key=lambda r: r.area).representative_point()
    x, y = metres(p.x, p.y)
    pixels = dop(374000 + 4000 * int((x - 374000) // 4000), 4000 * int(y // 4000))
    if pixels is None:
        return 0
    i, j = int((x - 374000) % 4000 / 2), 1999 - int(y % 4000 / 2)
    r, g, b = np.median(pixels[max(0, j - 1) : j + 2, max(0, i - 1) : i + 2], axis=(0, 1))
    # A tree crown is not a green tile roof.
    if g > r + 4 and g > b + 3:
        return 0
    return 1 if r > b + 12 and r > g + 8 else 2 if r > b + 3 else 3


@lru_cache(maxsize=42)
def heights(x, y):
    file = CACHE / f"dgm/DGM1_{x}_{y}.npy"
    if file.exists():
        return np.load(file, mmap_mode="r")


def bed(x, z):
    e, n = metres(x, z)
    tile = heights(2 * int(e // 2000), 2 * int(n // 2000))
    if tile is None:
        return 0
    # Pixel centres start at 0.5 m, south to north.
    return float(tile[int(n % 2000), int(e % 2000)]) - WATER


def officers(x, z):
    return -1400 < x < -1060 and -1990 - 0.1 * x < z < -1680


def style(x, z, use, area, height, pitch, seed):
    if use in ("2463", "2460", "2523") or height < 3.8:
        return 15
    if use in ("3040", "3041"):
        return 16
    if use == "2143" or (use.startswith("2") and area > 780 and height < 23):
        return 14  # Messe and service buildings
    if not use.startswith("1"):
        return 13 if height > 14 or area > 650 else (9, 8, 12, 9)[seed % 4]
    if height > 18 or (height > 10 and pitch < 1):
        return 12  # Angerburger Allee, stepped blocks with broad balcony bays
    if officers(x, z):
        return 11
    if 290 < x < 1370 and -820 < z < 480:
        return (8, 9, 8, 11, 9, 8)[seed % 6]  # Eichkamp
    if pitch < 0.9:
        return 12
    return (8, 10, 11, 8, 10, 9, 8, 11)[seed % 8]


def selected(group):
    # Keep a house and its annexes together, including narrow risalits.
    d = min(s.distance for s in group)
    area = sum(s.footprint.area for s in group)
    h = max(s.height for s in group)
    if d < 72:
        return area > 6 and h > 1.8
    if d < 155:
        return area > 32 and h > 3.7
    if d < 300:
        return area > 62 and h > 5
    if d < 415:
        return area > 130 and h > 9
    return h > 17 or area > 560


def roof_frame(part, roofs, line):
    """Keep roof vertices at their NHN levels and place the entrance at grade."""
    eave = min(y for r in roofs for _, _, y in r.exterior.coords)
    if eave < 0.8:
        return part.base, []
    shift, scale, offset = 0, 1, 0
    if part.distance < 82:
        # The uphill entrance of a villa can be one floor above its downhill
        # plinth. The offset only changes the storey grid, not the roof height.
        near = nearest_points(part.footprint, line)[0]
        rise = bed(near.x, near.y) - part.base
        shift = min(3.2, max(0, eave - 2.45), max(0, rise + 0.12))
    if part.small_outlier:
        scale = min(1, 1.5 / max(0.01, part.height - eave))
        offset = 2.74 - eave * scale
    else:
        offset = -shift
    if offset or scale != 1:
        matrix = [1, 0, 0, 0, 1, 0, 0, 0, scale, 0, 0, offset]
        roofs = [affine_transform(r, matrix) for r in roofs]
    return part.base + shift, roofs


def buildings(solids, line):
    groups = defaultdict(list)
    for part in solids:
        groups[part.parent].append(part)
    for key, group in groups.items():
        if not selected(group):
            continue
        main = max(group, key=lambda s: s.footprint.area)
        x, z = main.footprint.centroid.coords[0]
        d = min(s.distance for s in group)
        high = max(s.height for s in group)
        area = sum(s.footprint.area for s in group)
        seed = crc32(key.encode())
        eave = min((y for r in main.roofs for _, _, y in r.exterior.coords), default=main.height)
        family = style(x, z, main.use, area, high, main.height - eave, seed)
        tier = 0 if high >= 18 or area >= 530 else 1 if high > 5.2 else 2
        for s in group:
            shape = s.footprint
            if s.height < 1 or (d > 100 and shape.area < 4):
                continue
            roofs = [r for r in s.roofs if r.area > 0.005]
            # Do not simplify the individual facets of a joined roof. A single
            # outline may be simplified at a distance, keeping interior rings.
            if not roofs or (d > 230 and len(roofs) > 10):
                outline = shape.simplify(0.7)

                def lift(r):
                    return [(a, b, s.height * 0.92) for a, b, _ in r.coords]

                roofs = [
                    orient(Polygon(lift(outline.exterior), [lift(r) for r in outline.interiors]), -1)
                ]
            elif len(roofs) == 1 and d > 90:
                roofs = [roofs[0].simplify(0.12 if d < 190 else 0.45)]
            base, roofs = roof_frame(s, roofs, line)
            if not roofs:
                continue
            cx, cz = map(round, shape.centroid.coords[0])
            tint = 3 if officers(x, z) else roof_tint(roofs)
            yield s, Building(cx, cz, base, seed, family, s.distance, tier, roofs, tint)
