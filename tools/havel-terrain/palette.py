"""Terrain albedo from DOP20 summer colour, OSM and local exposure."""
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

from geography import X, Z, W, H, cover, utm, sample, WOOD, CITY

# One texel every 6.4 m. DOP brightness is retained, high contrasts
# (parked cars, roofs, tree shadows) are deliberately suppressed.
WIDTH, HEIGHT = 1920, 2240


def mosaic(folder):
    rgb = np.empty((8000, 6000, 3), "u1")
    for j in range(4):
        for i in range(3):
            with Image.open(folder / f"{374000+i*4000}-{5808000+j*4000}.jpg") as patch:
                rgb[j*2000:(j+1)*2000, i*2000:(i+1)*2000] = np.asarray(patch)[::-1]
    # Prefilter in the original (2 m) raster to avoid speckling at this scale.
    return ndi.uniform_filter(rgb, size=(3, 3, 1))


def albedo(folder, polygons, output):
    rgb = mosaic(folder)
    land = cover(polygons, 2)
    palette = np.array([
        [134, 133, 100], [150, 143, 132], [132, 143, 81], [91, 87, 60],
        [109, 119, 68], [196, 171, 126], [108, 116, 70],
    ], "f")
    # Alpha stores forest cover. Interpolate it independently of RGB.
    atlas = np.empty((HEIGHT, WIDTH, 4), "u1")
    for j in range(0, HEIGHT, 128):
        span = slice(j, min(HEIGHT, j+128))
        x, z = np.meshgrid(X+(np.arange(WIDTH)+.5)*W/WIDTH,
                           Z+(np.arange(span.start, span.stop)+.5)*H/HEIGHT)
        e, n = utm(x, z)
        r, g, b = [sample(channel, (e-374000)*.5-.5, (n-5808000)*.5-.5).astype("f")
                   for channel in rgb.transpose(2, 0, 1)]
        kind = land[((z-Z)/2).astype(int), ((x-X)/2).astype(int)]
        # Treat tree crowns in residential blocks as lawns. In the forest
        # keep the understorey ochre/olive, independent of the canopy colour.
        green = np.clip((2*g-r-b-9)/33, 0, 1)
        lawn = green*(kind <= CITY)
        tone = palette[kind]*(1-lawn[..., None]) + np.array([114, 125, 76])*lawn[..., None]
        brightness = np.clip((.3*r+.55*g+.15*b-105)*.0042, -.22, .23)
        brightness += np.where(kind == WOOD, .085, -.015)
        colour = tone*(1+brightness[..., None]) + .13*np.stack([r-g, g-r, b-g], axis=-1)
        atlas[span, :, :3] = np.clip(np.rint(colour), 0, 255)
        atlas[span, :, 3] = np.where(kind == WOOD, 255, 1)
    Image.fromarray(atlas).save(output, format="WEBP", quality=86, method=5, exact=True)
