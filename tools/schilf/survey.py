# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "shapely==2.2.0", "osmium==4.4.0", "pyproj==3.8.0"]
# ///
"""Small permitted planting discs from the public shoreline and the assembled scene.

OSM data © OpenStreetMap contributors, ODbL 1.0. See README.md.
"""
import argparse
import json
import sys
from pathlib import Path
from random import Random

import numpy as np
import osmium
import shapely as sh

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools/havelwind'))
from generate import survey
from sightlines import WINDOWS

TARGET = ROOT / 'src/schilf/banks.json'


def banks(pbf):
    water, _ = survey(pbf)
    # Keep beach polygons and reed beds separate even where both share
    # their full inner edge with the outline of the Havel.
    reeds, hard = {}, []
    tags = osmium.filter.TagFilter(
        ('natural', 'beach'), ('wetland', 'reedbed'), ('amenity', 'parking'),
        ('highway', 'service'), ('highway', 'track'), ('highway', 'footway'),
        ('highway', 'path'), ('highway', 'steps'), ('man_made', 'pier'),
    )
    ways = osmium.FileProcessor(pbf).with_locations().with_filter(
        osmium.filter.EntityFilter(osmium.osm.WAY)).with_filter(tags)
    for way in ways:
        if not way.nodes[0].location.valid():
            continue
        a = way.nodes[0]
        if not (13.18 < a.lon < 13.221 and 52.45 < a.lat < 52.516):
            continue
        points = [((p.lon - 13.25)*67900, (52.49 - p.lat)*111270)
                  for p in way.nodes if p.location.valid()]
        if len(points) < 2:
            continue
        if way.tags.get('wetland') == 'reedbed':
            reeds[way.id] = sh.Polygon(points)
        elif way.is_closed() and ('natural' in way.tags or 'amenity' in way.tags):
            hard.append(sh.Polygon(points).buffer(.48))
        else:
            width = 2.4 if way.tags.get('highway') in ('service', 'track') else 1.45
            hard.append(sh.LineString(points).buffer(width))
    assert {220388458, 220388464, 570245809, 570245810} <= reeds.keys()
    return water, sh.union_all(list(reeds.values())), hard


def harbour(axes, lanes):
    for _, rows in axes:
        for x, z, u, v, left, right in rows:
            a = np.array([x, z])
            delta = np.array([u, v]) - a
            yield sh.LineString([a, a+delta]).buffer(2.5)
            normal = np.array([-delta[1], delta[0]]) / np.linalg.norm(delta)
            for side, slots in [(-1, left), (1, right)]:
                for i, boat in enumerate(slots):
                    if boat != '-':
                        root = a + delta * ((i + .5)/len(slots))
                        yield sh.LineString([root, root+normal*side*12.5]).buffer(2.35)
    for kind, x, z, u, v, radius, *_ in lanes:
        width = dict(ferry=8, sail=9, skiff=7, salon=86)[kind]
        yield sh.LineString([(x, z), (u, v)]).buffer(radius+width)


def layout(cache, scene):
    route = json.loads((cache / 'course.json').read_text())['route']
    line = np.array([[p['x'], p['z'], p['y']] for p in route])
    arc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
    horizontal = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line[:, :2], axis=0), axis=1))]
    course = sh.LineString(line[:, :2])
    water, reed, excluded = banks(cache / 'berlin-west.osm.pbf')
    houses = [sh.Polygon(h['ring'], h['holes']).buffer(1.6)
              for h in json.loads((cache / 'havelstadt-footprints.json').read_text())
              if h['x'] < -2100]
    excluded.extend(houses)
    buildings = sh.STRtree(houses)
    excluded.extend(harbour(scene['harbours'], scene['lanes']))
    # More than five metres from the *outside* of the rendered shoulder.
    # The low Waldgrund herbs already occupy the first 5.5–8 m there.
    excluded.append(course.buffer(12.25))
    for p in scene['obstacles']:
        if p['x'] < -2120:
            excluded.append(sh.Point(p['x'], p['z']).buffer(p['radius']+.21))
    for tree in scene['trees']:
        r = (tree['height']*1.25+.6 if tree['species'] == 'S'
             else tree['diameter']*.86+.22)
        excluded.append(sh.Point(tree['x'], tree['z']).buffer(r))
    # Preserve the ferry approach, including the unmapped end of the ramp.
    excluded.append(sh.LineString([(-3724, 2494), (-3706, 2496), (-3631, 2525)]).buffer(4))
    # Reserve the bridge, the Fisheries Office's quay and both driveways.
    # Leave space for the narrow patch of green between bridge and basin.
    excluded.append(sh.box(-2420, -2170, -2300, -2113))
    excluded.append(sh.box(-2380, -2242, -2320, -2184))
    obstacles = sh.STRtree(excluded)
    views = sh.STRtree([sh.LineString([course.interpolate(np.interp(m, arc, horizontal)), (x, z)])
                        for m, x, z, _ in WINDOWS])
    sh.prepare(water)
    sh.prepare(reed)
    rng = Random(1073)
    discs = []

    def roadside(m):
        h = np.interp(m, arc, horizontal)
        p = np.array(course.interpolate(h).coords[0])
        dx, dz = (np.array(course.interpolate(h+2).coords[0])-course.interpolate(h-2).coords[0])/4
        return p, np.array([dz, -dx])

    def add(xy, kind, size):
        # Quantize first. The radius covers the whole stand, down to
        # the last flexing blade, rather than just its central point.
        x, z = np.rint(10*xy).astype(int).tolist()
        p = sh.Point(x/10, z/10)
        h = course.project(p)
        m = np.interp(h, horizontal, arc)
        if not (8100 < m < 10150 or 13400 < m < 15832):
            return
        if not any(len(buildings.query(sh.LineString([p, course.interpolate(h-d)]),
                                       predicate='intersects')) == 0 for d in (45, 0, 100)):
            return
        radius = min(size, p.distance(obstacles.geometries[obstacles.nearest(p)])-.12)
        if m < 15150:
            radius = min(radius, p.distance(course)-14.5)
        if kind in (0, 1, 3):
            radius = min(radius, p.distance(views.geometries[views.nearest(p)])-2.25)
        if radius >= (1.3 if kind == 3 else .98):
            discs.append([x, z, int(10*radius), kind])

    # The shallow band is discontinuous even in a mapped reed bed.
    # Beds are denser on the sheltered sides of Lieper Bucht and Schildhorn.
    limit = course.buffer(112)
    for bank in sh.get_parts(water.boundary.intersection(limit)):
        if bank.length < 6:
            continue
        for t in np.arange(2, bank.length-1, 3.25):
            p = bank.interpolate(t)
            q = course.interpolate(course.project(p))
            if p.distance(q) > 102:
                continue
            c = np.array(p.coords[0])
            tangent = np.array(bank.interpolate(t+1).coords[0])-bank.interpolate(t-1).coords[0]
            n = np.array([-tangent[1], tangent[0]]) / np.linalg.norm(tangent)
            if water.contains(sh.Point(c+n)):
                n = -n
            mapped = reed.distance(p) < 4
            pulse = np.sin(t*.29) + .61*np.sin(t*.103+2)
            if pulse + rng.uniform(-.48, .48) > (-.76 if mapped else .46):
                add(c+n*rng.uniform(-.8, .25), int(mapped), rng.uniform(2.1, 3.45))
                if mapped and rng.random() < .18:
                    add(c-2.2*n, 4, 1.5)
            if rng.random() < (.55 if mapped else .32):
                add(c+n*rng.uniform(1.8, 4.7), 2, rng.uniform(2, 3.85))
            if rng.random() < (.18 if mapped else .09):
                add(c+n*rng.uniform(2, 7), 3, 2.6)

    # Open ground under the crowns. Follow the road instead of continuing
    # bank normals through paths, beaches or the inside of a tight bend.
    for a, b in [(8310, 10090), (13580, 15520), (15655, 15825)]:
        for m in np.arange(a, b, 4.7):
            p, n = roadside(m)
            for u in (18, 24, 31, 39, 49):
                if rng.random() > (.68 if u < 29 else .39):
                    continue
                q = p+n*(u+rng.uniform(-2.2, 3.3))
                d = sh.Point(q).distance(water)
                if 3 < d < 56:
                    willow = rng.random() < (.038 if d > 15 else .12)
                    add(q, 3 if willow else 2, rng.uniform(2.1, 3.9))
    # In the open bends only the upper lip of the bank is visible over the
    # shoulder. Meadow on the descent, then occasional sheltered pockets
    # between the slips, with the working waterfront left open.
    for a, b in [(8310, 8750), (9775, 9870), (13410, 13610), (15155, 15535), (15600, 15632)]:
        for m in np.arange(a, b, 3.2):
            p, n = roadside(m)
            d = sh.Point(p).distance(water)
            if 15150 < m < 15550 and rng.random() < .61:
                add(p+n*(d+rng.uniform(-.35, 1.15)), 0, 2.45)
            if rng.random() < .78:
                u = rng.uniform(13.9, 17) if 15150 < m < 15550 else rng.uniform(17, 38)
                q = p+n*u
                if sh.Point(q).distance(water) > 1:
                    bush = rng.random() < .17 and m < 15150 and not 13400 < m < 13600
                    add(q, 3 if bush else 2, rng.uniform(2.2, 4))
    # Low shaded bank south of the office, clear of the masonry itself.
    for x, z, kind in [(-2368, -2181, 0), (-2366, -2180, 3), (-2363, -2179, 2),
                       (-2359, -2177, 2), (-2353, -2176, 2), (-2351, -2178, 3),
                       (-2356, -2181, 2), (-2347, -2178, 2), (-2349, -2175, 2)]:
        add(np.array([x, z]), kind, 2.45)
    # Flood meadow landward of the eastern edge of OSM reed bed 220388458.
    # The shallow pools here lie behind the first line of trees.
    for x, z in [(-3682, 2613), (-3683, 2606), (-3687, 2600), (-3690, 2594),
                 (-3699, 2578), (-3707, 2567), (-3712, 2558)]:
        add(np.array([x+2, z]), 1, 3.8)
        add(np.array([x+5, z-1]), 2, 3.45)
        add(np.array([x+9, z+3]), 3 if z in (2600, 2567) else 2, 3.2)
    return sorted(discs, key=lambda a: -a[1])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cache', type=Path)
    parser.add_argument('scene', type=Path)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    rows = layout(args.cache, json.loads(args.scene.read_text()))
    print('Discs', len(rows), [sum(row[-1] == i for row in rows) for i in range(5)])
    text = '[\n' + ',\n'.join('  '+json.dumps(row, separators=(',', ':')) for row in rows) + '\n]\n'
    if args.check:
        assert TARGET.read_text() == text
    else:
        TARGET.write_text(text)
