"""Berlin 1 km CityGML tiles and LoD2 solids, in course coordinates."""

from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
import json
from pathlib import Path
import re
import subprocess
from zipfile import ZipFile

from lxml import etree
from pyproj import Transformer
from shapely import LineString, Polygon, box
from shapely.geometry.polygon import orient

CACHE = Path.home() / ".cache/strom-review/berlin-data"
SOURCE = "https://gdi.berlin.de/data/a_lod2/atom/"
LOD = CACHE / "lod2"
MODEL = Path.home() / ".cache/strom-assets/havelstadt/stadt.bin"
WATER = 29.38
WGS = Transformer.from_crs(25833, 4326, always_xy=True)
UTM = Transformer.from_crs(4326, 25833, always_xy=True)
ID = "{http://www.opengis.net/gml}id"


def route():
    points = json.loads((CACHE / "course.json").read_text())["route"]
    line = [(p["x"], p["z"]) for p in points]
    return LineString(line + line[:1]).simplify(0.18)


def fetch(name):
    target = LOD / name
    if not target.is_file():
        temp = target.with_suffix(".partial")
        url = SOURCE + ("0.atom" if name == "index.atom" else name)
        subprocess.run(
            ["curl", "-fsSL", "--retry", "3", "--max-time", "120", url, "-o", str(temp)], check=True
        )
        if name.endswith(".zip"):
            with ZipFile(temp) as archive:
                if archive.testzip() is not None:
                    raise ValueError(f"Damaged archive {name}")
        temp.replace(target)
    return target


def tiles(line):
    LOD.mkdir(parents=True, exist_ok=True)
    index = fetch("index.atom").read_text()
    path = LineString([UTM.transform(13.25 + x / 67900, 52.49 - z / 111270) for x, z in line.coords])
    names = []
    for e, n in sorted(set(re.findall(r"LoD2_(\d+)_(\d+)\.zip", index))):
        x, y = 1000 * int(e), 1000 * int(n)
        if path.distance(box(x, y, x + 1000, y + 1000)) <= 710:
            names.append(f"LoD2_{e}_{n}.zip")
    if not names:
        raise ValueError("No matching Berlin LoD2 tiles")
    with ThreadPoolExecutor(max_workers=2) as pool:
        yield from pool.map(fetch, names)


def ring(node, base):
    raw = list(map(float, node.findtext(".//{*}posList").split()))
    lon, lat = WGS.transform(raw[::3], raw[1::3])
    return [
        ((x - 13.25) * 67900, (52.49 - z) * 111270, h - base) for x, z, h in zip(lon, lat, raw[2::3])
    ]


def polygon(node, base=WATER):
    return Polygon(
        ring(node.find("{*}exterior"), base), [ring(h, base) for h in node.findall("{*}interior")]
    )


@dataclass
class Solid:
    key: str
    parent: str
    use: str
    footprint: Polygon
    base: float
    height: float
    distance: float
    roofs: list[Polygon]

    @property
    def small_outlier(self):
        # Some single-car garages have 20 m "roofs" in the survey. Limit
        # only small ancillary buildings, never a residential or public use.
        return self.use in ("2460", "2463", "2523") and self.height > 6 and self.footprint.area < 200

    def footprint_json(self):
        def points(curve):
            return [[round(x, 2), round(z, 2)] for x, z, _ in curve.coords[:-1]]

        shape = self.footprint
        a, b, c, d = shape.bounds
        return dict(
            id=self.key,
            x=round((a + c) / 2, 2),
            z=round((b + d) / 2, 2),
            y=round(self.base, 2),
            top=round(self.base + self.height, 2),
            ring=points(shape.exterior),
            holes=[points(h) for h in shape.interiors],
        )


def extract(obj, course):
    use = obj.findtext("{*}function", "")
    if not use.startswith("31001_"):
        return
    for part in obj.findall(".//{*}BuildingPart") or [obj]:
        ground = part.find(".//{*}GroundSurface//{*}Polygon")
        if ground is None:
            continue
        shape = polygon(ground)
        if shape.area < 1:
            continue
        distance = shape.distance(course)
        if distance > 600:
            continue
        base = min(y for _, _, y in shape.exterior.coords)
        roofs = [
            orient(polygon(p, base + WATER), sign=-1)
            for p in part.findall(".//{*}RoofSurface//{*}Polygon")
        ]
        height = max(
            (h for p in roofs for _, _, h in p.exterior.coords),
            default=float(part.findtext("{*}measuredHeight", "0")),
        )
        if height > 0.6:
            yield Solid(part.get(ID), obj.get(ID), use[6:], shape, base, height, distance, roofs)


def read(line):
    seen = set()
    for path in tiles(line):
        with ZipFile(path) as archive, archive.open(archive.namelist()[0]) as stream:
            for _, obj in etree.iterparse(
                stream, tag="{*}Building", events=("end",), no_network=True, resolve_entities=False
            ):
                if obj.get(ID) not in seen:
                    yield from extract(obj, line)
                    seen.add(obj.get(ID))
                obj.clear()


def footprints(solids):
    output = CACHE / "havelstadt-footprints.json"
    temp = output.with_suffix(".partial")
    with temp.open("w") as file:
        json.dump([s.footprint_json() for s in solids], file, separators=(",", ":"), allow_nan=False)
    temp.replace(output)
    print(f"{len(solids)} cadastral footprints in {output}", flush=True)


if __name__ == "__main__":
    footprints(list(read(route())))
