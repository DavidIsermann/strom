"""Street-facing relief and material masks for the western Berlin districts."""

import numpy as np
from shapely import Polygon
from shapely.ops import nearest_points

from blocks import officers, bed
from facades import make_layers, X, Y, D
from mesh import Mesh, PALETTES, SLATE, CHALK, IRON, door_index


def layers():
    result = make_layers()
    # Painted rolling garage door with a small inset vision strip.
    garage = result[33]
    opening = (D < 0.39) & (Y < 0.82)
    garage[opening] = [80, 0, 170, 0]
    door = (D < 0.364) & (Y < 0.786)
    garage[door] = [180, 125, 22, 0]
    garage[door & (Y * 19 % 1 < 0.105)] = [114, 110, 30, 0]
    garage[door & (D < 0.315) & (np.abs(Y - 0.59) < 0.045) & (X * 5 % 1 > 0.09)] = [165, 0, 0, 255]
    # Green painted casements, dark shutters with hinges, terracotta plinth.
    for i in [11, 20, 29]:
        tile = result[i]
        frame = (D < 0.177) & (Y > 0.236) & (Y < 0.805) & (tile[:, :, 3] == 0)
        tile[frame, 1:3] = [0, 255]
        strap = (D > 0.22) & (D < 0.39) & ((np.abs(Y - 0.72) < 0.009) | (np.abs(Y - 0.315) < 0.009))
        if i != 29:
            tile[strap] = [78, 0, 201, 0]
    # Broad white surrounds and an asymmetric ventilation leaf, typical of
    # refitted apartment blocks. Keep the entrance floor on its own layer.
    for i in [12, 21]:
        tile = result[i]
        window = (D < 0.303) & (Y > 0.25) & (Y < 0.793)
        tile[window] = [191, 238, 0, 0]
        glass = (D < 0.281) & (Y > 0.276) & (Y < 0.767)
        glass &= (np.abs(X - 0.627) > 0.015) & ((X < 0.627) | (np.abs(Y - 0.61) > 0.011))
        tile[glass] = [194, 0, 0, 255]
        tile[glass & ((Y > 0.722) | (X < 0.252)), 0] = 132
        tile[(Y > 0.84) & (Y < 0.868), 0] = 162
    return result


class Block(Mesh):
    def __init__(self, solid, neighbours, line):
        super().__init__()
        self.solid, self.neighbours = solid, neighbours
        self.eye = nearest_points(solid.footprint, line)[1] if solid.distance < 110 else None
        self.street_entry = False

    def face(self, points, uv, color, atlas=0, seed=0, floors=1, columns=1, detail=False):
        # A rounded projecting bay is made of many short facets. Continue
        # the glazing across them instead of leaving a blank plaster cylinder.
        if not detail and not columns and self.rounded and points[0][1] == -6:
            length = np.hypot(points[1][0] - points[0][0], points[1][2] - points[0][2])
            if length > 0.42:
                atlas, columns = 13, 1
                uv = [(u, p[1]) for u, p in zip([0, 1, 1, 0], uv)]
        super().face(points, uv, color, atlas, seed, floors, columns, detail)

    def build(self, part, course, bed=None):
        self.white = officers(part.x, part.z) and part.style == 11
        self.rounded = (
            len(self.solid.footprint.exterior.coords) > 10 and part.distance < 70 and part.style <= 12
        )
        super().build(part, course, bed)
        if self.white:
            self.surfaces = [
                (0xF1EDE0 if color in PALETTES[11] else color, *rest) for color, *rest in self.surfaces
            ]

    def dress(self, edge, storey, floors, part, roof, pitched, cols, door):
        if self.eye is None:
            return
        a, b, dx, dz, width, left, total, _ = edge
        h = min(a[2], b[2])
        distance, style, seed = part.distance, part.style, part.seed
        if h < 1.8 or (self.eye.y - a[1]) * dx - (self.eye.x - a[0]) * dz < 0.3:
            return

        def point(u, depth):
            return a[0] + u * dx - depth * dz, a[1] + u * dz + depth * dx

        # Do not place balconies or canopies through the neighbouring wall,
        # including those of another part of the same cadastral object.
        envelope = Polygon(
            [point(0.05, 0.06), point(width - 0.05, 0.06), point(width - 0.05, 1.39), point(0.05, 1.39)]
        )
        if len(self.neighbours.query(envelope, predicate="intersects")):
            return

        # The longest wall is often on the garden side in Eichkamp. Prefer
        # an additional street entrance when the threshold actually fits.
        if (
            style <= 12
            and distance < 50
            and cols
            and width > 3.8
            and abs(width - total) < 0.05
            and not self.street_entry
        ):
            u = (door_index(seed, cols) + 0.5) * width / cols
            grade = bed(*point(u, 0.55)) - part.base
            if -0.48 < grade < 0.21 and 1.05 < u < width - 1.05:
                self.street_entry = door = True
                for k in range(-4, 0):
                    paint, wall, *rest = self.surfaces[k]
                    self.surfaces[k] = (paint, wall | 64, *rest)

        if abs(a[2] - b[2]) > 0.2:
            # Verge boards and paired loft windows on the surveyed gable.
            if distance < 55 and style <= 12:
                super().dress(edge, storey, floors, part, roof, pitched, cols, door)
            return
        if style in (8, 9, 11) and distance < 46 and not self.white and not door:
            # Pitched cheeks, dormers, cast sills, flower boxes and guttering.
            super().dress(edge, storey, floors, part, roof, pitched, cols, door)
            return

        def face(color, *pts, atlas=0):
            xyz = [(a[0] + dx * u - dz * d, v, a[1] + dz * u + dx * d) for u, v, d in pts]
            self.face(xyz, [(0, 0), (1, 0), (1, 1), (0, 1)], color, atlas, seed % 256, detail=True)

        def panel(l, r, y, t, depth, back, color):
            face(color, (l, y, depth), (r, y, depth), (r, t, depth), (l, t, depth))
            face(color, (l, y, back), (l, y, depth), (l, t, depth), (l, t, back))
            face(color, (r, y, depth), (r, y, back), (r, t, back), (r, t, depth))

        def ledge(l, r, y, t, d, color):
            panel(l, r, y, t, d, 0, color)
            face(color, (l, t, d), (r, t, d), (r, t, 0), (l, t, 0))
            face(color, (l, y, 0), (r, y, 0), (r, y, d), (l, y, d))

        if distance < 58 or h > 13:
            ledge(0, width, h - 0.19, h + 0.04, 0.29, SLATE if pitched else 0xADB1AB)
        if style == 14:
            if width > 10 and h > 5 and distance < 70:
                ledge(0.28, width - 0.28, 0.71 * h, 0.71 * h + 0.22, 1.32, 0x586673)
            return
        if not cols or style > 13 or storey < 2.1:
            return
        size = total / cols
        if distance < 45:
            ledge(0.15, 0.24, -0.35, h - 0.19, 0.13, 0x726E69)
            if self.white and not door:
                face(
                    0x995143,
                    (0, -0.7, 0.04),
                    (width, -0.7, 0.04),
                    (width, 0.51, 0.04),
                    (0, 0.51, 0.04),
                    atlas=6,
                )
            if style == 10:
                ledge(0, width, h - 0.46, h - 0.28, 0.19, CHALK)
                if floors > 1:
                    ledge(0, width, storey - 0.1, storey + 0.08, 0.14, CHALK)

        for col in range(cols):
            mid = (col + 0.5) * size - left
            if mid < size * 0.42 or mid > width - size * 0.42:
                continue
            entry = door and col == door_index(seed, cols)
            if distance < 45 and entry and size > 1.85:
                w = (0.345 if style == 10 else 0.245) * size
                ledge(mid - w - 0.16, mid + w + 0.16, -0.19, 0.04, 0.64, 0xA39987)
                ledge(mid - w - 0.24, mid + w + 0.24, -0.5, -0.19, 0.9, 0x938B7E)
                ledge(mid - w - 0.19, mid + w + 0.19, storey * 0.85, storey * 0.85 + 0.13, 0.92, SLATE)
                for side in (-w, w):
                    ledge(mid + side - 0.06, mid + side + 0.06, 0.04, storey * 0.85, 0.19, CHALK)
                if mid + w + 0.38 < width:
                    u = mid + w + 0.24
                    ledge(u - 0.11, u + 0.11, 1.52, 1.88, 0.125, IRON)
                    face(
                        0xE2CAB1,
                        (u - 0.073, 1.56, 0.14),
                        (u + 0.073, 1.56, 0.14),
                        (u + 0.073, 1.84, 0.14),
                        (u - 0.073, 1.84, 0.14),
                        atlas=36,
                    )
            balconies = (
                style == 12
                and floors >= 3
                and width > 5.7
                and (col + seed) % (3 if width > 18 else 2) == 0
            )
            if style == 10 and distance < 48 and floors >= 2 and col == cols // 2:
                balconies = True
            if balconies and not entry:
                self.balconies(
                    ledge,
                    panel,
                    mid,
                    min(1.95, 0.48 * size),
                    floors,
                    storey,
                    distance,
                    seed,
                    col,
                    style,
                )
            elif distance < 32 and style < 13:
                for floor in range(1 if entry or style == 10 else 0, min(4, floors)):
                    y = (floor + 0.2) * storey
                    w = size * (0.36 if style == 12 else 0.25)
                    ledge(mid - w, mid + w, y, y + 0.105, 0.17, CHALK)

    @staticmethod
    def balconies(ledge, panel, mid, w, floors, storey, distance, seed, col, style):
        # Repeated precast horizontal parapets with returns and recessed handrails.
        color = (0xB9B7AC, 0xD6CEBD, 0xBBA080, 0xA7B3B0)[seed % 4]
        if style == 10:
            color = CHALK
        for floor in range(1, floors):
            y = floor * storey + 0.06
            l, r = mid - w, mid + w
            ledge(l, r, y - 0.21, y, 1.31, CHALK)
            panel(l + 0.04, r - 0.04, y + 0.08, y + 0.81, 1.25, 0, color)
            panel(l + 0.04, r - 0.04, y + 0.96, y + 1.02, 1.23, 0, IRON)
            if distance < 36 and floor < 5 and (seed + floor + col) % 3 == 0:
                panel(mid - 0.56, mid + 0.56, y + 0.65, y + 0.86, 1.37, 1.22, 0x99523B)
                panel(mid - 0.52, mid + 0.52, y + 0.86, y + 1.05, 1.34, 1.21, 0x485831)
