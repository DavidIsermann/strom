"""Bake local ambient occlusion on the exact Three.js vertices. See README.md."""
from pathlib import Path
import json
from itertools import groupby
import subprocess

from embreex.mesh_construction import TriangleMesh
from embreex.rtcore_scene import EmbreeScene
import numpy as np

HERE = Path(__file__).resolve().parent
RAYS = 96
BATCH = 4096


def load_city():
    points, indices, normals, offsets, fronts = [], [], [], [0], []
    with subprocess.Popen(["node", "--experimental-strip-types", str(HERE / "mesh.mjs")],
                          stdout=subprocess.PIPE) as node:
        for record in node.stdout:
            xyz, triangles, normal, walls = json.loads(record)
            fronts.extend((len(points), k) for k in walls)
            points.append(np.asarray(xyz, np.float32).reshape(-1, 3))
            normals.append(np.asarray(normal, np.float32).reshape(-1, 3))
            indices.append(np.asarray(triangles, np.int32).reshape(-1, 3) + offsets[-1])
            offsets.append(offsets[-1] + len(xyz) // 3)
        if node.wait():
            raise RuntimeError("Cannot read city geometry")
    return np.vstack(points), np.vstack(indices), np.vstack(normals), offsets, fronts


def normalized(v):
    return v / np.maximum(1e-6, np.linalg.norm(v, axis=1, keepdims=True))


def trace(scene, points, indices, normals):
    # Start slightly inside each incident face, away from party walls and sharp corners.
    centers = points[indices].mean(axis=1)
    towards = np.zeros_like(points)
    for vertex in indices.T:
        np.add.at(towards, vertex, centers - points[vertex])
    origin = points + normals * 0.045 + normalized(towards) * 0.21
    origin[points[:, 1] < 0, 1] = 7.15
    # Cosine-weighted Fibonacci disc in each vertex's tangent frame.
    i = np.arange(RAYS, dtype=np.float32)
    r2 = (i + 0.5) / RAYS
    phi = i * 2.39996323
    disk = np.stack((np.sqrt(r2) * np.cos(phi), np.sqrt(r2) * np.sin(phi), np.sqrt(1 - r2)), axis=1)
    light = np.empty(len(points), np.float32)
    for start in range(0, len(points), BATCH):
        n = normals[start:start + BATCH]
        axis = np.zeros_like(n)
        axis[:, 1] = 1
        axis[np.abs(n[:, 1]) > 0.95] = (1, 0, 0)
        tangent = normalized(np.cross(axis, n))
        frames = np.stack((tangent, np.cross(n, tangent), n), axis=1)
        rays = (disk @ frames).reshape(-1, 3)
        origins = np.repeat(origin[start:start + BATCH], RAYS, axis=0)
        distances = scene.run(origins, rays, query="DISTANCE").reshape(-1, RAYS)
        # A nearby return under a cornice occludes more than a distant city block.
        visibility = 1 - np.exp(-distances / 19).mean(axis=1)
        light[start:start + BATCH] = np.clip(visibility, 0, 1)
    return light


def frontage(scene, points, normals, offsets, fronts):
    # Extra direct-light samples for the dressed facades only. Use the same southwest
    # sun as the terrain. 4 pixels/m, 12 deterministic soft-shadow samples per pixel.
    sun = np.array([-.8, .6, .6], np.float32)
    i = np.arange(12, dtype=np.float32)
    phi = i * 2.39996323
    radius = np.sqrt((i + .5) / len(i))
    jitter = np.stack((np.sin(phi), np.cos(phi), np.sin(phi) * .75), axis=1) * radius[:, None]
    patches = []
    for part, local in fronts:
        k = offsets[part] + local
        a, b, c, d = points[k:k + 4]
        n = normals[k]
        if n @ sun <= 0.1:
            continue
        width = int(np.ceil(np.linalg.norm(b - a) * 4)) + 1
        height = int(np.ceil(max(c[1], d[1]) * 4)) + 1
        u = np.linspace(.002, .998, width, dtype=np.float32)
        y = np.linspace(0, max(c[1], d[1]), height, dtype=np.float32)
        location = np.tile(a + (b - a) * u[:, None], (height, 1))
        location[:, 1] = np.repeat(y, width)
        mask = location[:, 1] >= 5
        samples = location[mask] + n * .059
        origins = (samples[:, None] + jitter[None, :] * .070).reshape(-1, 3)
        directions = np.tile(sun + jitter * .024, (len(samples), 1))
        distance = scene.run(origins, directions, query="DISTANCE").reshape(-1, len(i))
        visible = np.ones(len(mask), np.uint8) * 7
        visible[mask] = np.rint(7 * (distance > 110).mean(axis=1)).astype(np.uint8)
        if visible.min() == 7:
            continue
        # Run-length coding, up to 8 pixels at one of 8 levels per printable character.
        runs = []
        for value, group in groupby(visible.tobytes()):
            length = len(list(group))
            while length > 0:
                runs.append(chr(48 + 8 * (min(length, 8) - 1) + value))
                length -= 8
        patches.append(dict(part=part, vertex=local, w=width, h=height, data="".join(runs)))
    patches.sort(key=lambda p: -p["h"])
    dest = HERE.parents[1] / "src/city/fronts.json"
    dest.write_text("[\n" + ",\n".join(json.dumps(p, separators=(",", ":")) for p in patches) + "\n]\n")
    print(f"{len(patches)} detailed shadow maps, {dest.stat().st_size} bytes")


if __name__ == "__main__":
    points, indices, normals, offsets, fronts = load_city()
    scene = EmbreeScene()
    mesh = TriangleMesh(scene, points, indices)
    frontage(scene, points, normals, offsets, fronts)
    print(f"{len(points)} vertices, {len(indices)} triangles, {len(points) * RAYS} rays", flush=True)
    light = trace(scene, points, indices, normals)
    # One printable character per vertex. JSON escapes backslashes.
    encoded = (48 + np.rint(light * 63).astype(np.uint8)).tobytes().decode("ascii")
    rows = (json.dumps(encoded[a:b]) for a, b in zip(offsets, offsets[1:]))
    dest = HERE.parents[1] / "src/city/occlusion.json"
    dest.write_text("[\n" + ",\n".join(rows) + "\n]\n", encoding="utf-8")
    print(f"{dest.stat().st_size} bytes, average visibility {light.mean():.3f}")
