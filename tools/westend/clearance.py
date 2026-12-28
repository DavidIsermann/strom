"""Plan-view clearance of every generated triangle, including alpha cards."""
import argparse
from pathlib import Path

import numpy as np
from shapely import (LineString, Point, Polygon, STRtree, convex_hull,
                     intersects, polygons, prepare)

from plan import ROOT, Crossings, read, streets


def audit(cache, folder):
    scene = read(folder / 'survey.json')
    route = np.array([[p['x'], p['z'], p['y']] for p in read(cache / 'course.json')['route']])
    distances = np.r_[0, np.cumsum(np.linalg.norm(np.diff(route, axis=0), axis=1))]
    axis = LineString(route[:, :2])
    cuts = Crossings()
    cuts.apply_file(str(cache / 'berlin-west.osm.pbf'), locations=True)
    props = [Point(p['x'], p['z']).buffer(p['radius']) for p in scene['props']]
    trees = [Point(x, z).buffer(r, quad_segs=6) for x, z, r in scene['plants']]
    paths = [LineString(w) if len(w) > 1 else Point(w[0]) for w in scene['walks']]
    walls = [Polygon(p['ring'], p['holes']).buffer(0)
             for p in read(cache / 'havelstadt-footprints.json')]
    offline = [Polygon(np.reshape(row[2:], (-1, 2)) * .1)
               for row in read(ROOT / 'src/havelstadt/lite.json')]
    roads = read(ROOT / 'src/eichkamp/streets.json')['paths']
    cars = [LineString(np.reshape(coords, (-1, 2)) * .1).buffer(width)
            for coords, width in zip(roads, [5.05, 3.54, 2.1, 2.1])]
    objects = {
        'walks': (paths, 1.2), 'lights': ([Point(*p) for p in scene['lights']], 1.2),
        'street furniture incl. parking': (props, .22), 'trees incl. root flares': (trees, 0),
        'LoD2': (walls, .02), 'lite': (offline, .02), 'traffic': (cars, .5),
        'OSM crossings': (cuts.lines, 0),
    }
    # Aprons touch the outside of the sidewalk. The source pavement is
    # quantized to 5 cm, the gate coordinates and apron depths to 1 cm.
    pavements = streets().buffer(-.035)
    corridor = axis.buffer(4.4)
    prepare(pavements)
    prepare(corridor)
    failed = False
    for mode in ('dgm', 'base'):
        points = np.concatenate([np.fromfile(folder / f'{mode}-{i}.f32', np.float32)
                                 for i in range(2)]).reshape(-1, 4, 3)[:, :, [0, 2]]
        # Also tests the projected edges of vertical/degenerate faces.
        hulls = convex_hull(polygons(points))
        def check(name, matches):
            nonlocal failed
            if len(matches):
                failed = True
                found = points[matches[:2], 0].tolist()
                print(mode, name, len(matches), 'hits, e.g.', found)

        check('pavement', np.flatnonzero(intersects(pavements, hulls)))
        check('corridor', np.flatnonzero(intersects(corridor, hulls)))
        for label, (items, needed) in objects.items():
            index = STRtree(items)
            pairs = index.query(hulls, predicate='dwithin', distance=needed)
            check(label, np.unique(pairs[0]))
        # Nearest segments include inner bends, not just the samples.
        segments = [LineString(route[i:i+2, :2]) for i in range(len(route)-1)]
        index = STRtree(segments)
        indices, offsets = index.query_nearest(hulls, return_distance=True, all_matches=False)
        s = distances[indices[1]]
        assert np.all(((16050 < s) & (s < 19120)) | ((21020 < s) & (s < 21920)))
        print(mode, len(hulls), 'quads, min. lateral distance', round(offsets.min(), 3))
    if failed:
        raise SystemExit(1)


if __name__ == '__main__':
    cli = argparse.ArgumentParser()
    cli.add_argument('cache', type=Path)
    cli.add_argument('folder', type=Path)
    audit(**vars(cli.parse_args()))
