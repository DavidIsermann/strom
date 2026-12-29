"""Terrain of the scene, sampled like the renderer draws it."""

import json
from pathlib import Path

import numpy as np


class Ground:
    def __init__(self, file):
        info = json.loads(Path(f"{file}.json").read_text())
        self.west, self.north, self.step = info["west"], info["north"], info["step"]
        self.cm = np.memmap(file, dtype="<i2", mode="r", shape=(info["rows"], info["columns"]))

    def __call__(self, x, z):
        u = np.clip((np.asarray(x) - self.west) / self.step, 0, self.cm.shape[1] - 1.001)
        v = np.clip((np.asarray(z) - self.north) / self.step, 0, self.cm.shape[0] - 1.001)
        i, j = u.astype(int), v.astype(int)
        s, t = u - i, v - j
        a, b = self.cm[j, i] * (1 - s) + self.cm[j, i + 1] * s, self.cm[j + 1, i] * (1 - s) + self.cm[
            j + 1, i + 1
        ] * s
        return (a * (1 - t) + b * t) / 100

    def along(self, a, b, spacing=0.75):
        """Heights from a to b, both ends included."""
        n = max(2, int(np.hypot(b[0] - a[0], b[1] - a[1]) / spacing) + 1)
        t = np.linspace(0, 1, n)
        return self(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
