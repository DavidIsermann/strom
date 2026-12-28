"""One-time projection of NRW rasters and OSM land use onto the course grid."""
import argparse
import os

os.environ.update(OPENBLAS_NUM_THREADS="1", OMP_NUM_THREADS="1", OSMIUM_POOL_THREADS="1")
import numpy as np
import osmium
from PIL import Image
from pyproj import Transformer
import rasterio
from rasterio.features import rasterize
from scipy import ndimage as ndi
import shapely as sh

from fetch import CACHE, WORK, WEST, EAST, NORTH, SOUTH, elevation, orthophotos

X, Z, W, H = -10240, -16384, 12288, 16384
SHAPE = H+1, W+1
WORLD = rasterio.Affine.translation(X-.5, Z-.5)
URBAN, HARD, GRASS, WOODS, GRAVEL, CROP = 1, 2, 3, 4, 5, 64


def grid(name, mode="r"):
    return np.memmap(WORK / name, dtype="<i2" if name in ("dem", "bed") else "u1",
                     mode=mode, shape=(3, *SHAPE) if name == "photo" else SHAPE)


def project(photo):
    # The source mosaic and the much smaller published files never coexist
    # in RAM. Each product is projected separately, one 128 m strip at a time.
    cols = (EAST-WEST+int(photo))*1000
    shape = (3 if photo else 1, (NORTH-SOUTH)*1000, cols)
    mosaic = np.empty(shape, "u1" if photo else "<i2")
    for e, n, path in (orthophotos() if photo else elevation()):
        i, j = (e-WEST)*1000, (NORTH-n)*1000
        if photo:
            with Image.open(path) as src:
                mosaic[:, j-2000:j, i:i+2000] = np.asarray(src).transpose(2, 0, 1)
        else:
            with rasterio.open(path) as src:
                assert src.crs.to_epsg() == 25832 and src.res == (1, 1)
                raw = src.read(1, masked=True)
                if raw.min() < 5 or raw.max() > 200 or np.ma.is_masked(raw):
                    raise ValueError(f"Bad DGM coverage in {path}")
                mosaic[0, j-1000:j, i:i+1000] = np.rint((raw.data-27.7)*100)
    output = grid("photo", "w+") if photo else grid("dem", "w+")[None, ...]
    crs = Transformer.from_crs(4326, 25832, always_xy=True)
    # Interpolate the projection only. At 64 m spacing the curvature error
    # is below a millimetre. Sample the source rasters at their pixel centres.
    z, x = np.mgrid[0:H+1:64, 0:W+1:64]
    east, north = crs.transform(6.77+(x+X)/69700, 51.23-(z+Z)/111250)
    uv = np.stack((NORTH*1000-north-.5, east-WEST*1000-.5))
    assert uv.min() >= 0 and np.all(uv.max(axis=(1, 2)) < np.array(shape[1:])-1)
    for row in range(0, H+1, 128):
        p = np.mgrid[row:min(row+128, H+1), :W+1].astype("f")/64
        coords = np.stack([ndi.map_coordinates(v, p, order=1, output="f") for v in uv])
        for src, dst in zip(mosaic, output):
            ndi.map_coordinates(src, coords, order=1, output=dst[row:row+128])
    output.flush()
    print("Projected", "DOP" if photo else "DGM", flush=True)


def category(tags):
    use, natural = tags.get("landuse"), tags.get("natural")
    if use in ("farmland", "orchard", "vineyard", "plant_nursery"):
        return CROP
    if use == "forest" or natural in ("wood", "scrub"):
        return WOODS
    if (use in ("grass", "meadow", "recreation_ground", "allotments", "village_green")
            or natural in ("grassland", "heath") or tags.get("leisure") in ("park", "garden", "pitch")):
        return GRASS
    if natural in ("beach", "sand", "shingle") or use in ("quarry", "railway", "construction"):
        return GRAVEL
    if (tags.get("amenity") == "parking" or tags.get("surface") in ("concrete", "asphalt", "paving_stones")
            or tags.get("aeroway") in ("apron", "runway", "taxiway")):
        return HARD
    if use in ("residential", "commercial", "industrial", "retail"):
        return URBAN
    return 0


def coords(ring):
    return [((p.lon-6.77)*69700, (51.23-p.lat)*111250) for p in ring]


def landuse():
    features = []
    for area in osmium.FileProcessor(str(CACHE/"fernkurs/local.pbf")).with_locations().with_areas():
        if not area.is_area() or not (tag := category(area.tags)):
            continue
        for ring in area.outer_rings():
            polygon = sh.Polygon(coords(ring), [coords(hole) for hole in area.inner_rings(ring)])
            if polygon.area < 8:
                continue
            key = tag
            if tag == CROP:
                # The long axis of each minimum-area rectangle gives one
                # plausible direction for cultivation marks over a whole parcel.
                side = np.diff(np.asarray(polygon.minimum_rotated_rectangle.exterior.coords), axis=0)
                dx, dz = side[np.argmax(np.sum(side**2, axis=1))]
                key += round((np.arctan2(dz, dx) % np.pi)*127/np.pi)
            features.append((polygon, key))
    # Smaller enclosed plots win. No road or building geometry in this layer.
    features.sort(key=lambda pair: -pair[0].area)
    out = grid("land", "w+")
    rasterize(features, out=out, transform=WORLD)
    out.flush()
    print(len(features), "land use polygons,", sum(key >= CROP for _, key in features), "fields", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("layers", nargs="*", default=["dem", "land", "photo"])
    args = parser.parse_args()
    if "dem" in args.layers:
        project(False)
    if "land" in args.layers:
        landuse()
    if "photo" in args.layers:
        project(True)
