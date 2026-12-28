"""Build complete ASTC 4x4 mip chains for the optional Metal texture path.

Requires the Arm astcenc CLI, NumPy and Pillow. No binary data goes in Git.
"""
import argparse
from pathlib import Path
import struct
import subprocess
import tempfile

import numpy as np
from PIL import Image


def transfer(u):
    return np.where(u <= .04045, u / 12.92, ((u+.055) / 1.055)**2.4)


def srgb(u):
    return np.where(u <= .0031308, u * 12.92, u**(1/2.4)*1.055 - .055)


def reduce_level(img, normal):
    """Filter colour in linear light and renormalise tangent-space normals."""
    values = np.asarray(img, dtype=np.float32) / 255.
    values = values*2-1 if normal else transfer(values)
    size = img.width // 2
    means = values.reshape(size, 2, size, 2, 3).mean(axis=(1,3))
    if normal:
        norm = np.maximum(1e-6, np.linalg.norm(means, axis=2, keepdims=True))
        means = .5 + .5 * means / norm
    else:
        means = srgb(means)
    return Image.fromarray(np.uint8(np.clip(np.round(means*255), 0, 255)))


def encode(path, out, encoder, quality, workers):
    normal = '-normal' in path.name
    # Match the Y-flip applied by TextureLoader in WebGL.
    img = Image.open(path).convert('RGB').transpose(Image.Transpose.FLIP_TOP_BOTTOM)
    if img.size != (2048, 2048):
        raise ValueError(f'Unexpected dimensions {img.size}')
    packed = bytearray(struct.pack('<4sHBB', b'RBA1', img.width, int(normal), 4))
    with tempfile.TemporaryDirectory() as work:
        source, target = Path(work)/'input.png', Path(work)/'texture.astc'
        while True:
            img.save(source, compress_level=1)
            subprocess.run([encoder, '-cl' if normal else '-cs', str(source), str(target),
                            '4x4', '-'+quality, '-silent', '-j', str(workers)], check=True)
            data = target.read_bytes()
            # astcenc emits a 16-byte header followed by 128-bit blocks.
            if (data[:7] != bytes.fromhex('13aba15c040401')
                    or len(data)-16 != ((img.width+3)//4)**2 * 16):
                raise ValueError('Unexpected ASTC block count')
            packed += data[16:]
            if img.width == 1:
                break
            img = reduce_level(img, normal)
    dest = out / (path.stem + '-astc.bin')
    dest.write_bytes(packed)
    print(dest, len(packed), flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('quay', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('--encoder', default='astcenc')
    parser.add_argument('--quality', default='medium', choices=['fast', 'medium', 'thorough'])
    parser.add_argument('--jobs', default=2, type=int)
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    for surface in ('basalt', 'masonry', 'setts'):
        for suffix in ('', '-normal'):
            encode(args.quay / (surface + suffix + '.webp'), args.out, args.encoder, args.quality, args.jobs)
