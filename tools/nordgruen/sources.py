"""Find the NRW inputs of a course and optionally fill gaps in the local cache."""
import json
from pathlib import Path
import re
import subprocess
import sys

from pyproj import Transformer
import shapely as sh

CACHE = Path.home() / ".cache"
WORK = CACHE / "nordgruen"
OUT = CACHE / "strom-assets/nordgruen"
NRW = "https://www.opengeodata.nrw.de/produkte/geobasis"
RADIUS = 430  # metres to the nearest stretch of road
FORWARD = Transformer.from_crs(4326, 25832, always_xy=True)
INVERSE = Transformer.from_crs(25832, 4326, always_xy=True)


def locate(name, folders):
    for folder in folders:
        path = CACHE / folder / name
        if path.is_file():
            return path
    return WORK / "nrw" / name


def fetch(path, url):
    if path.is_file():
        return
    tmp = path.with_suffix(".part")
    subprocess.run(["curl", "-fsSL", "--retry", "2", "--max-time", "65", "-o", tmp, url], check=True)
    tmp.replace(path)
    print(path.name, flush=True)


def tiles(course):
    line = sh.LineString([FORWARD.transform(6.77 + p["x"] / 69700, 51.23 - p["z"] / 111250)
                          for p in course["route"]])
    x0, y0, x1, y1 = line.bounds
    names = {}
    for manifest in ["dom.txt", "tiles.txt"]:
        text = locate(manifest, ["rheinkurs"]).read_text()
        for name, kind, e, n in re.findall(r'((d[og]m)1_32_(\d+)_(\d+)_1_nw_\d+.tif)', text):
            names[kind, int(e), int(n)] = name
    folders = ["fernkurs/nrw", "fernrelief/nrw", "rheinkurs", "strom-relief/nrw",
               "kaiserswerth", "rhein-messe", "krefeld", "nordbruecken"]
    for e in range(int((x0 - RADIUS) // 1000), int((x1 + RADIUS) // 1000) + 1):
        for n in range(int((y0 - RADIUS) // 1000), int((y1 + RADIUS) // 1000) + 1):
            box = sh.box(e*1000, n*1000, (e+1)*1000, (n+1)*1000)
            if line.distance(box) <= RADIUS:
                yield e, n, [locate(names[kind, e, n], folders) for kind in ("dom", "dgm")]


def buildings(e, n):
    return locate(f"LoD2_32_{e}_{n}_1_NW.gml", ["nordstadt", "kaiserswerth", "cycling-city", "krefeld"])


def photo(west, south):
    return locate(f"{west}_{south}.jpg", ["fernrelief/dop"])


if __name__ == "__main__":
    (WORK / "nrw").mkdir(parents=True, exist_ok=True)
    for name, product in [("dom.txt", "dom1_tiff"), ("tiles.txt", "dgm1_tiff")]:
        fetch(locate(name, ["rheinkurs"]), f"{NRW}/hm/{product}/{product}/index.xml")
    for e, n, pair in tiles(json.loads(Path(sys.argv[1]).read_text())):
        for path in pair:
            product = path.name.split("_")[0] + "_tiff"
            fetch(path, f"{NRW}/hm/{product}/{product}/{path.name}")
        gml = buildings(e, n)
        fetch(gml, f"{NRW}/3dg/lod2_gml/lod2_gml/{gml.name}")
        west, south = e - e % 2, n - (n - 1) % 2
        fetch(photo(west, south),
              "https://www.wms.nrw.de/geobasis/wms_nw_dop?service=WMS&version=1.1.1"
              "&request=GetMap&layers=nw_dop_rgb&styles=&format=image/jpeg&width=2000"
              f"&height=2000&srs=EPSG:25832&bbox={west}000,{south}000,{west+2}000,{south+2}000")
