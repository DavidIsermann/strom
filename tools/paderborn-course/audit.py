# /// script
# requires-python = ">=3.12"
# dependencies = ["osmium==4.4.0", "numpy==2.5.5", "scipy==1.18.1", "rasterio==1.5.2", "pyproj==3.8.0", "shapely==2.2.0", "pillow==13.0.0"]
# ///
"""Compare planting plans with the crowns in DOM1 minus DGM1, up to 40 m from the riding line."""

import argparse
import json
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from plants import Route, select, surveyed
from survey import ROOT
from survey_tiles import track

REACH = 40
NEAR = 3  # metres between a stem and the top of a crown


def read(path):
    """Tree positions and heights of the former list or of the packed plan."""
    data = json.loads(path.read_text())
    if "block" not in data:
        return np.array([row[:3] for row in data["trees"]], float) / 10
    rows = []
    for a, b, codes in data["trees"]:
        for k in range(0, len(codes), 8):
            n = [int(codes[k + i : k + i + 2], 36) / 10 for i in (0, 2, 4)]
            rows.append((a * data["block"] + n[0], b * data["block"] + n[1], n[2]))
    return np.array(rows)


def main(cache, work, plans):
    line, _ = track(ROOT)
    route = Route(line)
    crowns = np.load(work / "crowns.npz")["tall"]
    cover = np.load(work / "cover.npz")["cover"]
    trees, rows, _, _ = surveyed(cache, cover)
    ok = select(crowns, cover, trees, rows)[0]
    crowns = crowns[ok & (crowns[:, 7] < 90)]
    index = cKDTree(crowns[:, :2])
    close = crowns[route.nearest(crowns[:, :2])[0] <= REACH]
    for path in plans:
        plan = read(path)
        plan = plan[plan[:, 2] >= 4]
        gap = route.nearest(plan[:, :2])[0]
        near = plan[gap <= REACH]
        d, i = index.query(near[:, :2])
        # A stem also stands under a crown whose top is farther away, up to half its width.
        under = d <= np.maximum(NEAR, crowns[i, 3] / 2)
        right = under & (np.abs(crowns[i, 2] - near[:, 2]) <= 0.25 * crowns[i, 2])
        back = cKDTree(plan[:, :2]).query(close[:, :2])[0]
        print(
            f"{path.name}: {len(near)} trees within {REACH} m, {under.mean():.1%} under a measured crown, "
            f"{right.mean():.1%} also within 25 % of its height. "
            f"{len(close)} measured crowns, {(back <= NEAR).mean():.1%} drawn within {NEAR} m, "
            f"{(back <= 6).mean():.1%} within 6 m"
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument("work", type=Path)
    parser.add_argument("plans", type=Path, nargs="+")
    args = parser.parse_args()
    main(args.cache, args.work, args.plans)
