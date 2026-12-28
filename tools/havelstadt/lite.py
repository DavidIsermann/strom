"""Small, offline-only street silhouettes from a subset of the same survey."""

import json
from pathlib import Path
from zlib import crc32

from shapely.geometry.polygon import orient

from survey import route, read


def rows(parts):
    for part in parts:
        if part.distance > 58 or part.height < 4 or part.footprint.area < 36 or part.small_outlier:
            continue
        shape = orient(part.footprint.simplify(0.65), sign=-1)
        if shape.interiors or shape.area < 28:
            continue
        ring = [round(v * 10) for x, z, _ in shape.exterior.coords[:-1] for v in (x, z)]
        height = round(part.height * 9.3)
        yield [height, crc32(part.parent.encode()) % 256, *ring]


if __name__ == "__main__":
    path = Path(__file__).resolve().parents[2] / "src/havelstadt/lite.json"
    values = list(rows(read(route())))
    path.write_text(
        "[\n" + ",\n".join(json.dumps(row, separators=(",", ":")) for row in values) + "\n]\n"
    )
    print(len(values), "fallback parts")
