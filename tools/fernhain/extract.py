"""Read the same Berlin tiles as Grunewald, Havelstadt and Havelterrain."""
import json
from pathlib import Path
import sys
from zipfile import ZipFile

from lxml import etree
import numpy as np
import shapely as geo

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / "tools" / folder) for folder in ("grunewald", "havel-terrain")]
from geography import Dgm, local
from sources import BERLIN, CACHE, tiles
from plan import forest_data, protected

DEST = ROOT / "src/fernhain"
TMP = BERLIN.parent / "fernhain"


def track():
    pts = json.loads((BERLIN / "course.json").read_text())["route"]
    return np.array([[p["x"], p["z"], p["y"]] for p in pts + pts[:1]])


def crowns():
    # The 1 m raster maxima are the *unthinned* Grunewald survey.
    parts = []
    for e, n in tiles():
        with np.load(CACHE / f"{e}_{n}.npz") as data:
            parts.append(data["canopy"])
    return np.concatenate(parts)


def buildings():
    """Only take additional surveyed solids from outside Havelstadt's 600 m belt."""
    path = geo.LineString(track()[:, :2])
    old = json.loads((BERLIN / "havelstadt-footprints.json").read_text())
    seen = {obj["id"] for obj in old}
    names = (ROOT / "tools/havelstadt/lod2.sha256").read_text().splitlines()
    for entry in names:
        with ZipFile(BERLIN / "lod2" / entry.split()[1]) as archive, archive.open(archive.namelist()[0]) as stream:
            for _, obj in etree.iterparse(stream, tag="{*}Building", events=("end",),
                                          no_network=True, resolve_entities=False):
                if obj.findtext("{*}function", "").startswith("31001_"):
                    for part in obj.findall(".//{*}BuildingPart") or [obj]:
                        key = part.get("{http://www.opengis.net/gml}id")
                        if key in seen:
                            continue
                        seen.add(key)
                        ring = part.findtext(".//{*}GroundSurface//{*}exterior//{*}posList")
                        if not ring:
                            continue
                        points = np.fromstring(ring, sep=" ").reshape(-1, 3)
                        x, z = local(points[:, 0], points[:, 1])
                        shape = geo.Polygon(np.column_stack((x, z)))
                        if shape.area < 60 or path.distance(shape) < 605:
                            continue
                        base = np.min(points[:, 2])
                        roofs = [np.fromstring(r.text, sep=" ")[2::3]
                                 for r in part.findall(".//{*}RoofSurface//{*}exterior//{*}posList")]
                        if not roofs:
                            continue
                        h = np.concatenate(roofs) - base
                        if h.max() < 9:
                            continue
                        yield dict(id=key, ring=list(shape.exterior.coords)[:-1], y=base-29.38,
                                   top=h.max(), eave=max(0, np.min(h)))
                obj.clear()


if __name__ == "__main__":
    TMP.mkdir(exist_ok=True, parents=True)
    houses = list(buildings())
    (TMP / "houses.json").write_text(json.dumps(houses))
    print("solids", len(houses))
