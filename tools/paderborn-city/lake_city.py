"""Both building models for PB 1, sharing the survey, roofs and facade bake with PB 3."""

import argparse
from hashlib import sha256
from pathlib import Path

import lite
import styles
from amend import outlines, survey
from build import build, pack
from ground import Ground
from lod2 import loop, neighbours

# OSM relation of the castle and way of the grandstand. Each has its own stage.
LANDMARKS = {284292, 671228287}
GALLERY = {127169137, 127169138, 160826374}  # Reithalle and Marstall
FORUM = 54148134
MILL = 261695666
# DOM1 sees crowns or machinery, or DOP shows no closed roof (park, Lippesee, quarry).
UNCONFIRMED = {953506210, 1273167227, 284673372, 920548987, 518870791, 172927504}
# Roof edges under trees: the upper decile is foliage. Use the median surface.
LOW_ROOFS = {1499099412, 815671496}
HALL = 89844034


def checked(mapped):
    for key, changed, tags, plot in mapped:
        if key in UNCONFIRMED or tags["building"] == "tent":
            continue
        if key in LOW_ROOFS or key == HALL:
            tags = {**tags, "roof:shape": "flat"}
        yield key, changed, tags, plot


def places(solids, mapped):
    """Match parts by their share inside the mapped outline, including the castle's courtyard."""
    tree = neighbours(solids)
    # The low technical structure at the weir is underneath the deck, not a house.
    replaced = {i for i, s in enumerate(solids) if s.use == "2500" and s.distance == 0}
    for key, _, tags, plot in mapped:
        if key not in LANDMARKS | GALLERY | {FORUM, MILL, HALL}:
            continue
        for i in tree.query(plot, predicate="intersects"):
            part = solids[i]
            if plot.intersection(part.footprint).area < 0.5 * part.footprint.area:
                continue
            if key in LANDMARKS:
                replaced.add(i)
            elif key in GALLERY:
                part.style = styles.PLASTER
                part.paint = 0xF7EED9
                part.roof_colour = tags.get("roof:colour")
            elif key == FORUM:
                part.style = styles.OFFICE
                part.paint = 0x454A50
                # Four bands of glazing on the tall central block, not eight residential floors.
                if part.eave - part.base > 20:
                    part.storeys = 4
            elif key == HALL and part.source != "LoD2":
                part.style = styles.SHED
            elif key == MILL:
                part.style = styles.BRICK
                # The compound roof stays intact in the bundle. OSM identifies its simpler form.
                part.roof_type = 3200
    print(len(replaced), "parts replaced by landmarks")
    return [s for i, s in enumerate(solids) if i not in replaced]


def buildings(cache, work, line):
    mapped = list(checked(outlines(cache, lakes=True)))
    solids = survey(cache, work / "lod2", line, mapped)
    return places(solids, mapped)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument("work", type=Path)
    args = parser.parse_args()
    cache, work = args.cache, args.work
    line = loop(lakes=True)
    solids = buildings(cache, work, line)
    # Generate the small model before parts() trims the solids at the kerb.
    lite.save(work / "lake-buildings.json", list(lite.rows(solids, line, styles.Aerial(cache / "dop", lakes=True))))
    parts = list(styles.parts(solids, line, styles.Aerial(cache / "dop", lakes=True)))
    target = work / "seentour.bin"
    pack(target, build(parts, Ground(work / "ground.bin"), solids, line, "lake-sites.json"))
    print(sha256(target.read_bytes()).hexdigest(), " paderborn/seentour.bin")
