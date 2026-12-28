"""Measure both footbridges in the NRW laser scan and compare them with src/handelshafen/survey.ts.

Needs numpy, scipy, pyproj, laspy[lazrs] and the two 3dm tiles in the folder given as argument.
See src/handelshafen/README.md.
"""
import argparse
from pathlib import Path
import re

import laspy
import numpy as np
from pyproj import Transformer
from scipy.optimize import least_squares

SURVEY = Path(__file__).resolve().parents[2] / "src/handelshafen/survey.ts"
WINDOW = (342900, 5676000, 343700, 5676620)  # EPSG:25832
BRIDGE = 17  # class "Brücke"


def cloud(folder):
    """x, z, height above the river plane, class."""
    back = Transformer.from_crs(25832, 4326, always_xy=True)
    west, south, east, north = WINDOW
    parts = []
    for tile in ("342_5676", "343_5676"):
        (path,) = folder.glob(f"*{tile}*.la[sz]")
        with laspy.open(path) as file:
            for c in file.chunk_iterator(2_000_000):
                x, y = np.asarray(c.x), np.asarray(c.y)
                m = (x > west) & (x < east) & (y > south) & (y < north)
                parts.append(np.column_stack(
                    [x[m], y[m], np.asarray(c.z)[m] - 27.7, np.asarray(c.classification)[m]]))
    p = np.vstack(parts)
    lon, lat = back.transform(p[:, 0], p[:, 1])
    return np.column_stack([(lon - 6.77) * 69700, (51.23 - lat) * 111250, p[:, 2:]])


def axis(p, a, b):
    """Metres along and to the right of the axis, height."""
    a, b = np.array(a), np.array(b)
    u = (b - a) / np.hypot(*(b - a))
    q = p[:, :2] - a
    return q @ u, q @ [-u[1], u[0]], p[:, 2]


def numbers(text):
    return [float(n) for n in re.findall(r"-?\d+\.?\d*", text)]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path, help="folder with the 3dm tiles")
    p = cloud(parser.parse_args().folder)
    code = SURVEY.read_text()
    axes = [numbers(m) for m in re.findall(r"new Axis\((.*?)\),\n", code)]
    (x0, z0, x1, z1), inner = axes
    worst = 0.0

    s, t, y = axis(p, (x0, z0), (x1, z1))
    deck = (p[:, 3] == BRIDGE) & (abs(t + .34) < 1.6) & (abs(y - 16) < .8)
    for at in range(4, 101, 12):
        found = np.median(y[deck & (abs(s - at) < 2)])
        model = max(15.82, 16.325 - .00024 * (at - 52) ** 2)
        worst = max(worst, abs(found - model))
        print(f"entrance bridge {at:4} m  deck {found:6.2f}  model {model:6.2f}")

    # The upper halves of the four tubes, each as a straight cylinder.
    crown = []
    for low, high in ((8, 48), (55, 94)):
        for side in (1, -1):
            top = 36.6 - abs(s - 51.3) * .432
            m = (s > low) & (s < high) & (abs(y - top) < 1.2)
            m &= (np.sign(t + .45) == side) & (abs(t) < 4.5)
            points = np.column_stack([s[m], t[m], y[m]])

            def off(k):
                a, b = np.array([low, k[0], k[1]]), np.array([high, k[2], k[3]])
                u = (b - a) / np.linalg.norm(b - a)
                return np.linalg.norm(np.cross(points - a, u), axis=1) - k[4]

            wide, narrow = side * 2.2 - .45, side * .6 - .45
            ends = (wide, narrow) if low < 20 else (narrow, wide)
            height = [36.2 - abs(e - 51.3) * .432 for e in (low, high)]
            k = least_squares(off, [ends[0], height[0], ends[1], height[1], .5],
                              loss="soft_l1", f_scale=.04).x
            slope = (k[3] - k[1]) / (high - low)
            crown.append((slope, k[1] - slope * low, k[4]))
            print(f"tube {low}-{high} m  {m.sum()} points  slope {slope:+.3f}  radius {k[4]:.3f}")
    (a, b, _), (c, d, _) = (np.mean(crown[i:i + 2], 0) for i in (0, 2))
    peak = (d - b) / (a - c)
    want = numbers(re.search(r"crown: {(.*?)}", code)[1])
    print(f"crown  s {peak:.2f}  y {a * peak + b:.2f}  model s {want[0]}  y {want[1]}")
    worst = max(worst, abs(a * peak + b - want[1]))

    s, t, y = axis(p, inner[:2], inner[2:])
    deck = (p[:, 3] == BRIDGE) & (abs(t + .24) < 5)
    block = re.search(r"living = {.*?deck: \[(.*?)\n  \]", code, re.S)[1]
    line = np.array(numbers(block)).reshape(-1, 2)
    for at in range(6, 145, 12):
        found = np.median(y[deck & (abs(s - at) < 2)])
        model = np.interp(at, *line.T)
        worst = max(worst, abs(found - model))
        print(f"Living Bridge {at:4} m  deck {found:6.2f}  model {model:6.2f}")
    print(f"largest height difference {worst:.2f} m")
    if worst > .2:
        raise SystemExit("survey.ts does not match the laser scan")


if __name__ == "__main__":
    main()
