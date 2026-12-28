"""Material masks for Paderborn on top of the Nordstadt set. R value, G limestone, B paint, A glazing."""

import facades
import numpy as np
from facades import D, X, Y, make_layers

GARAGE, CHURCH, PLINTH = 7, 16, 35
STONE, DARK, PAINT, GLASS = [218, 234, 0, 0], [72, 0, 188, 0], [171, 0, 255, 0], [202, 0, 0, 255]


# Bricks, stones and tiles come from a texture in true metres, src/paderborn/masonry.ts.
# Leave the bond out here, so that both do not overlap.
facades.bond = lambda rows, columns, roof: np.full(X.shape, 204.0)


def half_timbered(level):
    """Dark oak and white infill, as common between Paderborn and the Alme."""
    p = np.zeros((*X.shape, 4))
    p[:, :, 0] = 212
    beam = (X < 0.032) | (X > 0.968) | (Y < 0.05) | (Y > 0.955)
    beam |= (np.abs(D - 0.215) < 0.019) & (Y < 0.955)
    beam |= (np.abs(Y - 0.262) < 0.019) | (np.abs(Y - 0.79) < 0.019)
    # Braces rise from the sill beam towards the corner posts.
    beam |= (D > 0.225) & (np.abs((D - 0.225) * 3.3 - (0.75 - Y)) < 0.05) & (Y > 0.28) & (Y < 0.77)
    p[beam] = [54, 0, 0, 0]
    grain = beam & ((X * 97 + Y * 61) % 1 < 0.14)
    p[grain, 0] = 41
    if level == 2:
        opening = (D < 0.196) & (Y < 0.79)
        p[opening] = DARK
        p[(D < 0.184) & (Y < 0.775)] = PAINT
        for y in (0.17, 0.4):
            panel = (D < 0.15) & (D > 0.02) & (np.abs(Y - y) < 0.085)
            p[panel, 0] = 122
        p[(D < 0.15) & (D > 0.012) & (Y > 0.56) & (Y < 0.735)] = GLASS
        return p
    p[(D < 0.196) & (Y > 0.281) & (Y < 0.771)] = STONE
    pane = (D < 0.172) & (Y > 0.312) & (Y < 0.742) & (D > 0.014)
    pane &= (np.abs(Y - 0.6) > 0.011) & (np.abs(Y - 0.45) > 0.006)
    p[pane] = GLASS
    return p


def shop(entry):
    """Display windows below a plain fascia. The coloured signs are relief."""
    p = np.zeros((*X.shape, 4))
    p[:, :, 0] = 196
    p[(Y > 0.8) & (Y < 0.965)] = [206, 150, 0, 0]
    p[(np.abs(Y - 0.8) < 0.012) | (np.abs(Y - 0.965) < 0.01)] = STONE
    p[(D < 0.452) & (Y > 0.075) & (Y < 0.785)] = DARK
    p[(D < 0.436) & (Y > 0.1) & (Y < 0.768) & (np.abs(Y - 0.655) > 0.01)] = GLASS
    p[(np.abs(D - 0.2) < 0.009) & (Y > 0.09) & (Y < 0.77)] = DARK
    if entry:
        p[(D < 0.2) & (Y < 0.65)] = DARK
        p[(D < 0.182) & (D > 0.008) & (Y > 0.035) & (Y < 0.63)] = GLASS
        p[(np.abs(D - 0.04) < 0.007) & (Y > 0.2) & (Y < 0.47)] = STONE
    return p


def postwar(level):
    """Plain plaster, wide casements with one tilting leaf, a slim sill."""
    p = np.zeros((*X.shape, 4))
    p[:, :, 0] = 204
    if level == 2:
        p[(D < 0.27) & (Y < 0.86)] = STONE
        p[(D < 0.25) & (Y < 0.845)] = DARK
        p[(D < 0.235) & (Y > 0.02) & (Y < 0.83) & (np.abs(X - 0.58) > 0.012)] = GLASS
        p[(X > 0.3) & (X < 0.565) & (Y > 0.02) & (Y < 0.4)] = PAINT
        return p
    p[(D < 0.315) & (Y > 0.215) & (Y < 0.248)] = STONE
    p[(D < 0.292) & (Y > 0.248) & (Y < 0.8)] = [196, 236, 0, 0]
    glass = (D < 0.272) & (Y > 0.275) & (Y < 0.775)
    glass &= (np.abs(X - 0.62) > 0.014) & ((X < 0.62) | (np.abs(Y - 0.62) > 0.01))
    p[glass] = GLASS
    p[glass & (Y > 0.735), 0] = 140
    return p


def layers():
    result = make_layers().astype(float)
    result[GARAGE] = 0
    gate = result[GARAGE]
    gate[:, :, 0] = 206
    gate[:, :, 1] = 210
    gate[(Y * 5 % 1 < 0.07), 0] = 128
    gate[(D > 0.47) | (Y > 0.955), 0] = 96
    for level in range(3):
        result[11 + 9 * level] = half_timbered(level)
        result[12 + 9 * level] = postwar(level)
    result[19], result[28] = shop(False), shop(True)
    result[PLINTH, :, :, 1] = 0
    # A real cellar window, so that a plinth on a slope is not a blank wall.
    plinth = result[PLINTH]
    frame = (D < 0.2) & (Y > 0.6) & (Y < 0.87)
    plinth[frame] = STONE
    plinth[(D < 0.178) & (Y > 0.625) & (Y < 0.845) & (D > 0.01)] = GLASS
    return np.clip(result, 0, 255).astype(np.uint8)
