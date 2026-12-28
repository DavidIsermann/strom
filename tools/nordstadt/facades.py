"""Generate seamless material masks. R value, G limestone, B paint, A glazing."""

import numpy as np

SIZE = 256
Y, X = (np.indices((SIZE, SIZE)) + 0.5) / SIZE
D = np.abs(X - 0.5)


def bond(rows, columns, roof):
    rng = np.random.default_rng(814 + rows)
    row = np.floor(Y * rows)
    u = X * columns + 0.5 * (row % 2)
    variation = rng.uniform(-17, 18, (rows, columns))
    result = 195 + variation[row.astype(int), np.floor(u).astype(int) % columns]
    if roof:
        result += np.cos(u * 6.283) * 16
        result -= np.exp(-12 * (Y * rows % 1)) * 92
        result += (Y * rows % 1 > 0.92) * 22
    else:
        result += ((u % 1 < 0.06) | (Y * rows % 1 < 0.15)) * 39
        result -= ((u % 1 > 0.93) | (Y * rows % 1 > 0.83)) * 13
    return result


def layer(style, level):
    # Three matching layers per family, selected for upper floors, ground or entry.
    entry = level == 2
    ground = level != 0
    p = np.zeros((SIZE, SIZE, 4))
    red = p[:, :, 0]
    red[:] = 204
    if style in (1, 2):
        red[:] = bond(11, 12, True) if style == 1 else bond(15, 16, True)
    elif style == 3:
        red[:] = 187 + 9 * np.sin(X * 94.248)
        red[X * 3 % 1 < 0.035] -= 40
    elif style == 4:
        p[D < 0.19] = [228, 240, 0, 0]
    elif style in (6, 9, 15, 16):
        red[:] = bond(36, 12, False)
    elif style in (7, 14):
        red[:] = 185 + 13 * np.cos(X * 188.496)
        red[(X < 0.017) | (Y > 0.95)] *= 0.6
        red[(Y < 0.14)] *= 0.76
    if style < 5 or style == 6 or style == 7:
        return p

    stone = [218, 234, 0, 0]
    accent = [171, 0, 255, 0]
    dark = [72, 0, 188, 0]
    metal = [119, 8, 205, 0]
    glaze = [202, 0, 0, 255]
    if style in (8, 10, 11):
        red[Y < 0.066] *= 0.79
        p[(Y > 0.061) & (Y < 0.083)] = stone
    if style == 10:
        red[Y > 0.92] *= 0.65
        p[(Y > 0.94) & (Y < 0.985)] = [220, 160, 0, 0]
        if ground:
            red[Y * 8 % 1 < 0.07] *= 0.75
    if style == 14:
        # Trapezoidal steel siding with glazing ribbons or a roller door.
        if entry:
            p[(D < 0.39) & (Y < 0.68)] = dark
            p[(D < 0.36) & (Y < 0.65)] = [185, 90, 60, 0]
            red[(D < 0.36) & (Y < 0.64) & (Y * 34 % 1 < 0.13)] *= 0.54
            p[(D < 0.33) & (np.abs(Y - 0.33) < 0.043) & (X * 6 % 1 > 0.08)] = glaze
            guard = (D > 0.39) & (D < 0.426) & (Y < 0.14)
            p[guard] = dark
            p[guard & ((Y * 26 + D * 8) % 1 < 0.5)] = [248, 193, 0, 0]
            p[(D < 0.087) & (np.abs(Y - 0.71) < 0.019)] = stone
        else:
            p[np.abs(Y - 0.75) < 0.089] = metal
            p[(np.abs(Y - 0.75) < 0.071) & (X * 5 % 1 > 0.066)] = glaze
            p[(Y > 0.895) & (Y < 0.94)] = accent
        return p
    if style == 15 and entry:
        # Paired painted timber doors with diagonal bracing.
        head = 0.73 + 0.09 * np.sqrt(np.maximum(0, 1 - (D / 0.369) ** 2))
        p[(D < 0.39) & (Y < head + 0.036)] = stone
        p[(D < 0.37) & (Y < head)] = dark
        wood = (D < 0.352) & (D > 0.006) & (Y < head - 0.014)
        p[wood] = accent
        red[wood & (X * 26 % 1 < 0.08)] *= 0.52
        red[wood & (np.abs(1.7 * D - Y + 0.076) < 0.02)] *= 1.24
        red[wood & (np.abs(Y - 0.14) < 0.017)] *= 0.42
        red[wood & (np.abs(Y - 0.65) < 0.017)] *= 0.42
        return p

    w = {5: 0.353, 8: 0.217, 9: 0.191, 10: 0.212, 11: 0.177, 12: 0.311, 13: 0.474, 15: 0.129, 16: 0.204}[
        style
    ]
    sill = 0.236
    head = 0.805
    if entry:
        sill = 0.013
        w = 0.209
    if style == 5:
        sill, head = 0.165, 0.886
    if style == 10 and ground:
        w = 0.324
        sill = 0.017 if entry else 0.109
        head = 0.65 + 0.19 * np.sqrt(np.maximum(0, 1 - (D / w) ** 2))
    if style == 13:
        sill, head = (0.015 if entry else 0.17), 0.897
        p[Y > 0.925] = metal
    if style == 15:
        sill, head = 0.52, 0.78
    if style == 16:
        head = 0.74 + 0.149 * np.sqrt(np.maximum(0, 1 - (D / w) ** 2))
        sill = 0.315
    if style == 11 and not entry:
        shutter = (D > w + 0.036) & (D < w * 2 + 0.05) & (Y > sill) & (Y < head)
        p[shutter] = accent
        red[shutter & (D < w * 2 + 0.024) & (D > w + 0.06) & (Y * 28 % 1 < 0.32)] *= 0.54
        red[shutter & (np.abs(Y - 0.3) < 0.01)] *= 0.42
        red[shutter & (np.abs(Y - 0.74) < 0.01)] *= 0.42
    if style == 9:
        lintel = (Y > head) & (Y < head + 0.076) & (D < w + 0.042)
        red[lintel] = 151
        red[lintel & (X * 31 % 1 < 0.14)] = 213
    if style <= 12:
        red[(D < w + 0.066) & (Y < sill - 0.018) & (Y > sill - 0.073)] *= 0.64
        p[(D < w + 0.066) & (Y < sill) & (Y > sill - 0.04)] = stone
    if style in (8, 10, 11, 16):
        p[(Y < head + 0.039) & (Y > sill) & (D < w + 0.039)] = stone
        if style == 10:
            p[(Y > head) & (Y < head + 0.066) & (D < 0.039)] = [240, 225, 0, 0]
    opening = (D < w) & (Y < head) & (Y > sill)
    p[opening] = dark
    frame = (D < w - 0.012) & (Y < head - 0.015) & (Y > sill + 0.018)
    p[frame] = accent if entry or style >= 12 else stone
    if entry and style <= 12:
        for y in (0.16, 0.38):
            panel = (D < w - 0.056) & (D > 0.024) & (np.abs(Y - y) < 0.088)
            red[panel] *= 0.71
            red[panel & (np.abs(Y - y) < 0.075) & (D > 0.038)] *= 1.34
        p[(D > w - 0.082) & (D < w - 0.043) & (np.abs(Y - 0.34) < 0.009)] = stone
        sill = 0.49
    pane = (D < w - 0.033) & (Y < head - 0.042) & (Y > sill + 0.045)
    if style == 13:
        pane = (D < w - 0.02) & (Y < head - 0.019) & (Y > sill + 0.018)
    else:
        pane &= (D > 0.011) & (np.abs(Y - 0.639) > 0.012)
    if style in (10, 11, 16):
        pane &= (np.abs(D - w * 0.51) > 0.005) & (np.abs(Y - 0.437) > 0.006)
    p[pane] = glaze
    red[opening & ((Y > head - 0.065) | (X < 0.5 - w + 0.054))] *= 0.65
    return p


def make_layers():
    layers = [layer(i, 0) for i in range(8)]
    layers += [layer(i, level) for level in range(3) for i in range(8, 17)]
    # Stone plinth. Recessed mortar joints read even along the steep flood dike.
    plinth = np.zeros_like(layers[0])
    plinth[:, :, 0] = bond(12, 6, False)
    plinth[:, :, 1] = 90
    # Narrow cellar grille in the band just below the main threshold.
    plinth[(D < 0.172) & (np.abs(Y - 0.698) < 0.089)] = [159, 78, 0, 0]
    grille = (D < 0.154) & (np.abs(Y - 0.698) < 0.067)
    plinth[grille] = [41, 0, 0, 0]
    plinth[grille & (X * 25 % 1 < 0.14)] = [115, 0, 0, 0]
    layers.append(plinth)
    return np.clip(layers, 0, 255).astype(np.uint8)
