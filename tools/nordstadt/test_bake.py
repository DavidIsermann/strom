"""Small synthetic CityGML-style surfaces, no network or private data."""

import unittest

import numpy as np
from buildings import Building
from facades import make_layers
from mesh import Mesh
from shapely import LineString, Polygon


def build(roofs, distance=300):
    mesh = Mesh()
    mesh.build(Building(0, 0, 5, 4, 9, distance, 0, roofs), LineString([(-50, 20), (50, 20)]))
    return mesh


class GeometryTest(unittest.TestCase):
    def test_pitched(self):
        west = Polygon([(-5, -5, 6), (-5, 5, 6), (0, 5, 10), (0, -5, 10)])
        east = Polygon([(0, -5, 10), (0, 5, 10), (5, 5, 6), (5, -5, 6)])
        mesh = build([west, east])
        self.assertEqual(len(mesh.core), 3 * (4 + 6 * 2))  # No party wall at the ridge.
        self.assertEqual(len(mesh.details), 0)
        self.assertGreater(len(build([west, east], 20).details), 0)
        vertices = np.array(mesh.xyz)
        tris = vertices[np.array(mesh.core).reshape(-1, 3)]
        a, b, c = tris[:4].transpose(1, 0, 2)
        self.assertTrue(np.all(np.cross(b - a, c - a)[:, 1] > 0))
        self.assertEqual(vertices[:, 1].max(), 10)

    def test_courtyard(self):
        outer = [(-5, -5, 7), (-5, 5, 7), (5, 5, 7), (5, -5, 7)]
        inner = [(-2, -2, 7), (2, -2, 7), (2, 2, 7), (-2, 2, 7)]
        mesh = build([Polygon(outer, [inner])])
        self.assertEqual(len(mesh.core), 3 * (8 + 8 * 2))
        points = np.array(mesh.xyz)[np.array(mesh.core[:24]).reshape(-1, 3)]
        self.assertAlmostEqual(sum(Polygon(t[:, [0, 2]]).area for t in points), 84)

    def test_layers(self):
        layers = make_layers()
        self.assertEqual(layers.shape, (36, 256, 256, 4))
        self.assertGreater(layers[9, :, :, 3].max(), 0)
        self.assertEqual(layers[35, :, :, 3].max(), 0)
        self.assertTrue(np.array_equal(layers, make_layers()))


if __name__ == "__main__":
    unittest.main()
