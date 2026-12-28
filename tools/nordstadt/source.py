"""Find 1 km NRW CityGML tiles intersecting the course and reuse the local caches."""

import json
import os
import subprocess
import sys
from pathlib import Path

from pyproj import Transformer
from shapely import LineString, box

HOME = Path.home() / ".cache"
CACHE = HOME / "nordstadt"
ASSETS = HOME / "strom-assets/nordstadt"
SOURCE = "https://www.opengeodata.nrw.de/produkte/geobasis/3dg/lod2_gml/lod2_gml/"
PROJECT = Transformer.from_crs(25832, 4326, always_xy=True)


def tiles(line):
    utm = Transformer.from_crs(4326, 25832, always_xy=True)
    corridor = LineString([utm.transform(6.77 + x / 69700, 51.23 - z / 111250) for x, z in line.coords])
    left, bottom, right, top = [int(v // 1000) for v in corridor.bounds]
    for e in range(left - 2, right + 3):
        for n in range(bottom - 2, top + 3):
            tile = box(e * 1000, n * 1000, (e + 1) * 1000, (n + 1) * 1000)
            if tile.distance(corridor) <= 1150:
                yield f"LoD2_32_{e}_{n}_1_NW.gml"


def local(name):
    for directory in (CACHE, HOME / "cycling-city", HOME / "kaiserswerth", HOME / "krefeld"):
        file = directory / name
        if file.is_file() and file.stat().st_size:
            return file
    CACHE.mkdir(parents=True, exist_ok=True)
    temp = CACHE / f"{name}.{os.getpid()}.partial"
    subprocess.run(
        ["curl", "--compressed", "-fsSL", "--retry", "3", SOURCE + name, "-o", str(temp)], check=True
    )
    return temp.replace(CACHE / name)


def course_data():
    data = json.loads(Path(sys.argv[1]).read_text())
    path = [(p["x"], p["z"]) for p in data["route"]]
    return LineString(path + path[:1]).simplify(0.5), data["waterProfile"]


if __name__ == "__main__":
    for tile in tiles(course_data()[0]):
        print(local(tile), flush=True)
