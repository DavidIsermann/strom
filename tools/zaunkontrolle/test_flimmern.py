"""Künstliche Szene mit bekannter Bewegung: Laubflecken und Pfosten vor einer fernen Wand."""

import unittest

import numpy as np
from flimmern import BLINK, SHAPE, Camera, compare, raster
from scipy.ndimage import gaussian_filter, map_coordinates


def ride(step=0.14):
    """Verfolgeransicht mit 8,4 m/s und 60 Bildern pro Sekunde."""
    view = {"fov": 50, "shift": [0, 0]}
    frames = [{"eye": [-0.6, 1.9, -k * step], "aim": [0.4, 1.3, -k * step - 8.6], **view} for k in range(3)]
    return {"frames": frames}


def scene(grain):
    """Drei Bilder. grain ist die Körnung der Flächen in Metern."""
    random = np.random.default_rng(6109)
    cameras = [Camera(ride(), k) for k in range(3)]
    noise = [gaussian_filter(random.normal(size=(1024, 1024)), 2, mode="wrap") for _ in range(3)]
    noise = [v / v.std() for v in noise]

    def paint(v, x, y):
        return map_coordinates(v, [y / grain * 2, x / grain * 2], order=1, mode="grid-wrap")

    images = []
    for camera in cameras:
        total = 0
        for dy in (-0.33, 0, 0.33):  # Neun Strahlen je Pixel, wie eine gute Kantenglättung.
            for dx in (-0.33, 0, 0.33):
                rays = camera.rays(False) + (dx * camera.axes[0] + dy * camera.axes[1]) / camera.focal
                wall, leaf, post = (
                    camera.eye + rays * ((z - camera.eye[2]) / rays[..., 2:]) for z in (-40, -16, -13)
                )
                back = 150 + 22 * paint(noise[0], wall[..., 0], wall[..., 1])
                front = 80 + 22 * paint(noise[1], leaf[..., 0], leaf[..., 1])
                cover = paint(noise[2], leaf[..., 0] / 8, leaf[..., 1] / 8) > 0.4
                here = np.where(cover, front, back)
                total = total + np.where(post[..., 0] % 1.5 < 0.13, 25, here)
        images.append(np.repeat(np.clip(total / 9, 0, 255)[..., None], 3, 2).round())
    return images, cameras


class Flimmern(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.images, cls.cameras = scene(0.12)
        cls.inside = np.zeros(SHAPE, bool)
        cls.inside[20:-20, 20:-20] = True

    def test_motion_alone_is_quiet(self):
        light, colour, raw, _ = compare(self.images, self.cameras)
        self.assertGreater((raw > BLINK)[self.inside].mean(), 0.2)
        self.assertLess((abs(light) > BLINK)[self.inside].mean(), 0.003)
        self.assertEqual((colour > BLINK).sum(), 0)

    def test_single_frame_blink_is_found(self):
        large = np.zeros_like(self.inside)
        large[200:260, 800:900] = True
        y, x = np.indices(SHAPE) % 20
        small = self.inside & (y < 6) & (x < 6)
        # Helles wird leichter gefunden als Schwaches. Die Messung zählt eher zu wenig.
        for name, spot, share in (("Fläche", large, 0.7), ("Flecken", small, 0.7)):
            with self.subTest(name):
                now = self.images[1] + 30 * spot[..., None]
                light = compare([self.images[0], now, self.images[2]], self.cameras)[0]
                self.assertGreater((abs(light) > BLINK)[spot].mean(), share)

    def test_posts_passing_by_are_quiet(self):
        light = compare(self.images, self.cameras)[0]
        post = self.inside & (self.images[1][..., 0] < 40)
        self.assertGreater(post.mean(), 0.05)
        self.assertLess((abs(light) > BLINK)[post].mean(), 0.003)

    def test_lasting_change_is_not_a_blink(self):
        spot = np.zeros_like(self.inside)
        spot[200:260, 800:900] = True
        later = [v + 20 * spot[..., None] for v in self.images[1:]]
        light = compare([self.images[0], *later], self.cameras)[0]
        # Die Nachbarn widersprechen sich hier, die Entfernung ist unsicher.
        self.assertLess((abs(light) > BLINK)[spot].mean(), 0.1)

    def test_screen_fixed_dots_are_not_a_blink_but_reported(self):
        y, x = np.indices(SHAPE)
        patch = np.zeros_like(self.inside)
        patch[200:260, 600:700] = True
        dots = patch & (y % 2 == 0) & (x % 2 == 0)
        images = [v + 40 * dots[..., None] for v in self.images]
        self.assertGreater(raster(images)[patch].mean(), 0.8)
        self.assertLess(raster(self.images)[self.inside].mean(), 0.002)


if __name__ == "__main__":
    unittest.main()
