"""What the official model gets wrong or does not have yet.

Roof points far above the surface model DOM1 are lowered. Buildings that only OSM knows are
added with an estimated body. Both are printed, so that a change of the sources is noticed.
"""

import sys
from pathlib import Path
from zlib import crc32

import numpy as np
import osmium as osm
import shapely
from shapely import Polygon, STRtree
from shapely.geometry.polygon import orient

import styles
from lod2 import DATUM, DX, DZ, LAT, LON, ROOT, Solid, loop, metres, read

sys.path.append(str(ROOT / "tools/paderborn-course"))
from survey_tiles import names, raster  # noqa: E402

EXCESS = 3  # Metres a building part may rise above everything DOM1 shows around it
STANDING = 1.5  # Less than this above the ground: the building is younger than DOM1 of 2023
REACH, LEAST, TALL = 150, 60, 12  # Distance and plot of an added building, or its height
# The aerial image shows 25 June 2024. A finished building in OSM may be newer than that.
IMAGE = "2024-07"
SHELLS = {1132053211, 1171004003}  # Tagged as building sites, but the walls stand in the image
SHADOW = {1271015777: 11.1}  # Height from the length of its shadow, next to a hall of known height
OPEN = {"roof", "carport", "storage_tank", "container"}
PITCHED = {"gabled": 3100, "half-hipped": 3200, "hipped": 3200, "mansard": 3200}
PAINT = {"white": 0xF0ECE2, "grey": 0xBDBAB1, "red": 0xA8695A, "brown": 0x8F6A54}
COUNTER = ("kiosk", "fast_food", "cafe", "restaurant", "bakery", "ice_cream")


class Survey:
    """DOM1 or DGM1 at points in course metres, as NHN - 100."""

    def __init__(self, cache, product):
        self.files = names(cache, product)

    def __call__(self, points):
        east, north = metres(*np.asarray(points, float).reshape(-1, 2).T)
        i, j = (east // 1000).astype(int), (north // 1000).astype(int)
        result = np.full(len(east), np.nan)
        for key in set(zip(i.tolist(), j.tolist())):
            if key in self.files:
                at = (i == key[0]) & (j == key[1])
                rows = np.clip(999 - (north[at] % 1000).astype(int), 0, 999)
                result[at] = raster(self.files[key])[rows, (east[at] % 1000).astype(int)] - DATUM
        return result

    def highest(self, points, radius):
        """Highest cell around each point."""
        steps = np.arange(-radius, radius + 0.1, 0.5)
        shifts = np.array([(a, b) for a in steps for b in steps if a * a + b * b <= radius * radius + 0.1])
        near = np.asarray(points, float)[:, None] + shifts
        return np.nanmax(self(near).reshape(len(near), -1), axis=1, initial=-np.inf)


def cells(shape, step=0.7):
    if shape.is_empty:
        return np.empty((0, 2))
    x0, z0, x1, z1 = shape.bounds
    grid = np.stack(np.meshgrid(np.arange(x0 + step / 2, x1, step), np.arange(z0 + step / 2, z1, step)), -1).reshape(-1, 2)
    return grid[shapely.contains_xy(shape, *grid.T)]


# Roofs above the surface model ------------------------------------------------


def lower(roofs, floor, limit, highest):
    """Pull each roof corner down to the surface around it, but not below the floor."""

    def ring(coords):
        points = np.array(coords)
        local = np.minimum(highest(points[:, :2], 1.5), limit)
        points[:, 2] = np.minimum(points[:, 2], np.maximum(floor, local))
        return points

    return [Polygon(ring(r.exterior.coords), [ring(hole.coords) for hole in r.interiors]) for r in roofs]


def cap(solids, surface):
    """Compare the highest corner of every part with the surface model, then all of a suspect."""
    peaks = np.array([max((p for r in s.roofs for p in r.exterior.coords), key=lambda p: p[2]) for s in solids])
    here = surface.highest(peaks[:, :2], 1.5)
    lowered, younger = [], []
    for i in np.flatnonzero(np.isfinite(here) & (peaks[:, 2] - here > EXCESS)):
        solid = solids[i]
        shape = shapely.force_2d(solid.footprint)
        if shape.area < 4 and solid.use == "3041":
            continue  # Pinnacles are thinner than the grid of the surface model.
        points = cells(shape.buffer(1))
        height = surface(points)
        if solid.top - np.nanmax(height, initial=-np.inf) <= EXCESS or np.isnan(height).all():
            continue
        inside = points[shapely.contains_xy(shape, *points.T)]
        middle = np.nanmedian(surface(inside)) if len(inside) else np.nanmedian(height)
        if middle - solid.base < STANDING:
            younger.append(solid)
            continue
        before = solid.top
        lowest = min(y for r in solid.roofs for _, _, y in r.exterior.coords)
        solid.roofs = lower(solid.roofs, min(lowest, middle), float(np.nanmax(height)), surface.highest)
        solid.top = max(y for r in solid.roofs for _, _, y in r.exterior.coords)
        lowered.append((solid, before))
    return lowered, younger


# Buildings that only OSM has --------------------------------------------------


def number(tags, key):
    try:
        return float(tags.get(key, ""))
    except ValueError:
        return None


def outlines(cache, lakes=False):
    """Mapped buildings with walls as (id, last change, tags, outline in course metres)."""
    wanted = osm.filter.KeyFilter("building")
    file = "seentour.osm.pbf" if lakes else "paderborn.osm.pbf"
    source = osm.FileProcessor(Path(cache) / file, thread_pool=osm.io.ThreadPool(1))
    wkb = osm.geom.WKBFactory()
    for area in source.with_locations("sparse_mem_array").with_areas(wanted).with_filter(wanted):
        if not area.is_area():
            continue
        shape = shapely.from_wkb(wkb.create_multipolygon(area))
        shape = shapely.transform(shape, lambda p: np.column_stack(((p[:, 0] - LON) * DX, (LAT - p[:, 1]) * DZ)))
        for piece in shapely.get_parts(shape):
            yield area.orig_id(), str(area.timestamp)[:10], dict(area.tags), piece


def standing(key, changed, tags, height):
    """Is there a building? Either DOM1 shows it, or OSM reports it finished after the image."""
    if tags["building"] == "construction":
        return key in SHELLS
    return height > 2.2 or changed > IMAGE


def body(shape, eaves, ridge, kind):
    """A flat, gabled or hipped roof along the longer side of the plot."""
    if kind == 1000 or ridge - eaves < 0.5:
        return [orient(Polygon([(x, z, eaves) for x, z in shape.exterior.coords], [[(x, z, eaves) for x, z in r.coords] for r in shape.interiors]), -1)]
    box = np.array(shape.minimum_rotated_rectangle.exterior.coords)[:4]
    sides = box[[1, 2]] - box[[0, 1]]
    if np.hypot(*sides[0]) < np.hypot(*sides[1]):
        sides = sides[::-1]
    a, b = np.hypot(*sides[0]) / 2, np.hypot(*sides[1]) / 2
    along, across, mid = sides[0] / (2 * a), sides[1] / (2 * b), box.mean(axis=0)
    e, f = a + 1, b + 1  # A little further than the plot
    c = a - b  # Half of the ridge of a hipped roof
    if kind == 3100:
        faces = [[(-e, 0), (e, 0), (e, k * f), (-e, k * f)] for k in (-1, 1)]
    else:
        faces = [[(-c, 0), (c, 0), (c + f, k * f), (-c - f, k * f)] for k in (-1, 1)]
        faces += [[(k * c, 0), (k * (c + f), -f), (k * (c + f), f)] for k in (-1, 1)]

    def height(x, z):
        u, v = np.dot([x - mid[0], z - mid[1]], along), np.dot([x - mid[0], z - mid[1]], across)
        fall = abs(v) if kind == 3100 else max(abs(v), abs(u) - c)
        return float(ridge - (ridge - eaves) * min(1, max(0, fall / b)))

    result = []
    for face in faces:
        part = shape.intersection(Polygon([mid + u * along + v * across for u, v in face]))
        for piece in shapely.get_parts(part):
            if piece.geom_type == "Polygon" and piece.area > 0.05:
                result.append(orient(Polygon([(x, z, height(x, z)) for x, z in piece.exterior.coords]), -1))
    return result


def estimate(key, tags, shape, high, base):
    """Eaves and ridge as NHN - 100, the roof type and whether DOM1 or the storeys decided."""
    kind = tags["building"]
    trade = kind in ("commercial", "office", "sports_centre")
    known = number(tags, "building:levels")
    levels = known or {"garage": 1, "service": 1, "shed": 1, "apartments": 3}.get(kind, 2)
    roof = PITCHED.get(tags.get("roof:shape"), 1000)
    slim = shape.minimum_rotated_rectangle.exterior.length / 4
    rise = 0 if roof == 1000 else min(2.7 * (number(tags, "roof:levels") or 1), 0.55 * slim) + 0.6
    walls = levels * (3.4 if trade else 2.95) + (0.5 if kind != "garage" else -0.3)
    middle, ridge, low = (np.nanpercentile(high, q) for q in (50, 97, 15)) if len(high) else (0, 0, 0)
    if key in SHADOW:
        return base + SHADOW[key], base + SHADOW[key], 1000, "shadow"
    # A crown above a garage or an earlier building on the plot is not its roof.
    if middle > 2.2 and kind != "garage" and (known is None or middle > 0.6 * (walls + rise)):
        if "roof:shape" not in tags and ridge - low > 1.8 and middle < 12:
            roof = 3100
        if roof == 1000:
            return base + middle, base + middle, roof, "DOM1"
        # Low annexes on the same plot must not pull the eaves below the mapped storeys.
        return base + min(max(low, 2.95 * (known or 0)), ridge - 1), base + ridge, roof, "DOM1"
    return base + walls, base + walls + rise, roof, "storeys"


def missing(solids, line, mapped, surface, terrain):
    """Solids for the gaps in LoD2, and the parts of LoD2 that a new building has replaced."""
    shapes = [shapely.force_2d(s.footprint) for s in solids]
    tree = STRtree(shapes)
    found, left_out, gone = [], [], set()
    for key, changed, tags, shape in mapped:
        distance = shape.distance(line)
        if distance > REACH or shape.area < 40 or tags["building"] in OPEN:
            continue
        if tags.get("amenity") == "fuel" or (number(tags, "layer") or 0) < 0:
            continue
        others = [i for i in tree.query(shape, predicate="intersects")]
        taken = shapely.union_all([shapes[i] for i in others]) if others else Polygon()
        if shape.intersection(taken).area > 0.35 * shape.area:
            continue
        inside = cells(shape.buffer(-0.8))
        ground = terrain(inside) if len(inside) else terrain([shape.centroid.coords[0]])
        above = surface(inside) - ground if len(inside) else np.zeros(1)
        middle = float(np.nanmedian(above))
        if shape.area < LEAST and middle < TALL:
            continue
        if not standing(key, changed, tags, middle):
            left_out.append((key, tags, shape, distance))
            continue
        if middle < STANDING:
            # Younger than the survey: what stood on the plot before is gone.
            gone.update(i for i in others if shape.intersection(shapes[i]).area > 0.4 * shapes[i].area)
        rest = [shapes[i] for i in others if i not in gone]
        if rest:
            shape = shape.difference(shapely.union_all(rest)).buffer(-0.15, join_style="mitre").buffer(0.15, join_style="mitre")
            shape = max(shapely.get_parts(shape), key=lambda p: p.area)
        shape = shape.simplify(0.25)
        base = float(np.nanmin(ground))
        found.append((key, tags, shape, distance, base, *estimate(key, tags, shape, above, base)))
    # Touching outlines are one block and share their colour.
    blocks = shapely.get_parts(shapely.union_all([f[2].buffer(0.3) for f in found]))
    added = []
    for key, tags, shape, distance, base, eaves, ridge, roof, source in found:
        kind = tags["building"]
        block = next(i for i, b in enumerate(blocks) if b.intersects(shape))
        first = min(f[0] for f in found if blocks[block].intersects(f[2]))
        tower = ridge - base > 26
        added.append(
            Solid(
                crc32(b"osm%d" % key),
                crc32(b"osm%d" % first),
                "3041" if tower else "2463" if kind == "garage" else "3000" if kind in ("commercial", "office", "sports_centre") else "1000",
                roof,
                False,
                shape,
                base,
                ridge,
                distance,
                body(shape, eaves, ridge, roof),
                paint=PAINT.get(tags.get("building:colour")),
                style=styles.BRICK if tags.get("building:material") == "brick" and not tower else None,
                source=source,
            )
        )
    return added, gone, left_out


def kiosks(solids, mapped):
    """Low pavilions that OSM knows as a kiosk or snack bar get a shop front."""
    near = [s for s in solids if s.distance < 60 and s.top - s.base < 4.5 and s.footprint.area < 90]
    tree = STRtree([shapely.force_2d(s.footprint) for s in near])
    for _, _, tags, shape in mapped:
        uses = {tags.get(k) for k in ("shop", "amenity", "disused:amenity")}
        if uses & set(COUNTER):
            for i in tree.query(shape, predicate="intersects"):
                if shape.intersection(near[i].footprint).area > 0.6 * near[i].footprint.area:
                    near[i].kiosk = True


def survey(cache, work, line=None, mapped=None):
    """All buildings along the loop: LoD2, checked against DOM1 and completed from OSM."""
    if line is None:
        line = loop()
    solids = read(cache, work, line)
    surface, terrain = Survey(cache, "dom"), Survey(cache, "dgm")
    where = lambda s: "{:.0f}/{:.0f}".format(*s.footprint.centroid.coords[0])  # noqa: E731
    if mapped is None:
        mapped = list(outlines(cache))
    lowered, younger = cap(solids, surface)
    for s, before in sorted(lowered, key=lambda e: e[0].distance):
        print(f"lowered  {where(s):>12}  {s.distance:4.0f} m away  {before - s.base:5.1f} -> {s.top - s.base:4.1f} m")
    for s in sorted(younger, key=lambda s: s.distance):
        print(f"younger  {where(s):>12}  {s.distance:4.0f} m away  {s.top - s.base:5.1f} m, not in DOM1, kept")
    added, gone, left_out = missing(solids, line, mapped, surface, terrain)
    for s in sorted(added, key=lambda s: s.distance):
        print(f"added    {where(s):>12}  {s.distance:4.0f} m away  {s.top - s.base:5.1f} m from {s.source}, {s.footprint.area:.0f} m²")
    for key, tags, shape, d in left_out:
        print(f"no house {shape.centroid.x:7.0f}/{shape.centroid.y:.0f}  {d:4.0f} m away  way {key}, {tags['building']}")
    kiosks(solids, mapped)
    print(f"{len(lowered)} lowered, {len(younger)} younger than DOM1, {len(added)} added, {len(gone)} replaced, {len(left_out)} outlines without a building", flush=True)
    return [s for i, s in enumerate(solids) if i not in gone] + added
