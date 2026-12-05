import { assert, describe, test } from "vitest";
import {
	exitCodeFor,
	renderVerdicts,
	summaryLine,
	verdictLine,
} from "./benchReport.ts";
import { judge, type Rate } from "./rate.ts";

const rate: Rate = {
	id: "sack_rate",
	name: "Sack rate (per dropback)",
	group: "Passing",
	unit: "pct",
	target: 5.84,
	se: 0.18,
};
const NFL_GAMES = 816;
const pass = judge(rate, 5.9, 400, NFL_GAMES);
const fail = judge(rate, 9.1, 400, NFL_GAMES);
const unseen = judge(rate, null, 400, NFL_GAMES);

describe("verdictLine", () => {
	test("names the rate, its target, what was observed, the tolerance and the verdict", () => {
		const line = verdictLine(pass);
		assert.match(line, /^PASS {2}sack_rate +/);
		assert.match(line, /target +5\.84/);
		assert.match(line, /observed +5\.90/);
		assert.match(line, /tolerance +0\.94/);
		assert.match(line, / pct$/);
	});

	test("a failing rate starts with FAIL", () => {
		assert.match(verdictLine(fail), /^FAIL {2}sack_rate/);
	});

	test("a rate with no observations says so", () => {
		assert.match(verdictLine(unseen), /observed +none/);
		assert.match(verdictLine(unseen), /^FAIL/);
	});
});

describe("the whole report", () => {
	test("exits zero only when every rate passes", () => {
		assert.strictEqual(exitCodeFor([pass, pass]), 0);
		assert.strictEqual(exitCodeFor([pass, fail]), 1);
		assert.strictEqual(exitCodeFor([unseen]), 1);
	});

	test("counts passes and failures", () => {
		assert.strictEqual(
			summaryLine([pass, fail, pass]),
			"2 of 3 rates pass, 1 fail",
		);
	});

	test("prints one line per rate and the summary last", () => {
		const lines = renderVerdicts([pass, fail]).split("\n");
		assert.strictEqual(lines.length, 4);
		assert.strictEqual(lines.at(-1), "1 of 2 rates pass, 1 fail");
	});
});
