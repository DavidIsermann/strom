"""Bake scene geometry and lighting. Only the single compressed bundle is deployed."""

import gzip
import struct
from collections import defaultdict

import numpy as np
from buildings import buildings
from lighting import illuminate
from mesh import Mesh
from source import ASSETS, HOME, course_data

CELL = 480
SCALE = 50  # cm pairs per metre


def build(parts, course):
    field = HOME / "fernrelief/bed"
    bed = None
    if field.is_file() and field.stat().st_size == 2 * 16385 * 12289:
        terrain = np.memmap(field, dtype="<i2", mode="r", shape=(16385, 12289))

        def bed(x, z):
            return terrain[round(z) + 16384, round(x) + 10240] * 0.01

    cells = defaultdict(list)
    for part in parts:
        cells[part.x // CELL, part.z // CELL].append(part)
    offsets, vertices, indices, fronts, tiles = 0, [], [], [], []
    for (i, j), group in sorted(cells.items()):
        x, z = (i + 0.5) * CELL, (j + 0.5) * CELL
        info, pos, world, faces, coords, attributes = [], [], [], [], [], []
        count = 0
        for part in group:
            geo = Mesh()
            geo.build(part, course, bed)
            if not geo.core:
                continue
            p = np.array(geo.xyz)
            local = np.rint((p - [x, 0, z]) * SCALE)
            assert np.max(np.abs(local)) < 32768
            # A few survey slivers collapse during quantization. Cull them before
            # baking normals, preserving relative ordering of core and relief.
            tri = np.array(geo.core + geo.details, np.int32).reshape(-1, 3)
            a, b, c = local[tri.T]
            valid = np.any(np.cross(b - a, c - a) != 0, axis=1)
            core = 3 * int(valid[: len(geo.core) // 3].sum())
            if not core:
                continue
            idx = tri[valid].ravel()
            info.append((part.x, part.z, len(geo.xyz), core, len(idx) - core, part.tier))
            pos.append(local.astype("<i2"))
            world.append((local / SCALE + [x, part.base, z]).astype("f4"))
            faces.append(idx + count)
            fronts.extend(k + count + offsets for k in geo.fronts)
            coords.extend(geo.uv)
            attributes.extend(geo.surfaces)
            count += len(geo.xyz)
        if not info:
            continue
        uv = np.rint(np.array(coords) * 128)
        assert np.max(np.abs(uv)) < 32768
        data = np.array(attributes, np.uint32)
        assert data[:, 1:].max() <= 255
        index = np.concatenate(faces)
        vertices.append(np.vstack(world))
        indices.append(index + offsets)
        tiles.append((int(x), int(z), info, np.vstack(pos), uv.astype("<i2"), data, index))
        offsets += count
    xyz = np.vstack(vertices)
    triangles = np.concatenate(indices).reshape(-1, 3)
    print(
        f"{sum(len(t[2]) for t in tiles)} parts, {len(tiles)} tiles, {len(xyz)} vertices, {len(triangles)} triangles",
        flush=True,
    )
    bottom = np.concatenate([tile[3][:, 1] == -6 * SCALE for tile in tiles])
    normal, sky, sun, atlas = illuminate(xyz, triangles, fronts, bottom)
    return tiles, normal, sky, sun, atlas


def write(target, layers, tiles, normal, sky, sun, atlas):
    # NCT1. Typed arrays in file order let the renderer upload most data directly.
    with gzip.GzipFile(filename=str(target), mode="wb", compresslevel=5, mtime=0) as f:
        f.write(struct.pack("<4sIII", b"NCT1", len(tiles), layers.shape[1], atlas.shape[0]))
        f.write(layers.tobytes())
        f.write(atlas.tobytes())
        offset = 0
        for x, z, info, pos, uv, data, index in tiles:
            f.write(struct.pack("<iiIII", x, z, len(info), len(pos), len(index)))
            for row in info:
                f.write(struct.pack("<hhIIII", *row))
            sl = slice(offset, offset + len(pos))
            offset = sl.stop
            f.write(pos.tobytes())
            f.write(np.column_stack((uv, sun[sl])).tobytes())
            f.write(np.rint(normal[sl] * 127).astype(np.int8).tobytes())
            srgb = ((data[:, :1] >> [16, 8, 0]) & 255) / 255
            linear = np.where(srgb < 0.04045, srgb / 12.92, ((srgb + 0.055) / 1.055) ** 2.4)
            ao = 1 - (1 - sky[sl, None]) * [0.72, 0.68, 0.61]
            f.write(np.rint(linear * ao * 255).astype(np.uint8).tobytes())
            f.write(data[:, 1:].astype(np.uint8).tobytes())
            f.write(index.astype("<u4").tobytes())
    print(f"{target.stat().st_size:,} bytes in {target}")


if __name__ == "__main__":
    from facades import make_layers

    line, water = course_data()
    ASSETS.mkdir(parents=True, exist_ok=True)
    target = ASSETS / "stadt.bin"
    temp = target.with_suffix(".partial")
    write(temp, make_layers(), *build(buildings(line, water), line))
    temp.replace(target)
