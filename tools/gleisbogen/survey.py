# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "osmium==4.4.0", "pyproj==3.8.0", "shapely==2.2.0"]
# ///
"""Open railway cuts between Heerstraße and Messe Süd. See src/gleisbogen/README.md."""

import argparse
import json
from functools import lru_cache
from pathlib import Path

import numpy as np
import osmium
from pyproj import Transformer
from pyproj.enums import TransformDirection
from shapely import LineString, Point
from shapely.ops import substring

src = Path(__file__).resolve().parents[2] / "src"
parser = argparse.ArgumentParser()
parser.add_argument("cache", type=Path)
parser.add_argument("--check", action="store_true")
args = parser.parse_args()
ends = json.loads((src / "havelbruecken/survey.json").read_text())
wgs = Transformer.from_crs(25833, 4326, always_xy=True)

# Positive direction is towards Westkreuz. Omit the lower, covered section
# of 6109 (7628614 and -21090039) so terrain fitting cannot cut the S-Bahn.
alignments = {
    "s1": ([208051248], "heer1", "messe1"),
    "s2": ([-290880791], "heer2", "messe2"),
    "south": ([208051233, 810776581], "heerSouth", None),
    "north": ([-4434431, -810776582], "heerNorth", None),
    "exitSouth": ([438533063], None, "messeSouth"),
    "exitNorth": ([-438533062], None, "messeNorth"),
    "yard": ([-290884529, -290884495, -290884380, -440953022], None, "siding"),
    "loop": ([-7735151], None, None),
}
ids = {abs(i) for sequence, _, _ in alignments.values() for i in sequence}
ids.update([4616172, 1349831858, 654804738, 7628614, 21090039])
signals = [1958807245, 1958807234, 78529431, 1958807220, 11407176632,
           1958807212, 78529521, 7580493739]
ways = {}
nodes = {}
source = osmium.FileProcessor(str(args.cache / "berlin-west.osm.pbf")).with_locations()
for item in source.with_filter(osmium.filter.IdFilter(ids.union(signals))):
    if item.is_way() and item.id in ids:
        ways[item.id] = [(round((n.lon - 13.25) * 67900, 2),
                          round((52.49 - n.lat) * 111270, 2)) for n in item.nodes]
    if item.is_node() and item.id in signals:
        assert item.tags["railway"] == "signal"
        nodes[item.id] = [round((item.location.lon - 13.25) * 67900, 2),
                          round((52.49 - item.location.lat) * 111270, 2)]


@lru_cache(maxsize=4)
def tile(e, n):
    return np.load(args.cache / "dgm" / f"DGM1_{e}_{n}.npy", mmap_mode="r")


def sample(p):
    u, v = wgs.transform(13.25 + p.x / 67900, 52.49 - p.y / 111270,
                         direction=TransformDirection.INVERSE)
    raster = tile(int(u // 2000) * 2, int(v // 2000) * 2)
    return float(raster[int(v % 2000), int(u % 2000)]) - 29.38


def line(sequence):
    chain = []
    for key in sequence:
        row = ways[abs(key)][::1 if key > 0 else -1]
        if chain:
            assert chain[-1] == row[0], key
        chain.extend(row[1:] if chain else row)
    return LineString(chain)


def profile(sequence, start, end):
    axis = line(sequence)

    def cut(row):
        p = Point(row[:2])
        assert axis.distance(p) < .07
        return axis.project(p)

    a = ends[start][-1] if start else None
    b = ends[end][0] if end else None
    path = substring(axis, cut(a) if a else 0, cut(b) if b else axis.length)
    s = np.linspace(0, path.length, round(path.length / 2) + 1)
    h = [sample(path.interpolate(t)) for t in s]
    # Remove local DGM spikes near walls and portals. The 6 cm lift keeps
    # ballast visible through centimetre rounding and small raster variations.
    y = np.array([np.median(h[max(0, i - 6):i + 7]) + .06 for i in range(len(h))])
    for pin, d in [(a, s), (b, path.length - s)]:
        if pin:
            y += (pin[2] - y[np.argmin(d)]) * np.maximum(0, 1 - d / 24)
    samples = [path.project(Point(p)) for p in path.simplify(.065).coords]
    # Retain changes in grade along the long straight.
    out = []
    for u, v in zip(samples, samples[1:]):
        for t in np.linspace(u, v, int(np.ceil((v - u) / 28)), endpoint=False):
            p = path.interpolate(t)
            out.append([round(p.x, 2), round(p.y, 2), round(float(np.interp(t, s, y)), 2)])
    out.append(b or [*path.coords[-1], round(float(y[-1]), 2)])
    if a:
        out[0] = a
    return out


tracks = {key: profile(*values) for key, values in alignments.items()}
for end in (0, -1):
    p = tracks["loop"][end]
    # The two surveyed switches share height and position with the siding.
    i = next(i for i, row in enumerate(tracks["yard"]) if row[:2] == p[:2])
    tracks["loop"][end] = tracks["yard"][i]
for side, way in [("South", 7628614), ("North", -21090039)]:
    tunnel = line([way])
    assert tracks[side.lower()][-1][:2] == list(tunnel.coords[0])
    assert tracks["exit" + side][0][:2] == list(tunnel.coords[-1])

site = {"bridge": ways[4616172], "wall": ways[1349831858], "wing": ways[654804738],
        "signals": [nodes[i] for i in signals]}
for name, data in [("tracks", tracks), ("site", site)]:
    target = src / "gleisbogen" / (name + ".json")
    rows = (f'  "{key}": ' + json.dumps(value, separators=(",", ":"), allow_nan=False)
            for key, value in data.items())
    content = "{\n" + ",\n".join(rows) + "\n}\n"
    if args.check:
        if target.read_text() != content:
            raise SystemExit(f"{target}: survey differs")
    else:
        target.write_text(content)
    print(f"{target}: {len(data)} entries")
