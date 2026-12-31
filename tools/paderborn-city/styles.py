"""Which facade a building gets. Position and use are surveyed, the facade is an approximation."""

from collections import defaultdict
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

import numpy as np
import shapely
from PIL import Image
from shapely import Polygon
from shapely.geometry.polygon import orient

from lod2 import Solid, metres

PLASTER, BRICK, SHOP, TIMBER, POSTWAR, OFFICE, SHED, FARM, CHURCH = range(8, 17)
CLEAR = 5.05  # The old town is narrower than the smoothed riding line. Walls stop here.
TOWN = Polygon([(-520, 330), (-330, 60), (110, -30), (520, 120), (700, 420), (640, 900), (380, 1130), (0, 1180), (-330, 1030), (-520, 760)])
# Borchen, Wewer and Schloß Hamborn with their radius in metres.
VILLAGES = [(-2080, 6120, 520), (-1670, 7140, 420), (-3757, 4209, 480)]

WALLS = {
    PLASTER: (0xE9E0CC, 0xE3D3B4, 0xEFEAE0, 0xDDCDB6, 0xE6CD9E, 0xF0EBDD, 0xD0D3BB, 0xE6CFA8, 0xE2BFA5, 0xDCD8CC),
    BRICK: (0xA8695A, 0xB2755F, 0x9C6552, 0xA36A5B, 0xB67F64),
    SHOP: (0xEDE2C8, 0xE8D09C, 0xF0ECE2, 0xE0B596, 0xCFD2B9, 0xE8CDB4, 0xDFD3BB, 0xDDB69B, 0xD6D5CC),
    TIMBER: (0xF2EEE2, 0xEFE8D6, 0xF4F1EA),
    POSTWAR: (0xEBE0C8, 0xDDCFB4, 0xEFE8D8, 0xE4D0A9, 0xD9CDBB, 0xE8D2B2, 0xDDBFA3),
    OFFICE: (0xC6C5BD, 0xB9B4A6, 0xD5D2C8, 0xAFA79A),
    SHED: (0xC3C5C1, 0xA9AEAF, 0xD3D1C8, 0xB5ADA0),
    FARM: (0xC9BBA0, 0xA46A5A, 0xD9CFBC, 0xA06857),
    CHURCH: (0xCBBFA4, 0xC4B89E, 0xD0C5AC),
}
CLAY = (0x9C5540, 0xA65E45, 0x8F5241, 0x80594D)
GRAPHITE = (0x6C6A69, 0x625F5E, 0x746D69, 0x675D57)


@dataclass
class Part:
    x: int
    z: int
    seed: int
    family: int
    tier: int
    distance: float
    solid: Solid
    roofs: list
    wall: int
    roof: int
    pitched: bool
    garage: bool = False
    tower: bool = False


def in_village(x, z):
    return any((x - a) ** 2 + (z - b) ** 2 < r * r for a, b, r in VILLAGES)


def usual(solid, area, height, pitch, x, z, seed):
    use = solid.use
    if solid.kiosk:
        return SHOP
    if solid.style is not None:
        return solid.style
    if use in ("3041", "3043") or (use == "3040" and height > 27):
        return CHURCH
    town = shapely.contains_xy(TOWN, x, z)
    if use.startswith("27"):
        return (FARM, TIMBER, FARM, BRICK)[seed % 4] if height > 5.5 else FARM
    if use in ("2460", "2461", "2462", "2463", "1310", "1313", "2523") or height < 3.4:
        return FARM
    if use.startswith("2") and use != "2310" and not town and (area > 420 or pitch < 0.7):
        return SHED
    if use.startswith("25") or area > 2600 and height < 16:
        return SHED if not town else OFFICE
    if use.startswith("3") and pitch > 1.8:
        # Convents, old schools and Schloß Hamborn. Only flat-roofed ones look modern.
        return (PLASTER, PLASTER, POSTWAR, PLASTER, BRICK)[seed % 5]
    if use.startswith("3"):
        return OFFICE if height > 9 or area > 420 else (PLASTER, POSTWAR, BRICK)[seed % 3]
    if town:
        if (solid.shop or use.startswith(("2", "11"))) and height > 6.2:
            return SHOP
        if height > 10 and pitch < 0.8:
            return POSTWAR
        return (PLASTER, POSTWAR, PLASTER, SHOP, TIMBER, PLASTER, BRICK, POSTWAR)[seed % 8]
    if height > 14 or (height > 8 and pitch < 0.8) or area > 330 and height > 9:
        return POSTWAR
    if in_village(x, z):
        return (PLASTER, TIMBER, PLASTER, BRICK, PLASTER, POSTWAR, TIMBER, BRICK)[seed % 8]
    if use.startswith("2"):
        return OFFICE
    return (PLASTER, POSTWAR, PLASTER, BRICK, PLASTER, PLASTER, POSTWAR, BRICK, PLASTER)[seed % 9]


def family(solid, area, height, pitch, x, z, seed):
    kind = usual(solid, area, height, pitch, x, z, seed)
    # Timber frames of the region end after three storeys and the roof.
    return PLASTER if kind == TIMBER and height > 14 else kind


def selected(group):
    """Keep a house with its annexes and thin out with distance."""
    d = min(s.distance for s in group)
    area = sum(s.footprint.area for s in group)
    high = max(s.top - s.base for s in group)
    if d < 70:
        return area > 7 and high > 1.9
    if d < 130:
        return area > 38 and high > 2.8
    if d < 240:
        return area > 125 and high > 6.5
    if d < 400:
        return area > 240 and high > 11 or area > 900
    if d < 650:
        return high > 19 or area > 1100
    return high > 26 or area > 2200


def plane(polygon):
    """Height over x and z. Needed for the corners a cut adds to a roof."""
    p = np.array(polygon.exterior.coords)[:-1]
    c = p.mean(axis=0)
    slope = np.linalg.lstsq(p[:, :2] - c[:2], p[:, 2] - c[2], rcond=None)[0]
    return lambda x, z: float(c[2] + slope @ [x - c[0], z - c[1]])


def cut(polygon, zone):
    if not polygon.intersects(zone):
        return [polygon]
    height = plane(polygon)
    rest = shapely.force_2d(polygon).difference(zone)
    result = []
    for piece in shapely.get_parts(rest):
        if piece.geom_type == "Polygon" and piece.area > 0.3:
            rings = [
                [(x, z, height(x, z)) for x, z in ring.coords]
                for ring in (piece.exterior, *piece.interiors)
            ]
            result.append(orient(Polygon(rings[0], rings[1:]), sign=-1))
    return result


def kerb(footprint, line, zone):
    """What the road takes from a plot, as one straight cut where that is possible."""
    near = line.intersection(footprint.buffer(CLEAR + 3))
    if near.geom_type == "MultiLineString":
        near = shapely.line_merge(near)
    if near.geom_type != "LineString":
        return zone
    a, b = np.array(near.coords[0]), np.array(near.coords[-1])
    along = (b - a) / max(1e-6, np.hypot(*(b - a)))
    out = np.array([-along[1], along[0]])
    centre = np.array(footprint.centroid.coords[0])
    if (centre - a) @ out < 0:
        out = -out
    depth = max((np.array(p) - a) @ out for p in near.coords) + CLEAR
    p, q = a - along * 90 + out * depth, b + along * 90 + out * depth
    strip = Polygon([p, q, q - out * 60, p - out * 60])
    plot = shapely.force_2d(footprint)
    extra = plot.intersection(strip).area - plot.intersection(zone).area
    return strip if extra < max(12, 0.12 * plot.area) else zone


class Aerial:
    """One median colour per roof from an aerial image. No imagery in the output."""

    def __init__(self, folder, lakes=False):
        self.folder = Path(folder)
        self.lakes = lakes
        self.rng = np.random.default_rng(33098)

    @lru_cache(maxsize=6)
    def tile(self, east, north):
        file = self.folder / f"dop_32_{east}_{north}.jpg"
        if self.lakes:
            file = next(self.folder.glob(f"dop_{east}_{north}_*.jpg"), None)
        if file and file.exists():
            with Image.open(file) as image:
                return np.asarray(image.convert("RGB"))

    def __call__(self, roofs):
        face = shapely.force_2d(max(roofs, key=lambda r: r.area)).buffer(-0.7)
        if face.is_empty:
            return None
        x0, z0, x1, z1 = face.bounds
        p = self.rng.uniform((x0, z0), (x1, z1), (90, 2))
        p = p[shapely.contains_xy(face, *p.T)]
        if len(p) < 6:
            return None
        east, north = metres(*p.T)
        image = self.tile(int(east.mean() // 1000), int(north.mean() // 1000))
        if image is None:
            return None
        size = image.shape[0]
        if self.lakes:
            # Drop samples in an adjacent tile rather than wrapping around to the other edge.
            same = (east // 1000 == east.mean() // 1000) & (north // 1000 == north.mean() // 1000)
            east, north = east[same], north[same]
            if len(east) < 6:
                return None
        i = (east % 1000 * (size / 1000)).astype(int)
        j = size - 1 - (north % 1000 * (size / 1000)).astype(int)
        r, g, b = np.median(image[j, i], axis=0)
        # A tree above the roof says nothing about its tiles.
        return None if g > r + 4 and g > b + 4 else (r, g, b)


def roof_colour(rgb, pitched, church, seed, mapped=None):
    if mapped == "red":
        return CLAY[seed % 4]
    if mapped == "grey":
        return GRAPHITE[seed % 4]
    if church:
        return 0x59605F if seed % 3 else 0x5F7F74
    if rgb is None:
        return (CLAY + GRAPHITE)[seed % 8] if pitched else 0x8B8A85
    r, g, b = rgb
    if not pitched:
        base = (0x8B8A85, 0x7C7B77, 0x99958C)[seed % 3]
    else:
        base = (CLAY if r > b + 20 and r > g + 10 else GRAPHITE)[seed % 4]
    old = [(base >> s) & 255 for s in (16, 8, 0)]
    # The image is brightly lit. Keep its hue and half of the difference in tone.
    mixed = [round(0.5 * o + 0.5 * min(205, c * 0.92)) for o, c in zip(old, (r, g, b))]
    return mixed[0] << 16 | mixed[1] << 8 | mixed[2]


def parts(solids, line, aerial):
    zone = line.simplify(0.3).buffer(CLEAR, quad_segs=4)
    shapely.prepare(zone)
    groups = defaultdict(list)
    for solid in solids:
        groups[solid.parent].append(solid)
    clipped = dropped = 0
    for key, group in groups.items():
        if not selected(group):
            continue
        main = max(group, key=lambda s: s.footprint.area)
        gx, gz = main.footprint.centroid.coords[0]
        area = sum(s.footprint.area for s in group)
        high = max(s.top - s.base for s in group)
        style = family(main, area, high, main.top - main.eave, gx, gz, key)
        tier = 0 if high >= 17 or area >= 520 else 1 if high > 4.6 else 2
        colour = WALLS[style][key // 11 % len(WALLS[style])]
        if style == SHOP and key % 256 % 7 == 6:
            colour = WALLS[BRICK][key // 11 % len(WALLS[BRICK])]  # The shader lays bricks on these.
        if style == FARM and key % 256 % 7 < 3:
            colour = WALLS[FARM][key // 11 % 2 * 2]  # The shader lays stones on these, never red ones.
        if main.paint is not None:
            colour = main.paint
        # The aerial image shows a building site or a meadow where a house is younger.
        tint = aerial(main.roofs) if main.source in ("LoD2", "DOM1") else None
        for solid in group:
            d, shape = solid.distance, solid.footprint
            height = solid.top - solid.base
            if height < 1.6 or shape.area < (3 if d < 80 else 20 if d < 240 else 50):
                if height < 17:
                    continue
            roofs = solid.roofs
            if d < CLEAR:
                clipped += 1
                taken = kerb(shape, line, zone)
                roofs = [piece for roof in roofs for piece in cut(roof, taken)]
                # Neighbours look at what is left, or their walls stay blank beside the gap.
                solid.footprint = shapely.force_2d(shape).difference(taken)
                if sum(r.area for r in roofs) < 0.25 * shape.area or sum(r.area for r in roofs) < 9:
                    dropped += 1
                    continue
            if d > 200 and len(roofs) > 22 and style != CHURCH:
                outline = shape.simplify(0.9)
                lift = solid.eave + 0.5 * (solid.top - solid.eave)
                roofs = [
                    orient(
                        Polygon(
                            [(x, z, lift) for x, z, _ in outline.exterior.coords],
                            [[(x, z, lift) for x, z, _ in r.coords] for r in outline.interiors],
                        ),
                        -1,
                    )
                ]
            elif len(roofs) == 1 and solid.kiosk:
                # A round pavilion becomes a polygon with sides wide enough for a window.
                roofs = [roofs[0].simplify(0.45)]
            elif len(roofs) == 1 and d > 90:
                roofs = [roofs[0].simplify(0.12 if d < 150 else 0.5)]
            levels = [y for r in roofs for _, _, y in r.exterior.coords]
            pitched = max(levels) - min(levels) > 0.64
            cx, cz = (round(v) for v in shape.centroid.coords[0])
            yield Part(
                cx,
                cz,
                key,
                style,
                tier,
                d,
                solid,
                roofs,
                colour,
                roof_colour(tint, pitched, style == CHURCH, key, solid.roof_colour),
                pitched,
                garage=solid.use in ("2460", "2461", "2463"),
                tower=style == CHURCH and height > 26 and shape.area < 260,
            )
    print(f"{clipped} parts cut back to {CLEAR} m from the riding line, {dropped} of them left out")
