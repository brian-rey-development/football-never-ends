import { assert, describe, test } from "vitest";
import { classify } from "./status.ts";
import { percent } from "./stats.ts";

const rate = (value: number, n: number) =>
	percent(Math.round((value * n) / 100), n);

describe("classify rates", () => {
	test("large absolute and relative gaps are Off, not hidden by a percentage point floor", () => {
		const cases = [
			{ label: "interception rate", sim: 4.2, nfl: 2.24 },
			{ label: "sack rate", sim: 7.8, nfl: 5.8 },
			{ label: "aborted dropbacks", sim: 2.7, nfl: 0.79 },
			{ label: "20+ yard carries", sim: 4.2, nfl: 2.2 },
		];
		for (const c of cases) {
			const status = classify("pct", rate(c.sim, 50000), rate(c.nfl, 50000));
			assert.strictEqual(status, "off", c.label);
		}
	});

	test("a gap inside the relative band is OK", () => {
		assert.strictEqual(classify("pct", rate(62, 50000), rate(60, 50000)), "ok");
		assert.strictEqual(
			classify("yds", rate(4.4, 50000), rate(4.25, 50000)),
			"ok",
		);
	});

	test("around 60 to 65 percent the point caps decide, not the relative bands", () => {
		const nfl = rate(60, 50000);
		const expected: [number, string][] = [
			[62, "ok"],
			[63, "warn"],
			[65, "warn"],
			[66, "off"],
			[58, "ok"],
			[57, "warn"],
			[54, "off"],
		];
		for (const [sim, status] of expected) {
			assert.strictEqual(
				classify("pct", rate(sim, 50000), nfl),
				status,
				`${sim}`,
			);
		}
	});

	test("the point caps do not apply to non-percentage units", () => {
		assert.strictEqual(
			classify("yds", rate(68, 50000), rate(60, 50000)),
			"warn",
		);
	});

	test("a gap above the point cap is Off", () => {
		assert.strictEqual(
			classify("pct", rate(66.5, 50000), rate(60, 50000)),
			"off",
		);
	});

	test("a gap between the bands is Warn", () => {
		assert.strictEqual(
			classify("pct", rate(3.1, 50000), rate(2.6, 50000)),
			"warn",
		);
	});

	test("a rate of zero in a small NFL sample is not an exact zero", () => {
		assert.strictEqual(classify("pct", percent(1, 300), percent(0, 300)), "ok");
		assert.strictEqual(
			classify("pct", percent(60, 300), percent(0, 300)),
			"off",
		);
	});

	test("a large gap with huge sampling error is OK", () => {
		const sim = { value: 10, n: 40, se: 8 };
		const nfl = { value: 5, n: 40, se: 8 };
		assert.strictEqual(classify("pct", sim, nfl), "ok");
	});

	test("small samples get no status", () => {
		assert.strictEqual(
			classify("pct", rate(50, 10), rate(70, 50000)),
			undefined,
		);
	});

	test("missing values get no status", () => {
		assert.strictEqual(
			classify("pct", { value: null, n: 0 }, rate(70, 50000)),
			undefined,
		);
	});

	test("without standard errors the raw gap decides", () => {
		const sim = { value: 4.9, n: 1000 };
		const nfl = { value: 4.25, n: 1000 };
		assert.strictEqual(classify("yds", sim, nfl), "warn");
	});
});

describe("classify correlations", () => {
	test("a gap beyond the Fisher noise of the difference is flagged", () => {
		const status = classify(
			"corr",
			{ value: 0.8, n: 200 },
			{ value: 0.27, n: 200 },
		);
		assert.strictEqual(status, "off");
	});

	test("the same gap with few pairs is within the noise", () => {
		const status = classify(
			"corr",
			{ value: 0.5, n: 31 },
			{ value: 0.27, n: 31 },
		);
		assert.strictEqual(status, "ok");
	});

	test("close correlations are OK", () => {
		const status = classify(
			"corr",
			{ value: 0.5, n: 300 },
			{ value: 0.55, n: 300 },
		);
		assert.strictEqual(status, "ok");
	});
});
