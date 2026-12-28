"""Offline geometry and packing checks. No city files or network required."""
from pathlib import Path
import tempfile
import unittest

import numpy as np
from PIL import Image

from bake import PAD, SIZE, pack, patches, plinths, promenade_priority
from selection import city_part, project
from tiles import Cache, Surface


class BakeTests(unittest.TestCase):
    def test_city_footprint_with_hole_and_pitched_roof(self):
        part = city_part([45, 723, 5, 0, -180, 4,
                          0, 0, 2, 100, 0, 3, 100, 100, 15, 0, 100, 10,
                          -4, 10, 10, 0, 10, 30, 0, 30, 30, 0, 30, 10, 0])
        self.assertEqual(part.bounds, (45, 723, 55, 733))
        self.assertEqual(part.area, 96)

    def test_projection_and_separate_roof_and_wall_islands(self):
        image = Image.new("RGB", (64, 64))
        xyz = np.array([[0, 7, 0], [5, 7, 0], [5, 16, 0],
                        [0, 7, 0], [5, 16, 0], [0, 16, 0],
                        [0, 16, 0], [5, 16, 0], [0, 16, 6]], dtype=float)
        uv = np.array([[0, 16], [10, 16], [10, 0],
                       [0, 16], [10, 0], [0, 0],
                       [20, 0], [30, 0], [20, 12]], dtype=float)
        surface = Surface(xyz, uv, image)
        self.assertEqual(project([surface]).area, 15)
        islands = list(patches(surface, (True, 0), 7))
        self.assertEqual(len(islands), 2)
        wall = next(i for i in islands if len(i.surface.uv) == 6)
        strip, = plinths(wall, wall.surface.uv)
        self.assertEqual(strip[:, 1].min(), 2)
        self.assertEqual(strip[:, 1].max(), 7)
        self.assertEqual(surface.xyz[:, 1].min(), 7)
        occupied = set()
        for _, u, v, w, h in pack(islands):
            self.assertLessEqual(max(u + w, v + h) + 2 * PAD, SIZE)
            cells = {(x, y) for x in range(u, u + w + 2 * PAD)
                     for y in range(v, v + h + 2 * PAD)}
            self.assertFalse(occupied.intersection(cells))
            occupied.update(cells)

    def test_frontage_keeps_native_detail_and_prioritises_the_corner_return(self):
        image = Image.new("RGB", (128, 128))
        xyz = np.array([[100.9, 8, 362.6], [80.51, 8, 372.36], [80.51, 28, 372.36],
                        [100.9, 8, 362.6], [80.51, 28, 372.36], [100.9, 28, 362.6]])
        uv = np.array([[1, 1], [92, 1], [92, 110], [1, 1], [92, 110], [1, 110]], dtype=float)
        wall, = patches(Surface(xyz, uv, image), (False, 0), 8)
        self.assertLess(wall.priority, 1)
        self.assertGreaterEqual(promenade_priority(wall), 1.5)
        wall.surface.xyz[:, 0] += 150
        self.assertEqual(promenade_priority(wall), wall.priority)
        wall.priority = 1.5
        self.assertGreaterEqual(promenade_priority(wall), 1.5)

    def test_offline_cache_only_reads_tile_paths(self):
        with tempfile.TemporaryDirectory() as folder:
            cache = Cache(Path(folder), True)
            with self.assertRaises(FileNotFoundError):
                cache.read('17/1/1.glb')
            for path in ('../1/2.glb', '/17/1/2.glb', 'https://example.org/1.glb'):
                with self.assertRaises(ValueError):
                    cache.read(path)
