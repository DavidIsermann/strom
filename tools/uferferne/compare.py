"""Measure registered, unscaled Rhine frames from tools/rides/run.mjs."""
from argparse import ArgumentParser
import json
from pathlib import Path

import numpy as np
from PIL import Image


def compare(before, after):
    logs = [json.loads((folder / "long.json").read_text()) for folder in (before, after)]
    for key in ("options", "viewport", "deviceScaleFactor", "version", "route", "device"):
        assert logs[0][key] == logs[1][key], f"Different {key}"
    for log in logs:
        assert not log["missing"] and not log["errors"] and not log["unexpected"]
        assert log["options"]["stations"] == [r["distanceM"] for r in log["frames"]]
    print(logs[0]["options"]["light"], logs[0]["viewport"])
    print("metres   pixels   columns   darker   lower   calls   triangles")
    for a, b in zip(logs[0]["frames"], logs[1]["frames"], strict=True):
        m = a["distanceM"]
        name = f"long-{m:05d}.png"
        src, dst = [np.asarray(Image.open(p / name).convert("RGB"), dtype=np.int16)
                    for p in (before, after)]
        assert src.shape == dst.shape and a["resolution"] == b["resolution"]
        # The pan to 759 pitches down. Include the higher horizon in the
        # analysis window, and report any foreground changes separately.
        diff = src - dst
        changed = np.max(np.abs(diff), axis=2) >= 12
        h = len(src)
        band = slice(round(.17*h), round(.54*h))
        pixels = changed[band]
        darker = (diff[band, :, 1] >= 12).sum()
        lower = changed[band.stop:].sum()
        calls = b["calls"] - a["calls"]
        triangles = b["triangles"] - a["triangles"]
        print(f"{m:6} {pixels.sum():8} {pixels.any(axis=0).sum():9} {darker:8}"
              f" {lower:7} {calls:6} {triangles:11}")
        assert calls == 1 and 0 < triangles < 16000


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("before", type=Path)
    parser.add_argument("after", type=Path)
    args = parser.parse_args()
    compare(args.before, args.after)
