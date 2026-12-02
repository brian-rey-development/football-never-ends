"""Turns a team's home jersey into its away one by swapping its cloth with the white of its prints.

Every pixel is read as a mix of the two, each under its own light, so a fold, a shadow and the soft
edge of a letter come out the same after the swap. What is neither, like a stripe of a third color,
a lightning bolt or the league shield, stays as it is. A team that is white at home wears its
first color away instead.
"""

import numpy as np

import cut
from college import gaussian

WHITE = np.array([250.0, 250.0, 250.0])
LIGHT_HOME = 180
TORSO = (slice(cut.TOP_Y + 120, cut.TOP_Y + 180), slice(cut.AXIS_X - 40, cut.AXIS_X + 40))
SHIELD_BOX = (slice(cut.TOP_Y + 30, cut.TOP_Y + 68), slice(cut.AXIS_X - 18, cut.AXIS_X + 18))
SHIELD_DISTANCE = 80
# How far, as a share of its brightness, a pixel may sit from a mix of the two colors and still be one
MIX_FIT, MIX_FALLOFF = 0.16, 0.1
MIX_FLOOR = 40
# A dark cloth's folds swing its brightness far more than a white cloth's would, so they are softened when it turns white
FOLD_REACH = 200
LEAST_FOLD = 0.12
# The grain of a dark cloth turns to blotches on white, so its light is smoothed before it moves over
GRAIN = 1.6
# The render's color noise reads as a little of the other color in plain cloth, so a share this close to pure is pure
PURE = 0.2
# A real fold darkens white cloth only so far, and the render's rim shadows on the shoulders go past it
LIGHT_RANGE = (0.8, 1.15)
# Black and white are one line in color, so between them a pixel is told by its brightness alone
GRAY_SPREAD = 30
BLACK_UNTIL, WHITE_FROM = 70, 130


def home_cloth(cell):
    torso = cell[TORSO]
    return np.median(torso[torso[:, :, 3] > 200][:, :3], axis=0)


def anchors(cell, primary):
    cloth = home_cloth(cell)
    return (cloth, primary) if cloth @ cut.LUMA > LIGHT_HOME else (cloth, WHITE)


def shield_mask(cells):
    # The league shield sits on the same spot of every render, and on colored cloth it stands out from it, so those jerseys agree on its outline
    colored = [cell for cell in cells if not is_gray(home_cloth(cell))]
    votes = sum((np.abs(cell[SHIELD_BOX][:, :, :3] - home_cloth(cell)).sum(axis=2) > SHIELD_DISTANCE).astype(int) for cell in colored)
    inside = cut.largest_part(votes * 2 > len(colored))
    shield = np.zeros(cells[0].shape[:2], dtype=bool)
    shield[SHIELD_BOX] = cut.grown(~cut.outside(~inside))
    return shield


def is_gray(color):
    return np.ptp(color) < GRAY_SPREAD


def mix_shares(rgb, a, b):
    # The amounts of a and b whose sum comes closest to each pixel, neither below zero
    gram = np.array([[a @ a, a @ b], [a @ b, b @ b]])
    x, y = np.moveaxis(np.linalg.solve(gram, np.stack([rgb @ a, rgb @ b], axis=-1)[..., None])[..., 0], -1, 0)
    only_a, only_b = (rgb @ a) / (a @ a), (rgb @ b) / (b @ b)
    x, y = np.where(x < 0, 0, np.where(y < 0, only_a, x)), np.where(y < 0, 0, np.where(x < 0, only_b, y))
    return x, y


def gray_shares(rgb, a, b):
    luma = rgb @ cut.LUMA
    dark, light = (a, b) if a @ cut.LUMA < b @ cut.LUMA else (b, a)
    dark_share = np.clip((WHITE_FROM - luma) / (WHITE_FROM - BLACK_UNTIL), 0, 1)
    x_dark = dark_share * luma / max(dark @ cut.LUMA, 1)
    x_light = (1 - dark_share) * luma / (light @ cut.LUMA)
    return (x_dark, x_light) if dark is a else (x_light, x_dark)


def swapped(x, y, a, b):
    # How much of the light is each color's, and how much brighter or darker the pixel is than that mix
    lit_a, lit_b = x * (a @ cut.LUMA), y * (b @ cut.LUMA)
    raw = lit_a / np.maximum(lit_a + lit_b, 1e-9)
    share_a = np.clip((raw - PURE) / (1 - 2 * PURE), 0, 1)
    expected = share_a * (a @ cut.LUMA) + (1 - share_a) * (b @ cut.LUMA)
    light = gaussian((lit_a + lit_b) / np.maximum(expected, 1e-9), GRAIN)
    reach = np.clip(expected / FOLD_REACH, LEAST_FOLD, 1)
    softened = np.clip(1 + (light - 1) * reach, *LIGHT_RANGE)
    target = share_a[..., None] * b + (1 - share_a[..., None]) * a
    return np.clip(target * softened[..., None], 0, 255), share_a


def away(cell, primary, shield):
    rgb = cell[:, :, :3]
    a, b = anchors(cell, primary)
    gray = is_gray(a) and is_gray(b)
    x, y = gray_shares(rgb, a, b) if gray else mix_shares(rgb, a, b)
    fitted = x[..., None] * a + y[..., None] * b
    miss = np.linalg.norm(rgb - fitted, axis=2) / (np.linalg.norm(rgb, axis=2) + MIX_FLOOR)
    # Between black and white only the gray pixels are cloth or print, so a colored stripe keeps its color
    weight = (
        np.clip((GRAY_SPREAD * 2 - np.ptp(rgb, axis=2)) / GRAY_SPREAD, 0, 1)
        if gray
        else np.clip((MIX_FIT + MIX_FALLOFF - miss) / MIX_FALLOFF, 0, 1)
    )
    swap, _ = swapped(x, y, a, b)
    weight[shield] = 0
    out = rgb * (1 - weight[..., None]) + swap * weight[..., None]
    return np.dstack([out, cell[:, :, 3]]), a, b
