"""Populate the local NRW input cache, reusing the two course caches first."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import re
import subprocess

CACHE = Path.home() / ".cache"
WORK = CACHE / "fernrelief"
SOURCE = CACHE / "rheinkurs"
# UTM 32N km squares covering the course and a generous horizon.
WEST, EAST, SOUTH, NORTH = 334, 347, 5677, 5695


def elevation():
    files = re.findall(r'(dgm1_32_(\d+)_(\d+)_1_nw_\d+.tif)', (SOURCE / "tiles.txt").read_text())
    names = {(int(e), int(n)): f for f, e, n in files}
    search = [CACHE / "fernkurs/nrw", SOURCE, CACHE / "strom-relief/nrw",
              CACHE / "kaiserswerth", CACHE / "rhein-messe", WORK / "nrw"]
    for e in range(WEST, EAST):
        for n in range(SOUTH, NORTH):
            name = names[e, n]
            yield e, n, next((d / name for d in search if (d / name).is_file()), WORK / "nrw" / name)


def orthophotos():
    for e in range(WEST, EAST, 2):
        for n in range(SOUTH, NORTH, 2):
            yield e, n, WORK / "dop" / f"{e}_{n}.jpg"


def download(tile):
    e, n, path = tile
    if path.exists():
        return
    if path.suffix == ".tif":
        url = f"https://www.opengeodata.nrw.de/produkte/geobasis/hm/dgm1_tiff/dgm1_tiff/{path.name}"
    else:
        url = ("https://www.wms.nrw.de/geobasis/wms_nw_dop?service=WMS&version=1.1.1"
               "&request=GetMap&layers=nw_dop_rgb&styles=&format=image/jpeg&width=2000"
               f"&height=2000&srs=EPSG:25832&bbox={e}000,{n}000,{e+2}000,{n+2}000")
    tmp = path.with_suffix(".part")
    subprocess.run(["curl", "-fsSL", "--max-time", "65", "--retry", "3", "-o", tmp, url], check=True)
    with tmp.open("rb") as f:
        if f.read(2) not in [b"II", b"MM", b"\xff\xd8"]:
            raise ValueError(f"Unexpected response for {path.name}")
    tmp.replace(path)
    print(path.name, flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--jobs", default=2, type=int)
    args = parser.parse_args()
    for folder in ["nrw", "dop"]:
        (WORK / folder).mkdir(exist_ok=True, parents=True)
    with ThreadPoolExecutor(args.jobs) as pool:
        list(pool.map(download, [*elevation(), *orthophotos()]))
