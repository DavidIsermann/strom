"""Match whole municipal buildings to the regular City's roof footprints."""
from collections import Counter
import json
from pathlib import Path
import subprocess

import numpy as np
from shapely import LineString, STRtree, Polygon, box, polygons, union_all

from tiles import REGION, buildings

# Existing Schlossturm and St Lambertus. Remaining landmarks are outside the crop.
RESERVED = [box(68, 282, 83, 298), box(80, 171, 144, 225)]


def city_part(row):
    x, z, _, _, height = row[:5]
    stride = 3 if height < 0 else 2
    rings = []
    i = 5
    while i < len(row):
        count = row[i]
        end = i + 1 + abs(count) * stride
        points = [(x+row[j]/10, z+row[j+1]/10) for j in range(i+1, end, stride)]
        if count > 0:
            rings.append([points])
        else:
            rings[-1].append(points)
        i = end
    return union_all([Polygon(loop, holes).buffer(0) for loop, *holes in rings])


def project(surfaces):
    points = np.concatenate([s.xyz for s in surfaces])
    faces = points[:, (0, 2)].reshape(-1, 3, 2)
    a, b = (faces[:, 1:] - faces[:, :1]).transpose(1, 0, 2)
    keep = np.abs(a[:, 0]*b[:, 1] - a[:, 1]*b[:, 0]) > 0.02
    return union_all(polygons(faces[keep]), grid_size=0.01)


def select(cache, src: Path):
    rows = json.loads((src / 'city/rhine.json').read_bytes())
    # Use both route variants as a clearance check only. No track data in the bundle.
    script = """import {circuit,northCircuit} from './course/data.ts';
        console.log(JSON.stringify([circuit, northCircuit].map(line => line.map(p => p.slice(0, 2)))))"""
    result = subprocess.check_output(['node', '--experimental-strip-types', '--input-type=module',
                                      '-e', script], cwd=src)
    routes = [LineString(line + [line[0]]) for line in json.loads(result)]
    multiplicity = Counter(tuple(row[:2]) for row in rows)
    parts = {tuple(row[:2]): city_part(row) for row in rows
             if -980 < row[0] < 280 and -550 < row[1] < 1250 and multiplicity[tuple(row[:2])] == 1}
    anchors = list(parts)
    index = STRtree(list(parts.values()))
    used = set()
    for path, origin in cache.leaves():
        for surfaces in buildings(cache.read(path), origin):
            points = np.concatenate([s.xyz for s in surfaces])
            x, y, z = points.min(0)
            X, Y, Z = points.max(0)
            if Y-y < 4.5 or not REGION.intersects(box(x, z, X, Z)):
                continue
            footprint = project(surfaces)
            if footprint.area < 24 or not REGION.intersects(footprint):
                continue
            if any(footprint.distance(line) < 7 for line in routes):
                continue
            if any(footprint.intersection(b).area > 0.5 * footprint.area for b in RESERVED):
                continue
            matches = []
            for i in index.query(footprint):
                anchor = anchors[i]
                part = parts[anchor]
                shared = part.intersection(footprint).area
                if shared > 0.70 * part.area:
                    matches.append(anchor)
                elif shared > max(10, 0.22 * part.area):
                    break  # don't overlay part of an unreplaced neighbouring building
            else:
                # The large new complex north of Mannesmannufer 2 has no NRW row.
                if not matches and footprint.area > 1800 and -140 < x < -120 and 880 < z < 890:
                    yield surfaces, [], footprint
                    continue
                if not matches or used.intersection(matches):
                    continue
                replacement = union_all([parts[a] for a in matches])
                if replacement.intersection(footprint).area < footprint.area * 0.63:
                    continue
                used.update(matches)
                yield surfaces, matches, footprint
