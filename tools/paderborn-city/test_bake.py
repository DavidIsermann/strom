"""Small synthetic houses on a slope, without survey data or network."""

import sys
import unittest
from pathlib import Path

import numpy as np
from shapely import LineString, Polygon, STRtree

sys.path.append(str(Path(__file__).resolve().parents[1] / "nordstadt"))
import styles  # noqa: E402
from house import DEEP, TREAD, House  # noqa: E402
from lod2 import Solid  # noqa: E402
from masks import layers  # noqa: E402

LINE = LineString([(-60, 14), (60, 14)])


class Slope:
    """Falls towards the east by the given grade."""

    def __init__(self, grade):
        self.grade = grade

    def __call__(self, x, z):
        return 50 - self.grade * np.asarray(x, float)

    def along(self, a, b):
        return self(np.linspace(a[0], b[0], 9), 0)


def box(x0, x1, eave, ridge, z0=-5, z1=5):
    mid = (z0 + z1) / 2
    return [
        Polygon([(x0, z0, eave), (x1, z0, eave), (x1, mid, ridge), (x0, mid, ridge)][::-1]),
        Polygon([(x0, mid, ridge), (x1, mid, ridge), (x1, z1, eave), (x0, z1, eave)][::-1]),
    ]


def solid(x0, x1, eave, ridge, seed=5):
    plot = Polygon([(x0, -5, 48), (x1, -5, 48), (x1, 5, 48), (x0, 5, 48)])
    return Solid(seed, seed, "1000", 3100, False, plot, 48, ridge, plot.distance(LINE), box(x0, x1, eave, ridge))


def house(solids, grade=0.0, family=styles.PLASTER, distance=None):
    s = solids[0]
    part = styles.Part(0, 0, 5, family, 1, s.distance if distance is None else distance, s, s.roofs, 0xEEEEEE, 0x555555, True)
    tree = STRtree([o.footprint for o in solids])
    return House(part, Slope(grade), solids, tree, STRtree([LINE]), LINE)


def panels(geo):
    """Ground row and windows of every wall panel."""
    for k in geo.quads:
        yield np.array(geo.xyz[k : k + 4]), np.array(geo.uv[k : k + 4]), geo.surfaces[k]


class BakeTest(unittest.TestCase):
    def test_absolute_ridge(self):
        geo = house([solid(-9, 9, 57, 62)])
        core = np.array(geo.xyz)[np.unique(geo.core)]
        self.assertAlmostEqual(core[:, 1].max(), 62)

    def test_ground_floor_follows_slope(self):
        geo = house([solid(-15, 15, 59, 64)], grade=0.12)
        ground = Slope(0.12)
        checked = 0
        for xyz, uv, (_, atlas, _, floors, _) in panels(geo):
            if atlas % 64 < 8 or not floors:
                continue
            # Height of row zero at both ends of the panel, from its texture.
            storey = (xyz[2, 1] - xyz[1, 1]) / (uv[2, 1] - uv[1, 1])
            level = xyz[1, 1] - uv[1, 1] * storey
            gap = level - float(np.max(ground(xyz[:2, 0], 0)))
            # The overlay carries the visible ground floor. Neither may drown its windows.
            self.assertGreater(gap, -0.9)
            self.assertLess(gap, 2.6)
            checked += 1
        self.assertGreater(checked, 4)

    def test_one_door_at_grade(self):
        geo = house([solid(-9, 9, 57, 62)], grade=0.05)
        doors = [wall for wall in geo.walls if wall.doors]
        self.assertEqual(len(doors), 1)
        # It faces the road in the south.
        self.assertGreater(doors[0].dx * 1 - doors[0].dz * 0, 0.99)

    def test_steps_stand_on_the_ground(self):
        ground, seen = Slope(0.1), 0
        for family in (styles.PLASTER, styles.SHOP, styles.POSTWAR):
            geo = house([solid(-15, 15, 59, 64)], grade=0.1, family=family)
            steps = np.array([p for p, s in zip(geo.xyz, geo.surfaces) if s[0] == TREAD])
            if not len(steps):
                continue
            seen += 1
            for x in np.unique(steps[:, 0].round(2)):
                foot = steps[np.abs(steps[:, 0] - x) < 0.01, 1].min()
                self.assertLess(foot, float(ground(x, 0)))
        self.assertGreater(seen, 1)

    def test_party_wall_has_no_windows(self):
        a, b = solid(-9, 9, 57, 62), solid(9, 27, 57, 62, 6)
        east = [
            floors
            for xyz, _, (_, _, _, floors, _) in panels(house([a, b]))
            if np.all(np.abs(xyz[:, 0] - 9) < 0.1)
        ]
        self.assertTrue(east)
        self.assertEqual(max(east), 0)

    def test_church_and_buried_corners(self):
        geo = house([solid(-9, 9, 62, 70)], family=styles.CHURCH)
        for xyz, _, (_, atlas, _, floors, _) in panels(geo):
            self.assertIn(atlas % 64, (0, 16))
            self.assertLessEqual(floors, 1)
            self.assertAlmostEqual(xyz[0, 1], 50 - DEEP)

    def test_straight_kerb_keeps_heights(self):
        s = solid(-9, 9, 57, 62)
        line = LineString([(-60, 7), (60, 7)])
        taken = styles.kerb(s.footprint, line, line.buffer(styles.CLEAR))
        pieces = [p for roof in s.roofs for p in styles.cut(roof, taken)]
        self.assertGreaterEqual(min(p.distance(line) for p in pieces), styles.CLEAR - 1e-6)
        for p in pieces:
            for _, z, y in p.exterior.coords:
                self.assertAlmostEqual(y, 62 - abs(z), places=6)

    def test_masks(self):
        result = layers()
        self.assertEqual(result.shape, (36, 256, 256, 4))
        for layer in (11, 12, 19, 28, 35):
            self.assertGreater(result[layer, :, :, 3].max(), 0)


if __name__ == "__main__":
    unittest.main()
