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
        subprocess.run(["curl", "-fsSL", "--retry", "3", "-o", part, url], check=True)
        verify(part, expected)
        part.rename(dest)


def clip(source, target):
    """Keep entire ways and local multipolygons, including their member nodes."""
    inside = set()
    reader = osm.FileProcessor(source).with_locations("sparse_mem_array")
    print("OSM", reader.header.get("osmosis_replication_timestamp"), flush=True)
    with osm.BackReferenceWriter(target, source, overwrite=True) as writer:
        for obj in reader.with_filter(
            osm.filter.KeyFilter(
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
        ):
            if obj.is_node():
                if 8.64 < obj.lon < 8.83 and 51.62 < obj.lat < 51.76:
                    writer.add(obj)
            elif obj.is_way():
                if any(8.64 < n.lon < 8.83 and 51.62 < n.lat < 51.76 for n in obj.nodes):
                    inside.add(obj.id)
                    writer.add(obj)
            elif obj.id == 1069752 or (
                obj.tags.get("type") == "multipolygon"
                and any(m.type == "w" and m.ref in inside for m in obj.members)
            ):
                writer.add(obj)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    folder = parser.parse_args().cache
    folder.mkdir(parents=True, exist_ok=True)
    pins = {name: sha for sha, name in (line.split() for line in SOURCES.read_text().splitlines())}
    source = folder / "detmold.osm.pbf"
    fetch(OSM, source, pins[source.name])
    target = folder / "paderborn.osm.pbf"
    if not target.exists() or target.stat().st_mtime < source.stat().st_mtime:
        temp = folder / "paderborn.part.osm.pbf"
        clip(source, temp)
        temp.replace(target)

    def tile(name):
        product, file = name.split("/")
        if product not in ("dgm", "dom") or not file.startswith(product + "1_32_"):
            raise ValueError(name)
        (folder / product).mkdir(exist_ok=True)
        layer = product + "1_tiff"
        fetch(f"{HEIGHTS}{layer}/{layer}/{file}", folder / name, pins[name])

    with ThreadPoolExecutor(2) as pool:
        list(pool.map(tile, [name for name in pins if name != source.name]))
