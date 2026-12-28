"""Additional planar check against mapped obstacles, including unrendered ones."""

import json
import sys
from pathlib import Path

import osmium
from shapely import LineString, Point, Polygon, STRtree


def xy(location):
    # Same local frame as project() in src/havel-course.
    return (location.lon - 13.25) * 67900, (52.49 - location.lat) * 111270


class Obstacles(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.geometry = []
        self.labels = []

    def add(self, shape, label, identifier):
        self.geometry.append(shape)
        self.labels.append((label, identifier))

    def way(self, way):
        kind = way.tags.get('barrier')
        if kind in {'fence', 'wall', 'guard_rail', 'hedge', 'retaining_wall',
                    'city_wall', 'handrail', 'cable_barrier', 'ditch', 'chain', 'gate'}:
            points = [xy(n.location) for n in way.nodes if n.location.valid()]
            if len(points) > 1:
                self.add(LineString(points), kind, way.id)

    def node(self, node):
        kind = node.tags.get('barrier')
        if kind in {'bollard', 'block', 'gate', 'lift_gate', 'cycle_barrier'}:
            self.add(Point(xy(node.location)), kind, node.id)
        elif node.tags.get('natural') == 'tree':
            self.add(Point(xy(node.location)), 'tree', node.id)


folder = Path(sys.argv[1])
objects = Obstacles()
objects.apply_file(str(folder / 'berlin-west.osm.pbf'), locations=True)
buildings = json.loads((folder / 'havelstadt-footprints.json').read_text())
for building in buildings:
    objects.add(Polygon(building['ring']), 'house', building['id'])
tree = STRtree(objects.geometry)
plan = json.loads((folder / 'havelmenschen-paths.json').read_text())
failures = 0
others = []
for person in plan['people'] + plan['dogs']:
    group = person.get('group', 1965)
    points = person['points']
    path = LineString(points) if len(points) > 1 else Point(points[0])
    for j in tree.query(path, predicate='dwithin', distance=2.2):
        label, identifier = objects.labels[j]
        d = path.distance(objects.geometry[j])
        if d < {'house': 2.15, 'tree': 1.15, 'hedge': 1.15}.get(label, 0.82):
            print(group, label, identifier, d)
            failures += 1
    for other, line in others:
        if group != other and path.distance(line) < 1.4:
            print(group, 'other group', other, path.distance(line))
            failures += 1
    others.append((group, path))
print(len(others), 'paths,', len(objects.geometry), 'obstacles,', failures, 'conflicts')
sys.exit(bool(failures))
