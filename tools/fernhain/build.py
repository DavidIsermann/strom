"""Reduce surveyed Berlin crowns and rooflines to those visible from the circuit."""
import argparse
from collections import defaultdict
import json

import numpy as np
from scipy.spatial import cKDTree
import shapely as geo

from extract import TMP, DEST, BERLIN, track
from groves import ORIGIN, STEP

VIEWS = 480
RANGES = np.r_[np.arange(24, 440, 8), np.arange(440, 1240, 16), np.arange(1240, 3480, 32)]


def visibility(x, z, top, width, inner, dem, roofs, foreground=None):
    """Sweep radial profiles, allowing for openings between nearby trees.

    Intervening bare hills are opaque at every distance. Only consider existing
    houses near the viewer as opaque because they have their own draw ranges.
    Separate depth bins retain several silhouettes, with independently changing
    azimuths, where the path wraps a wooded bay.
    """
    bearing = np.arange(VIEWS)*2*np.pi/VIEWS
    ox = np.outer(np.cos(bearing), RANGES)
    oz = np.outer(np.sin(bearing), RANGES)
    route = track()
    xy = np.column_stack((x, z))
    local = cKDTree(xy)
    total = np.zeros(len(x))
    exposed = np.zeros(len(x))
    arc = np.cumsum([0, *np.linalg.norm(np.diff(route, axis=0), axis=1)])
    for m in np.arange(0, arc[-1], 48):
        j = np.searchsorted(arc, m) % (len(route) - 1)
        a, b, y = route[j]
        dx, dz, _ = route[j+1]-route[j]
        y += 2.9
        ids = np.asarray(local.query_ball_point([a, b], 3250), dtype=int)
        if not len(ids):
            continue
        i = np.rint((ox + a - ORIGIN[0])/STEP).astype(int).clip(0, dem.shape[1]-1)
        k = np.rint((oz + b - ORIGIN[1])/STEP).astype(int).clip(0, dem.shape[0]-1)
        high = dem[k, i]
        close = np.searchsorted(RANGES, 440)
        high[:, :close] = np.maximum(high[:, :close], roofs[k[:, :close], i[:, :close]])
        if foreground is not None:
            high = np.maximum(high, foreground[k, i])
        slope = np.maximum.accumulate((high - y)/RANGES, axis=1)
        u, v = x[ids]-a, z[ids]-b
        d = np.hypot(u, v)
        ray = np.rint(np.arctan2(v, u)*VIEWS/(2*np.pi)).astype(int) % VIEWS
        stop = np.searchsorted(RANGES, d - width[ids]*.3, side="right") - 1
        limit = slope[ray, np.maximum(stop, 0)]
        clear = top[ids] - y - d*limit
        ok = (clear > -1) & (~inner[ids] | (d > 560))
        ids, ray, d, clear = ids[ok], ray[ok], d[ok], clear[ok]
        front = (u[ok]*dx + v[ok]*dz)/(d*np.hypot(dx, dz))
        level = np.searchsorted([405, 740, 1280, 2070], d)
        cell = level*VIEWS + ray
        angle = (top[ids] - y)/d
        best = np.full((5, VIEWS), -np.inf)
        np.maximum.at(best.ravel(), cell, angle)
        # Within each depth band favour high points, then discount candidates
        # well behind an intervening ridge of foliage on the same sight line.
        previous = np.maximum.accumulate(best, axis=0).ravel()[cell]
        visible = 1 / (1 + np.maximum(0, previous - angle) * d / 6)
        prominence = np.clip((clear + 2)/14, .03, 1)
        importance = (.24 + .76 * np.clip(front + .18, 0, 1)) * prominence * visible
        total[ids] += importance * (1 + (angle == best.ravel()[cell]))
        exposed[ids] = np.maximum(exposed[ids], importance)
    return total, exposed


def choose(groups, dem, roofs):
    x, z, y, h, w, density, pine, dist = groups.T
    total, peak = visibility(x, z, y+h, w, dist < 196, dem, roofs)
    score = (np.sqrt(total) + peak*3) * (.55 + .45*density) * (1 + .5*(h/25))
    # Keep the less numerous visible groups in the city, where roads, lawns
    # and rail lines preclude the depth of a closed forest.
    score *= np.where((z < -850) | ((x > 500) & (z < 800)), 1.65, 1)
    score *= np.where(dist < 196, 1.22, 1)
    score *= np.where(dist > 1050, 1.25, 1)
    ids = np.argsort(-score, kind="stable")[:17200]
    ids = ids[score[ids] > 0]
    print("Visible groups", np.count_nonzero(score), "selected", len(ids))
    print("Depth", np.histogram(dist[ids], [0,196,490,1080,1800,3200])[0])
    return groups[ids]


def encode(groups):
    # Local integer metres in 256 m tiles. Each entry is x,z,h,width,form.
    blocks = defaultdict(list)
    for x, z, y, h, w, density, pine, dist in groups:
        ox, oz = int(x//256)*256, int(z//256)*256
        style = int(pine) + 2*int(density >= .52) + 4*int(dist < 196)
        blocks[ox, oz].append(f"{int(x)-ox:02x}{int(z)-oz:02x}{round(h):02x}{round(w):02x}{style}")
    return "".join(f"{i},{j},{' '.join(sorted(blocks[i,j]))}\n" for i, j in sorted(blocks))


def skyline(groups, dem, roofs):
    data = json.loads((TMP / "houses.json").read_text())
    old = json.loads((BERLIN / "havelstadt-footprints.json").read_text())
    near = geo.STRtree([geo.Polygon(obj["ring"], obj["holes"]) for obj in old])
    # Test the *simplified*, quantised polygons against the city and the
    # hand-modelled radio tower. The official tower is outside the city cut.
    tower = geo.Point(1910.5, -1671.6).buffer(32)
    parts, rows, polygons = [], [], []
    for obj in data:
        shape = geo.Polygon(obj["ring"]).simplify(1.7)
        ring = np.rint(np.array(shape.exterior.coords)[:-1]).astype(int)
        shape = geo.Polygon(ring)
        if (not shape.is_valid or shape.area < 60 or shape.intersects(tower)
                or len(near.query(shape, predicate="intersects"))):
            continue
        polygons.append(shape)
        p = shape.centroid
        parts.append([p.x, p.y, obj["y"] + obj["top"], np.sqrt(shape.area), obj["top"]])
        rows.append([round(obj["y"]*10), round(obj["top"]*10), round(obj["eave"]*10),
                     *ring.ravel().tolist()])
    x, z, top, width, height = np.array(parts).T
    # A conservative lower canopy of the *selected* stands screens low roofs.
    block = np.zeros_like(dem)
    col, row = np.rint((groups[:, :2] - ORIGIN)/STEP).astype(int).T
    np.maximum.at(block, (row, col), groups[:, 2] + groups[:, 3]*.63)
    total, peak = visibility(x, z, top, width, np.zeros(len(x), bool), dem, roofs, block)
    score = (np.sqrt(total) + peak) * width**.55 * height
    # Courtyards are capped at this scale. Avoid stacking smaller parts
    # inside those caps or overlapping two footprints after simplification.
    tree = geo.STRtree(polygons)
    ids = set()
    for i in np.argsort(-score, kind="stable"):
        if score[i] <= 0 or len(ids) == 310:
            break
        if not any(j in ids and polygons[i].intersection(polygons[j]).area > .01
                   for j in tree.query(polygons[i])):
            ids.add(i)
    print("Visible roofs", np.count_nonzero(score), "selected", len(ids))
    return "[\n" + ",\n".join(json.dumps(rows[k], separators=(",", ":")) for k in sorted(ids)) + "\n]\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    with np.load(TMP / "groves.npz") as data:
        groups, dem, roofs = data["groups"], data["dem"], data["roofs"]
    selected = choose(groups, dem, roofs)
    for name, result in [("groves.csv", encode(selected)), ("roofs.json", skyline(selected, dem, roofs))]:
        dest = DEST / name
        if args.check:
            assert dest.read_text() == result, f"Changed {name}"
        else:
            dest.write_text(result)
