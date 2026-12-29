"""One east/south metre grid for the course, atlas and the 3D landscape."""

from pathlib import Path

import numpy as np
import rasterio
from pyproj import Transformer
from scipy.ndimage import map_coordinates

ROOT = Path(__file__).resolve().parents[2]
LON, LAT, DX, DZ = 8.751818, 51.723106, 69130, 111260
DATUM = 100


def project(lon, lat):
    return (lon - LON) * DX, (LAT - lat) * DZ


class Relief:
    def __init__(self, folder):
        self.utm = Transformer.from_crs(4326, 25832, always_xy=True)
        self.grid = np.empty((10000, 9000), dtype="float32")
        for east in range(478, 487):
            for north in range(5722, 5732):
                with rasterio.open(folder / "dgm" / f"dgm1_32_{east}_{north}_1_nw_2023.tif") as tile:
                    assert tile.crs.to_epsg() == 25832
                    assert tile.bounds.left == east * 1000 and tile.bounds.bottom == north * 1000
                    i, j = (5731 - north) * 1000, (east - 478) * 1000
                    self.grid[i : i + 1000, j : j + 1000] = tile.read(1) - DATUM

    def __call__(self, points):
        x, z = points.T
        east, north = self.utm.transform(LON + x / DX, LAT - z / DZ)
        y = map_coordinates(self.grid, [5732000 - north - 0.5, east - 478000 - 0.5], order=1, cval=np.nan)
        if not np.all(np.isfinite(y) & (y > -100) & (y < 400)):
            raise ValueError("Point outside survey")
        return y.astype(float)
