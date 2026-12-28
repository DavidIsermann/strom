"""The Lausward bank against DGM1. Models a small window of the cached survey, writes nothing."""
import json
from pathlib import Path
import subprocess
import unittest
from unittest import mock

import numpy as np
import shapely as sh

import build

HERE = Path(__file__).parent
WINDOW = {"X": -1460, "Z": 1100, "W": 640, "H": 420}


@unittest.skipUnless((build.SOURCE/"city.pbf").is_file(), "needs the local survey cache")
class Lausward(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        curve = subprocess.check_output(["node", HERE/"course.mjs", HERE.parents[1]/"src/course"],
                                        stderr=subprocess.DEVNULL)
        course = json.loads(curve)
        course["rhine"].update(WINDOW)
        with mock.patch.object(Path, "mkdir"):
            build.configure(course, False)
        cls.dem, _ = build.project(build.SOURCE)
        osm, cls.buildings, harbour = build.landcover(build.SOURCE)
        # The route runs outside this window, too far away to shape the ground here.
        far = [np.full(build.SHAPE, v, np.float32) for v in (31, 0, 0, 30)]
        with mock.patch.object(build, "corridor", lambda _: far):
            cls.h, cls.shore, cls.quay, _ = build.model(cls.dem, osm.copy(), harbour, course)
            # The same generator with an empty outline is the previous relief.
            with mock.patch.object(build, "LAUSWARD", [(0, 0), (1, 0), (1, 1)]):
                cls.old, shore, cls.walls, _ = build.model(cls.dem, osm.copy(), harbour, course)
        np.testing.assert_array_equal(shore, cls.shore)
        cls.z, cls.x = np.mgrid[build.Z:build.Z+build.H+1, build.X:build.X+build.W+1]
        cls.mole = cls.walls & ~cls.quay
        cls.routes = [sh.LineString(build.points(course[key])[:, :2]) for key in ("route", "northRoute")]

    def at(self, x, z):
        return self.h[z-build.Z, x-build.X]*.01

    def test_follows_the_survey(self):
        inner = self.mole & (self.shore > 6)
        error = np.abs(self.h*.01 - np.maximum(self.dem, 1.15))[inner]
        self.assertGreater(inner.sum(), 20000)
        self.assertLess(error.mean(), .05)
        self.assertLess(np.percentile(error, 99), .4)
        # Groyne, beach, ridge and riprap of the harbour side.
        for x, z, height in [(-900, 1262, 1.15), (-1180, 1210, 1.2), (-1100, 1262, 4), (-1050, 1324, 6.4)]:
            self.assertAlmostEqual(self.at(x, z), height, delta=.25)

    def test_only_lowers_the_lausward(self):
        changed = self.h != self.old
        self.assertGreater(changed.sum(), 10000)
        self.assertFalse((changed & ~self.mole).any())
        land = self.shore > 0
        self.assertTrue((self.h <= self.old)[land].all())
        # Buildings, the walled harbour side, the other banks and the course keep their height.
        self.assertFalse((changed & (self.buildings > 0)).any())
        self.assertFalse((changed & (self.z > 1350)).any())
        cells = sh.points(self.x[changed], self.z[changed])
        for route in self.routes:
            self.assertGreater(sh.distance(route, cells).min(), 60)

    def test_keeps_the_waterline(self):
        flipped = (self.h > 0) != (self.old > 0)
        self.assertLess(np.abs(self.shore[flipped]).max(initial=0), .5)
        deep = self.shore < -.6
        np.testing.assert_array_equal(self.h[deep], self.old[deep])

    def test_has_no_seam(self):
        def steps(h):
            """Highest step between neighbours across the outline of the changed area."""
            worst = 0
            for a, b in [(np.s_[1:], np.s_[:-1]), (np.s_[:, 1:], np.s_[:, :-1])]:
                border = (self.mole[a] != self.mole[b]) & (np.minimum(self.shore[a], self.shore[b]) > 1)
                excess = np.abs(h[a]-h[b])*.01 - np.abs(self.dem[a]-self.dem[b])
                worst = max(worst, excess[border].max())
            return worst
        self.assertGreater(steps(self.old), 2)  # the former wall along z = 1165
        self.assertLess(steps(self.h), .3)


if __name__ == "__main__":
    unittest.main()
