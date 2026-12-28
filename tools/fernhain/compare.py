"""Measure registered, unscaled day frames from tools/rides/run.mjs."""
from argparse import ArgumentParser
import json
from pathlib import Path

import numpy as np
from PIL import Image


def read(path):
    frame = np.array(Image.open(path).convert("RGB"), dtype=np.int16)
    if frame.shape != (640, 1088, 3):
        raise ValueError(f"{path}: expected unscaled 1088 by 640")
    return frame


def audit(before, after):
    logs = [json.loads((folder / "havel.json").read_text()) for folder in (before, after)]
    for key in ("options", "viewport", "deviceScaleFactor", "version", "route", "device"):
        assert logs[0][key] == logs[1][key], f"Different {key}"
    for log in logs:
        assert not log["missing"] and not log["errors"] and not log["unexpected"]
        opts = log["options"]
        assert opts["light"] == "day" and opts["camera"] == "chase"
        assert opts["stations"] == [f["distanceM"] for f in log["frames"]]
    original, revised = [{f["distanceM"]: f for f in log["frames"]} for log in logs]
    assert original and original.keys() == revised.keys()
    print("metres   pixels   columns   sky-like replaced   extra draws   triangles   below y=339")
    for m in sorted(original):
        name = f"havel-{m:05d}.png"
        a, b = read(before / name), read(after / name)
        change = np.max(np.abs(a-b), axis=2) >= 16
        # The same 120 rows for all views. Keep the rider out of the metric.
        # Pale blue is a visual proxy: a patch of a lit facade may also qualify.
        r, g, blue = a.transpose(2, 0, 1)
        sky = (r >= 150) & (g >= 164) & (blue >= 179) & (blue-r >= 13) & (g-r >= 6)
        gap = sky & change & (a[:, :, 1] - b[:, :, 1] >= 16)
        band = change[200:320]
        calls = revised[m]["calls"]-original[m]["calls"]
        triangles = revised[m]["triangles"]-original[m]["triangles"]
        print(f"{m:6} {band.sum():8} {band.any(axis=0).sum():9} {gap[200:320].sum():19}"
              f" {calls:13} {triangles:11} {change[340:].sum():13}")
        assert 0 < calls <= 4 and 0 < triangles <= 30_000


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("before", type=Path)
    parser.add_argument("after", type=Path)
    args = parser.parse_args()
    audit(args.before, args.after)
