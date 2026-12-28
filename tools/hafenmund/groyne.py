# /// script
# requires-python = ">=3.11"
# dependencies = ["laspy[lazrs]==2.6.1", "numpy>=2", "pyproj>=3.7", "rasterio>=1.4", "scipy>=1.14"]
# ///
"""Measure the groyne on the Lausward in the image-based surface model of 7 April 2025.

DGM1 and DOM1 of 2022 show only the river above it. See src/hafenmund/README.md.
Run with `uv run tools/hafenmund/groyne.py`, add --check to compare with the committed file.
"""
import argparse
from pathlib import Path
import subprocess

import laspy
import numpy as np
from pyproj import Transformer
import rasterio
from scipy import ndimage

OUT = Path(__file__).resolve().parents[2] / "src/hafenmund/groyne.csv"
CACHE = Path.home() / ".cache"
WORK = CACHE / "strom-review/hafenmund"
NAME = "bdom50_32343_5676_1_nw_2025.laz"
URL = f"https://www.opengeodata.nrw.de/produkte/geobasis/hm/bdom50_las/bdom50_las/{NAME}"
SURVEY = CACHE / "rheinkurs"  # dgm1 and dom1 of the same tile
EAST, NORTH, WATER = 343000, 5677000, 27.7  # tile corner, river plane of the course above NHN
FORWARD = Transformer.from_crs(4326, 25832, always_xy=True)

# Centre line from the beach to the head, along the crest in the aerial photo.
ROOT, HEAD = np.array([-1086.5, 1247.]), np.array([-1081., 1197.])
HALF = 8  # metres to either side, one height per metre
CANOPY = 1.5  # nothing on the groyne is this high, trees over its root are
BEACON = (343185.7, 5676589.5)  # foot of the pole in the aerial photo


def fetch():
    path = WORK / NAME
    if not path.is_file():
        WORK.mkdir(parents=True, exist_ok=True)
        part = path.with_suffix(".part")
        subprocess.run(["curl", "-fsSL", "--retry", "2", "--max-time", "100", "-o", part, URL], check=True)
        part.replace(path)
    return path


def surface():
    """Half-metre cells, row 0 is north."""
    cloud = laspy.read(fetch())
    x, y, z = (np.asarray(a) for a in (cloud.x, cloud.y, cloud.z))
    grid = np.full((2000, 2000), np.nan)
    grid[((NORTH - y) * 2).astype(int), ((x - EAST) * 2).astype(int)] = z - WATER
    assert np.isfinite(grid).all()
    return grid


def tile(kind):
    with rasterio.open(SURVEY / f"{kind}1_32_343_5676_1_nw_2022.tif") as src:
        return src.read(1) - WATER


def control(image, ground, height):
    """Median difference on level, bare ground that both surveys share."""
    coarse = image.reshape(1000, 2, 1000, 2).mean((1, 3))
    level = lambda a: ndimage.maximum_filter(a, 5) - ndimage.minimum_filter(a, 5) < .15  # noqa: E731
    hard = (ground > 4) & (abs(height - ground) < .05) & level(ground) & level(coarse)
    difference = (coarse - ground)[hard]
    print(f"control: {hard.sum()} cells, median {np.median(difference):+.3f} m,"
          f" 10-90 % {np.percentile(difference, 10):+.2f} to {np.percentile(difference, 90):+.2f} m")
    assert abs(np.median(difference)) < .05


def main():
    args = argparse.ArgumentParser()
    args.add_argument("--check", action="store_true", help="compare with the committed file")
    options = args.parse_args()
    image, ground, height = surface(), tile("dgm"), tile("dom")
    control(image, ground, height)

    # Fill crowns from the nearest open cell, then average over about a metre.
    crown = ndimage.binary_dilation(image > CANOPY, iterations=2)
    near = ndimage.distance_transform_edt(crown, return_distances=False, return_indices=True)
    smooth = ndimage.gaussian_filter(image[tuple(near)], 1)

    length = np.hypot(*(HEAD - ROOT))
    t = (HEAD - ROOT) / length
    along, across = np.arange(0, length, 1.), np.arange(-HALF, HALF + 1)
    centre = ROOT + along[:, None] * t
    x = centre[:, :1] - t[1] * across  # from west to east
    z = centre[:, 1:] + t[0] * across
    e, n = FORWARD.transform(6.77 + x / 69700, 51.23 - z / 111250)
    at = [(NORTH - n) * 2 - .5, (e - EAST) * 2 - .5]
    heights = ndimage.map_coordinates(smooth, at, order=1)

    lon, lat = FORWARD.transform(*BEACON, direction="INVERSE")
    r, c = int(NORTH - BEACON[1]), int(BEACON[0] - EAST)
    beacon = [(lon - 6.77) * 69700, (51.23 - lat) * 111250, height[r - 2:r + 3, c - 2:c + 3].max()]
    crest = heights[(along > 12) & (along < 42)].max(1)
    print(f"crest {crest.min():.2f} to {crest.max():.2f} m, river of the photo {heights[-1, [0, -1]].mean():.2f} m")

    lines = ["# beacon", ",".join(f"{v:.1f}" for v in beacon), "# groyne"]
    for p, row in zip(centre, np.rint(heights * 100).astype(int)):
        lines.append(",".join([f"{p[0]:.2f}", f"{p[1]:.2f}", *map(str, row)]))
    text = "\n".join(lines) + "\n"
    if options.check:
        assert OUT.read_text() == text, OUT.name
    else:
        OUT.write_text(text)
    print(len(centre), "stations")


if __name__ == "__main__":
    main()
