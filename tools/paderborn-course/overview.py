# /// script
# requires-python = ">=3.12"
# ///
"""Fetch a 2 m aerial overview of the whole scene. 25 pictures, two at a time, only what is missing."""

import argparse
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

WMS = (
    "https://www.wms.nrw.de/geobasis/wms_nw_dop?service=WMS&version=1.1.1&request=GetMap"
    "&layers=nw_dop_rgb&styles=&srs=EPSG:25832&width=1000&height=1000&format=image/jpeg&bbox="
)


def fetch(folder, east, north):
    target = folder / f"{east}_{north}.jpg"
    if target.exists():
        return
    part = target.with_suffix(".part")
    box = f"{east}000,{north}000,{east + 2}000,{north + 2}000"
    subprocess.run(["curl", "-fsSL", "--retry", "3", "--max-time", "90", "-o", part, WMS + box], check=True)
    part.rename(target)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    folder = parser.parse_args().folder
    folder.mkdir(parents=True, exist_ok=True)
    jobs = [(e, n) for e in range(478, 488, 2) for n in range(5722, 5732, 2)]
    with ThreadPoolExecutor(2) as pool:
        list(pool.map(lambda job: fetch(folder, *job), jobs))
