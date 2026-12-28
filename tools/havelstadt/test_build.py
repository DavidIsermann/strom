"""Small analytic fixtures for the survey and offline generator."""

import unittest
from unittest.mock import patch
from lxml import etree
import numpy as np
from shapely import LineString, Polygon, STRtree
from shapely.geometry.polygon import orient

# Importing the entry point also makes the shared NCT1 builder available.
from build import Block, layers
from blocks import Building, metres, roof_frame, style
from survey import Solid, extract, WATER

ROAD = LineString([(-50, 20), (50, 20)])


def box(use="1010", height=12):
    floor = [(0, 0), (0, 10), (12, 10), (12, 0)]
    roof = orient(Polygon([(x, z, height) for x, z in floor]), -1)
    return Solid("b", "p", use, Polygon(floor), 16, height, 10, [roof])


class TestBerlin(unittest.TestCase):
    def test_survey(self):
        def surface(tag, y):
            def ring(coords):
                points = " ".join(
                    f"{e} {n} {y+WATER}" for e, n in [metres(*p) for p in coords + coords[:1]]
                )
                return f"<LinearRing><posList>{points}</posList></LinearRing>"

            outside = ring([(20, 2), (30, 2), (30, 16), (20, 16)])
            court = ring([(22, 6), (22, 9), (24, 9), (24, 6)])
            return (
                f"<{tag}><Polygon><exterior>{outside}</exterior>"
                f"<interior>{court}</interior></Polygon></{tag}>"
            )

        xml = f"""<Building xmlns:gml="http://www.opengis.net/gml" gml:id="main">
        <function>31001_1010</function><BuildingPart gml:id="child">
          {surface("GroundSurface", 14.32)}
          {surface("RoofSurface", 23.88)}
        </BuildingPart></Building>"""
        (part,) = extract(etree.fromstring(xml), ROAD)
        value = part.footprint_json()
        self.assertEqual(value["id"], "child")
        self.assertEqual(part.parent, "main")
        self.assertEqual((value["x"], value["y"], value["z"], value["top"]), (25, 14.32, 9, 23.88))
        self.assertEqual(len(value["holes"][0]), 4)
        self.assertAlmostEqual(part.footprint.area, 134, 3)
        self.assertAlmostEqual(part.distance, 4, 3)

    @patch("blocks.bed", return_value=18.0)
    def test_hillside(self, _bed):
        villa = box()
        base, roofs = roof_frame(villa, villa.roofs, ROAD)
        self.assertGreater(base, 18)
        self.assertAlmostEqual(base + roofs[0].exterior.coords[0][2], 28)
        garage = box("2463", 18)
        base, roofs = roof_frame(garage, garage.roofs, ROAD)
        self.assertLess(roofs[0].exterior.coords[0][2], 4)
        self.assertFalse(villa.small_outlier)

    def test_balcony_clearance(self):
        s = box(height=19)
        part = Building(6, 5, s.base, 3, 12, s.distance, 0, s.roofs)

        def model(plots):
            mesh = Block(s, STRtree(plots), ROAD)
            mesh.build(part, ROAD)
            return max(z for _, _, z in mesh.xyz)

        self.assertGreater(model([s.footprint]), 11.2)
        neighbour = Polygon([(2, 10.2), (9, 10.2), (9, 12), (2, 12)])
        self.assertLessEqual(model([s.footprint, neighbour]), 10)

    def test_glazing(self):
        masks = layers()
        self.assertEqual(masks.shape, (36, 256, 256, 4))
        self.assertEqual(masks.dtype, np.uint8)
        self.assertFalse(np.any(masks[:4, :, :, 3]))
        for style_id in (8, 9, 10, 11, 12, 13, 14, 15, 16):
            glazing = masks[style_id, :, :, 3].mean() / 255
            self.assertTrue(0.02 < glazing < 0.8)
        self.assertEqual(style(-1210, -1810, "1010", 96, 9, 3, 4), 11)
        self.assertEqual(style(-1860, -2220, "1010", 860, 39, 0.2, 3), 12)


if __name__ == "__main__":
    unittest.main()
