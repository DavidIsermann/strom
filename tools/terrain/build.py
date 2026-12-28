"""Generate the Düsseldorf relief and ground illumination on the CPU."""
import argparse
import gzip
import json
import os
from pathlib import Path
import subprocess
import time

os.environ.update(OPENBLAS_NUM_THREADS="1", OSMIUM_POOL_THREADS="1")
os.environ.setdefault("OMP_NUM_THREADS", "3")
import numpy as np
import osmium
from pyproj import Transformer
import rasterio
from rasterio.features import rasterize
from scipy import ndimage as ndi
import shapely as sh

from fetch import CACHE, SOURCE, tiles

HERE = Path(__file__).parent
REFERENCE = 27.7
# Lausward without the walled harbour side west of x = -1210. Beach, groyne and
# riprap instead of a quay. Its inland edge runs where the DGM is above 3.85 m.
LAUSWARD = [(-1320, 1150), (-1214, 1240), (-1214, 1322), (-1150, 1360), (-1050, 1360),
            (-930, 1325), (-860, 1280), (-860, 1235), (-1050, 1190), (-1200, 1140)]
start = time.perf_counter()


def configure(course, north, work=None):
    # One domain per build process. Keep relight inputs separate for each route.
    global WORK, X, Z, W, H, GRID, SHAPE, NORTH, DOMAIN
    NORTH = north
    DOMAIN = course["north" if north else "rhine"]
    WORK = (work.resolve() if work else CACHE / "strom-relief") / ("north" if north else "rhine")
    WORK.mkdir(exist_ok=True, parents=True)
    X, Z, W, H = (DOMAIN[key] for key in ["X", "Z", "W", "H"])
    SHAPE = (H + 1, W + 1)
    GRID = rasterio.Affine.translation(X - .5, Z - .5)
    if north:
        course["route"] = course["northRoute"]


def log(*args):
    print(f"{time.perf_counter()-start:6.1f}s", *args, flush=True)


def points(curve):
    return np.array([(p["x"], p["z"], p["y"]) for p in curve])


def smooth(lo, hi, x):
    u = np.clip((x - lo)/(hi - lo), 0, 1)
    return u*u*(3 - 2*u)


def project(source):
    # Reproject pixel centres. The course's linear lat/lon mapping differs
    # noticeably from an unrotated patch in UTM 32N over five kilometres.
    transform = Transformer.from_crs(4326, 25832, always_xy=True)
    west, north = (340000, 5682000) if NORTH else (341000, 5681000)
    data = np.full((2, north-5675000, 346000-west), np.nan, np.float32)
    for path in tiles(source, NORTH):
        with rasterio.open(path) as src:
            assert src.crs.to_epsg() == 25832 and src.res == (1, 1)
            i = int(src.bounds.left) - west
            j = north - int(src.bounds.top)
            data[int(path.name.startswith('dom')), j:j+1000, i:i+1000] = src.read(1, masked=True).filled(np.nan)
    output = np.empty((2, *SHAPE), np.float32)
    for row in range(0, H+1, 256):
        z, x = np.mgrid[row:min(row+256, H+1), :W+1]
        e, n = transform.transform((x+X)/69700 + 6.77, 51.23 - (z+Z)/111250)
        for k in range(2):
            output[k, row:row+256] = ndi.map_coordinates(data[k], [north-n-.5, e-west-.5], order=1)
    dem, surface = output
    if not np.isfinite(dem).all() or dem.min() < 10:
        raise ValueError("Invalid DGM coverage")
    return dem - REFERENCE, np.where(np.isfinite(surface), surface-dem, 0)


def xy(node):
    return ((node.lon-6.77)*69700, (51.23-node.lat)*111250)


def area_polygons(area):
    for ring in area.outer_rings():
        yield sh.Polygon([xy(p) for p in ring], [[xy(p) for p in hole] for hole in area.inner_rings(ring)])


def burn(features):
    return rasterize(features, out_shape=SHAPE, transform=GRID, dtype="uint8")


GRASS, SAND, STONE, PAVING, ASPHALT = range(1, 6)


def landcover(source):
    categories = {key: [] for key in range(6)}
    water, paths, buildings = [], [], []
    for item in osmium.FileProcessor(str(source / "city.pbf")).with_locations().with_areas():
        if not (item.is_way() or item.is_area()):
            continue
        tags = item.tags
        if tags.get("tunnel", "no") != "no" or tags.get("bridge", "no") != "no":
            continue
        surface, highway = tags.get("surface"), tags.get("highway")
        if item.is_way():
            if not highway or tags.get("area") == "yes" or len(item.nodes) < 2:
                continue
            foot = highway in ("footway", "path", "pedestrian", "cycleway", "steps", "track")
            width = 2.4 if foot else (4 if highway in ("service", "living_street") else 6.5)
            if highway in ("primary", "secondary", "trunk"):
                width = 9
            if (value := tags.get("width", "")).replace(".", "", 1).isdigit():
                width = np.clip(float(value), 1.2, 20)
            line = sh.LineString([xy(p) for p in item.nodes])
            target = PAVING if foot or surface in ("paving_stones", "sett", "cobblestone") else ASPHALT
            if surface in ("fine_gravel", "gravel", "compacted", "sand", "unpaved", "ground", "dirt"):
                target = SAND
            elif surface == "asphalt":
                target = ASPHALT
            paths.append((line.buffer(width/2, quad_segs=2), target))
            continue
        if tags.get("building"):
            buildings.extend(area_polygons(item))
            continue
        if NORTH and item.orig_id() == 13897550:
            # Beyond the last paired cross-section south-west of the harbour
            # continue the bend with the real outer ring, not an end cap.
            extension = sh.box(X-1, -220, -2475, Z+H+1)
            water.extend(p.intersection(extension) for p in area_polygons(item))
            continue
        if tags.get("water") == "harbour" or tags.get("name") == "Yachthafen Düsseldorf":
            water.extend(area_polygons(item))
            continue
        if (tags.get("landuse") in ("grass", "forest", "meadow", "recreation_ground", "allotments", "farmland")
                or tags.get("natural") in ("grassland", "wood", "scrub", "heath")
                or tags.get("leisure") in ("park", "garden", "pitch") or surface == "grass"):
            category = GRASS
        elif tags.get("natural") in ("sand", "beach", "shingle") or surface in ("sand", "gravel"):
            category = SAND
        elif tags.get("amenity") == "parking" or surface == "asphalt":
            category = ASPHALT
        elif highway or surface in ("paving_stones", "concrete", "sett"):
            category = PAVING
        else:
            continue
        categories[category].extend(area_polygons(item))
    log("OSM polygons", [len(v) for v in categories.values()], len(water), "paths", len(paths))
    ground = burn([(p, key) for key, group in categories.items() for p in group] + paths)
    return ground, burn(buildings), burn(water)


def corridor(course, r=30):
    """Project onto line segments rather than snapping to four-metre route samples."""
    route = points(course["route"])
    offset = np.full(SHAPE, r+1, np.float32)
    target = np.zeros(SHAPE, np.float32)
    inner = np.zeros(SHAPE, np.float32)
    ceiling = np.full(SHAPE, 30, np.float32)
    for a, b in zip(route, np.roll(route, -1, axis=0)):
        elevated = min(a[2], b[2]) > 12
        if elevated and not NORTH:
            continue
        dx, dz, dy = b-a
        window = np.s_[int(min(a[1],b[1]))-Z-r:int(max(a[1],b[1]))-Z+r+2,
                       int(min(a[0],b[0]))-X-r:int(max(a[0],b[0]))-X+r+2]
        j, i = np.ogrid[window]
        x, z = i + X - a[0], j + Z - a[1]
        t = np.clip((x*dx + z*dz)/(dx*dx + dz*dz), 0, 1)
        dist = np.hypot(x - dx*t, z - dz*t)
        if elevated:
            # The west abutment of the Theodor-Heuss-Brücke is part of
            # the DGM. Cut a clearance envelope for the displaced upper
            # ramp without ever pulling the lower path or riverbed up.
            y = a[2]+t*dy
            cap = y-.16 - 2.2*smooth(12,13.4,y) + .08*np.maximum(0,dist-4.8)**2
            np.minimum(ceiling[window], cap, out=ceiling[window])
            continue
        hit = dist < offset[window]
        offset[window][hit] = dist[hit]
        target[window][hit] = (a[2] + t*dy - .16)[hit]
        # Store station z on the inner (left) side. Shifted positive to
        # reserve zero for the remainder of the course.
        if -40 < a[1] < 1060 and a[0] > -305 and dz > 0:
            along = a[1] + t*dz
            inner[window][hit] = np.where((x*dz-z*dx)[hit] > 0, along[hit]+50, 0)
    return offset, target, inner, ceiling


def model(dem, osm, harbour, course):
    river = sh.Polygon(np.vstack([points(course["eastBank"])[:,:2],
                                  points(course["westBank"])[::-1,:2]]))
    assert river.is_valid
    wet = burn([river]).astype(bool)
    z, x = np.ogrid[Z:Z+H+1, X:X+W+1]
    # Signed distance field. Keep the Rheinwerft hard and the floodplain
    # graded. Extend the harbour quay where the current route rounds the tip.
    dist, target, inner, ceiling = corridor(course)
    harbour = harbour.astype(bool)
    wet |= harbour
    # Course bank and OSM harbour rings meet at different sampling
    # densities. Remove needle-like land slivers where the two meet.
    wet |= ndi.binary_closing(wet, iterations=4)
    wet[dist <= 7.8] = False
    shore = ndi.distance_transform_edt(~wet).astype('f') - ndi.distance_transform_edt(wet).astype('f')
    shore -= np.sign(shore)*.5
    shore = ndi.gaussian_filter(shore, .95)
    quay = ((z > -1030) & (x > -390) & (x > -225+np.minimum(0, 900-z)*.6)) | (z > 1165)
    quay |= (x > -750) & (z < -1800) & (x > -.83*(-z+1800)-600)
    quay |= ndi.maximum_filter(harbour, 31)
    mole = quay & (z > 1165) & burn([sh.Polygon(LAUSWARD)]).astype(bool)
    quay &= ~mole
    # DGM includes water at different survey heights, holes beneath streets
    # and high retaining edges. Reject local outliers before fitting the banks.
    trimmed = np.clip(dem, 0, 18)
    median = ndi.median_filter(trimmed, 3)
    h = ndi.gaussian_filter(np.clip(trimmed, median-.45, median+.45), .85)
    h = np.maximum(h, np.where(quay, 3.85, 1.15))
    natural = np.minimum(h, .09 + .24*shore + .022*np.maximum(0, shore-4)**2)
    hard = (h + 1.8)*smooth(-.7, .8, shore) - 1.8
    # The beach runs out into the river. Keep the surveyed riprap behind it steep.
    steep = smooth(1.3, 2.3, h[mole])
    natural[mole] += (hard[mole] - natural[mole])*steep
    # Underwater vertices remain below the infinite water plane, including
    # all of the dredged harbour. No geometry at the water's exact height.
    h = np.where(quay, hard, natural)
    h[shore < -.6] = -np.minimum(2, -shore[shore < -.6]*1.6)
    h[np.abs(h) < .02] = -.02
    near = dist < 18
    # Keep Landtag on grade. At ramp ends, gradually reveal the underlying
    # relief rather than punching a raised causeway across either span.
    y = target[near]
    ramp = ((z > 1295) & (x < -300))
    deck = np.where(ramp[near], 0, smooth(9.4,11.8,y))
    blend = (1-smooth(4.6, np.where(quay[near], 10., 17.), dist[near]))*(1-deck)
    # Surveyed low-water stone steps are partly under the simulated quay.
    # Make a level shelf all the way to its lip on the river side.
    lip = quay[near] * (1-smooth(4.,11.,shore[near])) * smooth(-.4,.85,shore[near])
    apron = lip * (1-smooth(12.,18.,dist[near])) * (1-deck)
    blend = np.maximum(blend, apron)
    h[near] += (y - h[near])*blend
    h[near] = np.where(dist[near] <= 4.6, np.minimum(h[near], y), h[near])
    # The upper landing and independent wall meshes share one profile.
    # Place the rise behind the wall face so it cannot protrude through it.
    edge = inner > 0
    station = inner[edge]-50
    levels = course["quay"]
    span = np.interp(station, np.arange(len(levels)), [p["offset"] for p in levels])
    top = np.interp(station, np.arange(len(levels)), [p["top"] for p in levels])
    side = dist[edge]-span
    step = smooth(.34, 1.65, side)
    shelf = (1-step)*target[edge]+step*(top-.07)
    strength = smooth(-30, 0, station)*(1-smooth(1020,1050,station))*(1-smooth(4,11,side))
    h[edge] += (shelf-h[edge])*strength
    osm[edge] = np.where((side < 2) & (strength > .5), PAVING, osm[edge])
    h = np.minimum(h, ceiling)
    # Quantisation improves compression of flat and underwater spans.
    h = np.rint(h*100).astype(np.int16)
    if NORTH:
        # Keep cm precision on the course. Quantise the much larger
        # background to 4 cm steps (max. 2 cm deviation).
        far = (dist > 28) & (np.abs(h) > 4)
        h[far] = 4*np.rint(h[far]*.25).astype(np.int16)
    return h, shore, quay, dist


def bake_masks(osm, h, shore, quay, dist):
    z, x = np.ogrid[Z:Z+H+1, X:X+W+1]
    meadow = ((x < -200) & (z < 900) & (h < 620)) | ((z < -1080) & (x > -690) & (h < 770))
    grass = (osm == GRASS) | ((osm == 0) & meadow)
    # The empty pedestrian quays and their stone revetments take precedence
    # over road centrelines. The mapped parks and towpaths remain distinct.
    paving = quay & (shore < 24) & (h < 580)
    grass &= ~paving
    foot = np.where(quay, 118, 196)
    hard = np.where(osm == ASPHALT, 12, 118)
    hard = np.where(osm == SAND, 193, hard)
    hard = np.where(paving, 116, hard)
    hard = np.where((shore < 9) & ~quay, 192, hard)
    hard = np.where((dist < 3.45) & ~grass, foot, hard)
    hard = np.where((shore < np.where(quay, 1.65, 2.8)) | (h < 0), 255, hard)
    grass &= shore > np.where(quay, 2, 6)
    # Smooth masks in world space. A low-frequency channel modulates
    # chlorophyll and dry growth without projecting photography onto objects.
    rng = np.random.default_rng(2026)
    tone = np.full(SHAPE, .84, np.float32)
    for wavelength, gain in [(110, .11), (27, .08), (6, .05)]:
        noise = rng.standard_normal((H//wavelength+2, W//wavelength+2), dtype=np.float32)
        tone += gain*ndi.zoom(noise, np.divide(SHAPE,noise.shape), order=1)
    tone = np.clip(tone, .55, 1)*grass
    return ndi.gaussian_filter(tone, .72), ndi.gaussian_filter(hard.astype("f")/255, .54)


def prepare(course, source):
    dem, objects = project(source)
    log("Projected", 84 if NORTH else 60, "DGM/DOM tiles")
    osm, buildings, harbour = landcover(source)
    h, shore, quay, dist = model(dem, osm, harbour, course)
    log("Built relief", h.min(), h.max())
    grass, hard = bake_masks(osm, h, shore, quay, dist)
    np.save(WORK/"masks", np.stack([grass,hard]))
    # Morphological opening suppresses parked cars, wires, narrow objects
    # and LiDAR speckles. Keep the canopy porous and buildings opaque.
    tall = ndi.grey_opening(np.where(objects > 3.6, objects, 0), size=(3,3))
    canopy = ndi.gaussian_filter(np.clip(tall, 0, 200), .8)
    solid = ndi.maximum_filter(buildings, 3) > 0
    canopy[dist <= 4] = 0
    canopy[shore < -1] = 0
    # Decks are separate sheets, not solid dams. Their underside is traced
    # separately by the lighting pass. Ignore high DOM samples on the deck.
    decks = np.zeros(SHAPE, np.float32)
    for bridge in course["bridges"]:
        line = points(bridge["points"])
        for a,b in zip(line,line[1:]):
            for x,z,y in np.linspace(a,b, max(2,int(np.linalg.norm(b-a)*1.5))):
                i, j = round(x)-X, round(z)-Z
                decks[j, i] = y
    nearest = ndi.distance_transform_edt(decks == 0, return_indices=True)
    # The span at the Tonhalle is several metres wider than the others.
    mask = nearest[0] < np.where(np.abs(np.arange(Z,Z+H+1)[:,None]+180)<50, 17.5, 14)
    decks[mask] = decks[tuple(nearest[1][:,mask])]
    canopy[mask] = 0
    log("Prepared cover, canopy and bridge undersides")
    h.tofile(WORK/"height.i16")
    np.stack([h.astype('f')*.01, canopy, solid.astype('f'), decks]).tofile(WORK/"scene.f32")


def affected(previous):
    """Window x0 z0 x1 z1 around all changes since a previous build, plus the reach of its light."""
    old, new = (np.memmap(work/"scene.f32", "<f4", "r").reshape(4, *SHAPE) for work in (previous, WORK))
    changed = np.zeros(SHAPE, bool)
    for a, b in zip(old, new):
        changed |= a != b
    if not changed.any():
        return None
    (z, x), = ndi.find_objects(changed.astype("u1"))
    log("Changed", changed.sum(), "cells, x", x.start+X, x.stop-1+X, "z", z.start+Z, z.stop-1+Z)
    reach = 385  # horizon.cpp looks 384 m far
    return max(0, x.start-reach), max(0, z.start-reach), min(W+1, x.stop+reach), min(H+1, z.stop+reach)


def relight(directions, previous=None):
    window = affected(previous) if previous else (0, 0, W+1, H+1)
    if window:
        subprocess.run([WORK/"horizon", *map(str, (W+1, H+1, directions, *window))], cwd=WORK, check=True)
    if previous:
        light = np.fromfile(previous/"light.f32", "<f4").reshape(2, *SHAPE)
        if window:
            x0, z0, x1, z1 = window
            part = np.s_[:, z0:z1, x0:x1]
            light[part] = np.memmap(WORK/"light.f32", "<f4", "r", shape=light.shape)[part]
        light.tofile(WORK/"light.f32")


def pack(output):
    h = np.fromfile(WORK/"height.i16", dtype='<i2').reshape(SHAPE)
    # Delta predictor along x. Store the two bytes of zigzag residuals
    # separately so DEFLATE can use long runs in the high plane.
    h[:,1:] -= h[:,:-1]
    zig = ((h << 1) ^ (h >> 15)).astype('<u2')
    masks = np.load(WORK/"masks.npy")
    light = np.fromfile(WORK/"light.f32", dtype='<f4').reshape(2,*SHAPE)
    rgba = np.concatenate([masks, light])[:, :H, :W]
    if NORTH:
        # Keep the entire height lattice. Only the texture footprint changes.
        scale = 1/DOMAIN["texel"]
        rgba = ndi.zoom(rgba, (1,scale,scale), order=1, grid_mode=True, mode="nearest")
        rgba[3] = np.round(rgba[3]*31)/31
    # Store separate planes on disk. A single RGBA8 upload in Three.js.
    planes = np.rint(np.clip(rgba,0,1)*63).astype('u1')
    output.mkdir(exist_ok=True, parents=True)
    target = output/DOMAIN["file"]
    with gzip.GzipFile(filename="", fileobj=target.with_suffix(".tmp").open("wb"),
                       mode="wb", compresslevel=5, mtime=0) as f:
        f.write(b"RHE1")
        f.write((zig & 255).astype("u1").tobytes())
        f.write((zig >> 8).astype("u1").tobytes())
        f.write(planes.tobytes())
    target.with_suffix(".tmp").replace(target)
    log("Published", target, target.stat().st_size/1e6, "MB")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--course", type=Path, default=Path("src/course"))
    parser.add_argument("--source", type=Path, default=SOURCE)
    parser.add_argument("--output", type=Path, default=CACHE / "strom-assets/terrain")
    parser.add_argument("--work", type=Path, help="folder for intermediate rasters")
    parser.add_argument("--previous", type=Path,
                        help="intermediate folder of a complete build. Trace light near changes only")
    parser.add_argument("--draft", action="store_true")
    parser.add_argument("--relight", action="store_true")
    parser.add_argument("--north", action="store_true")
    args = parser.parse_args()
    curve = subprocess.check_output(["node", HERE/"course.mjs", args.course])
    course = json.loads(curve)
    configure(course, args.north, args.work)
    if args.previous and args.previous.resolve() == WORK.resolve():
        parser.error("--previous needs a separate --work")
    if not args.relight:
        (WORK/"course.json").write_bytes(curve)
        prepare(course, args.source)
    subprocess.run(["g++", "-O3", "-std=c++17", "-fopenmp", "-march=native",
                    HERE/"horizon.cpp","-o",WORK/"horizon"],check=True)
    relight(8 if args.draft else 64, args.previous)
    log("Lighting done")
    pack(args.output)


if __name__ == "__main__":
    main()
