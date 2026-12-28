"""Fit the surveyed relief to the long course and publish four sparse elevation strips."""
import argparse
import gzip
import json
from pathlib import Path
import subprocess
import time

from prepare import (CACHE, H, W, WORK, WORLD, X, Z, coords, grid, ndi, np, osmium, rasterize, sh)

HERE = Path(__file__).parent
OUTPUT = CACHE / "strom-assets/fernrelief"
TILE, PAGE = 128, 1024
start = time.perf_counter()


def log(*args):
    print(f"{time.perf_counter()-start:6.1f}s", *args, flush=True)


def points(curve):
    return np.array([[p["x"], p["z"], p["y"]] for p in curve])


def smooth(lo, hi, x):
    t = np.clip((x-lo)/(hi-lo), 0, 1)
    return t*t*(3-2*t)


def waterways(course):
    east, west = [points(course[k])[:, :2] for k in ("eastBank", "westBank")]
    river = sh.Polygon(np.vstack([east, [east[-1, 0], 24], [west[-1, 0], 24], west[::-1]]))
    basins = [sh.Polygon(points(b)[:, :2]) for b in course["basins"]]
    if not river.is_valid or any(not p.is_valid for p in basins):
        raise ValueError("Invalid course water polygons")
    # Continue around the northern bend past the final paired cross section.
    a, b = west[0], east[0]
    slope = (b[1]-a[1])/(b[0]-a[0])
    edge = a[1]+24
    clip = sh.Polygon([(-8400, -18000), (-1800, -18000), (-1800, -14700),
                       (a[0]+(-14700-edge)/slope, -14700), (-8400, edge+(-8400-a[0])*slope)])
    extra = []
    for area in osmium.FileProcessor(str(CACHE/"fernkurs/local.pbf")).with_locations().with_areas():
        if not area.is_area() or area.orig_id() not in (29300192, 13166884, 143657090):
            continue
        for ring in area.outer_rings():
            polygon = sh.Polygon(coords(ring))
            if area.orig_id() == 29300192:
                basins.append(polygon)
            else:
                extra.append(polygon.intersection(clip))
    return sh.union_all([river, *extra, *basins]).buffer(1.7).buffer(-1.7), sh.union_all(basins)


def corridor(course):
    route = points(course["route"])
    delta = np.roll(route, -1, axis=0)-route
    length = np.linalg.norm(delta, axis=1)
    station = length.cumsum()-length
    spans = [(s["from"], s["to"]) for s in course["spans"]]

    def project(x0, z0, shape):
        # Four independent constraints: proximity, grade, bridge transition,
        # and a ceiling. A raised deck can cut a ramp but cannot raise a path
        # below it. Compare each sample with *all* nearby route segments.
        dist = np.full(shape, 24, "f")
        target = np.zeros(shape, "f")
        weight = np.zeros(shape, "f")
        cap = np.full(shape, 200, "f")
        near = np.flatnonzero((route[:, 0] > x0-30) & (route[:, 0] < x0+shape[1]+30)
                              & (route[:, 1] > z0-30) & (route[:, 1] < z0+shape[0]+30))
        for k in near:
            a, b, y = route[k]
            dx, dz, dy = delta[k]
            i, j = round(a)-x0, round(b)-z0
            sl = np.s_[max(j-24, 0):max(0, min(j+25, shape[0])),
                       max(i-24, 0):max(0, min(i+25, shape[1]))]
            v, u = np.ogrid[sl]
            x, z = u+x0-a, v+z0-b
            along = (x*dx+z*dz)/(dx*dx+dz*dz)
            t = np.clip(along, 0, 1)
            d = np.hypot(x-dx*t, z-dz*t)
            s = station[k]+t*length[k]
            inside = max((min(station[k]-lo, hi-station[k]) for lo, hi in spans), default=-100)
            if inside > -6:
                depth = np.maximum.reduce([np.minimum(s-lo, hi-s) for lo, hi in spans])
                deck = smooth(1, 38, depth)
            else:
                deck = np.zeros_like(d)
            grade = y+t*dy-.12
            # 3.9 m flat shelf covers the lane, shoulder and 1 m mesh diagonal.
            # At crossings the lower path always wins, including over shared lanes.
            # Beyond each endpoint, let the ceiling rise faster than the
            # steepest grade. Otherwise adjacent samples cut into climbs.
            top = grade-.58*deck+.065*np.maximum(0, d-3.9)**2+.05*length[k]*np.abs(along-t)
            np.minimum(cap[sl], top, out=cap[sl])
            hit = (d < dist[sl]) & (deck < 1)
            dist[sl][hit] = d[hit]
            target[sl][hit] = grade[hit]
            weight[sl][hit] = 1-deck[hit]
        return dist, target, weight, cap

    return project


def relief(course, water, basins):
    dem, bed, shore = grid("dem"), grid("bed", "w+"), grid("shore", "w+")
    verge = grid("verge", "w+")
    # DGM was stored relative to 27.7 m solely for signed cm storage.
    # Convert once to the course's spatially varying low-water definition.
    correction = (27.7-np.asarray(course["water"], dtype="f"))[:, None]
    project = corridor(course)
    # Exact segment distances near the waterline avoid the sawtooth along
    # a diagonal vertical quay that a pure one-metre mask would produce.
    edges = [sh.linestrings(np.stack([v[:-1], v[1:]], axis=1))
             for ring in sh.get_parts(water.boundary) if len(v := sh.get_coordinates(ring)) > 1]
    bank_index = sh.STRtree(np.concatenate(edges))
    for j in range(0, H, PAGE):
        for i in range(0, W, PAGE):
            ox, oz = max(0, i-40), max(0, j-40)
            sl = np.s_[oz:j+PAGE+41, ox:i+PAGE+41]
            dst = np.s_[j:j+PAGE+1, i:i+PAGE+1]
            crop = np.s_[j-oz:j-oz+PAGE+1, i-ox:i-ox+PAGE+1]
            raw = dem[sl].astype("f")*.01+correction[sl[0]]
            h = ndi.gaussian_filter(np.maximum(raw, .58), .87)
            bank = np.full(h.shape, 56, "f")
            bounds = sh.box(X+ox, Z+oz, X+ox+h.shape[1], Z+oz+h.shape[0])
            if water.intersects(bounds):
                transform = WORLD * WORLD.translation(ox, oz)
                wet = rasterize([water], out_shape=h.shape, transform=transform).astype(bool)
                if wet.any():
                    bank = (ndi.distance_transform_edt(~wet)-ndi.distance_transform_edt(wet)).astype("f")
                    bank = ndi.gaussian_filter(bank-.5*np.sign(bank), .72)
                    v, u = np.nonzero(np.abs(bank) < 3)
                    probes = sh.points(X+ox+u, Z+oz+v)
                    ids, distances = bank_index.query_nearest(probes, all_matches=False, return_distance=True)
                    v, u = v[ids[0]], u[ids[0]]
                    bank[v, u] = np.where(wet[v, u], -distances, distances)
                    hard = rasterize([basins], out_shape=h.shape, transform=transform)
                    quay = ndi.maximum_filter(hard, 23) > 0
                    slope = .225*bank+.018*np.maximum(0, bank-4)**2-.31*np.minimum(0, bank+1)**2
                    wall = np.minimum(np.maximum(h, 3.9), 2.65*bank)
                    h = np.where(quay, np.maximum(-3.6, wall), np.maximum(-2, np.minimum(h, slope)))
            d, target, weight, cap = project(X+ox, Z+oz, h.shape)
            # Preserve the measured dike slopes immediately outside the crown.
            blend = (1-smooth(3.9, 10+np.minimum(8, np.abs(target-h)*2.5), d))*weight
            # A short movable span can run out of approach before the
            # 38 m transition finishes. Its embankment ends at the quay.
            blend *= smooth(.55, 2.65, bank)
            h = np.minimum(h+(target-h)*blend, cap)
            cm = np.rint(h*100).astype("<i2")
            cm[cm == 0] = -1
            bed[dst] = cm[crop]
            verge[dst] = np.rint(255*weight[crop]*(1-smooth(4.5, 8, d[crop])))
            shore[dst] = np.clip(np.round(128+4*bank[crop]), 0, 255)
        if j % (4*PAGE) == 0:
            log("Shaped to z =", j+Z+PAGE)
    bed.flush()
    shore.flush()
    verge.flush()


def masks(course, water):
    path = sh.LineString(points(course["route"])[:, :2])
    def burn(polygon, size):
        return rasterize([polygon], out_shape=(H//size, W//size), all_touched=True,
                         transform=WORLD*WORLD.scale(size))
    detail = burn(path.buffer(142), TILE) | burn(water.boundary.buffer(52), TILE)
    pages = burn(path.buffer(730), PAGE)
    return detail, pages


def pack(output, detail, pages):
    bed = grid("bed")
    photo = pages.repeat(PAGE//TILE, 0).repeat(PAGE//TILE, 1)
    # Quantisation depends on global position, including on shared edges.
    # Keep full centimetres in the riding corridor. The far field uses 8 cm.
    for band in range(4):
        low, high = [], []
        rows = np.s_[band*H//(4*TILE):(band+1)*H//(4*TILE)]
        flags = detail[rows]+2*photo[rows]
        for j in range(rows.start, rows.stop):
            for i in range(W//TILE):
                step = 1 if detail[j, i] else 4
                x, z = i*TILE, j*TILE
                tile = bed[z:z+TILE+1:step, x:x+TILE+1:step].copy()
                if step == 4:
                    inner = tile[1:-1, 1:-1]
                    inner[:] = np.rint(inner/8)*8
                    inner[inner == 0] = -1
                y = tile.ravel()
                y[1:] -= y[:-1]
                zig = ((y << 1) ^ (y >> 15)).astype("<u2")
                low.append(zig.astype("u1").tobytes())
                high.append((zig >> 8).astype("u1").tobytes())
        target = output / f"{band}.bin"
        tmp = target.with_suffix(".tmp")
        with tmp.open("wb") as stream, gzip.GzipFile(filename="", fileobj=stream, mode="wb",
                                                    compresslevel=5, mtime=0) as f:
            f.write(b"FRL1" + bytes([band]) + flags.astype("u1").tobytes())
            f.write(b"".join(low))
            f.write(b"".join(high))
        tmp.replace(target)
        log("Wrote", target.name, round(target.stat().st_size/1e6, 2), "MB")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--course", type=Path, default=Path("src/long-course"))
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    data = subprocess.check_output(["node", HERE/"course.mjs", args.course])
    course = json.loads(data)
    water, basins = waterways(course)
    detail, pages = masks(course, water)
    log(int(detail.sum()), "fine tiles,", int(pages.sum()), "pages")
    relief(course, water, basins)
    pack(args.output, detail, pages)
    np.save(WORK/"pages", pages)
    (WORK/"course.json").write_bytes(data)
