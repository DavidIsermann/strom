"""Download the LoD2 tiles and the coarse aerial image, or check the files that are there."""

import argparse
import hashlib
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

LOD2 = "https://www.opengeodata.nrw.de/produkte/geobasis/3dg/lod2_gml/lod2_gml/"
WMS = (
    "https://www.wms.nrw.de/geobasis/wms_nw_dop?service=WMS&version=1.1.1&request=GetMap"
    "&layers=nw_dop_rgb&styles=&srs=EPSG:25832&width=2000&height=2000&format=image/jpeg&bbox="
)


def fetch(folder, name, expected):
    target = folder / name
    product, file = name.split("/")
    if not target.exists():
        target.parent.mkdir(parents=True, exist_ok=True)
        url = LOD2 + file
        if product == "dop":
            x, y = (int(v) * 1000 for v in Path(file).stem.split("_")[2:])
            url = f"{WMS}{x},{y},{x + 1000},{y + 1000}"
        temp = target.with_suffix(".part")
        subprocess.run(["curl", "--compressed", "-fsSL", "--retry", "3", "-o", temp, url], check=True)
        temp.rename(target)
    with target.open("rb") as stream:
        same = hashlib.file_digest(stream, "sha256").hexdigest() == expected
    # The map service renders its images anew. Only the building model is pinned to the byte.
    if not same and product == "lod2":
        raise SystemExit(f"{name} differs from the pinned version")
    return same


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument("--seentour", action="store_true")
    args = parser.parse_args()
    folder = args.cache
    manifest = "seentour.sha256" if args.seentour else "sources.sha256"
    pins = [line.split() for line in Path(__file__).with_name(manifest).read_text().splitlines()]
    with ThreadPoolExecutor(2) as pool:
        same = list(pool.map(lambda pin: fetch(folder, pin[1], pin[0]), pins))
    print(f"{len(same)} files, {sum(same)} identical to the pinned version")
