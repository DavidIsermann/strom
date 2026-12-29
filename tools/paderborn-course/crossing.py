"""What src/paderborn/crossings draws: carriageways, islands, tracks, water and masts, as shapes
in the local metres of the course. Nothing else may stand there."""

import json

import numpy as np
import shapely as geo

from survey import ROOT


def surface(mesh):
    """Outline of a baked triangle mesh. Stored as x, z in centimetres and the height, as steps."""
    points = np.cumsum(np.array(mesh["points"], float).reshape(-1, 3), axis=0)[:, :2] / 100
    corners = points[np.array(mesh["triangles"]).reshape(-1, 3)]
    # Closes the hairline between two triangles.
    return geo.unary_union(geo.polygons(corners).tolist(), grid_size=0.001).buffer(0.01)


def outline(ring):
    return geo.Polygon(np.array(ring, float)[:, :2] / 100).buffer(0)


def crossing():
    data = json.loads((ROOT / "src/paderborn/crossings/survey.json").read_text())
    masts = np.array(data["masts"], float)[:, :2] / 100
    islands = geo.unary_union([outline(ring) for _, ring in data["islands"]])
    return {
        # Without the islands: a lamp or a signal may stand on them, see Site in life.py.
        "road": geo.unary_union([surface(data["surface"][k]) for k in ("ring", "alme")]).difference(islands),
        "island": islands,
        "deck": geo.unary_union([outline(ring) for *_, ring in data["decks"]]),
        "track": surface(data["ballast"]),
        "water": surface(data["water"]),
        "mast": geo.unary_union(geo.buffer(geo.points(masts), 0.5)),
        # Kinds 4 and 6: crash barriers and railings, see src/paderborn/crossings/index.ts
        "rail": geo.unary_union(
            [geo.LineString(np.array(p, float) / 100).buffer(0.2) for kind, p in data["lines"] if kind in (4, 6)]
        ),
    }
