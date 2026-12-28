"""Cosine-weighted sky visibility and a packed directional-light atlas."""

import numpy as np
from embreex.mesh_construction import TriangleMesh
from embreex.rtcore_scene import EmbreeScene


def normalize(values):
    return values / np.maximum(1e-8, np.linalg.norm(values, axis=-1, keepdims=True))


def occlusion(scene, points, normals, push, rays=48):
    i = np.arange(rays, dtype=np.float32)
    r = np.sqrt((i + 0.5) / rays)
    phi = i * 2.39996323
    disk = np.stack((r * np.cos(phi), r * np.sin(phi), np.sqrt(1 - r * r)), axis=-1)
    result = np.empty(len(points), np.float32)
    for start in range(0, len(points), 4096):
        sl = slice(start, start + 4096)
        n = normals[sl]
        reference = np.zeros_like(n)
        reference[:, 1] = 1
        reference[np.abs(n[:, 1]) > 0.95] = (1, 0, 0)
        tangent = normalize(np.cross(reference, n))
        frame = np.stack((tangent, np.cross(n, tangent), n), axis=1)
        directions = (disk @ frame).reshape(-1, 3)
        origin = np.repeat(points[sl] + n * 0.055 + push[sl] * 0.16, rays, axis=0)
        hit = scene.run(origin, directions, query="DISTANCE").reshape(-1, rays)
        result[sl] = 1 - np.exp(-hit / 15).mean(axis=1)
    return result


def sunlight(scene, points, normals, fronts):
    sun = np.array([-0.88, 0.62, 0.59], np.float32)
    i = np.arange(8, dtype=np.float32)
    r = np.sqrt((i + 0.5) / len(i))
    jitter = np.stack((np.cos(i * 2.4), np.sin(i * 2.4), np.cos(i * 2.4) * 0.7), axis=1) * r[:, None]
    patches = []
    for k in fronts:
        n = normals[k]
        if n @ sun <= 0.04:
            continue
        a, b, c, d = points[k : k + 4]
        width = min(512, int(np.ceil(np.linalg.norm(b - a) * 3)) + 1)
        height = int(np.ceil((max(c[1], d[1]) - a[1]) * 3)) + 1
        u = np.linspace(0.002, 0.998, width, dtype=np.float32)
        y = np.linspace(a[1], max(c[1], d[1]), height, dtype=np.float32)
        samples = np.tile(a + (b - a) * u[:, None], (height, 1))
        samples[:, 1] = np.repeat(y, width)
        mask = samples[:, 1] > a[1] + 5.25
        origins = (samples[mask, None] + n * 0.065 + jitter * 0.069).reshape(-1, 3)
        rays = np.tile(sun + jitter * 0.021, (mask.sum(), 1))
        hits = scene.run(origins, rays, query="DISTANCE").reshape(-1, len(i))
        if hits.min() < 125:
            texels = np.full(len(samples), 255, np.uint8)
            texels[mask] = np.round(255 * (hits > 125).mean(axis=1)).astype(np.uint8)
            patches.append((k, texels.reshape(height, width)))
    patches.sort(key=lambda p: -p[1].shape[0])
    size = 1024
    while sum(image.size for _, image in patches) > size * size * 0.8:
        size += 256
    uv = np.zeros((len(points), 2), np.int16)
    atlas = np.full((size, size), 255, np.uint8)
    x, y, row = 1, 1, 0
    for k, image in patches:
        h, w = image.shape
        if x + w > size:
            x, y, row = 1, y + row, 0
        if y + h > size:
            raise ValueError("Sunlight atlas overflow")
        atlas[y : y + h, x : x + w] = image
        top = points[k + 2 : k + 4, 1] - points[k, 1]
        high = y + (h - 1) * top / top.max()
        uv[k : k + 4] = [(x, y), (x + w - 1, y), (x + w - 1, high[0]), (x, high[1])]
        x += w
        row = max(row, h)
    print(f"{len(patches)} light patches in {size}²", flush=True)
    return uv, atlas


def illuminate(points, triangles, fronts, bottom):
    scene = EmbreeScene()
    _mesh = TriangleMesh(scene, points, triangles)
    normals = np.zeros_like(points)
    push = np.zeros_like(points)
    a, b, c = points[triangles.T]
    areas = np.cross(b - a, c - a)
    center = (a + b + c) / 3
    for k in triangles.T:
        np.add.at(normals, k, areas)
        np.add.at(push, k, center - points[k])
    normals = normalize(normals)
    normals[~np.any(normals, axis=1)] = [0, 1, 0]
    uv, atlas = sunlight(scene, points, normals, fronts)
    # The 6 m plinth buried in terrain is only for closing walls. Sample its
    # lower vertices just above grade so ambient shading survives on slopes.
    points[bottom, 1] += 6.35
    sky = occlusion(scene, points, normals, normalize(push))
    print(f"Average visibility {sky.mean():.3f}", flush=True)
    return normals, sky, uv, atlas
