"""Find crown candidates in the 1-m WMS. Protect built areas and transport corridors."""
import os
os.environ.setdefault("OSMIUM_POOL_THREADS", "1")
import numpy as np
import osmium
from PIL import Image
from pyproj import Transformer
from scipy.ndimage import gaussian_filter, maximum_filter
import shapely as geo
from sources import BERLIN, CACHE, raster, tiles

to_degrees = Transformer.from_crs(25833, 4326, always_xy=True).transform


def local(lon, lat):
    return (lon - 13.25) * 67900, (52.49 - lat) * 111270


def meters(east, north):
    return local(*to_degrees(east, north))


def crowns(east, north):
    # Red channel uniquely identifies each WMS class. Tallest class is
    # brown (125 in the map, 137 in the legend). White includes no-data.
    red = np.asarray(Image.open(raster(east, north)).convert("RGB"))[:, :, 0]
    heights = {255: 0, 233: 0.1, 211: 0.6, 163: 1.8, 85: 3.8, 76: 7.5,
               56: 12.5, 112: 17.5, 38: 22.5, 125: 27, 137: 27}
    table = np.full(256, np.nan, np.float32)
    for channel, h in heights.items():
        table[channel] = h
    h = table[red]
    if np.isnan(h).any():
        raise ValueError(f"WMS palette changed in {east}, {north}")
    rng = np.random.default_rng(east + north)
    # Broad height bands often form plateaus. Low-pass noise separates
    # adjoining crowns there. Plus a few candidates in the lower storey.
    smooth = gaussian_filter(h, 1.55)
    relief = smooth + 5.2 * gaussian_filter(rng.standard_normal(h.shape, dtype=np.float32), 1.25)
    row, col = np.where((maximum_filter(relief, 5) == relief) & (h >= 7) & (smooth >= 4))
    x, z = meters(east + col + .5, north + 2000 - row - .5)
    top = np.column_stack((x, z, .6 * h[row, col] + .4 * smooth[row, col]))
    row, col = np.where((h >= 1.5) & (rng.random(h.shape, dtype=np.float32) < .05))
    x, z = meters(east + col + .5, north + 2000 - row - .5)
    lower = np.column_stack((x, z, np.minimum(h[row, col], 3.8)))
    return top, lower


def protected():
    wk = osmium.geom.WKBFactory()
    areas = []
    radii = []
    file = osmium.FileProcessor(str(BERLIN / "berlin-west.osm.pbf")).with_locations().with_areas()
    for feature in file:
        if feature.is_node() or feature.is_relation():
            continue
        tags = feature.tags
        if feature.is_area():
            if tags.get("building") or tags.get("building:part"):
                margin = 2.8
            elif (tags.get("natural") in ("water", "beach", "wetland", "sand")
                  or tags.get("waterway") == "riverbank" or tags.get("water")):
                margin = 2
            elif (tags.get("leisure") in ("pitch", "track", "playground")
                  or tags.get("amenity") == "parking" or tags.get("railway") == "platform"
                  or tags.get("area:highway")):
                margin = 1.1
            else:
                continue
            geom = wk.create_multipolygon(feature)
        else:
            if tags.get("tunnel") in ("yes", "building_passage"):
                continue
            road = tags.get("highway")
            if tags.get("railway") in ("rail", "light_rail", "tram", "subway"):
                margin = 4.5
            elif road:
                if road in ("footway", "cycleway", "path", "steps", "bridleway"):
                    margin = 1.45
                elif road in ("track", "service", "pedestrian"):
                    margin = 2.45
                elif road in ("motorway", "trunk", "primary"):
                    margin = 7.4
                elif road in ("secondary", "tertiary"):
                    margin = 4.6
                else:
                    margin = 3.75
            elif tags.get("waterway"):
                margin = 2
            else:
                continue
            if len(feature.nodes) < 2:
                continue
            try:
                geom = wk.create_linestring(feature)
            except RuntimeError:
                continue  # degenerate OSM line
        areas.append(geom)
        radii.append(margin)
    polys = geo.transform(geo.from_wkb(areas), local, interleaved=False)
    return geo.buffer(polys, radii, quad_segs=3)


if __name__ == "__main__":
    print("OSM", flush=True)
    mask = protected()
    (CACHE / "protected.wkb").write_bytes(geo.to_wkb(geo.GeometryCollection(mask)))
    for east, north in tiles():
        canopies, shoots = crowns(east, north)
        print(east, north, len(canopies), len(shoots), flush=True)
        np.savez(CACHE / f"{east}_{north}.npz", canopy=canopies, shoots=shoots)
