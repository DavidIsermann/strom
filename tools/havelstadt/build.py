"""Build the Berlin variant of the existing NCT1 bundle, with absolute y."""

from collections import Counter, defaultdict
from hashlib import sha256
from pathlib import Path
import sys

import numpy as np
from shapely import STRtree

from survey import MODEL, footprints, read, route

# Same binary format, faceted roof triangulation, masks and Embree baker.
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "nordstadt"))
from bake import write
from lighting import illuminate
from blocks import bed, buildings
from westend import Block, layers

CELL = 224


def build(solids, line):
    index = STRtree([s.footprint for s in solids])
    cells = defaultdict(list)
    types = Counter()
    for s, part in buildings(solids, line):
        cells[part.x // CELL, part.z // CELL].append((s, part))
        types[part.style] += 1
    print(types, flush=True)
    tiles, vertices, triangles, walls, bottoms = [], [], [], [], []
    offset = 0
    for (i, j), group in sorted(cells.items()):
        x, z = i * CELL + CELL // 2, j * CELL + CELL // 2
        info, pos, faces, coords, attributes = [], [], [], [], []
        count = 0
        for solid, part in group:
            geo = Block(solid, index, line)
            geo.build(part, line, bed if part.distance < 85 else None)
            if not geo.core:
                continue
            xyz = np.asarray(geo.xyz)
            local = np.rint((xyz - [x, -part.base, z]) * 50)
            assert np.max(np.abs(local)) < 32768
            tri = np.array(geo.core + geo.details, np.int32).reshape(-1, 3)
            a, b, c = local[tri.T]
            valid = np.any(np.cross(b - a, c - a) != 0, axis=1)
            core = 3 * int(valid[: len(geo.core) // 3].sum())
            if not core:
                continue
            idx = tri[valid].ravel()
            bottom = xyz[:, 1] == -6
            bottoms.append(bottom)
            data = np.asarray(geo.surfaces, dtype=np.uint32)
            data[bottom, 1] |= 128  # allow downward plinth extension on steep terrain
            info.append((part.x, part.z, len(xyz), core, len(idx) - core, part.tier))
            pos.append(local.astype("<i2"))
            faces.append(idx + count)
            if part.distance < 96:
                walls.extend(k + count + offset for k in geo.fronts)
            coords.extend(geo.uv)
            attributes.append(data)
            count += len(xyz)
        if not info:
            continue
        uv = np.rint(np.array(coords) * 128)
        assert np.max(np.abs(uv)) < 32768
        data = np.vstack(attributes)
        assert data[:, 1:].max() <= 255
        elements, positions = np.concatenate(faces), np.vstack(pos)
        vertices.append((positions / 50 + [x, 0, z]).astype("f4"))
        triangles.append(elements + offset)
        tiles.append((x, z, info, positions, uv.astype("<i2"), data, elements))
        offset += count
    xyz = np.vstack(vertices)
    tri = np.concatenate(triangles).reshape(-1, 3)
    print(
        f"{sum(len(t[2]) for t in tiles)} parts, {len(tiles)} tiles, {len(xyz)} vertices, {len(tri)} triangles",
        flush=True,
    )
    return tiles, *illuminate(xyz, tri, walls, np.concatenate(bottoms))


if __name__ == "__main__":
    line = route()
    solids = list(read(line))
    footprints(solids)
    MODEL.parent.mkdir(exist_ok=True, parents=True)
    temp = MODEL.with_suffix(".partial")
    write(temp, layers(), *build(solids, line))
    temp.replace(MODEL)
    print(sha256(MODEL.read_bytes()).hexdigest(), " havelstadt/stadt.bin")
