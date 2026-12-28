"""Pack screened crown groups on sight lines over the Rhine."""
import argparse
from collections import defaultdict
import json

import numpy as np
from rasterio import Affine
from rasterio.features import rasterize
from scipy.spatial import cKDTree
import shapely as geo

from survey import TMP, ROOT, CACHE
from plan import vistas, xy

DEST = ROOT / "src/uferferne/banks.csv"


def water(course):
    banks = course["eastBank"] + course["westBank"][::-1]
    return [geo.Polygon(list(map(xy, ring))) for ring in [banks, *course["basins"]]]


def protected(course):
    # Also reserve the return pan towards the stadium, the approach
    # behind sign 759, and every span including both abutments.
    path = np.array([[p["x"], p["z"], p["y"]] for p in course["route"]])
    along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]

    def fan(start, end, *points):
        section = path[(along >= start) & (along <= end), :2]
        return geo.MultiPoint(np.vstack((section, points))).convex_hull.buffer(10)

    reserve = [vistas(course),
               fan(33080, 33750, (-2715, -3580), (-2440, -3430)),
               fan(24440, 24620, (-2204, -10136))]
    for b in course["bridges"]:
        reserve.append(geo.LineString(list(map(xy, b["points"]))).buffer(40))
    reserve.extend(geo.Point(xy(p)).buffer(p["radius"] + 3) for p in course["reserved"])
    return geo.STRtree(reserve + water(course))


def groups(course, peaks):
    # A group always sits on a sampled crown. Do not average across a
    # channel. In open terrain let individual narrow crowns stand alone.
    x, z, h, row, wood, measured = peaks.T
    road = cKDTree([xy(p) for p in course["route"]])
    d = road.query(peaks[:, :2])[0]
    pitch = np.where(d < 470, 17, np.where(d < 1100, 22, 32))
    pitch = np.where(row == 1, 13, pitch)
    a, b = np.floor(x/pitch), np.floor(z/pitch)
    weight = h - .28 * np.hypot(x - (a+.5)*pitch, z - (b+.5)*pitch)
    order = np.argsort(-weight, kind="stable")
    cell = (pitch*2048 + a)*2048 + b
    _, pick, count = np.unique(cell[order], return_index=True, return_counts=True)
    ids = order[pick]
    x, z, h, row, wood, measured = peaks[ids].T
    dist, pitch = d[ids], pitch[ids]
    slender = ((h > 26) | ((row == 1) & (h > 16))) & (count <= 2)
    height = np.rint(np.minimum(.89*h, 29))
    # About 80% of a card contains foliage. Match the widths of the
    # measured groups to their population and the local crown height.
    single = np.clip(height * np.where(slender, .49, .99), 8, 21)
    width = np.rint(np.minimum(single * np.sqrt(count), 1.65*pitch))
    dense = (count >= 2) | (wood == 1)
    # Nordgruen has sites within 430 m of both approaches. Replace only
    # at long range, even if a particular plant was thinned or is offline.
    inner = dist <= 431 + width/2
    kind = slender.astype(int) + 2*dense + 4*inner
    valid = (dist > 85 + width/2) & (dist < 2850) & (height >= 7)
    valid &= (x > -10180) & (x < 1980) & (z > -16320) & (z < -60)
    hit, _ = protected(course).query(geo.points(x, z), predicate="dwithin", distance=width/2 + 2)
    valid[hit] = False
    return np.column_stack((x, z, height, width, kind, measured))[valid]


def choose(course, sites):
    # Keep sites visible *over water* from some part of the lap. Give
    # the forward view priority, but allow sideways and photo-camera views.
    wet = rasterize(water(course), out_shape=(2048, 1536), dtype="uint8",
                    transform=Affine.translation(-10240, -16384) * Affine.scale(8))
    bed = np.memmap(CACHE / "fernrelief/bed", mode="r", dtype="<i2", shape=(16385, 12289))
    x, z, h, w, kind, measured = sites.T
    top = bed[z.astype(int)+16384, x.astype(int)+10240] * .01 + h
    local = cKDTree(sites[:, :2])
    score = np.zeros(len(x))
    best = np.zeros(len(x))
    long_view = np.zeros(len(x), bool)
    fractions = np.arange(1, 16) / 16
    for a, b, y, dx, dz in course["cameras"]:
        ids = np.asarray(local.query_ball_point([a, b], 4170), dtype=int)
        u, v = x[ids]-a, z[ids]-b
        d = np.hypot(u, v)
        front = (u*dx + v*dz) / (d * np.hypot(dx, dz))
        i = ((a+10240 + np.outer(u, fractions))/8).astype(int)
        j = ((b+16384 + np.outer(v, fractions))/8).astype(int)
        across = wet[j, i].sum(axis=1)
        valid = (across > 0) & (d > np.where(kind[ids] >= 4, 1190, 480))
        # Only extend distant crowns where there is a long, unobstructed
        # view across open water. Cover the bend beyond the terrain mesh.
        far = (d > 2600) & (across >= 7) & (front > .55)
        long_view[ids[far]] = True
        valid &= (d < 2920) | far
        # Prefer the highest profile in each bearing and depth band.
        ray = np.rint(np.arctan2(v, u)*512/(2*np.pi)).astype(int) % 512
        cell = 512*np.searchsorted([970, 1550, 2140, 2920], d) + ray
        angle = (top[ids] - y)/d
        high = np.full(5*512, -np.inf)
        np.maximum.at(high, cell[valid], angle[valid])
        importance = (.18 + .82*np.clip(front, 0, 1)**2)
        importance *= np.minimum(1, across/3) * np.clip((np.where(far, 4170, 2920)-d)/460, 0, 1)
        importance *= (1 + (high[cell] == angle)) * valid
        score[ids] += importance
        best[ids] = np.maximum(importance, best[ids])
    rank = (np.sqrt(score) + best*3) * (.5 + h/40) * (1 + .26*measured)
    ids = np.argsort(-rank, kind="stable")[:12800]
    sites[long_view, 4] += 8
    keep = sites[ids[rank[ids] > 0]]
    print("Groups", len(sites), "across water", np.count_nonzero(rank), "chosen", len(keep))
    print("Measured", int(keep[:, 5].sum()), "styles", np.bincount(keep[:, 4].astype(int)))
    return keep


def encode(sites):
    cells = defaultdict(list)
    for x, z, h, w, style, _ in sites.astype(int):
        a, b = x//256*256, z//256*256
        cells[a, b].append(f"{x-a:02x}{z-b:02x}{h:02x}{w:02x}{style:x}")
    return "".join(f"{a},{b},{' '.join(sorted(cells[a,b]))}\n" for a, b in sorted(cells))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    course = json.loads((TMP / "route.json").read_text())
    selected = choose(course, groups(course, np.load(TMP / "peaks.npy")))
    data = encode(selected)
    if args.check:
        assert data == DEST.read_text()
    else:
        DEST.write_text(data)
