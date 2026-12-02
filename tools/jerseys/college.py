"""Designs every college program's jersey on one rendered model, so all of them share one look.

The model's fabric shading is kept apart from its colors, each program's design is painted flat in
its three jersey colors (cloth, trim and accent, the roles the drawn jersey gives them), and the
shading goes back on top, so the prints sit on the fabric. The jerseys come out at twice the
model's resolution, because a portrait draws them larger than the renders are: the fabric and the
outline are smoothed up, and the prints, stripes and collar are drawn at full resolution.

Every position here is in model pixels, the cut render's own, and RES turns it into output pixels.
"""

import io
import json
import re
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image

import cut

HERE = Path(__file__).parent
ROOT = HERE.parent.parent
DESIGN = json.loads((HERE / "college.json").read_text())
IDENTITY = ROOT / "src/common/collegeIdentity.ts"
CONFERENCES = HERE / "conferences"
PRINTS = ROOT / "public/img/conferences"

RES = 2

# A plain render with clear seams and folds, whose prints all sit where the designs put theirs
MODEL = "TEX"
A, T = cut.AXIS_X, cut.TOP_Y

# The chest prints are drawn by the portrait over the sprite, so they stay sharp at any size. As on a Nike game jersey,
# the team logo sits at the foot of the collar, the maker's mark on the wearer's left chest and the conference on the right.
# Distances from the center line and from the jersey's top, measured on the renders.
MARK_SPOTS = {
    "logo": {"x": 0, "y": T + 33, "size": 14},
    "brand": {"x": 44, "y": T + 48, "scale": 0.8},
    "conference": {"x": -44, "y": T + 48, "width": 24, "height": 16},
}
# A conference print is one color: the logo's dark parts are ink and its light parts stay cloth, between these brightnesses
INK_RAMP = (185, 215)
PRINT_HEIGHT = 256
SEAM_SPLIT, SEAM_WIDTH = 120, 3
# With no wordmark the number fills the chest, starting just under the patch and logo
NUMBER_TOP, NUMBER_HEIGHT = 64, 58

# Where the model's own prints sit, filled with the fabric around them so no outline of them shows
MODEL_PRINTS = ((-30, 92, 31, 200), (-66, 32, -22, 70), (28, 32, 74, 68), (-28, 28, 32, 66), (-62, 60, 64, 96))

FOLD_SCALE = 4
TEXTURE_SHARE = 0.55
TORSO_SAMPLE = (-40, 110, 41, 180)
# Past the hue shift of the cloth in shadow, and well short of white or black prints, which sit about 0.5 away
CLOTH_HUE = 0.2
PRINT_LIGHT = 0.85
# A print's antialiased rim is the cloth's hue mixed with it
PRINT_RIM = 2
FILL_SCALES = (2, 4, 8, 16, 32)
FILL_COVERAGE, LAST_FILL_COVERAGE = 0.25, 0.02

# The outline is smoothed at output resolution, then cut sharply again, which rounds off the model's small steps
OUTLINE_BLUR = 1.4
OUTLINE_RAMP = 2.4
# The cuffs run diagonally but the render holds them flat for rows at a time, so the outer edge is smoothed down the jersey
SIDE_SMOOTHING = 2.5
SIDE_REACH = 6
COLLAR_SPREAD = 3.5
COLLAR_FROM, COLLAR_RAMP = 0.03, 0.05
# Distances above the sleeve's hem, in model pixels, of the two stripes' bands
STRIPES = ((6, 10.5), (14, 18.5))
SLEEVE_FROM = 66
CUFF_FIT = (78, 100)
# Shading above 1 lightens toward white, and a dark cloth gets a lift so its folds still show
HIGHLIGHT = 0.6
DARK_LIFT = 46
# The same test the drawn jersey uses to tell two colors apart
FAR_APART = 60
# Letters on the chest need more contrast than trim does
READABLE = 90
LUMA = cut.LUMA


def identities():
    text = IDENTITY.read_text()
    pattern = r'(\w+): \{\s*nickname: "[^"]+",\s*color: "[^"]+",\s*jersey: (\[[^\]]+\])'
    return {abbrev: [rgb_of(c) for c in json.loads(colors)] for abbrev, colors in re.findall(pattern, text)}


def rgb_of(hex_color):
    return np.array([int(hex_color[i : i + 2], 16) for i in (1, 3, 5)], dtype=np.float64)


def far_from(a, b):
    return abs(a @ LUMA - b @ LUMA) > FAR_APART or np.abs(a - b).sum() > 3 * FAR_APART


def readable_on(color, cloth):
    return abs(color @ LUMA - cloth @ LUMA) > READABLE


def box_slices(box):
    x0, y0, x1, y1 = box
    return slice(T + y0, T + y1), slice(A + x0, A + x1)


def gaussian_kernel(sigma):
    x = np.arange(-int(3 * sigma), int(3 * sigma) + 1)
    kernel = np.exp(-(x**2) / (2 * sigma * sigma))
    return kernel / kernel.sum()


def gaussian(array, sigma):
    kernel = gaussian_kernel(sigma)
    along = lambda v: np.convolve(v, kernel, "same")
    return np.apply_along_axis(along, 1, np.apply_along_axis(along, 0, array))


def upsampled(array, factor=RES):
    height, width = array.shape
    image = Image.fromarray(array.astype(np.float32))
    return np.asarray(image.resize((width * factor, height * factor), Image.BICUBIC)).astype(np.float64)


def outer_edges(coverage):
    rows = np.nonzero((coverage > 0.5).any(axis=1))[0]
    left = np.array([np.nonzero(coverage[y] > 0.5)[0].min() for y in rows], dtype=np.float64)
    right = np.array([np.nonzero(coverage[y] > 0.5)[0].max() for y in rows], dtype=np.float64)
    smooth = lambda edge: np.convolve(np.pad(edge, 30, mode="edge"), gaussian_kernel(SIDE_SMOOTHING * RES), "same")[30:-30]
    return rows, smooth(left), smooth(right)


def smoothed_sides(coverage):
    rows, left, right = outer_edges(coverage)
    x = np.arange(coverage.shape[1])[None, :]
    sides = np.zeros_like(coverage)
    sides[rows] = np.clip(x - left[:, None] + 0.5, 0, 1) * np.clip(right[:, None] - x + 0.5, 0, 1)
    # Rows that fall short of the smoothed edge reach out to it, while the cuts inside the jersey stay
    reach = np.max([np.roll(coverage, shift, axis=1) for shift in range(-SIDE_REACH * RES, SIDE_REACH * RES + 1)], axis=0)
    return sides * np.where(sides < 1, reach, coverage)


def recut(coverage, blur, ramp):
    return np.clip((gaussian(coverage, blur) - 0.5) * ramp + 0.5, 0, 1)


def cloth_pixels(cell, solid):
    # Shading only scales a color's brightness, so the cloth is every pixel with the cloth's hue
    rgb = cell[:, :, :3]
    chroma = rgb / np.maximum(rgb.sum(2, keepdims=True), 1)
    torso = chroma[box_slices(TORSO_SAMPLE)][solid[box_slices(TORSO_SAMPLE)]]
    distance = np.abs(chroma - np.median(torso, axis=0)).sum(axis=2)
    luma = rgb @ LUMA
    # The model's prints are all light, and a deep shadow's hue drifts too, so only a light pixel off the hue is a print
    lit = luma > np.median(luma[box_slices(TORSO_SAMPLE)]) * PRINT_LIGHT
    printed = (distance >= CLOTH_HUE) & lit
    return solid & ~cut.grown(printed, PRINT_RIM)


def model_prints(solid):
    spots = np.zeros_like(solid)
    for box in MODEL_PRINTS:
        spots[box_slices(box)] = True
    return spots & solid


def filled(shading, known):
    out, done = shading.copy(), known > 0
    # Each hole fills from the fabric around it, at the smallest scale that reaches across it
    for sigma in FILL_SCALES:
        weight = gaussian(known, sigma)
        floor = LAST_FILL_COVERAGE if sigma == FILL_SCALES[-1] else FILL_COVERAGE
        take = ~done & (weight > floor)
        out[take] = (gaussian(shading * known, sigma) / np.maximum(weight, 1e-9))[take]
        done |= take
    return out


def model_shading(cell):
    solid = cell[:, :, 3] > 128
    cloth = cloth_pixels(cell, solid) & ~model_prints(solid)
    luma = cell[:, :, :3] @ LUMA
    out = filled(luma / np.median(luma[cloth]), cloth.astype(np.float64))
    # The model's fine texture reads as stains once dyed, so only part of it stays on top of the folds
    folds = gaussian(out, FOLD_SCALE)
    return folds + (out - folds) * TEXTURE_SHARE


def hem_rows(solid):
    rows = np.zeros(solid.shape[1])
    for x in range(solid.shape[1]):
        ys = np.nonzero(solid[:, x])[0]
        rows[x] = ys.max() if len(ys) else 0
    return rows


def sleeve_stripes(solid):
    # The hem of a sleeve is ragged in the render, so the stripes follow a straight line fitted to it, with soft edges
    side = np.abs(np.arange(solid.shape[1]) - (A + 0.5) * RES + 0.5) / RES
    fitted = (side >= CUFF_FIT[0]) & (side <= CUFF_FIT[1])
    slope, offset = np.polyfit(side[fitted], hem_rows(solid)[fitted], 1)
    above = (offset + slope * side)[None, :] - np.arange(solid.shape[0])[:, None]
    bands = sum(np.clip(np.minimum(above - low * RES, high * RES - above) + 0.5, 0, 1) for low, high in STRIPES)
    sleeve = np.clip((side - SLEEVE_FROM) * RES + 0.5, 0, 1)
    return np.clip(bands, 0, 1) * sleeve[None, :]


def collar_band(opening):
    spread = gaussian(opening, COLLAR_SPREAD * RES / 2)
    return np.clip((spread - COLLAR_FROM) / COLLAR_RAMP, 0, 1) * (1 - opening)


def shade(flat, shading):
    darkness = 1 - (flat @ LUMA)[..., None] / 255
    light = shading[..., None]
    lit = np.where(light <= 1, flat * light, flat + (255 - flat) * (light - 1) * HIGHLIGHT)
    return np.clip(lit + (light - 1) * DARK_LIFT * darkness, 0, 255)


def number_colors(base, trim, accent):
    # As on the drawn jersey, except that a light cloth whose accent does not stand out takes the trim instead
    fill = accent if readable_on(accent, base) or not readable_on(trim, base) else trim
    outline = trim if far_from(trim, fill) else base * 0.5
    return fill, outline


def inked(rgba, ramp):
    low, high = ramp
    return np.clip((high - rgba[..., :3] @ LUMA) / (high - low), 0, 1) * rgba[..., 3] / 255


def seamed(rgba):
    # Every color is ink, and a thin line of cloth runs where two colors meet, so a logo drawn in shades keeps its shape
    opaque = rgba[..., 3] > 128
    dark = opaque & (rgba[..., :3] @ LUMA < SEAM_SPLIT)
    light = opaque & ~dark
    seam = cut.grown(dark, SEAM_WIDTH) & cut.grown(light, SEAM_WIDTH)
    return rgba[..., 3] / 255 * ~seam


def conference_print(spec):
    svg = CONFERENCES / f"{spec['file']}.svg"
    png = subprocess.run(["rsvg-convert", "-h", str(PRINT_HEIGHT), str(svg)], capture_output=True, check=True).stdout
    rgba = np.asarray(Image.open(io.BytesIO(png)).convert("RGBA")).astype(np.float64)
    ink = seamed(rgba) if spec.get("seams") else inked(rgba, spec.get("inkRamp", INK_RAMP))
    # Text set under some logos is too small to read on a chest, so only the mark above it is printed
    ink = ink[: round(ink.shape[0] * spec.get("keepTop", 1))]
    ys, xs = np.nonzero(ink > 0.02)
    ink = ink[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]
    out = np.full(ink.shape + (4,), 255, np.uint8)
    out[..., 3] = (ink * 255).round()
    return Image.fromarray(out)


def write_conference_prints():
    PRINTS.mkdir(exist_ok=True)
    for spec in DESIGN["conferences"].values():
        conference_print(spec).save(PRINTS / f"{spec['file']}.png", optimize=True)


def outfitter_of(abbrev):
    return DESIGN["outfitters"].get(abbrev, DESIGN["defaultOutfitter"])


def blend(flat, alpha, color):
    flat[:] = flat * (1 - alpha[..., None]) + color * alpha[..., None]


def flat_design(colors, model):
    base, trim, accent = colors
    collar = trim if far_from(trim, base) else accent
    flat = np.broadcast_to(base, model["opening"].shape + (3,)).copy()
    blend(flat, model["collar"], collar)
    blend(flat, model["stripes"], collar)
    return flat


def design_model(cells, opening):
    cell = cells[MODEL]
    outline = smoothed_sides(recut(upsampled(cell[:, :, 3] / 255), OUTLINE_BLUR * RES / 2, OUTLINE_RAMP))
    big_opening = np.clip(upsampled(opening), 0, 1)
    return {
        "alpha": outline * (1 - big_opening),
        "opening": big_opening,
        "collar": collar_band(big_opening) * outline,
        "stripes": sleeve_stripes(outline > 0.5) * outline,
        "shading": upsampled(model_shading(cell)),
    }


def design(program, colors, model):
    rgb = shade(flat_design(colors, model), model["shading"])
    fill, outline = number_colors(*colors)
    entry = {
        "numberTop": NUMBER_TOP,
        "numberHeight": NUMBER_HEIGHT,
        "numberFill": cut.hex_color(fill),
        "numberOutline": cut.hex_color(outline),
        "outfitter": outfitter_of(program["abbrev"]),
        "conference": DESIGN["conferences"][program["conference"]]["file"],
    }
    return np.dstack([rgb, model["alpha"] * 255]), entry
