"""Triangulate roof facets, continue bays around gables and dress nearby facades."""

import math
from collections import defaultdict

import mapbox_earcut
import numpy as np
from shapely import Point, Polygon
from shapely.ops import nearest_points

# Linear RGB is quantized after the occlusion pass.
PALETTES = {
    8: (0xE2D6BE, 0xD6BFA1, 0xEAE6DA, 0xD4C0B4, 0xC6C5B9, 0xE5DACC),
    9: (0x975544, 0xA3644D, 0x854531, 0x80483E, 0x95584F, 0xAC694E),
    10: (0xEBDEBF, 0xD2AA80, 0xEAE6D8, 0xD4BC98, 0xCDBCB1, 0xCBD3C6),
    11: (0xF0EADC, 0xE7DED0, 0xD8CFB0, 0xD8D6C9),
    12: (0xDED9CF, 0xC1BCB6, 0xD4CEC2, 0xDFE1DA, 0xBABAB0),
    13: (0xAAB3B5, 0xBBB9B1, 0x969D9D, 0xC8C9C6),
    14: (0x979994, 0xA8A9A1, 0x9CA8AE, 0xA69C92, 0xA78872),
    15: (0x985946, 0x99524A, 0x82483D, 0xA35A44, 0xB27753),
    16: (0x9D6755, 0xA98C72, 0xB07C65),
}
SLATE, CHALK, IRON = 0x515661, 0xDFD6BF, 0x48484A
ROOFS = (0x595860, 0x8B4F38, 0x675C59, SLATE, 0x904635, 0x734537, 0x565960)
TRIM = (0x455955, 0x7F3932, 0x364755, 0x4C4239, 0x2E5042)


def boundary(polygons):
    # Equal reverse edges are shared by roof facets. Never extrude an internal ridge.
    edges = {}
    for rings in polygons:
        for ring in rings:
            a = ring[-1]
            for b in ring:
                if a[:2] != b[:2] and not edges.pop((b[:2], a[:2]), None):
                    edges[a[:2], b[:2]] = (a, b, rings[0])
                a = b
    starts, ends = defaultdict(list), defaultdict(list)
    for a, b, roof in edges.values():
        u, v = b[0] - a[0], b[1] - a[1]
        width = math.hypot(u, v)
        edge = (a, b, u / width, v / width, width, roof)
        starts[a[:2]].append(edge)
        ends[b[:2]].append(edge)

    def extension(graph, point, idx):
        dist = 0
        for _ in range(20):
            other = next((e for e in graph[point[:2]] if dx * e[2] + dz * e[3] > 0.996), None)
            if not other:
                break
            dist += other[4]
            point = other[idx]
        return dist

    for group in list(starts.values()):
        for a, b, dx, dz, length, roof in group:
            left = extension(ends, a, 0)
            yield a, b, dx, dz, length, left, left + length + extension(starts, b, 1), roof


def door_index(seed, cols):
    return int(cols * (0.18 + 0.64 * ((seed % 256 * 0.382) % 1)))


class Mesh:
    def __init__(self):
        self.xyz, self.uv, self.surfaces = [], [], []
        self.core, self.details, self.fronts = [], [], []

    def face(self, points, uv, color, atlas=0, seed=0, floors=1, columns=1, detail=False):
        first = len(self.xyz)
        self.xyz.extend(points)
        self.uv.extend(uv)
        self.surfaces.extend([(color, atlas, seed, floors, columns)] * len(points))
        triangles = self.details if detail else self.core
        triangles.extend((first, first + 1, first + 2))
        if len(points) == 4:
            triangles.extend((first, first + 2, first + 3))

    def roof(self, rings, color, atlas):
        coords = np.array([p for ring in rings for p in ring], dtype=np.float64)
        ends = np.cumsum([len(r) for r in rings], dtype=np.uint32)
        triangles = mapbox_earcut.triangulate_float64(coords[:, :2], ends).reshape(-1, 3)
        if not len(triangles):
            return
        # The longest horizontal edge normally follows the rows of clay tiles.
        a, b = max(
            zip(rings[0], rings[0][1:] + rings[0][:1]),
            key=lambda ab: math.dist(ab[0][:2], ab[1][:2]) / (1 + abs(ab[0][2] - ab[1][2])),
        )
        dx, dz = b[0] - a[0], b[1] - a[1]
        scale = max(0.01, math.hypot(dx, dz)) * 2.8
        self.core.extend((triangles[:, ::-1] + len(self.xyz)).flatten().tolist())
        for x, z, y in coords.tolist():
            self.xyz.append((x, y, z))
            self.uv.append(
                (
                    ((x - a[0]) * dx + (z - a[1]) * dz) / scale,
                    ((x - a[0]) * dz - (z - a[1]) * dx) / scale,
                )
            )
            self.surfaces.append((color, atlas, 0, 0, 0))

    def build(self, part, course, bed=None):
        style, seed = part.style, part.seed
        colors = PALETTES[style]
        color = colors[seed % len(colors)]
        polygons = [[list(r.coords)[:-1] for r in (f.exterior, *f.interiors)] for f in part.roofs]
        levels = [y for rings in polygons for _, _, y in rings[0]]
        eave = min(levels)
        pitched = max(levels) - eave > 0.64
        roof = ROOFS[(seed // 7) % len(ROOFS)] if pitched else 0x8B8A85
        if pitched and part.tint:
            clay = (0x8B5039, 0x984E36, 0x794B3F, 0x885444)
            brown = (0x75554B, 0x6C615C, 0x795A48, 0x73605C)
            gray = (SLATE, 0x656369, 0x52565A, 0x474C56)
            roof = (clay, brown, gray)[part.tint - 1][(seed // 7) % 4]
        if style == 16:
            roof = SLATE
        for rings in polygons:
            self.roof(rings, roof, (2 if roof == SLATE else 1) if pitched else 3)

        if pitched and style <= 12 and part.distance < 175 and seed % 4:
            # One brick chimney with a coping and a dark flue, embedded in a
            # surveyed roof facet. Keep it away from the boundary and dormers.
            plane = max(part.roofs, key=lambda p: p.area)
            spot = plane.representative_point()
            if plane.area > 29 and plane.boundary.distance(spot) > 1.15:
                mid_x, mid_z = spot.coords[0]
                peak = max(p[2] for p in plane.exterior.coords)
                top = peak + 0.64 + 0.13 * (seed % 4)

                def stack(half, bottom, height, paint):
                    corners = [
                        (mid_x + u * half, mid_z + v * half)
                        for u, v in [(-1, -1), (-1, 1), (1, 1), (1, -1)]
                    ]
                    uv = [(0, 0), (1, 0), (1, 1), (0, 1)]
                    for (x, z), (u, v) in zip(corners, corners[1:] + corners[:1]):
                        self.face(
                            [(x, bottom, z), (u, bottom, v), (u, height, v), (x, height, z)],
                            uv,
                            paint,
                            detail=True,
                        )
                    self.face([(x, height, z) for x, z in corners], uv, paint, detail=True)

                stack(0.275, eave, top, 0x8B5044)
                stack(0.34, top, top + 0.14, 0x77716A)
                stack(0.164, top + 0.14, top + 0.39, 0x393638)

        floors = max(1, round(eave / (4 if style == 13 else 3.2)))
        if style >= 14:
            floors = 1
        storey = eave / floors
        bay = {10: 2.7, 12: 3.35, 13: 1.94, 14: 6, 15: 4.6, 16: 4}.get(style, 3)
        bay += ((seed % 11) - 5) * 0.056
        if part.distance < 185:
            view = nearest_points(Point(part.x, part.z), course)[1]
        # Select a single principal elevation. At the dike avoid thresholds
        # on the falling slope. Bit 6 enables doors for this wall in the shader.
        edges = list(boundary(polygons))
        best, entry = 0, None
        for edge in edges:
            a, b, dx, dz, length, left, width, _ = edge
            if left or abs(length - width) > 0.05 or length < 3.8:
                continue
            score = min(22, length)
            if bed is not None:
                cols = max(1, round(width / bay))
                u = width * (door_index(seed, cols) + 0.5) / cols
                drop = bed(part.x, part.z) - bed(a[0] + dx * u - dz * 0.36, a[1] + dz * u + dx * 0.36)
                if abs(drop) > 0.48:
                    continue
                score /= 1 + abs(drop)
            if score > best:
                best, entry = score, edge
        for edge in edges:
            a, b, dx, dz, length, left, width, plane = edge
            cols = max(1, round(width / bay)) if width > bay * 0.54 else 0
            u, v = left * cols / width, (left + length) * cols / width
            low = -6
            points = [(a[0], low, a[1]), (b[0], low, b[1]), (b[0], b[2], b[1]), (a[0], a[2], a[1])]
            uv = [(u, low / storey), (v, low / storey), (v, b[2] / storey), (u, a[2] / storey)]
            wall = style if cols else {9: 6, 15: 6, 14: 7}.get(style, 0)
            if part.distance < 185 and length > 2.5 and max(a[2], b[2]) < 40:
                self.fronts.append(len(self.xyz))
            door = edge is entry and cols > 0 and style != 16
            self.face(points, uv, color, wall + (64 if door else 0), seed % 256, floors, cols)
            if part.distance >= 185 or length < 2.2:
                continue
            facing = (view.y - a[1]) * dx - (view.x - a[0]) * dz
            if facing < (-8 if part.distance < 55 else -0.5):
                continue
            self.dress(edge, storey, floors, part, roof, pitched, cols, door)

    def dress(self, edge, storey, floors, part, roof, pitched, cols, door):
        a, b, dx, dz, width, left, total, plane = edge
        distance, seed, style = part.distance, part.seed, part.style

        def face(color, *pts, atlas=0, repeats=1):
            xyz = [(a[0] + dx * u - dz * d, y, a[1] + dz * u + dx * d) for u, y, d in pts]
            uv = [(0, 0), (repeats, 0), (repeats, 1), (0, 1)][: len(pts)]
            self.face(xyz, uv, color, atlas, seed % 256, detail=True)

        def strip(l, r, y, thickness, depth, color, back=0):
            t = y + thickness
            face(color, (l, y, depth), (r, y, depth), (r, t, depth), (l, t, depth))
            face(color, (l, t, depth), (r, t, depth), (r, t, back), (l, t, back))
            face(color, (l, y, back), (r, y, back), (r, y, depth), (l, y, depth))
            face(color, (l, y, back), (l, y, depth), (l, t, depth), (l, t, back))
            face(color, (r, y, depth), (r, y, back), (r, t, back), (r, t, depth))

        h = min(a[2], b[2])
        level = abs(a[2] - b[2]) < 0.2
        trim = TRIM[seed % len(TRIM)]
        if level:
            strip(0, width, h - 0.18, 0.18, 0.34, IRON if pitched else SLATE)
        if style >= 13:
            if style == 14 and width > 10 and h > 5 and distance < 95:
                # Shallow weather hood above the loading gates.
                strip(0.3, width - 0.3, h * 0.71, 0.21, 1.25, trim)
            return
        if not level and pitched:
            # Verge boards and paired loft windows cut below the measured slopes.
            y0, y1 = a[2], b[2]
            face(
                SLATE,
                (0, y0 - 0.13, 0.12),
                (width, y1 - 0.13, 0.12),
                (width, y1 + 0.045, 0.12),
                (0, y0 + 0.045, 0.12),
            )
            face(
                roof,
                (0, y0 + 0.045, 0.12),
                (width, y1 + 0.045, 0.12),
                (width, y1 + 0.045, -0.06),
                (0, y0 + 0.045, -0.06),
            )
            eave = storey * floors
            high = max(y0, y1)
            if high > eave + 2 and width > 2.6 and abs(y0 - y1) > 1:
                u = 1.05 if y0 > y1 else width - 1.05
                cap = high - abs(y0 - y1) * 1.61 / width - 0.21
                bottom, top = eave + 0.43, min(eave + 1.92, cap)
                if top - bottom > 0.86:
                    l, r = u - 0.51, u + 0.51
                    face(
                        CHALK,
                        (l, bottom, 0.052),
                        (r, bottom, 0.052),
                        (r, top, 0.052),
                        (l, top, 0.052),
                        atlas=5,
                    )
                    strip(l - 0.06, r + 0.06, bottom - 0.082, 0.095, 0.16, CHALK)
        if level and style == 10:
            strip(0, width, h - 0.41, 0.18, 0.24, CHALK)
        if distance < 85 and level:
            strip(0.22, 0.316, -0.55, h - 0.12, 0.13, IRON)
        if distance < 58 and cols and total <= 24:
            # Raised stone sills and doorway relief use the same bay coordinates
            # as the mipmapped paint, including gables split across two faces.
            size = total / cols
            for col in range(cols):
                mid = size * (col + 0.5) - left
                half = size * {8: 0.283, 9: 0.257, 10: 0.278, 11: 0.243, 12: 0.377}[style]
                if mid - half < 0 or mid + half > width:
                    continue
                for floor in range(min(floors, 3)):
                    if floor == 0 and door and col == door_index(seed, cols):
                        strip(mid - 0.84, mid + 0.84, -0.24, 0.28, 0.46, 0x948B7B)
                        if style != 10 and seed % 3 and width > 5:
                            strip(mid - 0.92, mid + 0.92, storey * 0.84, 0.105, 0.76, SLATE)
                            strip(mid - 0.88, mid - 0.81, storey * 0.73, 0.36, 0.19, IRON)
                            strip(mid + 0.81, mid + 0.88, storey * 0.73, 0.36, 0.19, IRON)
                        continue
                    if floor == 0 and style == 10:
                        continue
                    y = storey * (floor + 0.203)
                    l, r = mid - half, mid + half
                    face(
                        CHALK, (l, y, 0.133), (r, y, 0.133), (r, y + 0.085, 0.133), (l, y + 0.085, 0.133)
                    )
                    face(
                        CHALK,
                        (l, y + 0.085, 0.133),
                        (r, y + 0.085, 0.133),
                        (r, y + 0.085, 0),
                        (l, y + 0.085, 0),
                    )
                    if floor == 1 and seed % 7 == 0:
                        strip(l + 0.1, r - 0.1, y - 0.16, 0.18, 0.23, 0x935039)
                        strip(l + 0.17, r - 0.17, y + 0.02, 0.11, 0.217, 0x465636)

        if level and pitched and width > 6 and h < 13 and seed % 3 and distance < 130:
            # Both cheeks must intersect the same uphill roof facet.
            def depth(p):
                return (p[0] - a[0]) * dz - (p[1] - a[1]) * dx

            high = max(plane, key=depth)
            pitch = (high[2] - h) / max(0.01, depth(high))
            shape = Polygon(plane)
            n = min(4, max(1, int(width / 4.6)))
            for i in range(n):
                mid = width * (i + 0.5) / n
                l, r, top = mid - 0.74, mid + 0.74, h + 1.97
                if not 0.76 < pitch < 1.52 or not all(
                    shape.contains(Point(a[0] + dx * u + dz * 2.62, a[1] + dz * u - dx * 2.62))
                    for u in (l, r)
                ):
                    continue
                face(SLATE, (l, h, -0.62), (r, h, -0.62), (r, top, -0.62), (l, top, -0.62), atlas=5)
                face(SLATE, (l, h, -0.62), (l, top, -0.62), (l, top, -2.62))
                face(SLATE, (r, h, -0.62), (r, top, -2.62), (r, top, -0.62))
                face(
                    roof,
                    (l - 0.09, top, -0.49),
                    (r + 0.09, top, -0.49),
                    (r + 0.09, top, -2.63),
                    (l - 0.09, top, -2.63),
                )
                face(
                    CHALK,
                    (l - 0.09, top, -0.49),
                    (r + 0.09, top, -0.49),
                    (r + 0.09, top + 0.09, -0.49),
                    (l - 0.09, top + 0.09, -0.49),
                )
        if distance > 110 or width < 5 or not level:
            return
        if style == 10 and seed % 4:
            y = storey * 0.92
            face(
                trim,
                (0.18, y - 0.57, 1.26),
                (width - 0.18, y - 0.57, 1.26),
                (width - 0.18, y, 0),
                (0.18, y, 0),
                atlas=4,
                repeats=round(width * 2.7),
            )
            face(
                trim,
                (0.18, y - 0.75, 1.26),
                (width - 0.18, y - 0.75, 1.26),
                (width - 0.18, y - 0.57, 1.26),
                (0.18, y - 0.57, 1.26),
                atlas=4,
                repeats=round(width * 2.7),
            )
        elif floors > 1 and (style == 12 or seed % 5 == 1):
            l, r = width * 0.5 - min(2, width * 0.29), width * 0.5 + min(2, width * 0.29)
            y = storey + 0.12
            strip(l - 0.06, r + 0.06, y - 0.21, 0.22, 1.12, CHALK)
            for k in range(2):
                t = y + 0.14 + k * 0.8
                face(IRON, (l, t, 1.05), (r, t, 1.05), (r, t + 0.066, 1.05), (l, t + 0.066, 1.05))
                face(IRON, (l, t, 0), (l, t, 1.05), (l, t + 0.066, 1.05), (l, t + 0.066, 0))
                face(IRON, (r, t, 1.05), (r, t, 0), (r, t + 0.066, 0), (r, t + 0.066, 1.05))
            count = round((r - l) * 4)
            for j in range(count + 1):
                u = l + (r - l) * j / count
                face(
                    IRON,
                    (u - 0.023, y, 1.05),
                    (u + 0.023, y, 1.05),
                    (u + 0.023, y + 1, 1.05),
                    (u - 0.023, y + 1, 1.05),
                )
