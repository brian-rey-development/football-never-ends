"""Builds the jersey sprites the player portraits wear, with the layout files the portrait code reads.

nfl.png holds 32 renders of one jersey model on a navy backdrop, in NFL_TEAMS order. Each is cut
out, centered in a uniform cell, given a transparent collar opening for the neck and stripped of
the shoulder numbers baked into it, because the portrait draws the player's own number.

college/*.png hold renders on a light backdrop, labeled and grouped by division, in PROGRAMS order
across the files sorted by name. They lend college.py a model, marks and a collar opening, and it
designs every program's jersey on that model in the program's colors.

Run with: python3 tools/jerseys/build.py
"""

import json
import re
import shutil
from pathlib import Path

import numpy as np
from PIL import Image

import away
import college
import cut

HERE = Path(__file__).parent
ROOT = HERE.parent.parent
SPRITES = ROOT / "public/img/jerseys"
LAYOUTS = ROOT / "src/ui/util/flatFace"
NFL_TEAMS = ROOT / "src/common/nflTeams"
NFL_DIVISION_FILES = (
    "afcEast", "afcNorth", "afcSouth", "afcWest", "nfcEast", "nfcNorth", "nfcSouth", "nfcWest",
)
PROGRAMS = ROOT / "src/common/collegePrograms.ts"

# Every jersey is scaled to the NFL renders' width, so one portrait scale fits them all
JERSEY_WIDTH = 214
WEBP_QUALITY = 92

NFL_BACKDROP_DISTANCE = 22
# The shared jersey shape may only claim pixels a little off the backdrop
NFL_TEMPLATE_FLOOR = 6
NFL_CROP_PAD = (6, 3)
COLUMN_COVERAGE = 0.02
NFL_ROWS = 4
# Light jerseys, whose dark collar opening stands out from the cloth, vote on the opening for all 32
NFL_OPENING_VOTERS = ("MIA", "TEN", "DEN", "LAC", "DAL", "JAX", "DET", "TB", "ARI", "KC")
NFL_OPENING = {"darkness": 0.55, "seed_y": 12, "depth": 60}
NFL_SHOULDERS = ((slice(cut.TOP_Y, cut.TOP_Y + 30), 34, 96),)
# These shoulders carry stripes or logos where the other jerseys have numbers
NFL_KEEP_SHOULDERS = {"NE", "IND", "CIN", "LAC", "LAR"}
# Measured on the sprite, in its pixels: the number sits below the wordmark, and the cuff runs from its outer corner up to the armpit
NFL_GEOMETRY = {
    "openingTop": cut.TOP_Y + 3,
    "openingHalf": 31,
    "numberTop": 88,
    "numberHeight": 38,
    "torsoTop": 140,
    "torsoBottom": 180,
    "arm": {"outer": 97, "inner": 64, "cuffOuterY": 101, "cuffInnerY": 120},
}

COLLEGE_BACKDROP_DISTANCE = 30
COLLEGE_CROP_PAD = 8
# A jersey on the sheet is about 190 pixels wide, and a label, a heading or a rule is far from that shape
JERSEY_SIZE = (140, 260)
ROW_GAP = 60
# The inside of a college collar is the jersey's own back in shadow, only a little darker than the chest
COLLEGE_OPENING = {"darkness": 0.78, "seed_y": 8, "depth": 45}
OPENING_AREA = (700, 1300)
# Measured on the model college.py designs on, in sprite pixels. Each jersey's number spot comes with it.
COLLEGE_GEOMETRY = {
    "openingTop": cut.TOP_Y,
    "openingHalf": 32,
    "torsoTop": 135,
    "torsoBottom": 175,
    "arm": {"outer": 100, "inner": 66, "cuffOuterY": 84, "cuffInnerY": 114},
}


def nfl_source():
    return "".join((NFL_TEAMS / f"{name}.ts").read_text() for name in NFL_DIVISION_FILES)


def nfl_abbrevs():
    return re.findall(r'abbrev: "(\w+)"', nfl_source())


def program_divisions():
    blocks = re.findall(r'members\("[^"]+", "[^"]+", \[([\s\S]*?)\]\)', PROGRAMS.read_text())
    return [re.findall(r'\["[^"]+", "([^"]+)"', block) for block in blocks]


def load(path):
    return np.asarray(Image.open(path).convert("RGB")).astype(np.float64)


def backdrop_of(sheet):
    return np.median(sheet[:4].reshape(-1, 3), axis=0)


def distance_from(image, backdrop):
    return np.abs(image - backdrop).sum(axis=2)


def nfl_cells(sheet, count):
    backdrop = backdrop_of(sheet)
    content = distance_from(sheet, backdrop) > NFL_BACKDROP_DISTANCE
    xs = cut.runs(content.mean(axis=0) > COLUMN_COVERAGE)
    ys = cut.runs(content.mean(axis=1) > COLUMN_COVERAGE)
    assert len(xs) * len(ys) == count, (xs, ys)
    pad_y, pad_x = NFL_CROP_PAD
    pieces = []
    for y0, y1 in ys:
        for x0, x1 in xs:
            crop = sheet[y0 - pad_y : y1 + pad_y, x0 - pad_x : x1 + pad_x]
            distance = distance_from(crop, backdrop)
            jersey = cut.silhouette(distance, NFL_BACKDROP_DISTANCE)
            pieces.append(
                (cut.to_cell(crop, jersey), cut.to_cell(jersey, jersey) > 0.5, cut.to_cell(distance, jersey))
            )
    # Every render is the same jersey model, so the shape most of them share fills cloth too dark to tell from the backdrop
    template = sum(jersey.astype(int) for _, jersey, _ in pieces) * 2 > len(pieces)
    return [
        cut.finish(rgb, jersey | (template & (distance > NFL_TEMPLATE_FLOOR)), distance, True)
        for rgb, jersey, distance in pieces
    ]


def paint_shoulders(cell, shoulders):
    for rows, near, far in shoulders:
        for cols in (slice(cut.AXIS_X - far, cut.AXIS_X - near), slice(cut.AXIS_X + near, cut.AXIS_X + far)):
            cut.paint_out_marks(cell, (rows, cols))


def nfl_primaries():
    pattern = r'abbrev: "(\w+)",[\s\S]*?colors: \["(#\w+)"'
    return {abbrev: college.rgb_of(color) for abbrev, color in re.findall(pattern, nfl_source())}


def nfl_home():
    abbrevs = nfl_abbrevs()
    cells = nfl_cells(load(HERE / "nfl.png"), len(abbrevs))
    voters = [cut.collar_opening(cells[abbrevs.index(a)], **NFL_OPENING) for a in NFL_OPENING_VOTERS]
    opening = cut.consensus(voters)
    for abbrev, cell in zip(abbrevs, cells):
        if abbrev not in NFL_KEEP_SHOULDERS:
            paint_shoulders(cell, NFL_SHOULDERS)
        cell[:, :, 3] *= 1 - opening
    return abbrevs, cells


def build_nfl():
    abbrevs, cells = nfl_home()
    shield = away.shield_mask(cells)
    primaries = nfl_primaries()
    files, kits = [], {}
    for abbrev, cell in zip(abbrevs, cells):
        away_cell, cloth, away_cloth = away.away(cell, primaries[abbrev], shield)
        files += [(abbrev, cell), (f"{abbrev}-away", away_cell)]
        kits[abbrev] = {"cloth": cut.hex_color(cloth), "awayCloth": cut.hex_color(away_cloth)}
    write("nfl", files, kits, NFL_GEOMETRY, 1)


def jersey_boxes(sheet, backdrop):
    content = distance_from(sheet, backdrop) > COLLEGE_BACKDROP_DISTANCE
    low, high = JERSEY_SIZE
    boxes = []
    for part in cut.parts(content):
        xs, ys = np.nonzero(part.any(axis=0))[0], np.nonzero(part.any(axis=1))[0]
        if low < np.ptp(xs) < high and low < np.ptp(ys) < high:
            boxes.append((ys.min(), xs.min(), ys.max(), xs.max()))
    return reading_order(boxes)


def reading_order(boxes):
    rows = []
    for box in sorted(boxes):
        # A row's jerseys start within a few pixels of each other, and rows sit a jersey's height apart
        if rows and box[0] - rows[-1][0][0] < ROW_GAP:
            rows[-1].append(box)
        else:
            rows.append([box])
    return [box for row in rows for box in sorted(row, key=lambda box: box[1])]


def resized(array, size, resample):
    if array.ndim == 2:
        image = Image.fromarray(np.clip(array, 0, 255).astype(np.uint8))
        return np.asarray(image.resize(size, resample)).astype(np.float64)
    return np.dstack([resized(array[:, :, i], size, resample) for i in range(array.shape[2])])


def college_cell(sheet, backdrop, box):
    y0, x0, y1, x1 = box
    pad = COLLEGE_CROP_PAD
    crop = sheet[y0 - pad : y1 + pad, x0 - pad : x1 + pad]
    distance = distance_from(crop, backdrop)
    jersey = cut.silhouette(distance, COLLEGE_BACKDROP_DISTANCE)
    scale = JERSEY_WIDTH / np.ptp(np.nonzero(jersey.any(axis=0))[0])
    size = (int(round(crop.shape[1] * scale)), int(round(crop.shape[0] * scale)))
    rgb = resized(crop, size, Image.LANCZOS)
    jersey = resized(jersey * 255.0, size, Image.BILINEAR) > 127
    distance = resized(distance, size, Image.BILINEAR)
    return cut.finish(cut.to_cell(rgb, jersey), cut.to_cell(jersey, jersey) > 0.5, cut.to_cell(distance, jersey), False)


def college_sheets(divisions):
    remaining = list(divisions)
    for path in sorted((HERE / "college").glob("*.png")):
        sheet = load(path)
        backdrop = backdrop_of(sheet)
        boxes = jersey_boxes(sheet, backdrop)
        abbrevs = []
        # A sheet covers whole divisions, so a missing or extra jersey shows up as a count that matches none
        while len(abbrevs) < len(boxes) and remaining:
            abbrevs += remaining.pop(0)
        assert len(abbrevs) == len(boxes), (path.name, len(boxes), abbrevs)
        print(f"{path.name}: {abbrevs[0]} to {abbrevs[-1]}")
        yield from ((abbrev, college_cell(sheet, backdrop, box)) for abbrev, box in zip(abbrevs, boxes))


def college_programs():
    blocks = re.findall(r'members\("([^"]+)", "[^"]+", \[([\s\S]*?)\]\)', PROGRAMS.read_text())
    return [
        {"conference": conference, "name": name, "abbrev": abbrev}
        for conference, block in blocks
        for name, abbrev in re.findall(r'\["([^"]+)", "([^"]+)"', block)
    ]


def build_college():
    # The renders only lend their fabric, marks and collar, because every program is designed on one model to share a look
    cells = dict(college_sheets(program_divisions()))
    openings = [cut.collar_opening(cell, **COLLEGE_OPENING) for cell in cells.values()]
    low, high = OPENING_AREA
    opening = cut.consensus([o for o in openings if low < o.sum() < high])
    model = college.design_model(cells, opening)
    colors = college.identities()
    designed = [(p["abbrev"], *college.design(p, colors[p["abbrev"]], model)) for p in college_programs()]
    files = [(abbrev, cell) for abbrev, cell, _ in designed]
    kits = {abbrev: entry for abbrev, _, entry in designed}
    write("college", files, kits, COLLEGE_GEOMETRY, college.RES, {"marks": college.MARK_SPOTS})
    college.write_conference_prints()


def write(name, files, kits, geometry, resolution, extra=None):
    # One file per jersey, so a page loads only the jerseys it shows
    folder = SPRITES / name
    shutil.rmtree(folder, ignore_errors=True)
    folder.mkdir(parents=True)
    for stem, cell in files:
        image = Image.fromarray(cell.clip(0, 255).astype(np.uint8))
        image.save(folder / f"{stem}.webp", "WEBP", quality=WEBP_QUALITY, method=6)
    height, width = files[0][1].shape[:2]
    layout = {
        "resolution": resolution,
        "cellWidth": width,
        "cellHeight": height,
        "geometry": {"axisX": cut.AXIS_X, **geometry},
        **(extra or {}),
        "kits": kits,
    }
    (LAYOUTS / f"{name}KitLayout.json").write_text(json.dumps(layout, indent="\t") + "\n")
    print(f"{name}/: {len(files)} jerseys of {width}x{height}")


if __name__ == "__main__":
    build_nfl()
    build_college()
