"""Rebuild the AVUS strips from the same Berlin extract as the Havel circuit."""
import argparse
import sys
from pathlib import Path

import numpy as np
import osmium
from PIL import Image
from scipy.ndimage import gaussian_filter1d

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools/havel-course'))
from generate import CACHE, CRS, project, terrain

SOUTH = (81629713, 1335624156, 313175263, 313175262, 4480601, 81629715,
         313175255, 313175261, 22874346, 22874345, 13237412, 13237448)
NORTH = (313175264, 92093071, 4480599, 313175260, 313175251, 22874347,
         22874348, 13237352, 13237376, 23549857)
RAMP = (1304839680, 4388960, 669540659, 120232799, 313175265)
GANTRIES = (1304841513, 1304841512, 1304839682, 1304839683, 1304839681, 1304839677, 1304839678)
TARGET = ROOT / 'src/avus/survey.ts'


def edge_cover(centres, right):
    """Fraction of tree cover on 9 m shoulders, in 18 m runs.

    Berliner Umweltatlas 2020, same WMS palette and tiles as Grunewald.
    Canopy is only a proxy for the density of the understorey.
    """
    offsets = np.r_[16:25, -24:-15]
    pts = (centres[:6264, None, :] + offsets[None, :, None] * right).reshape(-1, 2)
    east, north = CRS.transform(13.25 + pts[:, 0]/67900, 52.49 - pts[:, 1]/111270,
                                direction='INVERSE')
    x, y = east.astype(int), north.astype(int)
    tiles = np.column_stack((x//2000, y//2000))
    tree = np.zeros(len(x), bool)
    for i, j in np.unique(tiles, axis=0):
        mask = (x//2000 == i) & (y//2000 == j)
        file = CACHE.parent / 'grunewald' / f'{i*2000}_{j*2000}.png'
        with Image.open(file) as img:
            red = np.asarray(img.convert('RGB'))[1999-y[mask]%2000, x[mask]%2000, 0]
        tree[mask] = np.isin(red, [85, 76, 56, 112, 38, 125, 137])
    return tree.reshape(-1, 18, 2, 9).mean(axis=(1, 3))


def build():
    ids = set(SOUTH + NORTH + RAMP + GANTRIES)
    stream = (osmium.FileProcessor(CACHE / 'berlin-west.osm.pbf').with_locations()
              .with_filter(osmium.filter.EntityFilter(osmium.osm.WAY))
              .with_filter(osmium.filter.IdFilter(ids)))
    ways = {}
    for way in stream:
        if way.id in GANTRIES:
            assert way.tags.get('man_made') == 'gantry'
        elif way.id not in RAMP:
            assert way.tags.get('name') == 'AVUS'
            assert way.tags.get('lanes') in ('2', '3')
        ways[way.id] = np.array([project(node) for node in way.nodes])

    def chain(group, direction=1):
        pieces = [ways[i][::direction] for i in group]
        for a, b in zip(pieces, pieces[1:]):
            assert np.array_equal(a[-1], b[0])
        return np.vstack([part[:-1] for part in pieces] + [pieces[-1][-1:]])

    south, north = chain(SOUTH), chain(NORTH, -1)
    start = south[0]
    axis = south[-1] - start
    axis /= np.linalg.norm(axis)
    right = np.array([-axis[1], axis[0]])

    def uv(xz):
        return (xz - start) @ np.column_stack((axis, right))

    # One common station along the chord. The two carriageways have
    # different node spacings and different OSM placement conventions.
    u = np.arange(6272)
    a, b = [np.interp(u, *uv(line).T) for line in (south, north)]
    assert 10 < np.min(a - b) < np.max(a - b) < 20
    mid = gaussian_filter1d((a + b) / 2, 27, mode='nearest')
    samples = start + u[:, None, None] * axis + (mid[:, None, None] +
              np.array([-10, -7, -4, 4, 7, 10])[None, :, None]) * right
    y = terrain(CACHE / 'dgm', samples.reshape((-1, 2))).reshape((-1, 6))
    # Reconstruct the high edge, omitting the centre barrier and the
    # interpolated holes over Hüttenweg, Forstweg and Fischerhüttenweg.
    crown = np.median(y, axis=1) + .145
    bad = u < 9
    for lo, hi in [(2256, 2320), (3324, 3382), (4464, 4511)]:
        bad |= (u >= lo) & (u <= hi)
    crown = gaussian_filter1d(np.interp(u, u[~bad], crown[~bad]), 9)
    assert np.abs(np.diff(crown)).max() < .05

    def series(name, data):
        values = np.rint(data[:6247:18] * 100).astype(int).tolist()
        lines = [','.join(map(str, values[k:k+18])) for k in range(0, len(values), 18)]
        return '// prettier-ignore\nexport const ' + name + ' = [\n  ' + ',\n  '.join(lines) + ',\n]\n'

    def pairs(name, data):
        lines = [f'[{a:.1f}, {b:.1f}]' for a, b in data]
        return '// prettier-ignore\nexport const ' + name + ' = [\n  ' + ',\n  '.join(lines) + ',\n]\n'

    text = ('// tools/avus/generate.py · © OpenStreetMap contributors (ODbL 1.0), Berlin DGM1.\n'
            f'export const x0 = {start[0]:.5f},\n  z0 = {start[1]:.5f}\n'
            f'export const dx = {axis[0]:.10f},\n  dz = {axis[1]:.10f}\n\n')
    text += series('medianCm', mid) + series('crestCm', crown)
    text += pairs('slip', uv(chain(RAMP)))
    signs = []
    for key in GANTRIES:
        station, r = uv(ways[key]).mean(axis=0)
        signs.append([station, np.sign(r-mid[round(station)])])
    cover = edge_cover(start + u[:, None]*axis + mid[:, None]*right, right)
    for name, fractions in zip(('nearCover', 'farCover'), cover.T):
        digits = ''.join(f'{round(f*15):x}' for f in fractions)
        text += f"// prettier-ignore\nexport const {name} = '{digits}'\n"
    return text + pairs('gantries', signs)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    if parser.parse_args().check:
        if TARGET.read_text() != build():
            raise SystemExit('Rebuild src/avus/survey.ts')
    else:
        TARGET.write_text(build())
