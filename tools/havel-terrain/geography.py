"""Coordinates, land use and shoreline shared by both Berlin terrain variants."""
from pathlib import Path

import numpy as np
import osmium
from pyproj import Transformer
from rasterio import Affine
from rasterio.features import rasterize
from scipy import ndimage as ndi
import shapely as sh

CACHE = Path.home() / ".cache/strom-review/berlin-data"
X, Z, W, H = -7168, -5120, 12288, 14336
TILE = 128
WATER = 29.38
BOUNDS = sh.box(X-40, Z-40, X+W+40, Z+H+40)
# All arrays use positive z towards the south. Work at integer world nodes.
WORLD = Affine.translation(X, Z)
GEODETIC = Transformer.from_crs(25833, 4326, always_xy=True)


def local(e, n):
    lon, lat = GEODETIC.transform(e, n)
    return (lon-13.25)*67900, (52.49-lat)*111270


# Inverse mapping avoids holes when sampling the rotated UTM grid. A double
# precision lattice every 128 m keeps reprojection error below a millimetre.
def lattice():
    x, z = np.meshgrid(np.arange(X, X+W+1, TILE), np.arange(Z, Z+H+1, TILE))
    return GEODETIC.transform(13.25+x/67900, 52.49-z/111270, direction="INVERSE")


E, N = lattice()


def utm(x, z):
    p = [(z-Z)/TILE, (x-X)/TILE]
    return (ndi.map_coordinates(a, p, order=1, mode="nearest") for a in (E, N))


def sample(a, u, v):
    return ndi.map_coordinates(a, [v, u], mode="nearest", order=1)


class Dgm:
    def __init__(self, source):
        self.data = np.empty((14000, 12000), "f")
        for y in range(0, 14000, 2000):
            for x in range(0, 12000, 2000):
                name = source / f"DGM1_{374+x//1000}_{5808+y//1000}.npy"
                tile = np.load(name, mmap_mode="r")
                if tile.shape != (2000, 2000) or not np.isfinite(tile).all():
                    raise ValueError(f"Incomplete DGM tile {name}")
                self.data[y:y+2000, x:x+2000] = tile

    def height(self, x, z):
        e, n = utm(x, z)
        return sample(self.data, e-374000.5, n-5808000.5) - WATER


def coordinates(ring):
    return [((p.lon-13.25)*67900, (52.49-p.lat)*111270) for p in ring]


def cuttings(path):
    # Track beds under Heerstraße and Messedamm (6025, 6109) and the
    # footpath under Jafféstraße. The DGM interpolates across the decks.
    groups = [
        (592, -2046, 65, 23.90, [403597626, 403597627, 403597628, 403597629]),
        (592, -2046, 65, 23.25, [4434431, 208051233]),
        (1465, -930, 70, 17.80, [403614735, 403614737, 1236722196, 1236722197,
                                  401050611, 403614738]),
        (1465, -930, 70, 16.70, [4543383, 12301431, 810776579, 810776580, 438533060, 438533061]),
        (1286, -1075, 25, 23.25, [11249790]),
    ]
    ids = {i: (x, z, radius, y) for x, z, radius, y, ways in groups for i in ways}
    lines = []
    processor = (osmium.FileProcessor(path).with_locations()
                 .with_filter(osmium.filter.EntityFilter(osmium.osm.WAY))
                 .with_filter(osmium.filter.IdFilter(list(ids))))
    for way in processor:
        x, z, radius, y = ids.pop(way.id)
        line = sh.LineString(coordinates(way.nodes)).intersection(sh.Point(x, z).buffer(radius))
        if not line.is_empty:
            pts = sh.get_coordinates(line.simplify(.18))
            lines.append([y, *np.round(pts, 2).ravel()])
    if ids:
        raise ValueError(f"Check missing OSM track IDs: {ids}")
    return lines


CITY, GRASS, WOOD, SCRUB, SAND, WET, LAKE = range(1, 8)


def surface(tags):
    nature, land = tags.get("natural"), tags.get("landuse")
    if nature == "water" or land == "reservoir" or tags.get("waterway") == "riverbank":
        if tags.get("water") not in ("wastewater", "reflecting_pool") and not tags.get("covered"):
            return LAKE
    if nature in ("beach", "sand", "bare_rock"):
        return SAND
    if nature == "wetland":
        return WET
    if nature == "wood" or land == "forest":
        return WOOD
    if nature in ("scrub", "shrubbery"):
        return SCRUB
    if (nature in ("grassland", "heath") or land in ("grass", "meadow", "allotments", "cemetery")
            or tags.get("leisure") in ("garden", "park", "pitch", "golf_course")):
        return GRASS
    if land in ("residential", "commercial", "retail", "railway", "industrial", "construction"):
        return CITY


def areas(path):
    polygons = []
    lakes = []
    processor = (osmium.FileProcessor(path).with_locations().with_areas()
                 .with_filter(osmium.filter.EntityFilter(osmium.osm.AREA)))
    for area in processor:
        kind = surface(area.tags)
        if not kind:
            continue
        for ring in area.outer_rings():
            polygon = sh.Polygon(coordinates(ring), [coordinates(h) for h in area.inner_rings(ring)])
            if not polygon.intersects(BOUNDS):
                continue
            if not polygon.is_valid:
                polygon = polygon.buffer(0)
            if kind == LAKE:
                # Small garden ponds and ornamental basins can be well above
                # Havel level. Don't excavate deep pits for these features.
                if polygon.area >= 700:
                    lakes.append(polygon)
            elif polygon.area > 12:
                polygons.append((polygon, kind))
    water = sh.union_all(lakes).intersection(BOUNDS)
    if water.area < 1e7:
        raise ValueError("Missing OSM Havel multipolygons or incomplete extract")
    sh.prepare(water)
    polygons.sort(key=lambda pair: pair[1])
    return polygons, water


def cover(polygons, step):
    return rasterize(polygons, out_shape=(H//step, W//step), transform=WORLD @ WORLD.scale(step),
                     dtype="uint8")


def pitches(route, water):
    path = sh.LineString([(p["x"], p["z"]) for p in route+[route[0]]])
    if not BOUNDS.buffer(-128).contains(path):
        raise ValueError("Course outside terrain")
    shore = water.boundary

    def touched(geometry):
        return rasterize([geometry], out_shape=(H//TILE, W//TILE), all_touched=True,
                         transform=WORLD @ WORLD.scale(TILE)).astype(bool)

    # No neighbouring pair may skip a subdivision level, even at corners.
    near = touched(path.buffer(62)) | touched(shore.intersection(path.buffer(500)))
    medium = touched(shore) | ndi.maximum_filter(near, 3)
    broad = touched(path.buffer(830)) | ndi.maximum_filter(medium, 3)
    return np.select([near, medium, broad], [1, 2, 4], default=8).astype("u1")


class Shore:
    def __init__(self, water):
        self.water = water
        lines = []
        for ring in sh.get_parts(water.boundary):
            xy = sh.get_coordinates(ring)
            lines.append(sh.linestrings(np.stack([xy[:-1], xy[1:]], axis=1)))
        self.edges = sh.STRtree(np.concatenate(lines))
        # A loose raster gate keeps the exact distance queries local.
        self.near = rasterize([water.boundary.buffer(24)], out_shape=(H//8, W//8),
                              transform=WORLD @ WORLD.scale(8), all_touched=True).astype(bool)

    def shape(self, h, x, z):
        # A positive land floor avoids accidental sheets of global water in
        # underpasses. Force submersion on the wet side, even below bridges.
        wet = sh.contains_xy(self.water, x, z)
        np.maximum(h, .22, out=h)
        near = self.near[np.minimum((z-Z)//8, H//8-1), np.minimum((x-X)//8, W//8-1)]
        h[wet & ~near] = -1.6
        if not near.any():
            return
        points = sh.points(x[near], z[near])
        ids, dist = self.edges.query_nearest(points, all_matches=False, return_distance=True)
        d = np.empty(len(points), "f")
        d[ids[0]] = dist
        d[wet[near]] *= -1
        # Signed distances give a continuous oblique shoreline instead of
        # quantising the waterline to rows of metre-wide stair steps.
        slope = .21*d + .049*np.maximum(0, d-1.6)**2 - .09*np.minimum(0, d+1)**2
        h[near] = np.maximum(-1.6, np.minimum(h[near], slope))
