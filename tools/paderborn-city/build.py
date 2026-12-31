"""Bake the buildings along the Haxterberg loop into one NCT1 bundle with absolute heights."""

import argparse
import gzip
import json
import sys
from collections import Counter, defaultdict
from hashlib import sha256
from pathlib import Path

import numpy as np
from shapely import LineString, STRtree

ROOT = Path(__file__).resolve().parents[2]
# Same binary format, roof triangulation, masks and light bake as the Rhine loop.
sys.path.append(str(ROOT / "tools/nordstadt"))

from bake import write  # noqa: E402
from embreex.mesh_construction import TriangleMesh  # noqa: E402
from embreex.rtcore_scene import EmbreeScene  # noqa: E402
from lighting import illuminate, normalize, occlusion  # noqa: E402

import styles  # noqa: E402
from amend import survey  # noqa: E402
from ground import Ground  # noqa: E402
from house import DEEP, House  # noqa: E402
from lod2 import loop, neighbours  # noqa: E402
from masks import layers  # noqa: E402

CELL = 256
SCALE = 50


def streets(line, file):
    rows = json.loads((ROOT / "src/paderborn" / file).read_text())["streets"]
    lines = [LineString(np.reshape(row[1:], (-1, 2)) / 10) for row in rows]
    return STRtree([line, *lines])


def open_walls(xyz, tri, normal, sky, quads):
    """Walls are shaded at their four corners only. An overhang right above the upper two
    would darken the whole wall, so measure them again without the relief."""
    scene = EmbreeScene()
    _mesh = TriangleMesh(scene, xyz, tri)
    corners = (np.asarray(quads)[:, None] + np.arange(4)).ravel()
    p = xyz[corners]
    centre = p.reshape(-1, 4, 3).mean(axis=1).repeat(4, axis=0)
    sky[corners] = occlusion(scene, p, normal[corners], normalize(centre - p))


def build(parts, ground, solids, line, roads_file="streets.json"):
    tree, roads = neighbours(solids), streets(line, roads_file)
    cells = defaultdict(list)
    for part in parts:
        cells[part.x // CELL, part.z // CELL].append(part)
    tiles, vertices, triangles, fronts, bottoms = [], [], [], [], []
    walls, solid = [], []
    offset = 0
    types = Counter()
    for (i, j), group in sorted(cells.items()):
        x, z = i * CELL + CELL // 2, j * CELL + CELL // 2
        info, pos, faces, coords, attributes = [], [], [], [], []
        count = 0
        for part in group:
            geo = House(part, ground, solids, tree, roads, line)
            if not geo.core:
                continue
            xyz = np.asarray(geo.xyz)
            local = np.rint((xyz - [x, 0, z]) * SCALE)
            assert np.max(np.abs(local)) < 32768
            tri = np.array(geo.core + geo.details, np.int32).reshape(-1, 3)
            a, b, c = local[tri.T]
            valid = np.any(np.cross(b - a, c - a) != 0, axis=1)
            core = 3 * int(valid[: len(geo.core) // 3].sum())
            if not core:
                continue
            index = tri[valid].ravel()
            data = np.asarray(geo.surfaces, dtype=np.uint32)
            bottom = np.zeros(len(xyz), bool)
            # Wall quads start with their two buried corners.
            for k in geo.quads:
                bottom[k : k + 2] = True
            data[bottom, 1] |= 128
            bottoms.append(bottom)
            info.append((part.x, part.z, len(xyz), core, len(index) - core, part.tier))
            pos.append(local.astype("<i2"))
            faces.append(index + count)
            # sunlight() samples only above the buried 5.25 m. A panel
            # below a bank has no such texels, even after quantization.
            for k in geo.fronts:
                if max(local[k + 2, 1], local[k + 3, 1]) > local[k, 1] + 5.25 * SCALE:
                    fronts.append(k + count + offset)
                else:
                    print(f"buried panel at {part.x}/{part.z}")
            walls.extend(k + count + offset for k in geo.quads)
            solid.append(np.arange(len(index) // 3) < core // 3)
            texture = np.asarray(geo.uv)
            # Tiles are laid out in metres by the shader and need no coordinates.
            texture[np.isin(data[:, 1], (1, 2, 3))] = 0
            coords.extend(texture.tolist())
            attributes.append(data)
            count += len(xyz)
            types[part.family] += 1
        if not info:
            continue
        uv = np.rint(np.array(coords) * 128)
        assert np.max(np.abs(uv)) < 32768
        data = np.vstack(attributes)
        assert data[:, 1:].max() <= 255
        elements, positions = np.concatenate(faces), np.vstack(pos)
        vertices.append((positions / SCALE + [x, 0, z]).astype("f4"))
        triangles.append(elements + offset)
        tiles.append((x, z, info, positions, uv.astype("<i2"), data, elements))
        offset += count
    xyz, tri = np.vstack(vertices), np.concatenate(triangles).reshape(-1, 3)
    print(dict(sorted(types.items())))
    print(f"{sum(len(t[2]) for t in tiles)} parts, {len(tiles)} tiles, {len(xyz)} vertices, {len(tri)} triangles", flush=True)
    assert DEEP == 6  # lighting.py lifts the buried corners by 6.35 m
    normal, sky, sun, atlas = illuminate(xyz, tri, fronts, np.concatenate(bottoms))
    open_walls(xyz, tri[np.concatenate(solid)], normal, sky, walls)
    # Steps of 5 % are invisible across a wall and save a tenth of the file.
    return tiles, np.round(normal * 42) / 42, np.round(sky * 20) / 20, sun, atlas


def pack(target, model):
    temp = target.with_suffix(".partial")
    write(temp, layers(), *model)
    # The shared writer favours speed. Pack the same bytes tighter for the download.
    data = gzip.decompress(temp.read_bytes())
    temp.write_bytes(gzip.compress(data, compresslevel=9, mtime=0))
    temp.replace(target)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path, help="lod2/, dop/, dom/, dgm/ and paderborn.osm.pbf, read only")
    parser.add_argument("work", type=Path, help="own folder with ground.bin from ground.mjs")
    parser.add_argument("--around", type=float, nargs=3, help="x z radius, a quick test bake")
    args = parser.parse_args()
    line = loop()
    solids = survey(args.cache, args.work / "lod2")
    parts = list(styles.parts(solids, line, styles.Aerial(args.cache / "dop")))
    target = args.work / ("probe.bin" if args.around else "stadt.bin")
    if args.around:
        a, b, r = args.around
        parts = [p for p in parts if (p.x - a) ** 2 + (p.z - b) ** 2 < r * r]
    pack(target, build(parts, Ground(args.work / "ground.bin"), solids, line))
    print(sha256(target.read_bytes()).hexdigest(), " paderborn/stadt.bin")
