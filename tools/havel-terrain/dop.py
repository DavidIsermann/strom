"""Small, resampled summer DOP20RGB mosaics from Berlin's public WMS."""
from pathlib import Path
import subprocess
from urllib.parse import urlencode

from PIL import Image

ENDPOINT = "https://gdi.berlin.de/services/wms/truedop_2025_sommer"
CACHE = Path.home() / ".cache/strom-review/havel-terrain/dop"


def fetch(out=CACHE):
    out.mkdir(exist_ok=True, parents=True)
    for northing in range(5808000, 5822000, 4000):
        for easting in range(374000, 386000, 4000):
            target = out / f"{easting}-{northing}.jpg"
            if target.exists():
                continue
            bbox = f"{easting},{northing},{easting+4000},{northing+4000}"
            query = urlencode(dict(SERVICE="WMS", VERSION="1.3.0", REQUEST="GetMap",
                                   LAYERS="truedop_2025_sommer_rgb", STYLES="",
                                   CRS="EPSG:25833", BBOX=bbox, WIDTH=2000, HEIGHT=2000,
                                   FORMAT="image/jpeg"), safe=",:/")
            tmp = target.with_suffix(".part")
            subprocess.run(["curl", "-fsSL", "--retry", "2", "--max-time", "120",
                            "-o", str(tmp), f"{ENDPOINT}?{query}"], check=True)
            with Image.open(tmp) as img:
                if img.size != (2000, 2000) or img.mode != "RGB":
                    raise ValueError(f"Unexpected DOP image for {bbox}")
                img.verify()
            tmp.replace(target)
            print(target, flush=True)


if __name__ == "__main__":
    fetch()
