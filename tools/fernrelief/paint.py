"""Bake course albedo and material direction. No photography is drawn directly."""
import argparse
from pathlib import Path

from prepare import CROP, GRASS, GRAVEL, HARD, URBAN, WOODS, Image, grid, ndi, np
from build import OUTPUT, PAGE, WORK, H, W, log, smooth

BORDER = 16


def sky_view(h):
    # Approximate cosine-weighted openness of the local terrain horizon.
    # Eight azimuths and exponentially spaced samples out to 34 m.
    sky = np.zeros_like(h)
    for dz, dx in [(0, 1), (1, 1), (1, 0), (1, -1), (0, -1), (-1, -1), (-1, 0), (-1, 1)]:
        slope = np.zeros_like(h)
        for r in (1, 3, 7, 14, 24):
            other = np.roll(h, (r*dz, r*dx), axis=(0, 1))
            curr = (other-h-.12) / np.float32(np.hypot(dx, dz)*r)
            np.maximum(curr, slope, out=slope)
        sky += 1/(1+slope**2)
    return sky/8


def paint(rgb, land, bed, shore, verge):
    # DOP supplies vegetation response and broad changes of brightness.
    # Suppress roofs, cast shadows and bright road markings with a limited
    # palette and neighbourhood means. OSM preserves small cultivated plots.
    r, g, b = [ndi.gaussian_filter(channel.astype("f"), .87) for channel in rgb]
    chlorophyll = smooth(0, 41, 2*g-r-b)
    light = ndi.uniform_filter((g+r)*.5, 5)
    tone = np.clip((light-125)/132, -.52, .48)
    grain = np.clip((g-light)*.0019, -.06, .06)
    # Some field outlines include the sloped flank and crown of a levee.
    # Keep tractor rows on level soil and leave a continuous grass verge.
    steep = np.hypot(*np.gradient(bed.astype("f"))) > 14
    margin = (verge > 70) | steep
    crop = (land >= CROP) & ~margin
    woody = land == WOODS
    green = (land == GRASS) | woody
    green |= ((land == 0) | (land == URBAN)) & (chlorophyll > .27)
    green |= (land == 0) & (bed < 580) & (g < 155)
    green |= margin & ((land == 0) | (land >= CROP))
    natural = (green | crop) & (shore > 146)
    mineral = (land == GRAVEL) | (shore < 161)
    # Separate cool woodland, damp floodplain, mown pasture, straw and till.
    wet = 1-smooth(175, 830, bed.astype("f"))
    lush = np.clip(.20+.65*chlorophyll+.18*wet-.33*tone, 0, 1)
    straw = smooth(106, 192, light)
    soil = np.clip(.48*chlorophyll+smooth(-5, 24, g-r)*.52, 0, 1)
    shade = .39+.61*sky_view(bed.astype("f")*.01)
    shade *= 1+.28*tone+grain-.08*woody
    result = np.empty((*g.shape, 4), dtype="u1")
    for k in range(3):
        lawn = (154, 144, 91)[k]+lush*(-67, -25, -24)[k]
        earth = (113, 83, 53)[k]+straw*(72, 79, 45)[k]
        plants = np.where(crop, earth+soil*((89, 128, 57)[k]-earth), lawn)
        hard = np.where(land == HARD, (117, 118, 116)[k], (143, 143, 137)[k])
        rock = np.where(shore < 140, (108, 104, 96)[k], (177, 158, 125)[k])
        base = np.where(natural, plants, np.where(mineral, rock, hard))
        result[..., k] = np.clip(ndi.gaussian_filter(base.astype("f")*shade, .50), 0, 255)
    # Alpha is data: paving, riprap, grass or the angle of a cultivated field.
    direction = np.rint(160+(land.astype("f")-CROP)*95/127)
    result[..., 3] = np.where(natural, np.where(crop, direction, 112), np.where(mineral, 68, 24))
    return result


def webp(rgba, path):
    tmp = path.with_suffix(".tmp")
    Image.fromarray(rgba).save(tmp, "WEBP", quality=88, method=3, exact=True)
    tmp.replace(path)


def microtextures(folder, output):
    # Four repeatable detail channels per fetch. Encode relative luminance
    # around 128, separately normalised for each CC0 source.
    planes = []
    for name in ("grass", "lane", "stone", "paving"):
        with Image.open(folder / f"{name}.jpg") as src:
            luminance = np.asarray(src.convert("L").resize((512, 512), Image.Resampling.LANCZOS), dtype="f")
        value = (luminance-luminance.mean())/max(4, luminance.std())
        planes.append(np.clip(np.round(128+value*38), 0, 255).astype("u1"))
    tmp = output / "detail.tmp"
    tmp.write_bytes(np.stack(planes, axis=-1).tobytes())
    tmp.replace(output / "detail.bin")


def main(output, materials):
    microtextures(materials, output)
    pages = np.load(WORK/"pages.npy")
    rgb, land, bed, shore, verge = [grid(key) for key in ("photo", "land", "bed", "shore", "verge")]
    atlas = np.zeros((H//8, W//8, 4), "u1")
    # 40 m halo covers both horizon sampling and the WebP apron for mipmaps.
    halo = BORDER+24
    for j in range(0, H, PAGE):
        for i in range(0, W, PAGE):
            row, col = j//PAGE, i//PAGE
            if pages[row, col]:
                sl = np.s_[j-halo:j+PAGE+halo, i-halo:i+PAGE+halo]
                rgba = paint(rgb[(slice(None), *sl)], land[sl], bed[sl], shore[sl], verge[sl])
                webp(rgba[24:-24, 24:-24], output / f"{col}-{row}.webp")
                overview = rgba[halo:-halo, halo:-halo].reshape(PAGE//8, 8, PAGE//8, 8, 4)
                overview = np.rint(overview.mean(axis=(1, 3))).astype("u1")
            else:
                sl = np.s_[j+4:j+PAGE:8, i+4:i+PAGE:8]
                overview = paint(rgb[(slice(None), *sl)], land[sl], bed[sl], shore[sl], verge[sl])
            atlas[j//8:(j+PAGE)//8, i//8:(i+PAGE)//8] = overview
        log("Painted row", row+1)
    webp(atlas, output/"horizon.webp")
    log("Total", round(sum(p.stat().st_size for p in output.iterdir())/1e6, 2), "MB")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--materials", type=Path, default=Path("public/materials"))
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    main(args.output, args.materials)
