"""Cuts rendered jerseys out of a sheet and cleans them for the portrait sprites build.py writes."""

from collections import deque

import numpy as np
from PIL import Image, ImageFilter

# The jersey's center line and top land on the same spot of every cell, which the portrait relies on
CELL_W, CELL_H = 232, 216
AXIS_X, TOP_Y = 116, 4

# Dark cloth can sit this close to the backdrop, and the glow around a render sits closer still
CLOTH_FLOOR = 12
# Wide enough to close the notches dark side panels leave by the armpits, narrow enough to keep the armpit itself
CLOSING_SIZE = 11
# Thinner than any part of a jersey, so it only strips the glow's slivers
OPENING_SIZE = 9
EDGE_FEATHER = 0.6
# Taller than the band some renders leave beside a cuff, so a row's edges follow the sleeve around it
EDGE_WINDOW = 21
SHADOW_BAND = 17
# Past the torso, so dark side panels under the arms keep their cloth
SLEEVE_SIDE = 88
SHADOW_FROM = 14
SHADOW_RANGE = 30
OPENING_FEATHER = 0.8
CHEST_ROWS = (120, 160)
CHEST_HALF_W = 25
# Wider than a digit's stroke, so the median around a mark is the cloth behind it, yet narrow enough to keep a yoke's edge
CLOTH_WINDOW = 13
FOREIGN_DISTANCE = 60
LUMA = np.array([0.299, 0.587, 0.114])
STEPS = ((1, 0), (-1, 0), (0, 1), (0, -1))


def runs(mask):
    spans, start = [], None
    for i, on in enumerate(mask):
        if on and start is None:
            start = i
        if not on and start is not None:
            spans.append((start, i))
            start = None
    if start is not None:
        spans.append((start, len(mask)))
    return spans


def flood(passable, seeds, inside=lambda y, x: True):
    reached = np.zeros(passable.shape, dtype=bool)
    queue = deque(s for s in seeds if passable[s])
    for seed in queue:
        reached[seed] = True
    height, width = passable.shape
    while queue:
        y, x = queue.popleft()
        for dy, dx in STEPS:
            ny, nx = y + dy, x + dx
            if (
                0 <= ny < height
                and 0 <= nx < width
                and not reached[ny, nx]
                and passable[ny, nx]
                and inside(ny, nx)
            ):
                reached[ny, nx] = True
                queue.append((ny, nx))
    return reached


def outside(passable):
    height, width = passable.shape
    edge = [(y, x) for y in range(height) for x in (0, width - 1)]
    edge += [(y, x) for x in range(width) for y in (0, height - 1)]
    return flood(passable, edge)


def parts(mask):
    left = mask.copy()
    while left.any():
        part = flood(left, [tuple(np.argwhere(left)[0])])
        left &= ~part
        yield part


def largest_part(mask):
    return max(parts(mask), key=lambda part: part.sum(), default=np.zeros_like(mask))


def mirrored(mask, axis):
    width = mask.shape[1]
    sources = np.rint(2 * axis - np.arange(width)).astype(int)
    valid = (sources >= 0) & (sources < width)
    out = np.zeros_like(mask)
    out[:, valid] = mask[:, sources[valid]]
    return out


def mask_image(mask):
    return Image.fromarray((mask * 255).astype(np.uint8))


def as_mask(image):
    return np.asarray(image) > 127


def eroded(mask, size):
    return as_mask(mask_image(mask).filter(ImageFilter.MinFilter(size)))


def blurred(mask, radius):
    return np.asarray(mask_image(mask).filter(ImageFilter.GaussianBlur(radius))) / 255


def silhouette(distance, threshold):
    # A neighbor's sleeve tip can reach into the crop, but never touches this jersey
    jersey = largest_part(~outside(distance < threshold))
    xs = np.nonzero(jersey.any(axis=0))[0]
    axis = (xs.min() + xs.max()) / 2
    # The jersey is symmetric and a leak through dark cloth is not, so each side repairs the other
    jersey |= mirrored(jersey, axis) & (distance > CLOTH_FLOOR)
    image = mask_image(jersey)
    opened = image.filter(ImageFilter.MinFilter(OPENING_SIZE)).filter(ImageFilter.MaxFilter(OPENING_SIZE))
    closed = opened.filter(ImageFilter.MaxFilter(CLOSING_SIZE)).filter(ImageFilter.MinFilter(CLOSING_SIZE))
    return largest_part(~outside(~as_mask(closed)))


def bounds(mask):
    xs, ys = np.nonzero(mask.any(axis=0))[0], np.nonzero(mask.any(axis=1))[0]
    return (xs.min() + xs.max()) / 2, ys.min()


def to_cell(array, mask):
    axis, top = bounds(mask)
    out = np.zeros((CELL_H, CELL_W) + array.shape[2:])
    dx, dy = int(round(AXIS_X - axis)), TOP_Y - top
    height, width = array.shape[:2]
    y_from, y_to = max(0, -dy), min(height, CELL_H - dy)
    x_from, x_to = max(0, -dx), min(width, CELL_W - dx)
    out[y_from + dy : y_to + dy, x_from + dx : x_to + dx] = array[y_from:y_to, x_from:x_to]
    return out


def smooth_sides(jersey):
    rows = np.nonzero(jersey.any(axis=1))[0]
    left = np.array([np.nonzero(jersey[y])[0].min() for y in rows])
    right = np.array([np.nonzero(jersey[y])[0].max() for y in rows])
    half = EDGE_WINDOW // 2
    out = jersey.copy()
    for i, y in enumerate(rows):
        window = slice(max(0, i - half), i + half + 1)
        out[y, : int(np.median(left[window]))] = False
        out[y, int(np.median(right[window])) + 1 :] = False
    return out


def sleeve_shadow(jersey, distance):
    # The outer side of a sleeve is in shadow and takes on a dark backdrop's color, so it fades out the closer it comes to it
    sleeve_side = np.abs(np.arange(CELL_W) - AXIS_X) > SLEEVE_SIDE
    shaded = ~eroded(jersey, SHADOW_BAND) & sleeve_side[None, :]
    return np.where(shaded, np.clip((distance - SHADOW_FROM) / SHADOW_RANGE, 0, 1), 1)


def finish(rgb, jersey, distance, dark_backdrop):
    jersey = smooth_sides(largest_part(~outside(~jersey)))
    # One pixel in is past the backdrop's glow around the render
    jersey = eroded(jersey, 3)
    fade = sleeve_shadow(jersey, distance) if dark_backdrop else 1
    return np.dstack([rgb, blurred(jersey, EDGE_FEATHER) * fade * 255])


def collar_opening(cell, darkness, seed_y, depth):
    luma = cell[:, :, :3] @ LUMA
    chest = luma[
        TOP_Y + CHEST_ROWS[0] : TOP_Y + CHEST_ROWS[1], AXIS_X - CHEST_HALF_W : AXIS_X + CHEST_HALF_W
    ]
    dark = (luma < np.median(chest) * darkness) & (cell[:, :, 3] > 0)
    return flood(dark, [(TOP_Y + seed_y, AXIS_X)], lambda y, x: y < TOP_Y + depth)


def consensus(masks):
    votes = sum(mask.astype(int) for mask in masks)
    opening = votes * 2 > len(masks)
    # The back of the collar goes too, since the neck stands in front of it
    above = np.cumsum(opening[::-1], axis=0)[::-1] > 0
    return blurred(opening | above, OPENING_FEATHER)


def grown(mask, steps=1):
    out = mask.copy()
    for _ in range(steps):
        before = out.copy()
        out[1:] |= before[:-1]
        out[:-1] |= before[1:]
        out[:, 1:] |= before[:, :-1]
        out[:, :-1] |= before[:, 1:]
    return out


def inpaint(patch, missing):
    known = (patch[:, :, 3] > 128) & ~missing
    missing = missing & (patch[:, :, 3] > 128)
    while missing.any():
        total = np.zeros(patch.shape[:2] + (3,))
        count = np.zeros(patch.shape[:2])
        for dy, dx in STEPS:
            shifted = np.roll(known, (dy, dx), axis=(0, 1))
            total += np.roll(patch[:, :, :3], (dy, dx), axis=(0, 1)) * shifted[:, :, None]
            count += shifted
        fill = missing & (count > 0)
        if not fill.any():
            break
        patch[fill, :3] = total[fill] / count[fill][:, None]
        known |= fill
        missing &= ~fill


def cloth_of(cell):
    rgb = Image.fromarray(cell[:, :, :3].clip(0, 255).astype(np.uint8))
    return np.asarray(rgb.filter(ImageFilter.MedianFilter(CLOTH_WINDOW))).astype(np.float64)


def paint_out_marks(cell, region):
    patch = cell[region]
    distance = np.abs(patch[:, :, :3] - cloth_of(cell)[region]).sum(axis=2)
    # Growing the marks by a pixel takes their antialiased edges too
    inpaint(patch, grown(distance > FOREIGN_DISTANCE))


def hex_color(rgb):
    return "#" + "".join(f"{int(round(c)):02X}" for c in np.clip(rgb, 0, 255))
