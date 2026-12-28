"""LoD2 selection and roof extraction. Addresses and file IDs do not leave this step."""

from dataclasses import dataclass
from zlib import crc32

import numpy as np
from lxml import etree
from shapely import Polygon
from shapely.geometry.polygon import orient
from source import HOME, PROJECT, local, tiles


@dataclass
class Building:
    x: int
    z: int
    base: float
    seed: int
    style: int
    distance: float
    tier: int
    roofs: list
    tint: int = 0


def ring(node, base):
    raw = list(map(float, node.findtext(".//{*}posList").split()))
    lon, lat = PROJECT.transform(raw[::3], raw[1::3])
    return [((x - 6.77) * 69700, (51.23 - z) * 111250, h - base) for x, z, h in zip(lon, lat, raw[2::3])]


def polygon(node, base=0):
    return Polygon(
        ring(node.find("{*}exterior"), base), [ring(h, base) for h in node.findall("{*}interior")]
    )


def style(x, z, function, street, area, height, seed):
    if function == "3041":
        return 16  # Church
    if function.startswith("27") or function == "2460":
        return 15  # Farm / outbuilding
    if (
        (function.startswith("2") and (area > 600 or x < -5500 and z < -11800))
        or area > 2100
        and height < 22
    ):
        return 14  # Sheds and exhibition halls
    if height > 28 or function.startswith("3") and area > 700 and z > -4000:
        return 13  # Offices
    if street in {
        "Kaiserswerther Markt",
        "An Sankt Swidbert",
        "Suitbertus-Stiftsplatz",
        "Am Mühlenturm",
        "Friedrich-von-Spee-Straße",
        "Fliednerstraße",
    }:
        return (10, 9, 10, 11, 10, 8)[seed % 6]
    if z > -3300:
        return (12, 8, 12, 9)[seed % 4]
    # Whitewashed farms, Rhenish clinker, painted shutters and newer garden villas.
    return (9, 8, 12, 9, 11, 9, 8, 12, 11, 8)[seed % 10]


def faces(part, base, footprint, height, distance):
    roofs = part.findall(".//{*}RoofSurface//{*}Polygon")
    # Keep neighbouring pitched faces intact. For very complex distant buildings
    # simplify the footprint as a whole so joining roof slopes cannot tear apart.
    if not roofs or len(roofs) > (160 if distance < 180 else 24 if distance < 400 else 6):
        shape = footprint.simplify(0.45 if distance < 180 else 1.3)

        def cap(r):
            return [(x, z, height * 0.9) for x, z, _ in r.coords]

        return [Polygon(cap(shape.exterior), [cap(h) for h in shape.interiors])]
    result = [polygon(r, base) for r in roofs]
    if len(result) == 1 and len(result[0].exterior.coords) > 5:
        result = [result[0].simplify(0.09 if distance < 140 else 0.55)]
    return [f for f in result if f.area > 0.025]


def extract(obj, course, water, photo):
    function = obj.findtext("{*}function", "")
    if not function.startswith("31001_"):
        return
    fn = function[6:]
    street = obj.findtext(".//{*}ThoroughfareName", "")
    seed = crc32(obj.get("{http://www.opengis.net/gml}id").encode())
    for part in obj.findall(".//{*}BuildingPart") or [obj]:
        height = float(part.findtext("{*}measuredHeight", "0"))
        ground = part.find(".//{*}GroundSurface//{*}Polygon")
        if height < 3.25 or ground is None:
            continue
        footprint = polygon(ground)
        area = footprint.area
        if area < 18:
            continue
        d = footprint.distance(course)
        if d > 1050 or (d > 820 and height < 17 and area < 650):
            continue
        if d > 550 and (height < 9 or area < 90):
            continue
        if d > 370 and height < 8 and area < 180:
            continue
        if d > 155 and (area < 55 or height < 4.7):
            continue
        if d > 60 and (area < 30 or height < 4):
            continue
        x, z = (round(v) for v in footprint.centroid.coords[0])
        base = min(y for _, _, y in footprint.exterior.coords)
        roofs = [orient(f, sign=-1) for f in faces(part, base, footprint, height, d)]
        if not roofs or min(h for r in roofs for _, _, h in r.exterior.coords) < 1:
            continue
        family = style(x, z, fn, street, area, height, seed)
        # Keep the first rows and tall landmarks in silhouette across the river.
        tier = 0 if height >= 16 or area >= 480 or d < 145 and height >= 7 else 1
        if height < 6 and area < 100:
            tier = 2
        # Use the same varying NHN datum as long-course for the light bake.
        level = np.interp(-z, water[:, 0], water[:, 1])
        tint = 0
        if photo is not None:
            # One robust hue estimate from the largest roof plane. No imagery in the output.
            center = max(roofs, key=lambda roof: roof.area).representative_point()
            i, j = round(center.x) + 10240, round(center.y) + 16384
            if 1 <= i < 12288 and 1 <= j < 16384:
                r, g, b = np.median(photo[:, j - 1 : j + 2, i - 1 : i + 2], axis=(1, 2))
                tint = 1 if r > b + 9 and r > g + 5 else 2 if r >= b else 3
        yield Building(x, z, base - level, seed, family, d, tier, roofs, tint)


def buildings(course, water):
    seen = set()
    # Optional DOP raster already projected by tools/fernrelief/prepare.py.
    path = HOME / "fernrelief/photo"
    photo = None
    if path.is_file() and path.stat().st_size == 3 * 16385 * 12289:
        photo = np.memmap(path, dtype="u1", mode="r", shape=(3, 16385, 12289))
    water = np.asarray(water)
    for tile in tiles(course):
        file = local(tile)
        for _, obj in etree.iterparse(
            file, events=("end",), tag="{*}Building", no_network=True, resolve_entities=False
        ):
            key = obj.get("{http://www.opengis.net/gml}id")
            if key not in seen:
                yield from extract(obj, course, water, photo)
                seen.add(key)
            obj.clear()
