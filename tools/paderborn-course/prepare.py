# /// script
# requires-python = ">=3.12"
# dependencies = ["osmium==4.4.0"]
# ///
"""Download survey tiles and extract Paderborn from Geofabrik's Detmold PBF."""

import argparse
import hashlib
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlencode

import osmium as osm

OSM = "https://download.geofabrik.de/europe/germany/nordrhein-westfalen/detmold-regbez/detmold-regbez-261227.osm.pbf"
HEIGHTS = "https://www.opengeodata.nrw.de/produkte/geobasis/hm/"
SOURCES = Path(__file__).with_name("sources.sha256")


def verify(file, expected):
    with file.open("rb") as stream:
        actual = hashlib.file_digest(stream, "sha256").hexdigest()
    if actual != expected:
        raise ValueError(f"{file.name}: expected SHA-256 {expected}, found {actual}")


def fetch(url, dest, expected):
    if dest.exists():
        verify(dest, expected)
        return
    with TemporaryDirectory(dir=dest.parent) as temp:
        part = Path(temp) / dest.name
        subprocess.run(["curl", "-fsSL", "--retry", "3", "--retry-all-errors", "-o", part, url], check=True)
        verify(part, expected)
        part.rename(dest)


def orthophoto(name):
    """One metre per pixel, in the same kilometre grid as DGM1 and DOM1."""
    _, east, north, _ = name.split("_")
    e, n = int(east), int(north)
    params = {
        "service": "WMS",
        "version": "1.1.1",
        "request": "GetMap",
        "layers": "nw_dop_rgb",
        "styles": "",
        "srs": "EPSG:25832",
        "bbox": ",".join(str(k * 1000) for k in (e, n, e + 1, n + 1)),
        "width": 1000,
        "height": 1000,
        "format": "image/jpeg",
    }
    return "https://www.wms.nrw.de/geobasis/wms_nw_dop?" + urlencode(params)


def clip(source, target, lakes=False):
    """Keep entire ways and local multipolygons, including their member nodes."""
    inside = set()
    north = 51.80 if lakes else 51.76
    reader = osm.FileProcessor(source).with_locations("sparse_mem_array")
    print("OSM", reader.header.get("osmosis_replication_timestamp"), flush=True)
    tags = osm.filter.KeyFilter(
        "highway",
        "building",
        "landuse",
        "natural",
        "aeroway",
        "railway",
        "leisure",
        "waterway",
        "type",
        "amenity",
        "water",
        "barrier",
        "place",
    )
    if lakes:
        # The two untagged rings of Schloss Neuhaus get their building tags
        # only from relation 284292. Select member ways by location alone.
        tags.enable_for(osm.osm.NODE)
    with osm.BackReferenceWriter(target, source, overwrite=True) as writer:
        for obj in reader.with_filter(tags):
            if obj.is_node():
                if 8.64 < obj.lon < 8.83 and 51.62 < obj.lat < north:
                    writer.add(obj)
            elif obj.is_way():
                if any(8.64 < n.lon < 8.83 and 51.62 < n.lat < north for n in obj.nodes):
                    inside.add(obj.id)
                    writer.add(obj)
            elif (
                obj.id == 1069752
                or (lakes and obj.id == 1069753)
                or (
                    obj.tags.get("type") == "multipolygon"
                    and any(m.type == "w" and m.ref in inside for m in obj.members)
                )
            ):
                writer.add(obj)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument("--seentour", action="store_true", help="Northern heights and city-wide map")
    args = parser.parse_args()
    folder = args.cache
    folder.mkdir(parents=True, exist_ok=True)
    index = SOURCES.with_name("seentour.sha256") if args.seentour else SOURCES
    pins = {name: sha for sha, name in (line.split() for line in index.read_text().splitlines())}
    source = folder / "detmold.osm.pbf"
    fetch(OSM, source, pins[source.name])
    target = folder / ("seentour.osm.pbf" if args.seentour else "paderborn.osm.pbf")
    if not target.exists() or target.stat().st_mtime < source.stat().st_mtime:
        with TemporaryDirectory(dir=folder) as temp:
            part = Path(temp) / target.name
            clip(source, part, args.seentour)
            part.replace(target)

    def tile(name):
        product, file = name.split("/")
        if product == "dop" and file.startswith("dop_"):
            (folder / product).mkdir(exist_ok=True)
            fetch(orthophoto(file), folder / name, pins[name])
            return
        if product not in ("dgm", "dom") or not file.startswith(product + "1_32_"):
            raise ValueError(name)
        (folder / product).mkdir(exist_ok=True)
        layer = product + "1_tiff"
        fetch(f"{HEIGHTS}{layer}/{layer}/{file}", folder / name, pins[name])

    with ThreadPoolExecutor(2) as pool:
        list(pool.map(tile, [name for name in pins if name != source.name]))
