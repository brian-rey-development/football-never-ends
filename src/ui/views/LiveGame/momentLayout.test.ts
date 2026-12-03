import { describe, expect, test } from "vitest";
import {
	layoutMoments,
	overlaps,
	type Box,
	type Point,
} from "./momentLayout.ts";

const BOUNDS = { top: -26, width: 600, height: 200 };
const STEPS = 60;
const STEP_X = 10;

const zigzag = (amplitude: number, base: number): Point[] =>
	Array.from({ length: STEPS + 1 }, (_, i) => ({
		x: i * STEP_X,
		y: base + (i % 2 === 0 ? -amplitude : amplitude),
	}));

// A step line occupies every horizontal run and the vertical jump at the end of it
const crossesCurve = (box: Box, curve: readonly Point[]) =>
	curve.some((p, i) => {
		const next = curve[i + 1];
		const run = { x0: p.x, x1: next?.x ?? p.x, y0: p.y, y1: p.y };
		const jump = next
			? {
					x0: next.x,
					x1: next.x,
					y0: Math.min(p.y, next.y),
					y1: Math.max(p.y, next.y),
				}
			: run;
		return overlaps(box, run, 0) || overlaps(box, jump, 0);
	});

const moment = (curve: readonly Point[], i: number, text: string) => ({
	marker: curve[i]!,
	text,
});

describe("moment labels", () => {
	test("labels never cross a jagged curve", () => {
		const curve = zigzag(30, 100);
		const moments = [12, 30, 48].map((i) =>
			moment(curve, i, "SEA 4th down stop"),
		);
		const labels = layoutMoments(moments, curve, BOUNDS);
		expect(labels.filter(Boolean)).toHaveLength(moments.length);
		for (const label of labels) {
			expect(crossesCurve(label!.box, curve)).toBe(false);
		}
	});

	test("close moments keep apart or drop the smaller label", () => {
		const curve = zigzag(4, 100);
		const moments = [20, 21, 22].map((i) => moment(curve, i, "SF 21 yds"));
		const placed = layoutMoments(moments, curve, BOUNDS).filter(
			(l) => l !== undefined,
		);
		expect(placed.length).toBeGreaterThan(0);
		placed.forEach((a, i) =>
			placed
				.slice(i + 1)
				.forEach((b) => expect(overlaps(a.box, b.box)).toBe(false)),
		);
		for (const label of placed) {
			for (const m of moments) {
				const r = 6;
				const box = {
					x0: m.marker.x - r,
					x1: m.marker.x + r,
					y0: m.marker.y - r,
					y1: m.marker.y + r,
				};
				expect(overlaps(label.box, box, 0)).toBe(false);
			}
		}
	});

	test("labels at the edges grow inward and stay inside the chart", () => {
		const curve = zigzag(2, 100);
		const labels = layoutMoments(
			[moment(curve, 0, "MIA TD"), moment(curve, STEPS, "NSH fumble rec.")],
			curve,
			BOUNDS,
		);
		expect(labels.map((l) => l?.anchor)).toEqual(["start", "end"]);
		for (const label of labels) {
			expect(label!.box.x0).toBeGreaterThanOrEqual(0);
			expect(label!.box.x1).toBeLessThanOrEqual(BOUNDS.width);
		}
	});
});
