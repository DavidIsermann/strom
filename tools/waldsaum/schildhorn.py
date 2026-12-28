# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pyproj>=3.7", "shapely==2.2.0"]
# ///
"""Kerbs, posts and signs at the mouth of Straße am Schildhorn.

Reads the municipal road survey (Straßenbefahrung Berlin, dl-de/zero-2-0) and
writes src/waldsaum/schildhornSurvey.ts in the local frame of the round.
"""
import json
import sys
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np
from pyproj import Transformer
from shapely import LineString, Point
from shapely.ops import substring

WFS = 'https://gdi.berlin.de/services/wfs/strassenbefahrung?'
BOX = '377640,5817460,377900,5817780,EPSG:25833'
FROM, TO = 13483, 13598  # posts. Both rows end at the mouth.

# Read off the municipal aerial photograph TrueDOP 2024 (dl-de/zero-2-0) as
# (course metre, offset). The southern walk moves out by up to 0.8 m between
# 13530 and 13552, since the road in the game is wider than the real one.
WALKS = [
    ('tar', 1.9, [(13487, -8.6), (13524, -8.5), (13533, -8.1), (13541, -7.8), (13549, -7.8),
                  (13553.5, -8.3), (13556.4, -9.8)]),
    ('tar', 1.7, [(13571.9, -11.3), (13575, -10.2), (13578, -10.1), (13582.5, -10.05),
                  (13589.5, -10.3), (13597, -9.7), (13608, -8.6)]),
]

# The paved one behind the northern kerb, straight from the picture (EPSG:25833).
PAVED = [(377784.7, 5817632.8), (377780.4, 5817629.5), (377776.2, 5817626.0),
         (377768.9, 5817618.8), (377765.7, 5817611.8), (377762.3, 5817605.1)]


def main(cache):
    route = json.loads((cache / 'course.json').read_text())['route']
    xyz = np.array([[p['x'], p['y'], p['z']] for p in route])
    metres = np.r_[0, np.cumsum(np.linalg.norm(np.diff(xyz, axis=0), axis=1))]
    near = (metres > 13100) & (metres < 13700)
    m, xz = metres[near], xyz[near][:, [0, 2]]
    axis = np.gradient(xz, axis=0)
    axis /= np.linalg.norm(axis, axis=1)[:, None]

    def at(s, r):
        p = np.array([np.interp(s, m, xz[:, k]) for k in (0, 1)])
        f = np.array([np.interp(s, m, axis[:, k]) for k in (0, 1)])
        f /= np.linalg.norm(f)
        return p + r * np.array([-f[1], f[0]])

    def locate(p):
        s = m[np.argmin(((xz - p) ** 2).sum(1))]
        for _ in range(8):
            s += (p - at(s, 0)) @ (at(s + .1, 0) - at(s - .1, 0)) / .2
        side = at(s, 1) - at(s, 0)
        return float(s), float((p - at(s, 0)) @ side)

    wgs = Transformer.from_crs(25833, 4326, always_xy=True)

    def local(utm):
        lon, lat = wgs.transform(*np.array(utm).T)
        return np.c_[(lon - 13.25) * 67900, (52.49 - lat) * 111270]

    def layer(name):
        query = dict(service='WFS', version='2.0.0', request='GetFeature',
                     typeNames='strassenbefahrung:' + name, bbox=BOX, srsName='EPSG:25833',
                     outputFormat='application/json', count=2000)
        with urllib.request.urlopen(WFS + urllib.parse.urlencode(query), timeout=60) as reply:
            for item in json.load(reply)['features']:
                c = item['geometry']['coordinates']
                while isinstance(c[0], list) and isinstance(c[0][0], list):
                    c = c[0]
                yield item['properties'], local(np.array(c if isinstance(c[0], list) else [c])[:, :2])

    # Join the surveyed pieces into one line per bank, from the road inwards.
    kerbs = [(locate(line[0]), locate(line[-1]), line) for _, line in layer('bd_bordstein')]

    def bank(*spans):
        run = []
        for start, end in spans:
            for a, b, line in kerbs:
                if np.allclose(a, start, atol=.9) and np.allclose(b, end, atol=.9):
                    run.extend(line)
                elif np.allclose(b, start, atol=.9) and np.allclose(a, end, atol=.9):
                    run.extend(line[::-1])
        return LineString(run)

    north = bank(((13575.8, -7.2), (13568.3, -12.9)), ((13568.3, -12.9), (13565.2, -20.2)),
                 ((13565.2, -20.2), (13558.3, -30.5)), ((13558.3, -30.5), (13529.8, -52.8)))
    south = bank(((13131.9, -4.6), (13559.7, -11.4)), ((13559.7, -11.4), (13556.8, -24.1)),
                 ((13556.8, -24.1), (13546.8, -31.4)), ((13546.8, -31.4), (13524.9, -36.1)))

    def cut(line, *corners):
        """Matching stations: the road, the throat, the paving seam, the end."""
        where = [line.project(Point(at(*p))) for p in corners]
        return [substring(line, a, b) for a, b in zip(where, where[1:])]

    left = cut(south, (13557.25, -7.6), (13559.7, -11.4), (13555.7, -25.6), (13543.5, -32.7))
    right = cut(north, (13575.2, -7.6), (13568.3, -12.9), (13559, -29.7), (13548.5, -41))
    mouth = []
    for k, (a, b) in enumerate(zip(left, right)):
        n = [9, 14, 11][k]
        for i in range(0 if k == 0 else 1, n + 1):
            mouth.append([*a.interpolate(i / n, normalized=True).coords[0],
                          *b.interpolate(i / n, normalized=True).coords[0]])

    posts = []
    for _, line in layer('av_poller'):
        s, r = locate(line[0])
        if not FROM < s < TO or r < -9 or 13574 < s < 13579:
            continue
        # Stand 30 cm behind the wider shoulder, on the right outside the
        # corridor of the camera.
        posts.append((s, min(r, -6.95) if r < 0 else 3.78))
    posts.sort()
    signs = []
    for props, line in layer('aa_verkehrszeichen'):
        s, r = locate(line[0])
        if 13530 < s < 13600:
            signs.append((s, r if r < 0 else 3.9, props['vkz_zeiche']))
    signs.sort()

    def number(x):
        if isinstance(x, (list, tuple, np.ndarray)):
            return '[' + ','.join(map(number, x)) + ']'
        return repr(x) if isinstance(x, str) else f'{float(x):.2f}'.rstrip('0').rstrip('.')

    tables = {
        'mouth': ('[sx: number, sz: number, nx: number, nz: number][]', mouth),
        'walks': ('[bed: Bed, width: number, ...axis: Point[]][]',
                  [[bed, w, *(at(*p) for p in line)] for bed, w, line in WALKS]
                  + [['grit', 2, *local(PAVED)]]),
        'posts': ('Point[]', [at(*p) for p in posts]),
        'signs': ('[code: string, s: number, x: number, z: number][]',
                  [[code, s, *at(s, r)] for s, r, code in signs]),
    }
    with (Path(__file__).resolve().parents[2] / 'src/waldsaum/schildhornSurvey.ts').open('w') as f:
        print('// Geoportal Berlin, Straßenbefahrung 2014 and TrueDOP 2024 (dl-de/zero-2-0).', file=f)
        print('// Fitted to the round by tools/waldsaum/schildhorn.py. Metres, east and south.', file=f)
        print("import type { Bed, Point } from './types'", file=f)
        for name, (kind, rows) in tables.items():
            print(f'\n// prettier-ignore\nexport const {name}: {kind} = [', file=f)
            for row in rows:
                print('  ' + number(row) + ',', file=f)
            print(']', file=f)
    print(len(mouth), 'rows,', len(posts), 'posts,', signs)
    print('name sign', locate(np.array([-3414.58, -553.57])), 'heading', at(13558, 0) - at(13557, 0))


if __name__ == '__main__':
    main(Path(sys.argv[1]))
