"""Windows of the 1 m survey in EPSG:25832, stitched across the tiles of one kilometre."""

from functools import lru_cache
from pathlib import Path
import re

import numpy as np
import osmium as osm
import rasterio
import shapely as geo
from PIL import Image
from pyproj import Transformer

from survey import DX, DZ, LAT, LON

UTM = Transformer.from_crs(4326, 25832, always_xy=True)
MARGIN = 24
GROUND = re.compile(r"<bldg:GroundSurface.*?</bldg:GroundSurface>", re.S)
RING = re.compile(r"<gml:exterior>.*?<gml:posList[^>]*>(.*?)</gml:posList>", re.S)


def local(east, north):
    """UTM metres to the east/south metres of the course."""
    lon, lat = UTM.transform(east, north, direction="INVERSE")
    return (np.asarray(lon) - LON) * DX, (LAT - np.asarray(lat)) * DZ


def utm(x, z):
    return UTM.transform(LON + np.asarray(x) / DX, LAT - np.asarray(z) / DZ)


@lru_cache(12)
def raster(path):
    with rasterio.open(path) as tile:
        assert tile.crs.to_epsg() == 25832 and tile.shape == (1000, 1000)
        data = tile.read(1).astype("f4")
    data[(data < -50) | (data > 900)] = np.nan
    return data


@lru_cache(6)
def photo(path):
    with Image.open(path) as image:
        assert image.size == (2000, 2000)
        return np.asarray(image.convert("RGB"))


def names(cache, product):
    pattern = {"dom": "dom1_*.tif", "dgm": "dgm1_*.tif", "dop": "dop_32_*.jpg"}[product]
    found = {}
    for path in sorted((Path(cache) / product).glob(pattern)):
        parts = path.stem.split("_")
        found[int(parts[2]), int(parts[3])] = path
    return found


def window(files, e, n, margin=MARGIN, read=raster, scale=1):
    """One kilometre with a margin, rows from north to south. Missing neighbours are NaN or 0."""
    side = (1000 + 2 * margin) * scale
    sample = None
    m, size = margin * scale, 1000 * scale
    for dn in (1, 0, -1):
        for de in (-1, 0, 1):
            path = files.get((e + de, n + dn))
            if path is None:
                continue
            tile = read(path)
            if sample is None:
                sample = np.full((side, side) + tile.shape[2:], np.nan if tile.dtype == "f4" else 0, tile.dtype)
            top, left = m - dn * size, m + de * size
            y0, y1 = max(0, top), min(side, top + size)
            x0, x1 = max(0, left), min(side, left + size)
            if y0 < y1 and x0 < x1:
                sample[y0:y1, x0:x1] = tile[y0 - top : y1 - top, x0 - left : x1 - left]
    return sample


def footprints(cache, e, n):
    """LoD2 ground surfaces around one kilometre, in UTM."""
    shapes = []
    for de in (-1, 0, 1):
        for dn in (-1, 0, 1):
            shapes.extend(_footprints(Path(cache) / "lod2" / f"LoD2_32_{e + de}_{n + dn}_1_NW.gml"))
    return shapes


@lru_cache(12)
def _footprints(path):
    shapes = []
    if not path.exists():
        return shapes
    # A streaming match is ten times faster here than building the element tree.
    for surface in GROUND.finditer(path.read_text()):
        for ring in RING.finditer(surface.group()):
            points = np.array(ring.group(1).split(), float).reshape(-1, 3)[:, :2]
            if len(points) > 3:
                shapes.append(geo.Polygon(points))
    return shapes


KEYS = (
    "natural", "landuse", "leisure", "building", "aeroway", "waterway", "highway", "railway",
    "amenity", "barrier", "man_made", "water", "place",
)


def mapped(cache):
    """OSM objects as (tags, geometry in UTM)."""
    source = (
        osm.FileProcessor(Path(cache) / "paderborn.osm.pbf", thread_pool=osm.io.ThreadPool(1))
        .with_locations("sparse_mem_array")
        .with_areas(osm.filter.KeyFilter(*KEYS))
        .with_filter(osm.filter.KeyFilter(*KEYS))
    )
    wkb = osm.geom.WKBFactory()
    for obj in source:
        tags = dict(obj.tags)
        if obj.is_node():
            yield tags, geo.Point(UTM.transform(obj.lon, obj.lat))
        elif obj.is_way():
            closed = len(obj.nodes) > 3 and obj.nodes[0].ref == obj.nodes[-1].ref
            linear = {"highway", "railway", "barrier", "waterway"} & tags.keys() or tags.get("natural") == "tree_row"
            if len(obj.nodes) < 2 or (closed and not linear) or tags.get("area") == "yes":
                continue
            points = np.array([(p.lon, p.lat) for p in obj.nodes])
            yield tags, geo.LineString(np.column_stack(UTM.transform(*points.T)))
        elif obj.is_area():
            shape = geo.from_wkb(wkb.create_multipolygon(obj))
            yield tags, geo.transform(shape, lambda p: np.column_stack(UTM.transform(*p.T)))


def track(root):
    """Riding line in local metres, about 3.5 m between the points."""
    import json

    course = json.loads((root / "src/paderborn-course/data.json").read_text())
    return np.cumsum(np.array(course["deltas"]), axis=0)[:, :2] / 1000, course
