"""Rebuild the Düsseldorf Rhine corridor from Geobasis NRW CityGML. See README.md."""
from pathlib import Path
from zlib import crc32
import json
import sys
import subprocess

from lxml import etree
from pyproj import Transformer
from shapely import MultiLineString, Point, Polygon
from shapely.geometry.polygon import orient

SOURCE = "https://www.opengeodata.nrw.de/produkte/geobasis/3dg/lod2_gml/lod2_gml/"
TILES = {341: (5678, 5680), 342: (5675, 5681), 343: (5675, 5681), 344: (5676, 5680)}
PROJECT = Transformer.from_crs(25832, 4326, always_xy=True)
DEST = Path(__file__).resolve().parents[2] / "src/city/rhine.json"

# Approximate street fronts traced from the projected LoD2 footprints, in scene metres.
# These lines only select buildings. The app supplies its own banks and road alignment.
FRONTS = MultiLineString([
    [(-2050, -2970), (-1450, -2930), (-1370, -2640), (-870, -2400),
     (-545, -2170), (-200, -1820), (60, -1330), (175, -800), (75, -695),
     (150, -360), (180, -100), (70, 165), (90, 345), (22, 565),
     (-100, 890), (-170, 1090), (-375, 1340), (-660, 1480), (-980, 1580)],
    [(-2940, -2380), (-2510, -2120), (-1880, -1850), (-1310, -1330), (-790, -805),
     (-575, -420), (-560, 50), (-675, 255), (-870, 390), (-1580, 220), (-2110, 20)],
    [(-2090, 790), (-1510, 1080), (-1200, 1420), (-1010, 1595)],
    [(-1980, 1380), (-1580, 1400), (-1430, 1660), (-1170, 1490)],
])
# The harbour basins are not part of the two main river polylines. These four
# over-water parts would otherwise grow solid walls down through the surface.
HARBOUR_WATER = [(-2004, 1183), (-1365, 1241), (-1139, 1607), (-806, 1419)]
LANDMARKS = {"Stadttor", "Rheinturm", "St. Lambertus", "Schlossturm", "Tonhalle"}


def ring(node, base=0):
    values = list(map(float, node.findtext(".//{*}posList").split()))
    lon, lat = PROJECT.transform(values[::3], values[1::3])
    return [((x - 6.77) * 69700, (51.23 - y) * 111250, h - base)
            for x, y, h in zip(lon, lat, values[2::3])]


def polygon(node, base=0):
    return Polygon(ring(node.find("{*}exterior"), base),
                   [ring(h, base) for h in node.findall("{*}interior")])


def facade(x, z, height, function, street, seed):
    # 0 stucco, 1 brick, 2 apartment, 3 office, 4 curtain wall, 5 historic riverfront
    if street in {"Rathausufer", "Mannesmannufer", "Schloßufer", "Burgplatz",
                  "Schulstraße", "Rheinort", "Kaiser-Wilhelm-Ring"} and height < 34:
        return 5
    if street == "Ehrenhof" or function == "31001_3041":
        return 1
    if height > 36 or (z > 1300 and x < -725):
        return 4 if height > 48 or seed % 3 == 0 else 3
    if (-520 < x < 440 and -80 < z < 955) or (-1780 < x < -510 and -610 < z < 520):
        return 1 if seed % 6 == 0 else 0
    if function.startswith(("31001_2", "31001_30")) and height > 12:
        return 3 if seed % 4 else 1
    return (2, 0, 2, 1)[seed % 4]


def encode(faces, x, z, style, seed):
    # Positive height implies a constant roof. Pitched faces get per-vertex rises.
    levels = [round(y * 10) for f in faces for _, _, y in f.exterior.coords]
    low = min(levels)
    pitched = max(levels) - low >= 6
    if low < 12:
        return None
    row = [x, z, style, seed, -low if pitched else low]
    for face in faces:
        # Clockwise in x,z points up in a right-handed y-up scene.
        face = orient(face, sign=-1)
        for i, loop in enumerate([face.exterior, *face.interiors]):
            coords = []
            for u, v, h in loop.coords[:-1]:
                pair = [round((u - x) * 10), round((v - z) * 10)]
                if not coords or pair != coords[-1][:2]:
                    coords.append(pair + ([round(h * 10) - low] if pitched else []))
            if len(coords) > 1 and coords[0][:2] == coords[-1][:2]:
                coords.pop()
            if len(coords) < 3:
                if i == 0:
                    break
                continue
            row.append(-len(coords) if i else len(coords))
            for p in coords:
                row.extend(p)
    return row if len(row) > 5 else None


def extract(obj):
    name = obj.findtext("{*}name")
    function = obj.findtext("{*}function", "")
    street = obj.findtext(".//{*}ThoroughfareName", "")
    if (name in LANDMARKS or street == "Neuer Zollhof" or function == "31001_3011"
            or not function.startswith("31001_")):
        return
    seed = crc32(obj.get("{http://www.opengis.net/gml}id").encode()) % 10000
    for part in obj.findall(".//{*}BuildingPart") or [obj]:
        height = float(part.findtext("{*}measuredHeight", "0"))
        ground = part.find(".//{*}GroundSurface//{*}Polygon")
        if height < 4.5 or ground is None:
            continue
        footprint = polygon(ground)
        if footprint.area < 24:
            continue
        x, z = (round(v) for v in footprint.centroid.coords[0])
        if any((x - u) ** 2 + (z - v) ** 2 < 5 ** 2 for u, v in HARBOUR_WATER):
            continue
        distance = FRONTS.distance(Point(x, z))
        if not (-3530 < z < 2000 and -3140 < x < 570):
            continue
        if x < -2500 and z > -1750:
            continue
        if distance > (850 if height >= 32 else 370 if height >= 17 else 210):
            continue
        if distance > 115 and footprint.area < 65:
            continue
        base = min(y for _, _, y in footprint.exterior.coords)
        style = facade(x, z, height, function, street, seed)
        roofs = part.findall(".//{*}RoofSurface//{*}Polygon")
        if not roofs:
            continue
        # Keep ridges intact by never simplifying adjacent roof facets independently.
        # Distant complex roofs are replaced with a single cap at representative height.
        if len(roofs) > (80 if distance < 80 else 12 if distance < 180 else 3):
            cap = footprint.simplify(0.65 if distance < 180 else 1.4)
            faces = [Polygon([(u, v, height * 0.9) for u, v, _ in cap.exterior.coords],
                             [[(u, v, height * 0.9) for u, v, _ in h.coords] for h in cap.interiors])]
        else:
            faces = [polygon(r, base) for r in roofs]
            faces = [f for f in faces if f.area > 0.015]
            if len(faces) == 1:
                faces = [faces[0].simplify(0.24 if distance < 100 else 1)]
        if faces:
            row = encode(faces, x, z, style, seed)
            if row:
                yield row


def build(cache):
    cache.mkdir(parents=True, exist_ok=True)
    records = []
    for east, (start, end) in TILES.items():
        for north in range(start, end + 1):
            path = cache / f"LoD2_32_{east}_{north}_1_NW.gml"
            if not path.exists():
                temp = path.with_suffix(".partial")
                subprocess.run(["curl", "--compressed", "-fsSL", "--retry", "3",
                                SOURCE + path.name, "-o", str(temp)], check=True)
                temp.replace(path)
            print(path.name, flush=True)
            for _, obj in etree.iterparse(path, events=("end",), tag="{*}Building",
                                          resolve_entities=False, no_network=True):
                records.extend(extract(obj))
                obj.clear()
    rows = (json.dumps(row, separators=(",", ":")) for row in sorted(records))
    DEST.write_text("[\n" + ",\n".join(rows) + "\n]\n", encoding="utf-8")
    print(f"{len(records)} parts in {DEST.stat().st_size} bytes")


if __name__ == "__main__":
    build(Path(sys.argv[1]) if len(sys.argv) > 1 else Path.home() / ".cache/cycling-city")
