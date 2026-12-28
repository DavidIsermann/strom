"""Small analytic fixtures for the same CPU light solver used in both bakes."""
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
import unittest

import numpy as np


class Visibility(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        temp = TemporaryDirectory(dir=Path.home() / ".cache")
        cls.addClassCleanup(temp.cleanup)
        cls.work = Path(temp.name)
        subprocess.run(["g++", "-O3", "-std=c++17", "-fopenmp",
                        Path(__file__).with_name("horizon.cpp"), "-o", cls.work/"horizon"], check=True)

    def solve(self, scene, *window):
        scene.tofile(self.work/"scene.f32")
        subprocess.run([self.work/"horizon", "65", "65", "64", *map(str, window)], cwd=self.work, check=True,
                       env={"OMP_NUM_THREADS": "3", **os.environ}, capture_output=True)
        light = np.fromfile(self.work/"light.f32", dtype=np.float32).reshape(2, 65, 65)
        self.assertTrue(np.all((light >= 0) & (light <= 1.00001)))
        return light

    def trace(self, scene):
        return self.solve(scene)[:, 32, 32]

    def test_window_matches_the_full_pass(self):
        rng = np.random.default_rng(7)
        scene = np.zeros((4, 65, 65), dtype=np.float32)
        scene[0] = rng.uniform(-1, 6, (65, 65))
        scene[1] = rng.uniform(0, 9, (65, 65))
        scene[2] = rng.random((65, 65)) > .8
        full, part = self.solve(scene), self.solve(scene, 11, 23, 40, 52)
        inside = np.zeros((65, 65), bool)
        inside[23:52, 11:40] = True
        np.testing.assert_array_equal(part[:, inside], full[:, inside])
        self.assertFalse(part[:, ~inside].any())

    def test_sky_and_orientation(self):
        scene = np.zeros((4, 65, 65), dtype=np.float32)
        sun, sky = self.trace(scene)
        self.assertAlmostEqual(sun, 1)
        self.assertAlmostEqual(sky, 1)
        # Ten metres towards the specified sun: dx=-8, dz=+6.
        scene[0, 36:41, 22:27] = 12
        sun, sky = self.trace(scene)
        self.assertAlmostEqual(sun, 0)
        self.assertLess(sky, .99)
        reverse, reverse_sky = self.trace(scene[:, ::-1, ::-1])
        self.assertAlmostEqual(reverse, 1)
        self.assertAlmostEqual(sky, reverse_sky, places=5)

    def test_porous_crowns_and_open_underside(self):
        scene = np.zeros((4, 65, 65), dtype=np.float32)
        scene[1, 36:41, 22:27] = 12
        leaves, foliage_sky = self.trace(scene)
        self.assertTrue(0 < leaves < 1)
        scene[2, 36:41, 22:27] = 1
        wall, wall_sky = self.trace(scene)
        self.assertAlmostEqual(wall, 0)
        self.assertGreater(foliage_sky, wall_sky)
        # A deck high above the ray occludes part of the sky, but lets
        # low-angle sunlight under it. Lowering the same deck blocks it.
        scene.fill(0)
        scene[3, 36:41, 22:27] = 13
        high, high_sky = self.trace(scene)
        self.assertAlmostEqual(high, 1)
        self.assertTrue(wall_sky < high_sky < 1)
        scene[3, 36:41, 22:27] = 7
        low, _ = self.trace(scene)
        self.assertAlmostEqual(low, 0)


if __name__ == "__main__":
    unittest.main()
