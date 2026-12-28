"""Fill missing source tiles in our own cache. Never write into the course cache."""
import argparse
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

CACHE = Path.home() / ".cache"
EXTRA = CACHE / "strom-relief" / "nrw"
SOURCE = CACHE / "rheinkurs"


def tiles(source=SOURCE, north=False):
    # Pin the edition used for both course variants. The live catalogue
    # rolls over to new survey years and need not be present on the host.
    for model in ("dgm1", "dom1"):
        for e in range(340 if north else 341, 346):
            for n in range(5675, 5682 if north else 5681):
                name = f"{model}_32_{e}_{n}_1_nw_2022.tif"
                yield source / name if (source / name).is_file() else EXTRA / name


def fetch(file):
    if file.exists():
        return
    product = file.name[:4] + "_tiff/"
    url = f"https://www.opengeodata.nrw.de/produkte/geobasis/hm/{product}{product}{file.name}"
    part = file.with_suffix(".part")
    subprocess.run(["curl", "-fsSL", "--max-time", "35", "--retry", "3", "-o", part, url], check=True)
    part.replace(file)
    print(file.name, flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=SOURCE)
    parser.add_argument("--north", action="store_true")
    args = parser.parse_args()
    EXTRA.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(2) as pool:
        list(pool.map(fetch, tiles(args.source, args.north)))
