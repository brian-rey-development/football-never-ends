const FONT = "600 12.5px Inter, system-ui, sans-serif";
const FALLBACK_CHAR_WIDTH = 7.4;
const LABEL_HEIGHT = 13;
const CURVE_GAP = 8;
const CLEARANCE = 6;
const MARKER_R = 6;
const LEADER_MIN = 14;

export type Point = { x: number; y: number };
export type Box = { x0: number; x1: number; y0: number; y1: number };
type Anchor = "start" | "middle" | "end";
export type Bounds = { top: number; width: number; height: number };

export type Label = {
	x: number;
	baseline: number;
	anchor: Anchor;
	box: Box;
	leader: [number, number] | undefined;
};

export type MomentInput = { marker: Point; text: string };

const measure: { ctx?: CanvasRenderingContext2D | null } = {};

const textWidth = (text: string) => {
	if (measure.ctx === undefined) {
		measure.ctx =
			typeof document === "undefined"
				? null
				: document.createElement("canvas").getContext("2d");
	}
	if (!measure.ctx) {
		return text.length * FALLBACK_CHAR_WIDTH;
	}
	measure.ctx.font = FONT;
	return measure.ctx.measureText(text).width;
};

// Labels near either edge grow inward, so a moment at kickoff or at the final whistle is never clipped
const spanOf = (px: number, w: number, width: number) => {
	const anchor: Anchor =
		px - w / 2 < 0 ? "start" : px + w / 2 > width ? "end" : "middle";
	const x0 = anchor === "start" ? px : anchor === "end" ? px - w : px - w / 2;
	return { anchor, x0, x1: x0 + w };
};

// The curve is a step line, so each point holds its height until the next one, and both ends of every step count
const curveExtent = (curve: readonly Point[], x0: number, x1: number) => {
	const ys = curve
		.filter((p, i) => p.x <= x1 && (curve[i + 1]?.x ?? Infinity) >= x0)
		.map((p) => p.y);
	return ys.length === 0
		? undefined
		: { top: Math.min(...ys), bottom: Math.max(...ys) };
};

export const overlaps = (a: Box, b: Box, pad = CLEARANCE) =>
	a.x0 < b.x1 + pad &&
	b.x0 < a.x1 + pad &&
	a.y0 < b.y1 + pad &&
	b.y0 < a.y1 + pad;

const markerBox = ({ x, y }: Point): Box => ({
	x0: x - MARKER_R,
	x1: x + MARKER_R,
	y0: y - MARKER_R,
	y1: y + MARKER_R,
});

const leaderFor = (marker: Point, box: Box): Label["leader"] => {
	const above = box.y1 <= marker.y;
	const from = above ? marker.y - MARKER_R : marker.y + MARKER_R;
	const to = above ? box.y1 + 2 : box.y0 - 2;
	return Math.abs(to - from) >= LEADER_MIN ? [from, to] : undefined;
};

const candidates = (
	moment: MomentInput,
	curve: readonly Point[],
	bounds: Bounds,
): Label[] => {
	const { anchor, x0, x1 } = spanOf(
		moment.marker.x,
		textWidth(moment.text),
		bounds.width,
	);
	const ext = curveExtent(curve, x0, x1) ?? {
		top: moment.marker.y,
		bottom: moment.marker.y,
	};
	const x = anchor === "start" ? x0 : anchor === "end" ? x1 : (x0 + x1) / 2;
	return [ext.top - CURVE_GAP, ext.bottom + CURVE_GAP + LABEL_HEIGHT]
		.map((baseline) => {
			const box = { x0, x1, y0: baseline - LABEL_HEIGHT, y1: baseline };
			return {
				x,
				baseline,
				anchor,
				box,
				leader: leaderFor(moment.marker, box),
			};
		})
		.filter((c) => c.box.y0 >= bounds.top && c.box.y1 <= bounds.height)
		.toSorted(
			(a, b) =>
				Math.abs(a.baseline - moment.marker.y) -
				Math.abs(b.baseline - moment.marker.y),
		);
};

const fits = (label: Label, labels: readonly Box[], markers: readonly Box[]) =>
	labels.every((box) => !overlaps(label.box, box)) &&
	markers.every((box) => !overlaps(label.box, box, 0));

// Moments arrive biggest first, so a larger swing claims its spot and a smaller one that cannot fit keeps only its marker
export const layoutMoments = (
	moments: readonly MomentInput[],
	curve: readonly Point[],
	bounds: Bounds,
): (Label | undefined)[] => {
	const markers = moments.map((m) => markerBox(m.marker));
	return moments.reduce<{ taken: Box[]; labels: (Label | undefined)[] }>(
		(acc, moment) => {
			const label = candidates(moment, curve, bounds).find((c) =>
				fits(c, acc.taken, markers),
			);
			return {
				taken: label ? [...acc.taken, label.box] : acc.taken,
				labels: [...acc.labels, label],
			};
		},
		{ taken: [], labels: [] },
	).labels;
};
