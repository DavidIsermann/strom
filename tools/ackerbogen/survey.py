"""Rebuild the small field plan from the local public OSM extract, never at runtime."""

# Geodata © OpenStreetMap contributors (ODbL 1.0), see src/ackerbogen/README.md.
import json
import os
from pathlib import Path
import subprocess

os.environ.update(OSMIUM_POOL_THREADS="1", OPENBLAS_NUM_THREADS="1", OMP_NUM_THREADS="1")
import numpy as np
import osmium
import shapely as sh

# OSM way, crop, bearing of rows in x/z (checked against NRW DOP), optional
# crosscut. The aerial survey shows multiple crops sharing a single OSM outline.
plan = [
    (1552714834, 'green', 86),
    (1552392701, 'wheat', 86, 6415),
    (1552392701, 'cut', 86, -6415),
    (1552392698, 'cut', 86, 6404),
    (1552392698, 'wheat', 86, -6404),
    (1552392699, 'green', 53),
    (1552392695, 'wheat', 51, 6204),
    (1552392695, 'green', 51, -6204),
    (1552392692, 'wheat', 60),
    (1552392693, 'green', 60),
    (1552392685, 'wheat', -36),
    (90432233, 'green', -34),
    (1552646258, 'green', 44),
    (1552383070, 'cut', 61),
    (1552383069, 'wheat', 60, 4225),
    (1552383069, 'green', -31, -4225),
    (693566896, 'green', -64),
]


# Where an OSM outline covers more than one crop, follow the diagonal
# joins of the colour bands in the aerial photograph.
def division(key, cut):
    x = -abs(cut)
    z, slope = {
        1552392701: (-13848, 0.091),
        1552392698: (-13812, 0.076),
        1552392695: (-13300, 0.79),
        1552383069: (-12045, 0.55),
    }[key]
    a = (x - 700 * slope, z - 700)
    b = (x + 700 * slope, z + 700)
    side = -1800 if cut > 0 else 1800
    return sh.Polygon([a, b, (b[0] + side, b[1]), (a[0] + side, a[1])])


def area(points):
    return sh.Polygon([(-x, -z) for x, z in points])


def parcels():
    source = str(Path.home() / '.cache/fernkurs/local.pbf')
    keys = {p[0] for p in plan}
    plots = {}
    for w in osmium.FileProcessor(source).with_locations():
        if w.is_way() and w.id in keys:
            plots[w.id] = sh.Polygon(
                [((n.lon - 6.77) * 69700, (51.23 - n.lat) * 111250) for n in w.nodes]
            )
    return plots


def survey(plots):
    data = json.loads(subprocess.check_output(['node', 'tools/ackerbogen/route.mjs']))
    road = np.asarray(data['road'])

    def ribbon(start, end, side, width):
        band = road[start - 19400 : end - 19399]
        at = band[:, :2]
        normal = np.stack([-band[:, 3], band[:, 2]], axis=1)
        return sh.Polygon([*at, *(at + side * normal * width)[::-1]]).buffer(0)

    axis = sh.LineString(road[:, :2])
    protect = [
        axis.buffer(5.2),
        *[sh.LineString(pts).buffer(w / 2 + 2.1) for w, pts in data['paths']],
        # Fence runs, trailer turning space, straw, shelter and paddock.
        ribbon(19618, 19792, -1, 8.5),
        ribbon(19886, 20055, 1, 8.5),
        area([(6483, 13817), (6481, 13793), (6440, 13791), (6436, 13817)]),
        ribbon(20125, 20364, -1, 62),
        ribbon(20360, 20405, -1, 7.5),
        ribbon(20404, 20433, -1, 22),
        ribbon(20432, 20542, -1, 7.7),
        ribbon(20541, 20920, 1, 10.6),
        ribbon(20922, 21658, -1, 19.5),
        # Dry side only. Allow for the foot of the levee.
        ribbon(21930, 23530, -1, 23.5),
        ribbon(23530, 24000, -1, 37),
        # Keep out of the junctions and the farm yards.
        sh.box(-7500, -14500, -6794, -13200),
        sh.box(-6400, -14200, -6100, -14053),
        sh.box(-6143, -13177, -6040, -13070),
        sh.box(-4705, -12274, -4580, -12175),
    ]
    assets = Path(os.environ.get('STROM_ASSETS', Path.home() / '.cache/strom-assets'))
    for file in [Path('src/nordgruen/sites.csv'), assets / 'nordgruen/groves.csv']:
        for row in file.read_text().splitlines()[1:]:
            x, z, *_ = row.split(',')
            p = sh.Point(float(x), float(z))
            if -7200 < p.x < -3300 and -14400 < p.y < -11200 and p.distance(axis) < 120:
                protect.append(p.buffer(4))
    region = axis.buffer(103).difference(sh.union_all(protect))
    result = []
    for key, crop, angle, *cut in plan:
        field = plots[key].intersection(region)
        if cut:
            field = field.intersection(division(key, cut[0]))
        # Trim tiny remnants and inset to leave room for the leaning ears.
        for shape in sh.get_parts(field.buffer(-4).buffer(2.8, quad_segs=2).simplify(.69)):
            if shape.area < 1100:
                continue
            if key == 1552392698 and shape.centroid.y < -13800:
                continue
            if shape.interiors:
                raise ValueError(f'Field {key} has a hole. Split the ring before export.')
            ring = list(shape.exterior.coords)[:-1]
            if shape.exterior.is_ccw:
                ring.reverse()
            points = [round(u, 1) for p in ring for u in p]
            result.append([key, crop, angle, *points])
    return result


if __name__ == '__main__':
    outlines = survey(parcels())
    csv = ''.join(','.join(map(str, row)) + '\n' for row in outlines)
    Path('src/ackerbogen/fields.csv').write_text(csv)
