"""Small geometry tests, no network or private files."""
import unittest

import numpy as np
import shapely as sh

from geography import H, W, X, Z, Shore, local, pitches, utm


class TestModel(unittest.TestCase):
    def test_roundtrip(self):
        random = np.random.default_rng(42)
        x = random.uniform(X, X+W, 10000)
        z = random.uniform(Z, Z+H, 10000)
        east, north = utm(x, z)
        xx, zz = local(east, north)
        self.assertLess(float(np.hypot(xx-x, zz-z).max()), .001)

    def test_island_and_diagonal_bank(self):
        lake = sh.Polygon([(0, 0), (200, 0), (200, 199), (0, 399)],
                          [[(30, 30), (100, 30), (100, 100), (30, 100)]])
        coast = Shore(lake)
        x = np.array([3, 80, 149, 149, 149, 149])
        z = np.array([3, 80, 249, 250, 251, 300])
        h = np.full(x.shape, 3.0, "f")
        coast.shape(h, x, z)
        self.assertLess(h[0], 0)
        self.assertGreater(h[1], 0)
        self.assertAlmostEqual(float(h[2]), -.21 / np.sqrt(2), places=5)
        self.assertAlmostEqual(float(h[3]), 0, places=5)
        self.assertAlmostEqual(float(h[4]), .21 / np.sqrt(2), places=5)
        self.assertEqual(h[5], 3)

    def test_adjacent_grid_steps(self):
        route = [dict(x=-3000, z=1200), dict(x=-3000, z=3400), dict(x=-800, z=-2500)]
        result = pitches(route, sh.box(-5200, -1800, -3300, 2000))
        self.assertEqual(set(np.unique(result)), {1, 2, 4, 8})
        for axis in (0, 1):
            self.assertLessEqual(np.max(np.abs(np.diff(np.log2(result), axis=axis))), 1)


if __name__ == "__main__":
    unittest.main()
