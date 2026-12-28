"""Trace the two banks at the harbour mouth and measure them in the NRW survey.

Terrain edge from rhine.bin, DGM1/DOM1 heights and DOP colours. See README.md.
"""
import argparse
import gzip
import os
from pathlib import Path
import sys

import numpy as np
from rasterio import Affine
from rasterio.features import shapes
from scipy import ndimage
import shapely as sh

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools/hafenferne"))
from build import Survey  # noqa: E402

OUT = ROOT / "src/hafenmund/banks.csv"
ASSETS = Path(os.environ.get("STROM_ASSETS", Path.home() / ".cache/strom-assets"))
X, Z, W, H = -2304, -2816, 3072, 5120  # src/terrain/grid.ts
WINDOW = (-1480, 940, -840, 1720)
STEP = 3.0
# The Lausward begins with a sandy beach. Its photographed riprap starts at the tip of the mole.
BEACH = -1010  # steps of 6 m west of this x
MOLE = -905
# The shore further west, in wide steps up to the first station of the Lausward.
WEST = [(-1420, 1012), (-1330, 1087)]
WEST_STEP = 12.0
# Share of sand along the beach in the aerial photo of 2025. Loose stones in between.
SAND = [(-1230, 1), (-1200, 0), (-1125, 0), (-1110, 1), (-1062, 1), (-1050, 0)]
OFFSETS = np.arange(-12, 14.1, .5)  # metres from the edge, positive towards the water
# First and last point on the edge, and a point in between to choose the direction.
BANKS = {
    "lausward": [(-1228, 1167), (-886, 1262), (-1200, 1311)],
    "spedition": [(-1202, 1447), (-1132, 1450), (-1302, 1625)],
}


def heights():
    raw = gzip.decompress((ASSETS / "terrain/rhine.bin").read_bytes())
    n = (W + 1) * (H + 1)
    low, high = (np.frombuffer(raw, "u1", n, 4 + k * n).astype("i4") for k in range(2))
    zigzag = low | high << 8
    return np.cumsum((zigzag >> 1 ^ -(zigzag & 1)).reshape(H + 1, W + 1), 1).astype("i2") * .01


def edge(field, start, via, end, step=STEP):
    """Smoothed line y = 0 of the terrain, land on the left hand in the direction of travel."""
    x0, z0, x1, z1 = WINDOW
    wet = (field[z0 - Z:z1 - Z, x0 - X:x1 - X] < 0).astype("u1")
    pieces = [sh.geometry.shape(g).exterior for g, v in
              shapes(wet, transform=Affine.translation(x0 - .5, z0 - .5)) if v == 0]
    ring = min(pieces, key=lambda r: sum(r.distance(sh.Point(p)) for p in (start, via, end)))
    a, b, c = (ring.project(sh.Point(p)) for p in (start, via, end))
    n = ring.length
    if (b - a) % n > (c - a) % n:
        ring = sh.LinearRing(ring.coords[::-1])
        a, c = n - a, n - c
    d = np.arange(a - 20, a + (c - a) % n + 20, .5)
    line = sh.get_coordinates(sh.line_interpolate_point(ring, d % n))
    line = ndimage.gaussian_filter1d(line, 6, axis=0)[40:-40]  # 3 m: removes the pixel steps
    length = np.r_[0, np.cumsum(np.hypot(*np.diff(line, axis=0).T))]
    s = np.linspace(0, length[-1], round(length[-1] / step) + 1)
    return np.column_stack([np.interp(s, length, line[:, k]) for k in range(2)])


def outward(points, field):
    t = np.gradient(ndimage.gaussian_filter1d(points, 1.2, axis=0), axis=0)
    t /= np.hypot(*t.T)[:, None]
    normal = np.column_stack([t[:, 1], -t[:, 0]])
    p = np.rint(points + 4 * normal).astype(int)
    return normal if np.median(field[p[:, 1] - Z, p[:, 0] - X]) < 0 else -normal


def measure(survey, points, normal):
    x, z = (points[:, k, None] + normal[:, k, None] * OFFSETS for k in range(2))
    at = survey.pixel(x, z)
    return survey.ground[at], survey.height[at], survey.rgb[at].astype(float)


def features(ground, rgb):
    """Photographed water's edge, inner limit of the pale stones and height at the terrain edge."""
    along = lambda a: ndimage.gaussian_filter1d(a, 2, axis=0, mode="nearest")  # noqa: E731
    light, height = along(rgb.mean(-1)), along(ground)
    zero = np.flatnonzero(OFFSETS == 0)[0]

    def run(mask):
        """Length of the unbroken run of True from the first column on, in metres."""
        return np.argmin(np.c_[mask, np.zeros(len(mask), bool)], 1) * .5

    # The river stood 1.1 m above the plane of the scene. Add a metre for the stones below it.
    water = np.maximum(run(light[:, zero:] > 125), run(height[:, zero:] > 1.35) + 1)
    # A lower limit keeps the slope outside the terrain, an upper one keeps it off the fairway.
    water = along(np.clip(water, 3.2, 9))
    stone = along(np.clip(run(light[:, zero::-1] > 140), 2.5, 9))
    return water, stone, height[:, zero]


def shelf(ground, rgb, points):
    """The same for the low Lausward: gravel on the beach, stones around the mole."""
    along = lambda a: ndimage.gaussian_filter1d(a, 2, axis=0, mode="nearest")  # noqa: E731
    zero = np.flatnonzero(OFFSETS == 0)[0]
    pale = np.c_[along(rgb.mean(-1)) > 125, np.zeros(len(rgb), bool)]
    # Stones reach a metre further down than the photographed river, 1.1 m above the scene's plane.
    water = np.clip(np.argmin(pale[:, zero:], 1) * .5 + 1, 2.2, 6)
    stone = np.clip(np.argmin(np.c_[pale[:, zero::-1], pale[:, -1:]], 1) * .5, 2.5, 6)
    riprap = np.logical_or.accumulate(points[:, 0] > MOLE)
    return along(np.where(riprap, water, 1.4)), along(stone * riprap), along(ground)[:, zero]


def inland(points, normal, limit=9.):
    """How far a cross-section can reach inland before it meets the one from the opposite bank."""
    line = sh.LineString(points)
    r = np.arange(1, limit + .1, .5)
    p = points[:, None] - normal[:, None] * r[:, None]
    free = sh.distance(sh.points(p), line) > .93 * r - .3
    reach = np.where(free.all(1), limit, r[np.argmin(free, 1)] - .5)
    return ndimage.gaussian_filter1d(ndimage.minimum_filter1d(reach, 3), 1, mode="nearest")


def table(name, rows, river):
    sand = np.interp(rows[:, 0], *zip(*SAND)) * river
    rows = np.rint(np.column_stack([rows, sand]) * 10).astype(int)
    return [f"# {name}", *(",".join(f"{v:d}" for v in row) for row in rows)]


def main():
    args = argparse.ArgumentParser()
    args.add_argument("--check", action="store_true", help="compare with the committed file")
    args.add_argument("--profiles", action="store_true", help="print the surveyed cross-sections")
    options = args.parse_args()
    field = heights()
    survey = Survey(342, 5675, 344, 5677)
    lines = []
    for name, via in BANKS.items():
        points = edge(field, *via)
        normal = outward(points, field)
        ground, objects, rgb = measure(survey, points, normal)
        if options.profiles:
            print(name, len(points), "stations")
            for part in np.array_split(np.arange(len(points)), 8):
                mid = points[part].mean(0).round()
                print("  around", mid, "offset: DGM1 / terrain / canopy / colour")
                for k in range(0, len(OFFSETS), 3):
                    q = np.rint(points[part] + normal[part] * OFFSETS[k]).astype(int)
                    model = field[q[:, 1] - Z, q[:, 0] - X].mean()
                    c = np.median(rgb[part, k], 0).astype(int)
                    print(f"    {OFFSETS[k]:6.1f} {np.median(ground[part, k]):5.1f} {model:5.1f}"
                          f" {np.median(objects[part, k]):5.1f}  {c}")
        low = name == "lausward"
        water, stone, foot = shelf(ground, rgb, points) if low else features(ground, rgb)
        rows = np.column_stack([points, water, stone, foot, inland(points, normal)])
        if low:
            beach = np.argmax(points[:, 0] > BEACH) // 2 * 2
            rows = np.r_[rows[:beach:2], rows[beach:]]
            west = edge(field, *WEST, points[0], WEST_STEP)[:-1]
        river = low & (np.arange(len(rows)) < np.argmax(rows[:, 0]))
        lines += table(name, rows, river)
    # Joins the first station of the Lausward. Sand down to the water, no stones.
    ground, _, rgb = measure(survey, west, outward(west, field))
    lines += table("strand", np.column_stack([west, *shelf(ground, rgb, west), np.full(len(west), 9.)]), True)
    text = "\n".join(lines) + "\n"
    print(len(lines) - len(BANKS) - 1, "stations")
    if options.check:
        assert OUT.read_text() == text, OUT.name
    else:
        OUT.write_text(text)


if __name__ == "__main__":
    main()
