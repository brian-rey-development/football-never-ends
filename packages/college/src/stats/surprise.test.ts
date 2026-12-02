import { assert, test } from "vitest";
import {
	type Candidate,
	MIN_QUALIFIED,
	MIN_SHARE,
	surprises,
} from "./surprise.ts";
import { meanOr } from "@fne/kernel";

const LINE_SLOPE = 2;
const LINE_START = 3;
const ENOUGH = MIN_QUALIFIED + 6;
const FAR = 40;

let nextPid = 0;

const onLine = (pos: string, ovr: number, share = 0.5): Candidate => ({
	pid: nextPid++,
	pos,
	ovr,
	share,
	adjusted: LINE_START + LINE_SLOPE * ovr,
});

const lineOf = (pos: string, count = ENOUGH) =>
	Array.from({ length: count }, (_, i) => onLine(pos, 40 + i * 2));

test("players exactly on a line all have surprise 0", () => {
	const result = surprises(lineOf("WR"));
	for (const value of result.values()) {
		assert.strictEqual(value, 0);
	}
});

test("one far above the line is positive and one far below is negative", () => {
	const above = { ...onLine("WR", 60), adjusted: 3 + 2 * 60 + FAR };
	const below = { ...onLine("WR", 62), adjusted: 3 + 2 * 62 - FAR };
	const result = surprises([...lineOf("WR"), above, below]);
	assert.isAbove(result.get(above.pid)!, 1);
	assert.isBelow(result.get(below.pid)!, -1);
});

test("a player under the minimum share gets 0 and leaves the fit alone", () => {
	const field = [
		...lineOf("DL"),
		{ ...onLine("DL", 70), adjusted: 3 + 140 + 9 },
	];
	const idle = {
		...onLine("DL", 55, MIN_SHARE / 2),
		adjusted: 3 + 2 * 55 + 5 * FAR,
	};
	const alone = surprises(field);
	const withIdle = surprises([...field, idle]);
	assert.strictEqual(withIdle.get(idle.pid), 0);
	for (const p of field) {
		assert.strictEqual(withIdle.get(p.pid), alone.get(p.pid));
	}
});

test("a player at exactly the minimum share is judged", () => {
	const edge = { ...onLine("OL", 61, MIN_SHARE), adjusted: 3 + 2 * 61 + FAR };
	const result = surprises([...lineOf("OL"), edge]);
	assert.isAbove(result.get(edge.pid)!, 0);
});

test("a position with too few qualified players gives 0 to everyone", () => {
	const few = lineOf("QB", MIN_QUALIFIED - 1);
	const outlier = { ...few[0]!, adjusted: few[0]!.adjusted + FAR };
	const result = surprises([outlier, ...few.slice(1)]);
	assert.strictEqual(result.size, few.length);
	for (const value of result.values()) {
		assert.strictEqual(value, 0);
	}
});

test("players below the share minimum do not count toward the enough", () => {
	const few = lineOf("QB", MIN_QUALIFIED - 1);
	const idle = onLine("QB", 50, 0);
	const result = surprises([
		...few,
		{ ...idle, adjusted: idle.adjusted + FAR },
	]);
	for (const value of result.values()) {
		assert.strictEqual(value, 0);
	}
});

test("each position is fitted on its own line", () => {
	const steep = lineOf("RB").map((p) => ({ ...p, adjusted: p.adjusted * 5 }));
	const result = surprises([...lineOf("WR"), ...steep]);
	for (const value of result.values()) {
		assert.strictEqual(value, 0);
	}
});

test("the surprises of a position average about 0 and spread about 1", () => {
	const noisy = lineOf("LB", 60).map((p, i) => ({
		...p,
		adjusted: p.adjusted + Math.sin(i * 12.9898) * 30,
	}));
	const values = [...surprises(noisy).values()];
	assert.closeTo(meanOr(values, Number.NaN), 0, 0.02);
	const variance = meanOr(
		values.map((v) => v * v),
		Number.NaN,
	);
	assert.closeTo(Math.sqrt(variance), 1, 0.1);
});

test("surprises are rounded to two decimals", () => {
	const noisy = lineOf("S", 30).map((p, i) => ({
		...p,
		adjusted: p.adjusted + Math.cos(i * 4.1414) * 17,
	}));
	for (const value of surprises(noisy).values()) {
		assert.strictEqual(value, Math.round(value * 100) / 100);
	}
});

test("every candidate gets an entry, even when all share one overall", () => {
	const same = Array.from({ length: ENOUGH }, (_, i) => ({
		...onLine("TE", 50),
		adjusted: i,
	}));
	const result = surprises(same);
	assert.strictEqual(result.size, ENOUGH);
	assert.isBelow(result.get(same[0]!.pid)!, 0);
	assert.isAbove(result.get(same.at(-1)!.pid)!, 0);
});
