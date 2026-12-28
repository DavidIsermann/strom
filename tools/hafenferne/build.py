"""Bake the far bank at Düsseldorf harbour from cached NRW survey tiles.

DGM1/DOM1 heights, DOP colours and LoD2 footprints. See README.md.
"""
import argparse
import json
from pathlib import Path
import subprocess
import xml.etree.ElementTree as ET

import numpy as np
from PIL import Image
from pyproj import Transformer
import rasterio
from scipy import ndimage
from scipy.spatial import cKDTree
import shapely as sh

ROOT = Path(__file__).resolve().parents[2]
CACHE = Path.home() / ".cache"
WORK = CACHE / "strom-review/hafenferne"
OUT = ROOT / "src/hafenferne"
NRW = "https://www.opengeodata.nrw.de/produkte/geobasis/3dg/lod2_gml/lod2_gml"
DOP = ("https://www.wms.nrw.de/geobasis/wms_nw_dop?service=WMS&version=1.1.1&request=GetMap"
       "&layers=nw_dop_rgb&styles=&format=image/jpeg&width=2000&height=2000&srs=EPSG:25832")
FORWARD = Transformer.from_crs(4326, 25832, always_xy=True)
INVERSE = Transformer.from_crs(25832, 4326, always_xy=True)

EDGE = -2304  # western edge of rhine.bin
WATER = 27.7  # the river plane of the course, metres above NHN
WET = 2.1  # river surface in the 2022 survey lies 1.2 to 2.05 m above it
CELL = 40
# The last column overlaps the terrain by 16 m.
COLUMNS = np.arange(EDGE + 16 - 36 * CELL, EDGE + 17, CELL)
ROWS = np.arange(-320, 1921, CELL)
VIEW = (900, 1700)  # metres on the course, from the Landtag to the harbour turn
# The Lausward peninsula up to mid-river, without the Medienhafen.
PENINSULA = sh.Polygon([(-955, 1235), (-1130, 1130), (-1330, 990), (-1650, 690), (-2000, 390), (-2350, 250),
                        (-2700, 230), (-3000, 500), (-3130, 900), (-2900, 1900), (-2000, 1900), (-1500, 1420),
                        (-1400, 1300), (-955, 1330)])
# River side of the harbour road. No cranes, containers or masts here.
FORESHORE = sh.Polygon([(-955, 1235), (-1130, 1130), (-1330, 990), (-1650, 690), (-2000, 390), (-2050, 700),
                        (-1900, 780), (-1480, 1010), (-1250, 1175), (-955, 1290)])
# DOM1 contains the footbridges, DGM1 does not: a deck in the wood looks like a crown.
DECK_CLEARANCE = 1.0  # beside the railing: half a trunk and the rounding to whole metres
DECK_DEPTH = 1.0  # girder below the walkway. Lower growth may stay under the bridge.


def locate(name, folders):
    for folder in folders:
        path = CACHE / folder / name
        if path.is_file():
            return path
    raise FileNotFoundError(name)


def fetch(name, url, folders):
    try:
        return locate(name, folders)
    except FileNotFoundError:
        WORK.mkdir(parents=True, exist_ok=True)
        part = WORK / (name + ".part")
        subprocess.run(["curl", "-fsSL", "--retry", "2", "--max-time", "100", "-o", part, url], check=True)
        return part.replace(WORK / name)


def heights(kind, e, n):
    path = locate(f"{kind}1_32_{e}_{n}_1_nw_2022.tif", ["rheinkurs", "strom-relief/nrw"])
    with rasterio.open(path) as src:
        assert src.shape == (1000, 1000)
        return src.read(1) - WATER


def photo(e, n):
    west, south = e - e % 2, n - (n - 1) % 2
    name = f"{west}_{south}.jpg"
    url = f"{DOP}&bbox={west}000,{south}000,{west + 2}000,{south + 2}000"
    left, top = (e - west) * 1000, (south + 1 - n) * 1000
    with Image.open(fetch(name, url, ["fernrelief/dop", "strom-review/hafenferne"])) as image:
        assert image.size == (2000, 2000)
        return np.asarray(image.crop((left, top, left + 1000, top + 1000)))


def local(e, n):
    lon, lat = INVERSE.transform(e, n)
    return (np.asarray(lon) - 6.77) * 69700, (51.23 - np.asarray(lat)) * 111250


class Survey:
    """One mosaic in UTM. Row 0 is north."""

    def __init__(self, west, south, east, north):
        self.west, self.north = west * 1000, north * 1000
        stack = lambda read: np.concatenate(  # noqa: E731
            [np.concatenate([read(e, n) for e in range(west, east)], 1)
             for n in range(north - 1, south - 1, -1)])
        self.ground = stack(lambda e, n: heights("dgm", e, n))
        self.height = stack(lambda e, n: heights("dom", e, n)) - self.ground
        self.rgb = stack(photo)

    def pixel(self, x, z):
        e, n = FORWARD.transform(6.77 + np.asarray(x) / 69700, 51.23 - np.asarray(z) / 111250)
        return (self.north - n).astype(int), (e - self.west).astype(int)

    def position(self, row, col):
        return local(self.west + col + .5, self.north - row - .5)


def footprints(tiles):
    """Outline of each building in local metres."""
    for e, n in tiles:
        name = f"LoD2_32_{e}_{n}_1_NW.gml"
        path = fetch(name, f"{NRW}/{name}", ["cycling-city", "strom-review/hafenferne"])
        for _, node in ET.iterparse(path):
            if not node.tag.endswith("}Building"):
                continue
            rings = []
            for ground in node.iter():
                if not ground.tag.endswith("}GroundSurface"):
                    continue
                for coords in ground.findall(".//{*}exterior//{*}posList"):
                    p = np.fromstring(coords.text, sep=" ").reshape(-1, 3)
                    rings.append(sh.Polygon(np.column_stack(local(p[:, 0], p[:, 1]))).buffer(0))
            if rings:
                yield sh.union_all(rings)
            node.clear()


def relief(survey):
    """Mean ground height in decimetres (hex byte, 00 = river) and RGB444 per node."""
    dry = survey.ground > WET
    ground = ndimage.uniform_filter(np.where(dry, survey.ground, 0), 21)
    share = ndimage.uniform_filter(dry.astype(np.float32), 21)
    colour = np.stack([ndimage.uniform_filter(np.where(dry, survey.rgb[..., i], 0).astype(np.float32), 31)
                       for i in range(3)], -1)
    area = ndimage.uniform_filter(dry.astype(np.float32), 31)
    x, z = np.meshgrid(COLUMNS, ROWS)
    at = survey.pixel(x, z)
    land = share[at] > .5
    height = np.where(land, np.clip(np.rint(ground[at] / share[at].clip(.01) * 10), 1, 255), 0).astype(int)
    rgb = np.rint(colour[at] / area[at].clip(.01)[..., None] / 17).clip(0, 15).astype(int)
    rgb[~land] = (9, 8, 6)  # wet sand where a triangle meets the river
    return ["".join(f"{h:02x}{r:x}{g:x}{b:x}" for h, (r, g, b) in zip(*row)) for row in zip(height, rgb)]


def solids(survey, prints, line):
    """Tall buildings beyond the city model: [foot, top, r, g, b, x0, z0, ...], heights in dm."""
    result = []
    for poly in prints:
        x, z = poly.centroid.coords[0]
        if x > EDGE or not -320 < z < 1900 or line.distance(poly) > 2600 or poly.area < 60:
            continue
        shape = max(sh.get_parts(poly.simplify(1.2)), key=lambda p: p.area)
        x0, z0, x1, z1 = shape.bounds
        gx, gz = np.meshgrid(np.arange(x0, x1, 1.), np.arange(z0, z1, 1.))
        inside = sh.contains_xy(shape.buffer(-1), gx, gz)
        if inside.sum() < 30:
            continue
        at = survey.pixel(gx, gz)
        roof = np.where(inside, survey.ground[at] + survey.height[at], np.nan)
        base = float(np.median(survey.ground[at][inside]))
        rgb = np.median(survey.rgb[at][inside], 0)
        # A chimney is a ring in the survey. Its open shaft would lower the median.
        tiers = [(shape, float(np.nanpercentile(roof, 80 if shape.area < 200 else 45)))]
        # Boiler houses stand on part of a lower hall. Give the higher part its own box.
        labels, count = ndimage.label(np.nan_to_num(roof) > tiers[0][1] + 8)
        for i in range(1, count + 1):
            part = labels == i
            if part.sum() > 120:
                box = sh.minimum_rotated_rectangle(sh.multipoints(np.column_stack((gx[part], gz[part]))))
                tiers.append((box, float(np.median(roof[part]))))
        for outline, top in tiers:
            if top < 26 or top - base < 12:
                continue
            ring = np.rint(np.array(outline.exterior.coords[:-1])).astype(int)
            result.append([round(base * 10), round(top * 10), *map(int, rgb), *ring.ravel().tolist()])
    return sorted(result, key=lambda r: (r[5], r[6]))


def on_deck(x, z, top, decks):
    """Whether a trunk at x, z would stand on a footbridge or reach through it."""
    points = sh.points(x, z)
    hit = np.zeros(len(points), bool)
    for deck in decks:
        hit |= sh.dwithin(points, sh.Polygon(deck["ring"]), DECK_CLEARANCE) & (top > deck["y"] - DECK_DEPTH)
    return hit


def crowns(survey, prints, line, course, decks):
    """Height maxima of green canopy: x, z, height, crown width."""
    h = np.where(np.isfinite(survey.height), survey.height, 0).clip(0, 40)
    r, g, b = np.moveaxis(survey.rgb.astype(np.float32), -1, 0)
    green = ndimage.uniform_filter(g - .6 * r - .4 * b, 5)
    smooth = ndimage.gaussian_filter(h, 1.5)
    row, col = np.where((smooth > 3) & (smooth == ndimage.maximum_filter(smooth, 9)))
    height = ndimage.maximum_filter(h, 3)[row, col]
    x, z = survey.position(row, col)

    points = sh.points(x, z)
    # The April photo shows the willows on the sand before they come into leaf. They stand at
    # the level of the surveyed river. The scene drops any that its own shoreline puts in water.
    foreshore = sh.contains_xy(FORESHORE, x, z)
    limit = np.where(foreshore, -8, 5)
    keep = (height > 5) & (height < 34) & (green[row, col] > limit)
    # Thin conductors and crane booms are high, but have no crown around them.
    keep &= ndimage.uniform_filter((h > 3).astype(np.float32), 7)[row, col] > .55
    keep &= (foreshore | (survey.ground[row, col] > WET)) & (z > -320) & (z < 1900) & (x > COLUMNS[0] + 60)
    tree = sh.STRtree(prints)
    near = np.zeros(len(x), bool)
    near[tree.query(points, "dwithin", 2.5)[0]] = True
    keep &= ~near
    distance = sh.distance(points, line)
    whole = sh.distance(points, course)
    # The scene plants the other bank itself and shows it up to 1450 m. Start beyond that,
    # and stop at Heerdt. The woods near Neuss are hidden behind the peninsula.
    harbour = sh.contains_xy(PENINSULA, x, z)
    keep &= (distance < 2600) & np.where(harbour, whole > 110, whole > 1480)
    keep &= harbour | ((x < EDGE) & (z < 600))
    # Drop the maxima only. Clearing the decks in the raster would find no other tree there, but
    # would change ties in the crown areas below, far away from the bridge.
    keep &= ~on_deck(x, z, survey.ground[row, col] + height, decks)

    # Crown area: canopy pixels nearest to each maximum.
    canopy = np.column_stack(np.where((h > 2.5) & (green > -8)))
    d, owner = cKDTree(np.column_stack((row, col))).query(canopy, distance_upper_bound=9)
    area = np.bincount(owner[np.isfinite(d)], minlength=len(x))
    width = np.clip(2.3 * np.sqrt(area / np.pi), .45 * height, 1.15 * height)
    return np.column_stack((x, z, height, width))[keep]


def thin(trees, line):
    """Keep the tallest crown per cell. Cells grow with the distance to the view."""
    distance = sh.distance(sh.points(trees[:, 0], trees[:, 1]), line)
    kept, taken = [], set()
    for i in np.argsort(-trees[:, 2], kind="stable"):
        size = 7 if distance[i] < 900 else 11 if distance[i] < 1700 else 18
        cell = (size, int(trees[i, 0] // size), int(trees[i, 1] // size))
        if cell not in taken:
            taken.add(cell)
            kept.append(i)
    return trees[sorted(kept)]


def encode(trees):
    """One line per 256 m square: origin, then x, z, height, width as hex bytes in metres."""
    cells = {}
    for x, z, h, w in np.rint(trees).astype(int):
        cells.setdefault((x // 256 * 256, z // 256 * 256), []).append(
            f"{x % 256:02x}{z % 256:02x}{h:02x}{w:02x}")
    return "".join(f"{x},{z},{' '.join(sorted(row))}\n" for (x, z), row in sorted(cells.items()))


def main():
    args = argparse.ArgumentParser()
    args.add_argument("--check", action="store_true", help="compare with the committed files")
    check = args.parse_args().check
    scene = json.loads(subprocess.check_output(["node", ROOT / "tools/hafenferne/course.mjs"], cwd=ROOT))
    route = np.array(scene["route"])
    course = sh.LinearRing(route[:, :2])
    line = sh.LineString(route[(route[:, 2] >= VIEW[0]) & (route[:, 2] <= VIEW[1]), :2])
    survey = Survey(340, 5675, 344, 5679)
    prints = list(footprints([(341, 5676), (341, 5677), (342, 5675), (342, 5676), (342, 5677)]))
    trees = thin(crowns(survey, prints, line, course, scene["decks"]), line)
    towers = solids(survey, prints, line)
    land = relief(survey)
    files = {
        "crowns.csv": encode(trees),
        "relief.txt": "\n".join(land) + "\n",
        "solids.json": "[\n" + ",\n".join(json.dumps(r, separators=(",", ":")) for r in towers) + "\n]\n",
    }
    print(len(trees), "crowns,", len(towers), "buildings,", len(land), "rows of relief")
    for name, text in files.items():
        if check:
            assert (OUT / name).read_text() == text, name
        else:
            (OUT / name).write_text(text)


if __name__ == "__main__":
    main()
