"""Condense surveyed terrain into strips of meadow beside the three paths."""
import gzip
import json
import os
from pathlib import Path
import subprocess
import sys

os.environ.update(OPENBLAS_NUM_THREADS="1", OMP_NUM_THREADS="1", OSMIUM_POOL_THREADS="1")
import numpy as np
import osmium
from PIL import Image
import shapely as sh

# Reuse the north tree survey's projection, OSM categories and LoD2 footprints.
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "nordgruen"))
from crowns import footprints, local, osm
from sources import CACHE, WORK, tiles

ASSETS = CACHE / "strom-assets"


def points(curve):
    return np.array([[p["x"], p["z"]] for p in curve])


def north_surface():
    # Keep one byte per metre. Zero marks anything but the meadow material,
    # including the full range of encoded cultivation angles (160..255).
    surface = np.zeros((16384, 12288), "u1")
    for path in (ASSETS/"fernrelief").glob("*-*.webp"):
        i, j = (1024*int(v) for v in path.stem.split("-"))
        with Image.open(path) as src:
            r, g, b, a = np.asarray(src.convert("RGBA"))[16:-16, 16:-16].transpose(2, 0, 1)
        dry = np.clip(r.astype(int)-g+48, 1, 80)
        surface[j:j+1024, i:i+1024] = np.where(a == 112, dry, 0)
    if not surface.any():
        raise ValueError("Missing fernrelief pages")
    return surface, [-10240, -16384], 1


def city_surface(grid):
    with gzip.open(ASSETS/"terrain"/grid["file"]) as f:
        assert f.read(4) == b"RHE1"
        f.seek(4+2*grid["vertices"])
        w, h = grid["textureWidth"], grid["textureHeight"]
        grass = np.frombuffer(f.read(w*h), "u1").reshape(h, w)
    return 72-grass, [grid["X"], grid["Z"]], grid["texel"]


def checksum(course, route):
    curves = [route, course.get("sharedAxis", []), course["eastBank"], course["westBank"],
              *course.get("basins", []), *(b["points"] for b in course["bridges"])]
    vertices = [(p["x"], p["z"]) for curve in curves for p in curve]
    vertices.extend((s["from"], s["to"]) for s in course.get("spans", []))
    result = 0
    for p in vertices:
        for value in p:
            result = (31*result + int(np.floor(value*100 + .5))) % 2**32
    return result


def north_masks(course):
    shapes, _ = osm()
    # These four cycle paths are the ridden line itself. Around the eased
    # bends at Bockum and Wittlaer their original alignment is up to several
    # metres off the rendered path. Protect the latter in protect(), while
    # retaining the separate footpaths and driveways at these junctions.
    ridden = {25019743, 467470543, 52253935, 29407769}
    for way in osmium.FileProcessor(str(WORK/"nord.pbf")).with_locations():
        if way.is_way() and way.id in ridden and way.tags.get("bicycle") == "designated":
            shapes["trail"].remove(sh.LineString([local(p.lon, p.lat) for p in way.nodes]))
    for e, n, _ in tiles(course):
        shapes["building"].extend(footprints(e, n))
    return [(sh.STRtree(shapes[key]), margin) for key, margin in
            (("building", 2), ("water", 1.4), ("road", 4.2), ("trail", 1.65), ("industrial", 1))]


def city_masks():
    buildings = []
    factory = osmium.geom.WKBFactory()
    for area in osmium.FileProcessor(str(CACHE/"rheinkurs/city.pbf")).with_areas():
        if area.is_area() and ("building" in area.tags or area.tags.get("natural") == "water"):
            shape = sh.from_wkb(factory.create_multipolygon(area))
            buildings.append(sh.transform(shape, local, interleaved=False))
    return [(sh.STRtree(buildings), 2)]


def protect(course, xy, masks):
    # Test the entire quadrilateral (not just sampled roots) including the
    # closing edge and ramps. Leave 45 cm for bent foliage and wind.
    def line(v, radius, closed=False):
        if closed:
            v = np.vstack([v, v[0]])
        segments = sh.linestrings(np.stack([v[:-1], v[1:]], axis=1))
        masks.append((sh.STRtree(segments), radius + .45))

    line(xy, 1.65 if "sharedAxis" in course else 2.35, True)
    if "sharedAxis" in course:
        line(points(course["sharedAxis"]), 2.7)
    for bridge in course["bridges"]:
        line(points(bridge["points"]), 35)
    rings = [course["eastBank"] + course["westBank"][::-1], *course.get("basins", [])]
    masks.append((sh.STRtree([sh.Polygon(points(p)) for p in rings]), 2))


def survey(course, route, surface, masks):
    xy = points(route)
    p = np.array([[r["x"], r["y"], r["z"]] for r in route])
    along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    right = (np.roll(xy, -1, axis=0)-np.roll(xy, 1, axis=0))[:, ::-1]*[-1, 1]
    right /= np.linalg.norm(right, axis=1)[:, None]
    masks = masks.copy()
    protect(course, xy, masks)
    # Refine the acute junction of the footpath and driveways at Bockum.
    # One 4 m cell there would block both verges across the entire bend.
    knots = np.arange(len(route), dtype=float)
    if "sharedAxis" in course:
        bend = knots[(along > 23620) & (along < 23655)]
        knots = np.sort(np.r_[knots, (bend[:, None] + np.arange(1, 8)/8).ravel()])
        i = knots.astype(int)
        t = knots[:, None] - i[:, None]
        xy = xy[i] + t*(xy[(i+1) % len(route)] - xy[i])
        right = right[i] + t*(right[(i+1) % len(route)] - right[i])
        along = along[i]
    # Interpolate both normals exactly as in the riding scene.
    edges = np.r_[np.arange(-12, -1.99, .5), np.arange(2, 12.01, .5)]
    corners = xy[:, None, :] + right[:, None, :]*edges[None, :, None]
    following = np.roll(corners, -1, axis=0)
    a, b = corners[:, :-1], corners[:, 1:]
    c, d = following[:, :-1], following[:, 1:]
    data, origin, scale = surface
    good = np.ones(a.shape[:2], bool)
    good[:, edges[:-1] == -2] = False
    if "sharedAxis" in course:
        # Keep the park and levees. Leave Stockum, the bridge ramps, the
        # whole industrial peninsula, quay walls and ferry slip unplanted.
        # Haus Werth's railing ends at z=-9360, the landing wall starts
        # at z=-8146. Keep the open floodplain between them planted.
        for start, stop in [(770, 2830), (4550, 6980), (13520, 19580),
                            (25580, 25890), (26550, 26651), (27848, 28940),
                            (31100, 31580), (33245, 35335), (36050, 37000)]:
            good[(along >= start-4) & (along < stop)] = False
        # On the shared road each direction plants only its outside verge.
        for span in course["spans"]:
            good[(along >= span["from"] - 30) & (along < span["to"] + 30)] = False
        for lane in course["shared"]:
            shared = (along >= lane["from"] - .01) & (along < lane["to"] - .01)
            good[shared, :len(edges)//2] = False
    else:
        # The city routes share the meadows between the two bridge ramps.
        end = 5520 if len(route) < 3000 else 9440
        good[(along < 3580) | (along > end)] = False

    # On the long circuit all four surrounding texels must be meadow.
    # The city map encodes continuous grass cover. Test the same bilinear
    # sample as the terrain shader, including its half-metre offset.
    tone = np.zeros_like(good, dtype=float)
    for t in np.linspace(0, 1, 13):
        for s in (0, .5, 1):
            v = (1-t)*(a*(1-s)+b*s) + t*(c*(1-s)+d*s)
            grid = (v-origin+.5)/scale-.5
            x, z = np.floor(grid).astype(int).transpose(2, 0, 1)
            if "sharedAxis" not in course:
                u, w = grid[:, :, 0]-x, grid[:, :, 1]-z
                sample = ((1-u)*data[z, x]+u*data[z, x+1])*(1-w) + (
                           (1-u)*data[z+1, x]+u*data[z+1, x+1])*w
                # At least 32 of 63 grass units, stored here as 72 - grass.
                good &= sample <= 72 - 32
                tone += 4*sample
                continue
            for dx, dz in ((0, 0), (0, 1), (1, 0), (1, 1)):
                values = data[z+dz, x+dx]
                good &= values > 0
                tone += values
    tone /= 13*3*4
    # The first planting band is inset 15 cm from the half-metre lattice.
    inset = 2.15 if "sharedAxis" in course else 2.85
    good[:, np.maximum(abs(edges[1:]), abs(edges[:-1])) <= inset] = False
    limits = np.sign(edges)*np.maximum(abs(edges), inset)
    vertices = xy[:, None, :] + right[:, None, :]*limits[None, :, None]
    i, j = np.where(good)
    n = (i+1) % len(xy)
    strips = sh.polygons(np.stack([vertices[i, j], vertices[i, j+1],
                                   vertices[n, j+1], vertices[n, j]], axis=1))
    for tree, distance in masks:
        blocked, _ = tree.query(strips, predicate="dwithin", distance=distance)
        good[i[blocked], j[blocked]] = False

    # Merge adjacent intervals laterally and run-length encode along the road.
    # Signed half metres are measured from the ridden line, positive to the right.
    rows = []
    active = {}
    for i, row in enumerate(good):
        changes = np.flatnonzero(np.diff(np.r_[False, row, False]))
        for j, k in changes.reshape(-1, 2):
            tint = min(3, int(np.mean(tone[i, j:k]) // 15))
            key = int(2*edges[j]), int(2*edges[k]), tint
            if key not in active or active[key][1] != i:
                active[key] = [i, i, *key]
                rows.append(active[key])
            active[key][1] += 1
    knots = np.r_[knots, len(route)]
    print(len(route), "edges,", np.diff(knots)[good.any(axis=1)].sum()*4,
          "m with grass,", len(rows), "runs", flush=True)
    if not rows:
        raise ValueError("No matching meadow strips")
    return [f"{len(route)},{checksum(course, route)}"] + [
        f"{knots[start]:.9g},{knots[end]:.9g},{l},{r},{tint}" for start, end, l, r, tint in rows]


if __name__ == "__main__":
    course = json.loads(subprocess.check_output(["node", "tools/long-course/export.mjs"]))
    city = json.loads(subprocess.check_output(["node", "tools/terrain/course.mjs", "src/course"]))
    lines = survey(course, course["route"], north_surface(), north_masks(course))
    urban = city_masks()
    lines += survey(city, city["route"], city_surface(city["rhine"]), urban)
    lines += survey(city, city["northRoute"], city_surface(city["north"]), urban)
    Path("src/verge/meadows.csv").write_text("\n".join(lines)+"\n")
