"""Stations and sides along the riding line, in the local metres of the course."""

import json
import re

import numpy as np
from scipy.spatial import cKDTree

from survey import ROOT

EDGE = 4.65  # as in src/paderborn/lanes.ts


class RidingLine:
    def __init__(self):
        course = json.loads((ROOT / "src/paderborn-course/data.json").read_text())
        points = np.cumsum(np.array(course["deltas"]), axis=0) / 1000
        self.points = points[:, :2]
        self.ends = np.roll(self.points, -1, axis=0)
        span = self.ends - self.points
        self.flat = np.linalg.norm(span, axis=1)
        self.dir = span / self.flat[:, None]
        # Stations count the climb as well, like Path in src/world/path.ts.
        self.step = np.linalg.norm(np.roll(points, -1, axis=0) - points, axis=1)
        self.station = np.r_[0, np.cumsum(self.step)]
        self.length = self.station[-1]
        self.decks = [(self.station[a], self.station[b]) for a, b in course["decks"]]
        self.tree = cKDTree(self.points)
        self.lanes = self._lanes()

    def _lanes(self):
        """The surveyed cross-sections, read from the table that also draws the road."""
        text = (ROOT / "src/paderborn/lanes.ts").read_text()
        table = text[text.index("export const lanes") :]
        rows = re.findall(r"\[(\d+), '(\w+)'((?:, [\d.]+)*)\]", table[: table.index("\n]")])
        return [(float(s), kind, [float(v) for v in rest.split(",")[1:]]) for s, kind, rest in rows]

    def lane(self, s):
        """Kind, paved width to the left and right of the riding line, pavements."""
        s %= self.length
        _, kind, rest = next(row for row in reversed(self.lanes) if row[0] <= s)
        width, walks = (rest + [6, 0][len(rest) :])[:2]
        if kind == "square":
            return kind, EDGE, EDGE, 0
        if kind == "park":
            return kind, 2.35, 2.35, 0
        if kind != "street":
            return kind, 2.0, 2.0, 0
        left = min(width / 2 + 0.8, 3.95)
        return kind, left, max(2.1, width - left), int(walks)

    def bridge(self, s, margin=0):
        return any(a - margin <= s <= b + margin for a, b in self.decks)

    def at(self, s):
        """Point and direction of travel, smoothed over a few metres like the road."""
        i = int(np.searchsorted(self.station, s % self.length, "right")) - 1
        i = min(i, len(self.points) - 1)
        t = (s % self.length - self.station[i]) / self.step[i]
        n = len(self.points)
        d = self.dir[(i - 1) % n] * (1 - t) + self.dir[i] * 1.0 + self.dir[(i + 1) % n] * t
        return self.points[i] + (self.ends[i] - self.points[i]) * t, d / np.hypot(*d)

    def place(self, s, right, forward=0.0):
        p, d = self.at(s)
        return p + np.array([-d[1], d[0]]) * right + d * forward

    def project(self, p):
        """Station, signed offset to the right and distance of the nearest place."""
        p = np.asarray(p, float)
        near = self.tree.query(p, k=8)[1]
        near = np.concatenate((near, near - 1)) % len(self.points)
        v = p - self.points[near]
        t = np.clip((v * self.dir[near]).sum(1) / self.flat[near], 0, 1)
        gap = np.linalg.norm(v - self.dir[near] * (t * self.flat[near])[:, None], axis=1)
        k = int(np.argmin(gap))
        i = near[k]
        side = -v[k][0] * self.dir[i][1] + v[k][1] * self.dir[i][0]
        return self.station[i] + t[k] * self.step[i], float(np.copysign(gap[k], side)), float(gap[k])
