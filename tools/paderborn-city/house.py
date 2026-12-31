"""One building in absolute heights. Every wall gets storeys that fit the ground in front of it."""

import math

import numpy as np
import shapely
from mesh import CHALK, IRON, SLATE, Mesh, boundary, door_index
from shapely import Point, Polygon
from shapely.ops import nearest_points

from masks import GARAGE
from styles import BRICK, CHURCH, CLEAR, FARM, OFFICE, PLASTER, POSTWAR, SHED, SHOP, TIMBER

LOW, HIGH = 2.15, 3.9  # Ground floors stretch between these heights to follow a sloping street
DEEP = 6  # Buried part of the walls. The light bake samples 35 cm above grade.
STEPS = 1.05  # Highest threshold a flight of steps can reach
SPLIT = 150  # Storeys follow the ground bay by bay up to this distance
RELIEF, FINE, HOODS = 60, 42, 30  # Relief on facades facing the ride, sills and steps, hoods
BAY = {PLASTER: 3.05, BRICK: 2.95, SHOP: 3.0, TIMBER: 2.35, POSTWAR: 3.3, OFFICE: 2.3, SHED: 5.6, FARM: 3.9, CHURCH: 4.2}
STOREY = {PLASTER: 2.8, BRICK: 2.85, SHOP: 3.15, TIMBER: 2.6, POSTWAR: 2.85, OFFICE: 3.5, SHED: 6.5, FARM: 3.6}
SECTION = {POSTWAR: 5, PLASTER: 6, BRICK: 6, SHOP: 3}  # Bays per staircase or shop
ZINC, LIME, STONE, TREAD = 0x8E9394, 0xE4DDCB, 0xBFB49C, 0xA29B8E
EAVES = 0.42  # Overhang of pitched roofs, estimated. The survey only has the wall.
SIGNS = (0x6A2F2B, 0x2F4450, 0x34483A, 0x7B6A4C, 0x3C3B3D, 0x8D3B2C, 0x54607A)
DOORS = (0x3D4F42, 0x5B2F28, 0x3A4653, 0x4A3B30)


class Wall:
    """Collinear edges as one elevation, so that bays run on below a gable."""

    def __init__(self, edge):
        a, _, dx, dz, _, left, width, _ = edge
        self.x, self.z = a[0] - dx * left, a[1] - dz * left
        self.dx, self.dz, self.width = dx, dz, width
        self.edges, self.states, self.starts = [edge], {}, [0, 0]
        self.doors = set()

    def key(self):
        return round(self.x * 2), round(self.z * 2), round(math.atan2(self.dz, self.dx) * 25)

    def finish(self):
        self.edges.sort(key=lambda e: e[5])
        self.u = [v for e in self.edges for v in (e[5], e[5] + e[4])]
        self.y = [v for e in self.edges for v in (e[0][2], e[1][2])]

    def at(self, u, depth=0.0):
        return self.x + self.dx * u - self.dz * depth, self.z + self.dz * u + self.dx * depth

    def top(self, u):
        return float(np.interp(u, self.u, self.y))


class House(Mesh):
    def __init__(self, part, ground, solids, tree, streets, line):
        super().__init__()
        self.part, self.ground, self.solids, self.tree = part, ground, solids, tree
        self.round = len(part.solid.footprint.exterior.coords) > 12 and part.distance < 90
        self.quads = []  # First of the two buried corners of each wall
        self.seed = part.seed % 256
        polygons = [[list(r.coords)[:-1] for r in (f.exterior, *f.interiors)] for f in part.roofs]
        for rings in polygons:
            self.roof(rings, part.roof, (2 if part.family == CHURCH else 1) if part.pitched else 3)
        walls = {}
        for edge in boundary(polygons):
            wall = Wall(edge)
            if wall.key() in walls:
                walls[wall.key()].edges.append(edge)
            else:
                walls[wall.key()] = wall
        self.walls = list(walls.values())
        for wall in self.walls:
            wall.finish()
        self.eye = nearest_points(part.solid.footprint, line)[1] if part.distance < RELIEF else None
        # The rider also sees a house on the way there and when looking ahead.
        here = line.project(self.eye) if self.eye else 0
        self.eyes = [line.interpolate((here + s) % line.length) for s in (0, -16, 16, -34, 34)] if self.eye else []
        self.eye_level = float(ground(self.eye.x, self.eye.y)) + 1.7 if self.eye else 0
        self.grid(streets)
        for wall in self.walls:
            self.elevation(wall)
        if part.pitched and part.family <= POSTWAR and part.distance < 150 and part.seed % 5:
            self.chimney()

    # Storeys -----------------------------------------------------------------

    def bays(self, wall):
        # Neighbours never share the same rhythm of windows.
        size = BAY[self.part.family] * (1 + ((self.seed * 7) % 13 - 6) * 0.022)
        # Rounded corners at the market consist of short facets. Give them narrow windows.
        least = 0.36 if self.round else 0.62
        if self.part.garage or self.part.tower or wall.width < size * least:
            return 0
        return max(1, round(wall.width / size))

    def neighbour(self, wall, u):
        """True where another building stands directly behind this bay."""
        p = Point(wall.at(u, 0.7))
        for i in self.tree.query(p, predicate="within"):
            other = self.solids[i]
            if other is not self.part.solid and other.top > wall.top(u) - 2.6:
                return True
        return False

    def grid(self, streets):
        """Anchor all windows at the eaves and the threshold of the main entrance."""
        family = self.part.family
        lengths = {}
        for wall in self.walls:
            for a, b, _, _, length, *_ in wall.edges:
                if abs(a[2] - b[2]) < 0.2:
                    level = round(min(a[2], b[2]) * 3) / 3
                    lengths[level] = lengths.get(level, 0) + length
        lowest = min(min(w.y) for w in self.walls) if self.walls else 0
        self.eave = max(lengths, key=lengths.get) if lengths else lowest
        best, self.entry = 0, None
        near = self.part.distance < SPLIT
        for wall in self.walls:
            cols = self.bays(wall)
            if not cols or wall.width < 2.6:
                continue
            u = wall.width * (door_index(self.seed, cols) + 0.5) / cols
            x, z = wall.at(u, 0.4)
            score = min(16, wall.width)
            if near:
                if self.neighbour(wall, u):
                    continue
                gap = 40.0
                i = streets.query_nearest(Point(x, z), max_distance=40, all_matches=False)
                if len(i):
                    target = nearest_points(streets.geometries[i[0]], Point(x, z))[0]
                    gap = target.distance(Point(x, z))
                    # The door looks at the street, not along it.
                    facing = ((target.x - x) * -wall.dz + (target.y - z) * wall.dx) / max(gap, 0.1)
                    score *= max(0.12, facing)
                score /= 1 + gap / 7
            if score > best:
                best, self.entry = score, wall
        if self.entry:
            cols = self.bays(self.entry)
            size = self.entry.width / cols
            u = size * door_index(self.seed, cols)
            grade = float(np.max(self.ground.along(self.entry.at(u, 0.3), self.entry.at(u + size, 0.3))))
        else:
            grade = self.part.solid.base
        # Shops are level with the pavement. Houses stand a few steps up.
        step = 0.07 if family in (SHOP, OFFICE, SHED, FARM, CHURCH) else 0.17 * (1 + self.seed % 3)
        self.step = step
        self.threshold = grade + step
        height = self.eave - self.threshold
        if family == CHURCH or height < 2:
            self.storeys, self.storey = 1, max(2.7, height)
        else:
            usual = STOREY[family] * (1 + ((self.seed * 5) % 9 - 4) * 0.018)
            self.storeys = self.part.solid.storeys or max(1, round(height / usual))
            self.storey = height / self.storeys

    def state(self, wall, k, cols):
        """Threshold, storey height and floors with windows of one bay, then the ground in
        front of it and the threshold of its own ground floor. Upper windows stay in line
        around the house, only the ground floor steps down the street."""
        if k in wall.states:
            return wall.states[k]
        family = self.part.family
        size = wall.width / cols
        mid = (k + 0.5) * size
        whole = self.part.distance >= SPLIT
        if whole:
            grade = float(self.ground(*wall.at(wall.width / 2)))
            top = min(wall.top(0.1), wall.top(wall.width - 0.1))
        else:
            first, last = k, k + 1
            if family == SHOP:
                # One level sill for the whole shop.
                first, last = next(p for p in zip(wall.starts, wall.starts[1:]) if p[0] <= k < p[1])
            grade = float(np.max(self.ground.along(wall.at(first * size, 0.2), wall.at(last * size, 0.2))))
            top = min(wall.top(mid - 0.29 * size), wall.top(mid + 0.29 * size))
        level, storey = self.threshold, self.storey
        if family != CHURCH:
            level += math.ceil((grade + LOW - level) / storey - 1) * storey
        floors = max(0, math.floor((top - level) / storey + 0.14))
        step = self.step
        if floors == 0 and top - grade > 2:
            # An annexe lower than one storey of the main house.
            level, storey, floors = grade + 0.05, top - grade - 0.05, 1
        if whole or family == CHURCH or abs(grade + step - level) < 0.3:
            entry = level
        else:
            entry = max(grade + step, level + storey - (HIGH + 0.4 if family == SHOP else HIGH))
        blind = floors == 0 or (not whole and self.neighbour(wall, mid))
        wall.states[k] = tuple(round(v, 2) for v in (level, storey, 0 if blind else floors, grade, entry))
        return wall.states[k]

    # Walls -------------------------------------------------------------------

    def elevation(self, wall):
        part, family = self.part, self.part.family
        cols = self.bays(wall)
        section = SECTION.get(family, 99)
        # Long blocks get one door per staircase, rows of shops one per shop.
        groups = max(1, round(cols / section)) if wall is self.entry and part.distance < SPLIT else 1
        starts = [round(cols * i / groups) for i in range(groups + 1)] if cols else [0, 0]
        wall.starts = starts
        for edge in wall.edges:
            self.edge(wall, edge, cols, starts)
        if self.eye is None or not wall.edges:
            return
        self.dress(wall, cols, starts)

    def hidden(self, edge):
        """A distant party wall that a higher neighbour covers on its full height."""
        if self.part.distance < 60:
            return False
        a, b, dx, dz, *_ = edge
        for t in (0.06, 0.5, 0.94):
            p = Point(a[0] + (b[0] - a[0]) * t - dz * 0.35, a[1] + (b[1] - a[1]) * t + dx * 0.35)
            if not any(
                self.solids[i] is not self.part.solid and self.solids[i].eave > max(a[2], b[2]) - 0.1
                for i in self.tree.query(p, predicate="within")
            ):
                return False
        return True

    def edge(self, wall, edge, cols, starts):
        if self.hidden(edge):
            return
        part, family = self.part, self.part.family
        left, right = edge[5], edge[5] + edge[4]
        # Walls without windows keep the material of the house instead of flat paint.
        plain = 6 if family == BRICK or (family == SHOP and self.seed % 7 == 6) or (family == FARM and self.seed % 7 > 2) else 0
        if not cols:
            level = self.threshold
            self.panel(wall, left, right, plain, level, self.storey, 0, 0, 0)
            return
        size = wall.width / cols
        runs = []
        for group, (first, last) in enumerate(zip(starts, starts[1:])):
            for k in range(first, last):
                u0, u1 = max(left, k * size), min(right, (k + 1) * size)
                if u1 - u0 < 0.004:
                    continue
                level, storey, floors, grade, entry = self.state(wall, k, cols)
                door = (
                    wall is self.entry
                    and family != CHURCH
                    and floors > 0
                    and k - first == door_index(self.seed, last - first)
                    and entry - grade < STEPS
                )
                if door:
                    wall.doors.add(k)
                key = (group, level, storey, floors, entry)
                if runs and runs[-1][0] == key:
                    runs[-1][2] = u1
                    runs[-1][3] |= door
                else:
                    runs.append([key, u0, u1, door])
        for (group, level, storey, floors, entry), u0, u1, door in runs:
            first, count = starts[group], starts[group + 1] - starts[group]
            if floors:
                atlas = family + (64 if door else 0)
                self.panel(wall, u0, u1, atlas, level, storey, floors, count, first, size)
                if entry != level:
                    # The same wall again, 3 cm further out, with a ground floor of its own.
                    line = level + storey
                    self.panel(wall, u0, u1, atlas, entry, line - entry, floors, count, first, size, line)
            else:
                self.panel(wall, u0, u1, plain, level, storey, 0, 0, 0)

    def panel(self, wall, u0, u1, atlas, level, storey, floors, cols, first, size=1.0, line=None):
        # A blank industrial wall can run for over 256 m. It has no bays,
        # and its material is mapped in world metres. Keep U within NCT1.
        if not cols and u1 >= 255:
            size = u1 / 255
        points, uv = [], []
        for u, bottom in ((u0, True), (u1, True), (u1, False), (u0, False)):
            x, z = wall.at(u, 0.03 if line else 0)
            y = float(self.ground(x, z)) - DEEP if bottom else min(wall.top(u), line or 999)
            points.append((x, y, z))
            uv.append((u / size - first, (y - level) / storey))
        self.quads.append(len(self.xyz))
        if self.part.distance < 45 and u1 - u0 > 2.5:
            self.fronts.append(len(self.xyz))
        self.face(points, uv, self.part.wall, atlas, self.seed, min(255, floors), cols)

    # Relief ------------------------------------------------------------------

    def dress(self, wall, cols, starts):
        part, family = self.part, self.part.family
        mid = wall.at(wall.width / 2)
        gaps = [
            math.hypot(p.x - mid[0], p.y - mid[1])
            for p in self.eyes
            if (p.y - mid[1]) * wall.dx - (p.x - mid[0]) * wall.dz > 1.5
        ]
        distance = min(gaps, default=RELIEF + 1)
        if distance > RELIEF or wall.width < 1.4:
            return
        # Nothing may stick into a neighbour or towards the riding line.
        reach = min(0.95, max(0, max(part.distance, CLEAR) - 4.3))
        if reach < 0.1 or (self.neighbour(wall, wall.width / 2) and self.neighbour(wall, 0.4)):
            return

        def face(color, *pts, atlas=0, repeats=1):
            xyz = []
            for u, y, d in pts:
                x, z = wall.at(u, min(d, reach))
                xyz.append((x, y, z))
            uv = [(0, 0), (repeats, 0), (repeats, 1), (0, 1)][: len(pts)]
            self.face(xyz, uv, color, atlas, self.seed, detail=True)

        eye = self.eye_level

        def ledge(l, r, y, t, d, color, closed=True):
            face(color, (l, y, d), (r, y, d), (r, t, d), (l, t, d))
            # Only the face that a rider sees: the top below the eye, else the underside.
            if t < eye + 0.6:
                face(color, (l, t, d), (r, t, d), (r, t, 0), (l, t, 0))
            else:
                face(color, (l, y, 0), (r, y, 0), (r, y, d), (l, y, d))
            if closed:
                face(color, (l, y, 0), (l, y, d), (l, t, d), (l, t, 0))
                face(color, (r, y, d), (r, y, 0), (r, t, 0), (r, t, d))

        trim = IRON if part.pitched else 0xA9ABA6
        for a, b, _, _, length, left, _, plane in wall.edges:
            if abs(a[2] - b[2]) < 0.2:
                h = min(a[2], b[2])
                if part.pitched and not part.tower:
                    self.eaves(wall, left, length, h, plane, reach, ledge, face)
                else:
                    ledge(left, left + length, h - 0.17, h + 0.03, 0.12, trim, False)
                if distance < 60 and part.pitched and family <= POSTWAR:
                    self.dormers(wall, left, length, h, plane, face)
            elif part.pitched and length > 0.8 and distance < 62:
                # Verge board along the measured slope.
                l, r = left, left + length
                face(SLATE, (l, a[2] - 0.18, 0.2), (r, b[2] - 0.18, 0.2), (r, b[2] + 0.04, 0.2), (l, a[2] + 0.04, 0.2))
                face(LIME, (l, a[2] - 0.18, 0), (r, b[2] - 0.18, 0), (r, b[2] - 0.18, 0.2), (l, a[2] - 0.18, 0.2))
                face(part.roof, (l, a[2] + 0.04, 0.2), (r, b[2] + 0.04, 0.2), (r, b[2] + 0.04, -0.05), (l, a[2] + 0.04, -0.05), atlas=2 if family == CHURCH else 1)
        if family == CHURCH:
            if part.tower and wall.width > 2.4:
                self.belfry(wall, face)
            return
        if part.garage:
            self.garages(wall, ledge, face)
            return
        if distance < FINE and family <= OFFICE and wall.width > 4:
            ledge(0.2, 0.29, wall.top(0.24) - 3.2, wall.top(0.24) - 0.15, 0.12, ZINC, False)
        if not cols or distance > FINE + 14:
            return
        size = wall.width / cols
        self.courses(wall, cols, size, ledge)
        for first, last in zip(starts, starts[1:]):
            if family == SHOP:
                self.shop(wall, first, last, cols, size, ledge, face)
            for k in range(first, last):
                level, storey, floors, grade, entry = self.state(wall, k, cols)
                if not floors:
                    continue
                mid = (k + 0.5) * size
                door = k in wall.doors
                if door:
                    # The steps stand on the ground right in front of the door, not on that of the bay.
                    spots = (wall.at(mid + side * size * 0.3, out) for side in (-1, 0, 1) for out in (0.1, 0.8))
                    low = min(float(self.ground(*spot)) for spot in spots)
                    self.door(mid, size, entry, level + storey - entry, low, reach, ledge, face)
                if distance > FINE or family in (SHED, FARM, OFFICE):
                    continue
                w = size * {PLASTER: 0.27, BRICK: 0.25, SHOP: 0.27, TIMBER: 0.2, POSTWAR: 0.31}[family]
                rail = family == POSTWAR and storey > 2.4 and self.storeys > 2 and (k + self.seed) % 3 == 1
                for floor in range(min(floors, 4)):
                    if floor == 0 and (door or family == SHOP):
                        continue
                    sill = 0.215 if family == POSTWAR else 0.2
                    y = level + storey * (floor + sill)
                    if floor == 0:
                        y = entry + (level + storey - entry) * sill
                    if rail and floor and reach > 0.8:
                        base = level + storey * floor
                        ledge(mid - w - 0.3, mid + w + 0.3, base - 0.06, base + 0.1, 0.92, 0xB9B6AC)
                        ledge(mid - w - 0.27, mid + w + 0.27, base + 0.2, base + 0.98, 0.88, (0xD5CBB4, 0xB4B3A6, 0xBFA688)[self.seed % 3])
                        continue
                    face(CHALK, (mid - w, y, 0.12), (mid + w, y, 0.12), (mid + w, y + 0.08, 0.12), (mid - w, y + 0.08, 0.12))
                    if y < eye + 0.5:
                        face(CHALK, (mid - w, y + 0.08, 0.12), (mid + w, y + 0.08, 0.12), (mid + w, y + 0.08, 0), (mid - w, y + 0.08, 0))
                    else:
                        face(CHALK, (mid - w, y, 0), (mid + w, y, 0), (mid + w, y, 0.12), (mid - w, y, 0.12))
                    if distance < HOODS and (family == SHOP or family == PLASTER and self.seed % 4 == 0):
                        # A moulded hood over the window casts a line of shadow.
                        head = level + storey * (floor + 0.85)
                        if head + 0.3 < wall.top(mid):
                            ledge(mid - w, mid + w, head, head + 0.11, 0.15, STONE, False)

    def eaves(self, wall, left, length, h, plane, reach, ledge, face):
        """The roof covering runs on past the wall, with a boarded soffit and a gutter."""
        family = self.part.family

        def depth(p):
            return (p[0] - wall.x) * wall.dz - (p[1] - wall.z) * wall.dx

        high = max(plane, key=depth)
        pitch = min(1.6, max(0, (high[2] - h) / max(0.3, depth(high))))
        o = min(EAVES, reach - 0.12)
        if o < 0.1:
            ledge(left, left + length, h - 0.17, h + 0.03, 0.12, ZINC, False)
            return
        l, r, low = left, left + length, h + 0.03 - o * pitch
        face(self.part.roof, (l, low, o), (r, low, o), (r, h + 0.03, 0), (l, h + 0.03, 0), atlas=2 if family == CHURCH else 1)
        soffit = LIME if self.seed % 2 else 0x7A6A55
        face(soffit, (l, low - 0.16, 0), (r, low - 0.16, 0), (r, low - 0.08, o), (l, low - 0.08, o))
        g = o + 0.11
        face(ZINC, (l, low - 0.11, g - 0.03), (r, low - 0.11, g - 0.03), (r, low + 0.01, g), (l, low + 0.01, g))
        face(ZINC, (l, low - 0.11, o - 0.02), (r, low - 0.11, o - 0.02), (r, low - 0.11, g - 0.03), (l, low - 0.11, g - 0.03))
        if family == SHOP or family == PLASTER and self.seed % 3 == 0:
            ledge(l, r, low - 0.42, low - 0.16, 0.15, STONE, False)

    def courses(self, wall, cols, size, ledge):
        """String courses between the storeys and a projecting edge on top of the plinth."""
        family = self.part.family
        if family not in (PLASTER, BRICK, SHOP, TIMBER, POSTWAR):
            return
        states = [self.state(wall, k, cols) for k in range(cols)]
        lines = [level + storey for level, storey, floors, *_ in states if floors > 1]
        if lines and (family == SHOP or family in (PLASTER, BRICK) and self.seed % 2):
            y = max(lines)
            while y < min(wall.top(0.1), wall.top(wall.width - 0.1)) - 1.8:
                ledge(0, wall.width, y - 0.1, y + 0.07, 0.09, STONE, False)
                y += self.storey * (1 if family == SHOP and self.seed % 3 == 1 else 9)
        if family == SHOP:
            return
        first = 0
        for k in range(1, cols + 1):
            if k < cols and states[k][4] == states[first][4] and k not in wall.doors and k - 1 not in wall.doors:
                continue
            _, _, floors, grade, entry = states[first]
            if floors and first not in wall.doors and entry - grade > 0.14:
                ledge(first * size, k * size, entry - 0.09, entry + 0.01, 0.075, STONE)
            first = k

    def door(self, mid, size, level, storey, grade, reach, ledge, face):
        family = self.part.family
        w = min(1.0, 0.26 * size)
        rise = level - grade
        if family == SHED or family == FARM:
            return
        count = max(0, math.ceil((rise - 0.03) / 0.18))
        tread = min(0.27, max(0.05, (reach - 0.42) / max(1, count - 1)))
        for i in range(count):
            top = level - i * rise / count
            # Every step is a block down into the ground.
            ledge(mid - w - 0.22, mid + w + 0.22, grade - 0.3, top, min(0.42, reach) + tread * i, TREAD, True)
        if family == SHOP:
            return
        cap = level + storey * 0.86
        if self.seed % 3:
            ledge(mid - w - 0.3, mid + w + 0.3, cap, cap + 0.11, 0.9, SLATE)
        else:
            ledge(mid - w - 0.12, mid + w + 0.12, cap - 0.05, cap + 0.16, 0.2, STONE)
        u = mid + w + 0.22
        lamp = level + 1.75
        ledge(u - 0.08, u + 0.08, lamp - 0.05, lamp + 0.3, 0.12, IRON, False)
        face(0xE8D3B4, (u - 0.055, lamp, 0.13), (u + 0.055, lamp, 0.13), (u + 0.055, lamp + 0.25, 0.13), (u - 0.055, lamp + 0.25, 0.13), atlas=36)

    def shop(self, wall, first, last, cols, size, ledge, face):
        level, storey, floors, grade, entry = self.state(wall, first, cols)
        if not all(self.state(wall, k, cols)[2] for k in range(first, last)):
            return
        level, storey = entry, level + storey - entry
        l, r = first * size + 0.18, last * size - 0.18
        sign = SIGNS[(self.seed + first) % len(SIGNS)]
        ledge(l, r, level + storey * 0.81, level + storey * 0.96, 0.13, sign)
        if (self.seed + first) % 3 == 0 and self.part.distance > 5.2:
            y = level + storey * 0.79
            face(sign, (l, y - 0.42, 0.92), (r, y - 0.42, 0.92), (r, y, 0.03), (l, y, 0.03), atlas=4, repeats=max(2, round((r - l) * 1.7)))
            face(sign, (l, y - 0.58, 0.92), (r, y - 0.58, 0.92), (r, y - 0.42, 0.92), (l, y - 0.42, 0.92), atlas=4, repeats=max(2, round((r - l) * 1.7)))

    def garages(self, wall, ledge, face):
        count = int(wall.width / 2.75)
        if not count or wall.top(wall.width / 2) - self.threshold < 1.9 or wall is not self.garage_front():
            return
        size = wall.width / count
        color = (0xD8D6CE, 0x8F8A80, 0xE2DDD0, 0x6E5A49)[self.seed % 4]
        for i in range(min(count, 8)):
            mid = (i + 0.5) * size
            y = float(np.max(self.ground.along(wall.at(mid - 1.1, 0.3), wall.at(mid + 1.1, 0.3)))) - 0.02
            t = min(y + 2.15, wall.top(mid) - 0.22)
            if t - y > 1.6:
                face(color, (mid - 1.16, y, 0.03), (mid + 1.16, y, 0.03), (mid + 1.16, t, 0.03), (mid - 1.16, t, 0.03), atlas=GARAGE)

    def garage_front(self):
        """Doors belong on the side that opens towards the street."""

        def score(wall):
            x, z = wall.at(wall.width / 2)
            gap = math.hypot(self.eye.x - x, self.eye.y - z) + 0.1
            facing = ((self.eye.y - z) * wall.dx - (self.eye.x - x) * wall.dz) / gap
            return facing if wall.width >= 2.75 and not self.neighbour(wall, wall.width / 2) else -9

        return max(self.walls, key=score)

    @staticmethod
    def belfry(wall, face):
        """Louvred openings in the top fifth of a tower."""
        top, mid = min(wall.y), wall.width / 2
        for u in (mid - wall.width * 0.17, mid + wall.width * 0.17):
            w, h = min(0.6, wall.width * 0.1), min(3.2, wall.width * 0.55)
            y = top - h - 1.4
            face(0x2E2B29, (u - w, y, 0.04), (u + w, y, 0.04), (u + w, y + h, 0.04), (u - w, y + h, 0.04))
            face(0x2E2B29, (u - w, y + h, 0.04), (u + w, y + h, 0.04), (u, y + h + w * 1.2, 0.04))

    def dormers(self, wall, left, length, h, plane, face):
        if length < 6 or self.seed % 5 > 2 or h - self.threshold > 13:
            return

        def depth(p):
            return (p[0] - wall.x) * wall.dz - (p[1] - wall.z) * wall.dx

        high = max(plane, key=depth)
        pitch = (high[2] - h) / max(0.01, depth(high))
        if not 0.72 < pitch < 1.5:
            return
        shape = Polygon(plane)
        n = min(3, max(1, int(length / 4.8)))
        for i in range(n):
            mid = left + length * (i + 0.5) / n
            l, r, base = mid - 0.72, mid + 0.72, h + 0.5 * pitch
            top = base + 1.35
            back = (top - h) / pitch
            if back > depth(high) - 0.5 or not all(shape.contains(Point(wall.at(u, -back))) for u in (l, r)):
                continue
            d = -0.5
            face(self.part.wall, (l, base, d), (r, base, d), (r, top, d), (l, top, d), atlas=5)
            face(SLATE, (l, base, d), (l, top, d), (l, top, -back))
            face(SLATE, (r, base, d), (r, top, -back), (r, top, d))
            face(self.part.roof, (l - 0.1, top, -0.36), (r + 0.1, top, -0.36), (r + 0.1, top + 0.05, -back), (l - 0.1, top + 0.05, -back))
            face(CHALK, (l - 0.1, top - 0.1, -0.36), (r + 0.1, top - 0.1, -0.36), (r + 0.1, top, -0.36), (l - 0.1, top, -0.36))

    def chimney(self):
        plane = max(self.part.roofs, key=lambda p: p.area)
        ring = sorted(plane.exterior.coords[:-1], key=lambda p: -p[2])[:2]
        middle, inside = np.mean(ring, axis=0), plane.representative_point()
        gap = math.hypot(inside.x - middle[0], inside.y - middle[1])
        if plane.area < 26 or gap < 1.2:
            return
        # Just below the ridge, where a flue is short.
        t = 0.75 / gap
        x, z = middle[0] + (inside.x - middle[0]) * t, middle[1] + (inside.y - middle[1]) * t
        peak = max(p[2] for p in plane.exterior.coords)
        eave = min(p[2] for p in plane.exterior.coords)
        for half, bottom, top, color in ((0.27, eave, peak + 0.6, 0x86594B), (0.33, peak + 0.6, peak + 0.72, 0x77716A)):
            ring = [(x - half, z - half), (x - half, z + half), (x + half, z + half), (x + half, z - half)]
            uv = [(0, 0), (1, 0), (1, 1), (0, 1)]
            for (a, b), (c, d) in zip(ring, ring[1:] + ring[:1]):
                self.face([(a, bottom, b), (c, bottom, d), (c, top, d), (a, top, b)], uv, color, 6 if color == 0x86594B else 0, detail=True)
            self.face([(a, top, b) for a, b in ring], uv, color, detail=True)
