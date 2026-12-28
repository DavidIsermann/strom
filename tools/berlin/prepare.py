# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5"]
# ///
"""Download one reproducible road and height-data set for the Grunewald region."""

import argparse
import hashlib
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from zipfile import ZipFile

import numpy as np

HERE = Path(__file__).parent
MAP = "https://download.geofabrik.de/europe/germany/berlin-261226.osm.pbf"
ELEVATION = "https://gdi.berlin.de/data/dgm1/atom/"
BOX = "13.145,52.395,13.33,52.543"
SAMPLES = 2000


def matches(path, expected):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest() == expected


def fetch(target, expected, verify):
    if target.exists():
        if not matches(target, expected):
            raise ValueError(f"{target}: source differs from inputs.sha256")
        return
    if verify:
        raise FileNotFoundError(target)
    target.parent.mkdir(parents=True, exist_ok=True)
    url = MAP if target.suffix == ".pbf" else ELEVATION + target.name
    partial = target.with_suffix(".part")
    subprocess.run(
        ["curl", "-fsSL", "--retry", "3", "--max-time", "600", "-o", str(partial), url],
        check=True,
    )
    if not matches(partial, expected):
        partial.unlink()
        raise ValueError(f"{url}: unexpected release. Use the original survey cache.")
    partial.replace(target)


def raster(archive):
    # The official .xyz stores cell centres, x increments first and row 0 is south.
    # Check every coordinate to avoid mirroring a field or taking an adjacent tile.
    _, x, y = archive.stem.split("_")
    with ZipFile(archive) as src:
        name, = (n for n in src.namelist() if n.endswith(".xyz"))
        table = np.fromstring(src.read(name), sep=" ", dtype=np.float64)
    points = table.reshape(SAMPLES, SAMPLES, 3)
    axis = np.arange(SAMPLES) + 0.5
    if not (points[:, :, 0] == axis[None, :] + int(x) * 1000).all():
        raise ValueError(f"{archive}: expected ascending easting")
    if not (points[:, :, 1] == axis[:, None] + int(y) * 1000).all():
        raise ValueError(f"{archive}: expected ascending northing")
    heights = points[:, :, 2].astype("<f4")
    heights[(heights <= 0) | (heights >= 200)] = np.nan
    return heights


def build(root, filename, digest, verify):
    target = root / filename
    fetch(target, digest, verify)
    if target.suffix == ".pbf":
        out = root / "berlin-west.osm.pbf"
        if verify:
            subprocess.run(["osmium", "fileinfo", str(out)], check=True)
        elif not out.exists():
            temp = root / ".berlin-west.tmp.osm.pbf"
            subprocess.run(
                ["osmium", "extract", "-b", BOX, "-s", "smart", str(target), "-o", str(temp), "--overwrite"],
                check=True,
            )
            temp.replace(out)
    else:
        out = target.with_suffix(".npy")
        if verify or out.exists():
            if not np.array_equal(np.load(out, allow_pickle=False), raster(target), equal_nan=True):
                raise ValueError(f"{out}: heights differ from survey")
        else:
            partial = out.with_suffix(".part")
            with partial.open("wb") as stream:
                np.save(stream, raster(target), allow_pickle=False)
            partial.replace(out)
    print(out.name, flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path, help="directory outside version control")
    parser.add_argument("--verify", action="store_true", help="compare cached inputs and heights offline")
    parser.add_argument("--jobs", type=int, choices=[1, 2], default=2)
    args = parser.parse_args()
    entries = [line.split() for line in (HERE / "inputs.sha256").read_text().splitlines()]
    with ThreadPoolExecutor(max_workers=args.jobs) as pool:
        tasks = [pool.submit(build, args.cache, path, digest, args.verify) for digest, path in entries]
        for task in tasks:
            task.result()


if __name__ == "__main__":
    main()
