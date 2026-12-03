import { clamp, quantileSorted } from "@fne/kernel";

export type Bin = { x0: number; x1: number; count: number };

export const MIN_BINS = 8;
export const MAX_BINS = 24;
const QUARTILE = 0.25;
const FD_FACTOR = 2;
const CUBE_ROOT = -1 / 3;

const clampBins = (bins: number) => clamp(bins, MIN_BINS, MAX_BINS);

// Freedman-Diaconis picks the bar width from the spread of the middle half and the sample size, then the count is held between 8 and 24 so a small or lumpy sample still reads
export const binCount = (values: readonly number[]): number => {
	const sorted = values.filter(Number.isFinite).toSorted((a, b) => a - b);
	if (sorted.length < 2) {
		return MIN_BINS;
	}
	const iqr =
		quantileSorted(sorted, 1 - QUARTILE)! - quantileSorted(sorted, QUARTILE)!;
	const width = FD_FACTOR * iqr * sorted.length ** CUBE_ROOT;
	const span = sorted.at(-1)! - sorted[0]!;
	return width > 0 ? clampBins(Math.ceil(span / width)) : MIN_BINS;
};

// Equal-width bins across the domain. A value on the top edge counts in the last bin, values outside the domain are left out
export const histogram = (
	values: readonly number[],
	bins: number,
	[lo, hi]: readonly [number, number],
): Bin[] => {
	const width = (hi - lo) / bins || 1;
	const out: Bin[] = Array.from({ length: bins }, (_, i) => ({
		x0: lo + i * width,
		x1: lo + (i + 1) * width,
		count: 0,
	}));
	for (const value of values) {
		if (!Number.isFinite(value) || value < lo || value > hi) {
			continue;
		}
		out[Math.min(bins - 1, Math.floor((value - lo) / width))]!.count += 1;
	}
	return out;
};

export type Anchor = "start" | "end";

// Labels sit beside their lines. Each flips left when it would run off the right edge, and two lines that stand close split so the left one reads to its left and the right one to its right
export type LabelPlace = { anchor: Anchor; row: 0 | 1 };

const flipAtEdges = (
	x: number,
	anchor: Anchor,
	width: number,
	room: number,
) => {
	if (anchor === "start" && x > width - room) {
		return "end";
	}
	return anchor === "end" && x < room ? "start" : anchor;
};

const extentOf = (x: number, anchor: Anchor, room: number) =>
	anchor === "start" ? [x, x + room] : [x - room, x];

const overlaps = ([a0, a1]: number[], [b0, b1]: number[]) =>
	a0! < b1! && b0! < a1!;

// Each label points away from the other line and turns back at the plot edges. When the two still overlap, the reference label moves up a row, so neither covers the other
export const labelPlaces = (
	subjectX: number,
	referenceX: number | undefined,
	width: number,
	room: number,
): { subject: LabelPlace; reference: LabelPlace } => {
	const outward = referenceX === undefined || subjectX >= referenceX;
	const subject = flipAtEdges(subjectX, outward ? "start" : "end", width, room);
	if (referenceX === undefined) {
		return {
			subject: { anchor: subject, row: 0 },
			reference: { anchor: "start", row: 0 },
		};
	}
	const reference = flipAtEdges(
		referenceX,
		outward ? "end" : "start",
		width,
		room,
	);
	const clash = overlaps(
		extentOf(subjectX, subject, room),
		extentOf(referenceX, reference, room),
	);
	return {
		subject: { anchor: subject, row: 0 },
		reference: { anchor: reference, row: clash ? 1 : 0 },
	};
};
