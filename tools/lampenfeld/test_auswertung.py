"""Small counterexamples for the GPU capture reader, no GPU required."""

import unittest
import numpy as np

from auswertung import peak, visibility


class Measurement(unittest.TestCase):
    def test_same_place_in_consecutive_frames(self):
        values = np.array([[0, 1], [1, 0], [1, 1]])
        seen = np.array([[True, False], [False, True], [True, False]])
        self.assertIsNone(peak(values, seen))
        seen[1, 0] = True
        self.assertEqual(peak(values, seen), 1)
        self.assertEqual(peak(values[1:], seen[1:]), 0)

    def test_pier_beam_and_wrong_depth_are_excluded(self):
        frame = {"eye": [0, 2, 0], "aim": [0, 2, -10], "fov": 50}
        points = np.tile([0, 0, -10, 0, 1, 0], (5, 1))
        data = np.zeros((1, 3, 5, 4))
        data[0, 0, :, 3] = 10
        data[0, 1, :, 3] = [10, 9.99, 10, 9.6, 10]
        data[0, 1, :, 2] = [-4, -4, -12, -4, -4]
        data[0, 0, 4, 1] = 0.1
        mask = visibility([frame], points, data, np.full(5, -4))
        self.assertEqual(mask.tolist(), [[True, True, False, False, False]])
        data[0, 0, 1, 3] += 1
        with self.assertRaises(ValueError):
            visibility([frame], points, data, np.full(5, -4))


if __name__ == "__main__":
    unittest.main()
