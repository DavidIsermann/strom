"""Small reproducible OSM extract for Am Staad. Run offline from the project root."""
from pathlib import Path
import json
import os
import subprocess
import tempfile

os.environ["OSMIUM_POOL_THREADS"] = "1"
import osmium

# © OpenStreetMap contributors, ODbL 1.0. Keep way order for slicing at junctions.
ways = {
    # Deich, access paths, bicycle parking, parking bays
    1073987543, 444281600, 444281578, 949216988, 46898877, 1512991809, 1073987544,
    1073987545, 1310918656, 949216948, 444281545, 444281596, 949216990, 1291034128,
    # Separate carriageways and central reservation at Messe
    444281547, 540816881, 444281490, 178120709, 949216957, 949216959, 949216958,
    178120710, 949216943, 949216944, 949216945, 949216953, 949216956, 949216952,
    # Crossings and paving up to the bike park and forecourt
    1307007323, 1073564167, 1073564168, 236847846, 1073564169, 236847847, 984097060,
    1073564171, 1073564170, 444281551, 1291034127, 949216955, 949216954,
    # Roundabout, Arena-Straße and Sportpark
    23473739, 542745802, 542745801, 542745803, 542745804, 542745805, 23473738,
    444281504, 444281565, 164465624, 164465643, 949216981, 949216980, 949216982,
    1307007321, 1286175140, 444281611, 444151653, 444281606, 444281496, 875425416,
    875676870, 949216970, 949216972, 949216974, 949216976, 949216978,
    # Waterworks perimeter, nursery and its unpaved tracks
    984097062, 444281604, 181044877, 142744758, 444281555, 1473996641, 984097050, 984097049,
}
nodes = {
    1884971286, 1884971290, 1884971291, 4417693693, 4417693828, 5853619295, 9099257043,
    11969707240, 11969707243, 12104031819, 12134496805,
    3308330774, 3308330775, 3308330777, 3308330779, 7693010836,
}


# Long ways continue well beyond the scene. Drop unused tails but retain
# the first points so the junction indices in paths.ts still match OSM.
limits = {46898877: 9, 142744758: 9, 178120709: 32, 444151653: 6,
          444281496: 24, 444281545: 4, 444281604: 5, 984097049: 4,
          984097062: 24, 1286175140: 3, 1310918656: 1}


def project(p):
    return [round((p.lon - 6.77) * 69700, 1), round((51.23 - p.lat) * 111250, 1)]


def main():
    source = Path.home() / ".cache/fernkurs/local.pbf"
    with tempfile.TemporaryDirectory() as folder:
        region = Path(folder) / "access.osm.pbf"
        subprocess.run(["osmium", "extract", "-b", "6.717,51.255,6.740,51.266",
                        str(source), "-o", str(region)], check=True)
        result = {}
        for feature in osmium.FileProcessor(str(region)).with_locations():
            if feature.is_way() and feature.id in ways:
                result[feature.id] = [project(p) for p in feature.nodes][:limits.get(feature.id)]
            if feature.is_node() and feature.id in nodes:
                result[feature.id] = [project(feature)]
    if result.keys() != ways | nodes:
        raise ValueError(f"Missing features: {(ways | nodes) - result.keys()}")
    lines = [f'  "{key}": {json.dumps(result[key], separators=(",", ":"))}' for key in sorted(result)]
    target = Path(__file__).resolve().parents[2] / "src/arenaplatz/sites.json"
    target.write_text("{\n" + ",\n".join(lines) + "\n}\n", encoding="utf-8")


if __name__ == "__main__":
    main()
