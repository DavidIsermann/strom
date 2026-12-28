# /// script
# requires-python = ">=3.12"
# dependencies = ["osmium==4.4.0", "numpy==2.5.5", "scipy==1.18.1", "rasterio==1.5.2", "pyproj==3.8.0", "shapely==2.2.0", "pillow==13.0.0"]
# ///
"""Ground of the Paderborn scene: colours from the aerial image, land cover from OSM and the canopy.

Reads crowns.npz from the work folder and writes cover.npz next to it, plus
ground.webp, fields.json and roadside.json for the app.
"""

import argparse
import json
from pathlib import Path

import numpy as np
import shapely as geo
from PIL import Image
from rasterio.features import rasterize, shapes
from rasterio.transform import Affine
from scipy import ndimage as ndi
from scipy.spatial import cKDTree

from crowns import ROADS
from survey import ROOT
from survey_tiles import local, mapped, names, photo, track, utm

OUT = ROOT / "src/paderborn/vegetation"
X, Z, WIDTH, DEPTH = -4560, -1440, 8352, 9216
CELL = 2  # metres of the working raster
TEXEL = 6  # metres of the colour map
COLUMNS, ROWS = WIDTH // CELL, DEPTH // CELL
PAVED, BUILT, WATER, FIELD, MEADOW, LAWN, WOOD, SCRUB, GRAVEL, URBAN = range(1, 11)
# The order lets a blurred border between two covers pass through a plausible one.
BAND = {PAVED: 40, BUILT: 40, WATER: 40, GRAVEL: 60, FIELD: 105, MEADOW: 175, LAWN: 175, SCRUB: 215, WOOD: 250}
TONE = {
    PAVED: (139, 134, 124), BUILT: (139, 134, 124), GRAVEL: (150, 140, 118), WATER: (84, 92, 78),
    FIELD: (150, 138, 98), MEADOW: (112, 121, 70), LAWN: (106, 119, 70), WOOD: (92, 86, 58), SCRUB: (98, 104, 62),
}
# Lateral bands of the roadside table, metres from the riding line.
STATION = 6
EDGES = (2, 3, 4, 5, 6.5, 8, 10, 13, 17, 22, 28, 36, 46)
LETTER = {PAVED: "p", BUILT: "p", WATER: "p", GRAVEL: "p", FIELD: "f", MEADOW: "m", LAWN: "l", WOOD: "w", SCRUB: "s"}


def classify(tags, shape):
    """Drawing rank and cover of one OSM object, or nothing."""
    polygon = "Polygon" in shape.geom_type
    land, natural, leisure = tags.get("landuse"), tags.get("natural"), tags.get("leisure")
    road = tags.get("highway")
    if tags.get("tunnel") not in (None, "no"):
        return None
    if "building" in tags and polygon:
        return 9, BUILT, shape
    if natural == "water" or tags.get("waterway") == "riverbank":
        return 7, WATER, shape
    if shape.geom_type == "LineString":
        if tags.get("bridge") not in (None, "no"):
            return None
        loose = tags.get("surface") in ("gravel", "fine_gravel", "compacted", "unpaved", "ground", "dirt", "earth", "grass")
        if road in ROADS:
            return 8, GRAVEL if loose or road == "track" else PAVED, shape.buffer(ROADS[road])
        if road in ("cycleway", "footway", "path", "steps"):
            return 8, GRAVEL if loose or road == "path" else PAVED, shape.buffer(1.1)
        if tags.get("railway") == "rail":
            return 8, GRAVEL, shape.buffer(2.6)
        return None
    if not polygon:
        return None
    if tags.get("amenity") == "parking" or road or tags.get("place") == "square":
        return 6, PAVED, shape
    if natural == "wood" or land == "forest":
        return 4, WOOD, shape
    if natural in ("scrub", "heath"):
        return 5, SCRUB, shape
    if land == "farmland":
        return 2, FIELD, shape
    if land in ("meadow", "orchard") or natural == "grassland" or tags.get("aeroway") == "aerodrome":
        return 3, MEADOW, shape
    if land in ("grass", "village_green", "cemetery", "allotments", "recreation_ground") or leisure in (
        "park", "garden", "pitch", "playground", "golf_course", "sports_centre",
    ):
        return 3, LAWN if leisure != "sports_centre" else URBAN, shape
    if land in ("residential", "commercial", "retail", "industrial", "farmyard", "railway", "construction", "religious"):
        return 1, URBAN, shape
    return None


def rasters(cache):
    table = []
    for tags, shape in mapped(cache):
        entry = classify(tags, shape)
        if entry:
            rank, cover, area = entry
            table.append((rank, cover, geo.transform(area, lambda p: np.column_stack(local(*p.T)))))
    table.sort(key=lambda row: row[0])
    return rasterize(
        [(shape, cover) for _, cover, shape in table],
        out_shape=(ROWS, COLUMNS), transform=Affine(CELL, 0, X, 0, CELL, Z), dtype="uint8",
    )


def overview(folder):
    """The aerial image on the working raster."""
    mosaic = np.zeros((5000, 5000, 3), "u1")
    for path in folder.glob("*.jpg"):
        e, n = map(int, path.stem.split("_"))
        with Image.open(path) as image:
            i, j = (5730 - n) * 500, (e - 478) * 500
            mosaic[i : i + 1000, j : j + 1000] = np.asarray(image.convert("RGB"))
    rgb = np.empty((ROWS, COLUMNS, 3), "u1")
    x = X + (np.arange(COLUMNS) + 0.5) * CELL
    for start in range(0, ROWS, 256):
        z = Z + (np.arange(start, min(ROWS, start + 256)) + 0.5) * CELL
        e, n = utm(*np.meshgrid(x, z))
        col = np.clip(((e - 478000) / 2).astype(int), 0, 4999)
        row = np.clip(((5732000 - n) / 2).astype(int), 0, 4999)
        rgb[start : start + len(z)] = mosaic[row, col]
    return rgb


def canopy(work):
    """Share of the ground under measured crowns, about 15 m around each cell."""
    tall = np.load(work / "crowns.npz")["tall"]
    discs = geo.buffer(geo.points(tall[:, :2]), np.clip(tall[:, 3] / 2, 1, 7), quad_segs=2)
    under = rasterize(discs, out_shape=(ROWS, COLUMNS), transform=Affine(CELL, 0, X, 0, CELL, Z), dtype="uint8")
    return under.astype(bool)


def settle(cover, rgb, under):
    """Decide what the map leaves open from the greenness of the picture."""
    r, g, b = (rgb[..., k].astype("i2") for k in range(3))
    total = r + g + b
    index = (2 * g - r - b) / np.maximum(total, 60).astype("f4")
    green = ndi.uniform_filter((index > 0.045).astype("f4"), 5) > 0.5
    dense = ndi.uniform_filter(under.astype("f4"), 9) > 0.55
    # Land without any mapped use between houses and paving belongs to the town around it.
    built = ndi.uniform_filter(np.isin(cover, (URBAN, BUILT, PAVED)).astype("f4"), 41)  # 82 m
    town = (cover == URBAN) | ((cover == 0) & (built > 0.35))
    cover[town] = np.where(green[town] | under[town], LAWN, PAVED)
    cover[(cover == 0)] = MEADOW
    # Belts of trees along the river and the roads have the same floor as a wood.
    belt = dense & np.isin(cover, (FIELD, MEADOW, SCRUB))
    cover[belt] = WOOD
    return index


def colours(cover, rgb, under):
    """Even out roofs, shade and crowns, then draw the picture towards a tone per cover."""
    light = rgb.mean(2)
    clear = ~under & (cover != BUILT) & (light > 62) & (light < 215)
    clear = ndi.binary_erosion(clear, np.ones((3, 3)))
    weight = clear.astype("f4")
    small, wide = ndi.gaussian_filter(weight, 1.2), ndi.gaussian_filter(weight, 9)
    result = np.empty((DEPTH // TEXEL, WIDTH // TEXEL, 4), "u1")
    step = TEXEL // CELL
    fold = lambda a: a.reshape(ROWS // step, step, COLUMNS // step, step).mean((1, 3))
    tone = np.zeros((11, 3), "f4")
    share = np.zeros(11, "f4")
    band = np.zeros(11, "f4")
    for key, value in TONE.items():
        tone[key] = value
        band[key] = BAND[key]
        # Fields keep the picture. The ground of a wood is hidden from the air.
        share[key] = {FIELD: 0.86, WOOD: 0.12, SCRUB: 0.35, WATER: 0.2, BUILT: 0.2, PAVED: 0.45}.get(key, 0.62)
    mean = 0
    for k in range(3):
        channel = rgb[..., k] * weight
        near = ndi.gaussian_filter(channel, 1.2) / np.maximum(small, 1e-3)
        far = ndi.gaussian_filter(channel, 9) / np.maximum(wide, 1e-3)
        s = np.clip(small * 2.5, 0, 1)
        value = near * s + far * (1 - s)
        value = np.where((wide < 0.01) & (small < 0.01), tone[cover, k], value)
        mean = value if k == 0 else mean + value
        mix = share[cover]
        result[..., k] = np.clip(np.rint(fold(value * mix + tone[cover, k] * (1 - mix))), 0, 255)
    result[..., 3] = np.rint(fold(band[cover]))
    return result


def parcels(cover, rgb, line, cache):
    """Split the mapped farmland where the picture changes. Measure colour and direction of work."""
    step = 2  # 4 m cells
    small = cover[::step, ::step]
    x = X + (np.arange(small.shape[1]) + 0.5) * CELL * step
    z = Z + (np.arange(small.shape[0]) + 0.5) * CELL * step
    grid = np.column_stack([a.ravel() for a in np.meshgrid(x, z)])
    near = cKDTree(line).query(grid, distance_upper_bound=280)[0].reshape(small.shape) < 280
    mask = near & np.isin(small, (FIELD, MEADOW))
    farm = near & (small == FIELD)
    channels = [ndi.uniform_filter(rgb[..., k].astype("f4"), 3)[::step, ::step] for k in range(3)]
    weight = np.maximum(ndi.gaussian_filter(farm.astype("f4"), 1.6), 1e-3)
    edge = 0
    for channel in channels:
        smooth = ndi.gaussian_filter(np.where(farm, channel, 0), 1.6) / weight
        edge = edge + np.hypot(ndi.sobel(smooth, 0), ndi.sobel(smooth, 1)) / 8
    label, count = ndi.label(farm & (edge < 5.5))
    size = np.bincount(label.ravel())
    label[size[label] < 160] = 0  # a quarter of a hectare
    index = ndi.distance_transform_edt(label == 0, return_distances=False, return_indices=True)
    label = np.where(farm, label[tuple(index)], 0)
    used = np.unique(label[label > 0])
    label = np.searchsorted(used, label) + 1
    label[~farm] = 0
    core = ndi.binary_erosion(label > 0, np.ones((3, 3))) & (ndi.maximum_filter(label, 3) == ndi.minimum_filter(label, 3))

    # Structure tensor of the 0.5 m picture. Drill rows and tramlines share one direction.
    tensor = np.zeros((len(used) + 1, 3))
    for (e, n), path in names(cache, "dop").items():
        gray = ndi.gaussian_filter(photo(path).mean(2).astype("f4"), 1)
        gy, gx = ndi.sobel(gray, 0), ndi.sobel(gray, 1)
        rows, cols = np.mgrid[0:2000:2, 0:2000:2]
        px, pz = local(e * 1000 + cols / 2 + 0.25, (n + 1) * 1000 - rows / 2 - 0.25)
        i, j = ((pz - Z) / (CELL * step)).astype(int), ((px - X) / (CELL * step)).astype(int)
        ok = (i >= 0) & (j >= 0) & (i < label.shape[0]) & (j < label.shape[1])
        ids = np.zeros(i.shape, int)
        ids[ok] = np.where(core[i[ok], j[ok]], label[i[ok], j[ok]], 0)
        gx, gy = gx[::2, ::2], gy[::2, ::2]
        limit = np.hypot(gx, gy) < 60  # skip poles, cars and shadows
        for k, value in enumerate((gx * gx, gy * gy, gx * gy)):
            tensor[:, k] += np.bincount(ids.ravel(), (value * limit).ravel(), len(tensor))
    result = []
    transform = Affine(CELL * step, 0, X, 0, CELL * step, Z)
    outline = {}
    for shape, value in shapes(label.astype("i4"), mask=label > 0, transform=transform):
        polygon = geo.geometry.shape(shape)
        outline.setdefault(int(value), []).append(polygon)
    for k in range(1, len(used) + 1):
        inside = label == k
        tone = [float(np.median(c[inside & core] if (inside & core).any() else c[inside])) for c in channels]
        xx, yy, xy = tensor[k]
        along = 0.5 * np.arctan2(2 * xy, xx - yy) + np.pi / 2
        coherence = np.hypot(xx - yy, 2 * xy) / max(xx + yy, 1e-6)
        shape = max(outline[k], key=lambda p: p.area).simplify(5)
        ring = np.rint(np.array(shape.exterior.coords[:-1])).astype(int)
        crop = kind(tone, ring)
        result.append((crop, round(float(np.degrees(along)) % 180), round(coherence, 2), tone, ring))
    return result, mask


def kind(tone, ring):
    """What stands on the field, judged by its colour on the day of the flight."""
    r, g, b = tone
    index = (2 * g - r - b) / (r + g + b)
    light = (r + g + b) / 3
    if index > 0.085:
        return "green"
    if index > 0.05:
        return "grain" if light > 105 else "green"
    if light < 100:
        return "soil"
    return "stubble" if r > g + 6 else "grain"


def roadside(cover, line):
    """Cover on both sides of the riding line. Left first, seen in riding direction."""
    closed = np.vstack([line, line[:1]])
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(closed, axis=0).T))]
    at = np.arange(0, s[-1], STATION) + STATION / 2
    at = at[at < s[-1]]
    p = np.column_stack([np.interp(at, s, closed[:, k]) for k in (0, 1)])
    q = np.column_stack([np.interp((at + 1) % s[-1], s, closed[:, k]) for k in (0, 1)])
    o = np.column_stack([np.interp((at - 1) % s[-1], s, closed[:, k]) for k in (0, 1)])
    d = (q - o) / np.linalg.norm(q - o, axis=1)[:, None]
    right = np.column_stack((-d[:, 1], d[:, 0]))
    letters = np.array([LETTER.get(k, "p") for k in range(11)])
    text = []
    for side in (-1, 1):
        columns = []
        for a, b in zip(EDGES, EDGES[1:]):
            votes = []
            for t in (0.25, 0.75):
                for along in (-1.5, 1.5):
                    xy = p + right * side * (a + (b - a) * t) + d * along
                    i = ((xy[:, 1] - Z) / CELL).astype(int)
                    j = ((xy[:, 0] - X) / CELL).astype(int)
                    votes.append(cover[i, j])
            votes = np.sort(np.array(votes), axis=0)
            columns.append(letters[votes[1]])
        text.append(np.array(columns).T)
    return ["".join(a) + "".join(b) for a, b in zip(*text)]


def main(cache, photos, work):
    line, course = track(ROOT)
    cover = rasters(cache)
    rgb = overview(photos)
    under = canopy(work)
    settle(cover, rgb, under)
    OUT.mkdir(parents=True, exist_ok=True)
    picture = colours(cover, rgb, under)
    # Single garden plots only cost bytes in the cover channel. The colour still shows them.
    picture[..., 3] = ndi.median_filter(picture[..., 3], 3)
    Image.fromarray(picture).save(OUT / "ground.webp", quality=60, alpha_quality=10, method=6, exact=True)
    fields, _ = parcels(cover, rgb, line, cache)
    np.savez_compressed(work / "cover.npz", cover=cover)
    note = {"attribution": course["attribution"]}
    rows = ",\n".join(json.dumps([crop, angle, *ring.ravel().tolist()], separators=(",", ":")) for crop, angle, _, _, ring in fields)
    (OUT / "fields.json").write_text(json.dumps(note, ensure_ascii=False)[:-1] + ',\n"fields":[\n' + rows + "\n]}\n")
    side = roadside(cover, line)
    table = {**note, "station": STATION, "edges": EDGES, "cover": side}
    (OUT / "roadside.json").write_text(json.dumps(table, ensure_ascii=False, separators=(",", ":")).replace('","', '",\n"') + "\n")
    for crop, angle, coherence, tone, ring in fields:
        print(crop, angle, coherence, [round(t) for t in tone], ring.mean(0).round(), len(ring))
    values, counts = np.unique(cover, return_counts=True)
    print(dict(zip(values.tolist(), (counts * CELL**2 / 1e4).round().tolist())), "hectares")
    for file in ("ground.webp", "fields.json", "roadside.json"):
        print(file, (OUT / file).stat().st_size)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument("photos", type=Path, help="Folder of overview.py")
    parser.add_argument("work", type=Path, help="Folder of crowns.py")
    args = parser.parse_args()
    main(args.cache, args.photos, args.work)
