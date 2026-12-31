"""Official LoD2 solids along the Paderborn loop, in course metres.

Addresses, names and cadastral IDs stay in this step. Parsed tiles are kept in a
work folder, so that a change of the facades does not read 460 MB of XML again.
"""

import json
import pickle
from dataclasses import dataclass, field
from pathlib import Path
from zlib import crc32

import numpy as np
import shapely
from lxml import etree
from pyproj import Transformer
from shapely import LinearRing, Polygon, STRtree
from shapely.geometry.polygon import orient

ROOT = Path(__file__).resolve().parents[2]
LON, LAT, DX, DZ = 8.751818, 51.723106, 69130, 111260
DATUM = 100
REACH = 900  # Furthest footprint from the riding line in metres
VERSION = 1
WGS = Transformer.from_crs(25832, 4326, always_xy=True)
UTM = Transformer.from_crs(4326, 25832, always_xy=True)
ID = "{http://www.opengis.net/gml}id"

# Only the busiest streets choose a facade. The names are not passed on.
SHOPPING = {
    "Markt",
    "Michaelstraße",
    "Liboristraße",
    "Schildern",
    "Kamp",
    "Grube",
    "Westernstraße",
    "Rathausplatz",
    "Marienplatz",
    "Rosenstraße",
    "Königstraße",
    "Am Abdinghof",
    "Domplatz",
}


@dataclass
class Solid:
    seed: int
    parent: int
    use: str
    roof_type: int
    shop: bool
    footprint: Polygon
    base: float  # Lowest surveyed ground, NHN - 100
    top: float
    distance: float
    roofs: list = field(repr=False)
    # Filled in after matching to OSM.
    kiosk: bool = False
    paint: int | None = None
    style: int | None = None
    source: str = "LoD2"
    storeys: int | None = None
    roof_colour: str | None = None

    @property
    def eave(self):
        """Lowest corner of the largest connected roof, robust against sheds and steps."""
        best = max(self.roofs, key=lambda r: r.area)
        return min(y for _, _, y in best.exterior.coords)


def metres(x, z):
    return UTM.transform(LON + np.asarray(x) / DX, LAT - np.asarray(z) / DZ)


def route(lakes=False):
    file = "seen.json" if lakes else "data.json"
    data = json.loads((ROOT / "src/paderborn-course" / file).read_text())
    return np.cumsum(np.array(data["deltas"]), axis=0)[:, [0, 1, 2]] / 1000


def loop(lakes=False):
    return LinearRing(route(lakes)[:, :2])


def rings(node):
    result = []
    for ring in [node.find("{*}exterior"), *node.findall("{*}interior")]:
        raw = np.array(ring.findtext(".//{*}posList").split(), dtype=float).reshape(-1, 3)
        result.append(raw)
    return result


def shape(raw):
    def local(ring):
        lon, lat = WGS.transform(ring[:, 0], ring[:, 1])
        return np.column_stack(((lon - LON) * DX, (LAT - lat) * DZ, ring[:, 2] - DATUM))

    return Polygon(local(raw[0]), [local(r) for r in raw[1:]])


def tile(file, line, track):
    """Every building part of a tile within reach. `track` is the loop in UTM."""
    for _, obj in etree.iterparse(
        str(file), events=("end",), tag="{*}Building", no_network=True, resolve_entities=False
    ):
        use = obj.findtext("{*}function", "")
        if use.startswith("31001_"):
            parent = crc32(obj.get(ID).encode())
            shop = any(e.text in SHOPPING for e in obj.iterfind(".//{*}ThoroughfareName"))
            for part in obj.findall(".//{*}BuildingPart") or [obj]:
                node = part.find(".//{*}GroundSurface//{*}Polygon")
                if node is None:
                    continue
                raw = rings(node)
                # A cheap test in UTM first. The conversion is the slow step.
                if track.distance(Polygon(raw[0][:, :2])) > REACH + 5:
                    continue
                footprint = shape(raw)
                if footprint.area < 1 or not footprint.is_valid:
                    footprint = footprint.buffer(0)
                    if footprint.geom_type != "Polygon" or footprint.area < 1:
                        continue
                roofs = [
                    orient(shape(rings(p)), sign=-1)
                    for p in part.findall(".//{*}RoofSurface//{*}Polygon")
                ]
                roofs = [r for r in roofs if r.area > 0.005]
                if not roofs:
                    continue
                yield Solid(
                    crc32((part.get(ID) or obj.get(ID)).encode()),
                    parent,
                    use[6:],
                    int(part.findtext("{*}roofType") or obj.findtext("{*}roofType") or 9999),
                    shop,
                    footprint,
                    float(raw[0][:, 2].min() - DATUM),
                    max(y for r in roofs for _, _, y in r.exterior.coords),
                    footprint.distance(line),
                    roofs,
                )
        obj.clear()


def read(cache, work, line=None):
    """All solids, once per building part even where a tile border cuts a street."""
    work = Path(work)
    work.mkdir(parents=True, exist_ok=True)
    if line is None:
        line = loop()
    points = np.asarray(line.coords)
    track = LinearRing(np.column_stack(metres(points[:, 0], points[:, 1])))
    # PB 1 and PB 3 use different subsets of the same official tiles.
    corridor = crc32(line.wkb)
    seen, solids = set(), []
    for file in sorted((Path(cache) / "lod2").glob("LoD2_32_*_NW.gml")):
        stamp = file.stat()
        target = work / f"{file.stem}-{VERSION}-{stamp.st_size}-{corridor}.pickle"
        if target.exists():
            group = pickle.loads(target.read_bytes())
        else:
            group = list(tile(file, line, track))
            temp = target.with_suffix(".part")
            temp.write_bytes(pickle.dumps(group))
            temp.replace(target)
        for solid in group:
            if solid.seed not in seen:
                seen.add(solid.seed)
                solids.append(solid)
    return solids


def neighbours(solids):
    return STRtree([s.footprint for s in solids])
