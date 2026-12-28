"""Small extracts from Berlin's Geoportal. Keep the WFS responses to pin a vintage."""
import json
from pathlib import Path
import subprocess

from PIL import Image

CACHE = Path.home() / ".cache/strom-review/grunewald"
BERLIN = CACHE.parent / "berlin-data"
GDI = "https://gdi.berlin.de/services"


def download(name, url):
    dest = CACHE / name
    if not dest.exists():
        dest.parent.mkdir(parents=True, exist_ok=True)
        print(name, flush=True)
        part = dest.with_suffix(".part")
        subprocess.run(["curl", "-fsSL", "--compressed", "--retry", "3", "--max-time", "180",
                        "-o", str(part), url], check=True)
        if name.endswith(".json"):
            obj = json.loads(part.read_text())
            assert obj["numberMatched"] == len(obj["features"]) > 0
        else:
            assert Image.open(part).size == (2000, 2000)
        part.replace(dest)
    return dest


def features(layer, bbox):
    service, name = layer.split(":")
    url = (f"{GDI}/wfs/{service}?request=GetFeature&service=WFS&version=2.0.0&typeNames={layer}"
           f"&bbox={bbox},EPSG:25833&srsName=EPSG:25833&outputFormat=application/json")
    return download(f"{name}-{bbox}.json", url)


def raster(e, n):
    url = (f"{GDI}/wms/ua_vegetationshoehen_2020?service=WMS&version=1.3.0&format=image%2Fpng"
           "&request=GetMap&layers=c_vegetationshoehe_2020_raster&styles=&crs=EPSG:25833"
           f"&width=2000&height=2000&bbox={e},{n},{e+2000},{n+2000}")
    return download(f"{e}_{n}.png", url)


def sources():
    forest = features("ua_forstbetriebskarte_2014:c_hauptbaumarten", "374000,5808000,384000,5822000")
    trees = [features("baumbestand:" + layer, "376000,5816000,384000,5822000")
             for layer in ("strassenbaeume", "anlagenbaeume")]
    trees.append(features("baumbestand:strassenbaeume", "376000,5810000,379000,5816000"))
    return forest, trees


def tiles():
    for east in range(374000, 384000, 2000):
        for north in range(5808000, 5822000, 2000):
            if east < 382000 or north >= 5816000:
                yield east, north


if __name__ == "__main__":
    sources()
    for east, north in tiles():
        raster(east, north)
