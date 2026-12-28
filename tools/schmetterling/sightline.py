"""Offline sightline check for the western approach to Berlin-Grunewald."""

import argparse
import json
from pathlib import Path

import numpy as np
import osmium
from pyproj import Transformer
from shapely import LineString, Polygon

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("cache", type=Path)
cache = parser.parse_args().cache.expanduser()
utm = Transformer.from_crs(4326, 25833, always_xy=True)
dgm = np.load(cache / "dgm/DGM1_380_5816.npy", mmap_mode="r")
route = json.loads((cache / "course.json").read_text())["route"]
points = np.array([[p["x"], p["z"], p["y"]] for p in route + route[:1]])
distance = np.r_[0, np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))]
axis = LineString(points[:, :2])

source = osmium.FileProcessor(cache / "berlin-west.osm.pbf").with_locations()
station = next(
    Polygon([((n.lon - 13.25) * 67900, (52.49 - n.lat) * 111270) for n in w.nodes])
    for w in source.with_filter(osmium.filter.IdFilter([23548151]))
    if w.is_way() and w.tags.get("building") == "train_station"
)
parts = []
for part in json.loads((cache / "havelstadt-footprints.json").read_text()):
    if station.bounds[0] - 25 < part["x"] < station.bounds[2] + 25:
        shape = Polygon(part["ring"])
        if shape.intersection(station).area > 0.5 * shape.area:
            parts.append(part)
top = max(item["top"] for item in parts)
print(f"OSM 23548151: {axis.distance(station):.2f} m from path")
print(f"{len(parts)} LoD2 parts, highest ridge {top + 29.38:.2f} m NHN")


def visibility(s):
    # Raise even the nearest corners to the highest ridge and sample the
    # whole perimeter, every 25 cm. Only the first 45 m enter this test.
    origin = np.array([np.interp(s, distance, a) for a in points.T])
    origin[2] += 1.65
    perimeter = station.exterior
    targets = np.array(
        [perimeter.interpolate(t).coords[0] for t in np.arange(0, perimeter.length, 0.25)]
    )
    direction = targets - origin[:2]
    fraction = np.arange(1, 45, 0.2)[:, None] / np.linalg.norm(direction, axis=1)
    x, z = (origin[:2] + fraction[..., None] * direction).transpose(2, 0, 1)
    e, n = utm.transform(13.25 + x / 67900, 52.49 - z / 111270)
    surface = dgm[(n - 5816000).astype(int), (e - 380000).astype(int)] - 29.38
    sight = origin[2] + fraction * (top - origin[2])
    return np.max(surface - sight, axis=0).min()


for s in (22092, 0):
    cover = visibility(s)
    print(f"s={s:5d}: lowest DGM1 obstruction above a ray to the ridge envelope {cover:.2f} m")
    if cover <= 0:
        raise SystemExit("Check station visibility again.")
