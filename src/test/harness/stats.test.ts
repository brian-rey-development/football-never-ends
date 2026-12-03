import { makeSeededRandom } from "@fne/kernel";
import { assert, describe, test } from "vitest";
import {
	binomialUpper,
	equivalent,
	fisherCi95,
	mean,
	meanCi95,
	nearestCentroid,
	pearson,
	sd,
	tCritical95,
	tertiles,
	welch,
	welchDf,
} from "./stats.ts";

const makeNormal = (rng: () => number) => () =>
	Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());

const exactSample = (seed: number, n: number, mu: number, sigma: number) => {
	const normal = makeNormal(makeSeededRandom(seed));
	const raw = Array.from({ length: n }, normal);
	const m = mean(raw);
	const s = sd(raw);
	return raw.map((x) => mu + ((x - m) / s) * sigma);
};

type Sample = { label: string; x: number[] };

const clusters = (seed: number, perLabel: number, gap: number): Sample[] => {
	const normal = makeNormal(makeSeededRandom(seed));
	const labels = ["a", "b", "c"];
	return labels.flatMap((label, i) =>
		Array.from({ length: perLabel }, () => ({
			label,
			x: [0, 1, 2, 3].map((d) => normal() + (d === i ? gap : 0)),
		})),
	);
};

const noise = (seed: number, n: number, labelCount: number): Sample[] => {
	const normal = makeNormal(makeSeededRandom(seed));
	return Array.from({ length: n }, (_, i) => ({
		label: `l${i % labelCount}`,
		x: [normal(), normal(), normal(), normal()],
	}));
};

describe("mean, sd and meanCi95", () => {
	test("sample sd divides by n - 1", () => {
		assert.strictEqual(mean([1, 2, 3, 4]), 2.5);
		assert.approximately(sd([2, 4, 4, 4, 5, 5, 7, 9]), 2.13809, 1e-5);
	});

	test("interval is mean plus or minus 1.96 se", () => {
		const xs = exactSample(1, 100, 5, 2);
		const ci = meanCi95(xs);
		assert.approximately(ci.mean, 5, 1e-9);
		assert.approximately(ci.high - ci.low, 2 * 1.96 * 0.2, 1e-9);
	});
});

describe("pearson and fisherCi95", () => {
	test("a perfect line is 1 and a falling line is -1", () => {
		const xs = [1, 2, 3, 4, 5];
		assert.approximately(
			pearson(
				xs,
				xs.map((x) => 3 * x + 7),
			),
			1,
			1e-12,
		);
		assert.approximately(
			pearson(
				xs,
				xs.map((x) => -x),
			),
			-1,
			1e-12,
		);
	});

	test("independent noise is near zero", () => {
		const normal = makeNormal(makeSeededRandom(7));
		const xs = Array.from({ length: 1000 }, normal);
		const ys = Array.from({ length: 1000 }, normal);
		assert.isBelow(Math.abs(pearson(xs, ys)), 0.1);
	});

	test("a constant series has no correlation to report", () => {
		assert.isNaN(pearson([1, 1, 1], [1, 2, 3]));
	});

	test("fisher interval matches the textbook value", () => {
		const ci = fisherCi95(0.5, 100);
		assert.approximately(ci.low, 0.337, 0.01);
		assert.approximately(ci.high, 0.632, 0.01);
	});

	test("fisher interval stays inside -1 and 1", () => {
		const ci = fisherCi95(1, 50);
		assert.isAtMost(ci.high, 1);
		assert.isAtLeast(ci.low, -1);
	});
});

describe("welch", () => {
	test("known means and sds give the expected gap", () => {
		const a = exactSample(1, 400, 10, 2);
		const b = exactSample(2, 400, 12, 2);
		const result = welch(a, b);
		assert.approximately(result.diff, -2, 1e-9);
		assert.approximately(result.se, Math.sqrt(8 / 400), 1e-9);
		assert.isBelow(result.z, -14);
	});

	test("identical constant samples give z 0", () => {
		assert.strictEqual(welch([1, 1, 1], [1, 1, 1]).z, 0);
	});
});

describe("tCritical95", () => {
	test("reads the table, widens for few degrees of freedom and nears 1.96", () => {
		assert.strictEqual(tCritical95(5), 2.571);
		assert.approximately(tCritical95(5.5), (2.571 + 2.447) / 2, 1e-9);
		assert.approximately(tCritical95(30), 2.042, 1e-3);
		assert.approximately(tCritical95(60), 2.0003, 1e-3);
		assert.approximately(tCritical95(1e6), 1.96, 1e-4);
	});

	test("has no threshold below one degree of freedom", () => {
		assert.isNaN(tCritical95(0.4));
		assert.isNaN(tCritical95(Number.NaN));
	});
});

describe("welchDf", () => {
	test("equal sides add their degrees of freedom", () => {
		assert.approximately(welchDf(1, 5, 1, 5), 10, 1e-9);
	});

	test("the noisier side sets it", () => {
		assert.approximately(welchDf(1, 5, 0, 23), 5, 1e-9);
		assert.isBelow(welchDf(1, 5, 0.1, 23), 5.2);
	});
});

describe("tertiles", () => {
	const rows = Array.from({ length: 10 }, (_, i) => ({ id: i, v: 9 - i }));

	test("ten rows split 3, 4, 3 in ascending key order", () => {
		const t = tertiles(rows, (r) => r.v);
		assert.deepEqual(
			t.low.map((r) => r.id),
			[9, 8, 7],
		);
		assert.deepEqual(
			t.mid.map((r) => r.id),
			[6, 5, 4, 3],
		);
		assert.deepEqual(
			t.high.map((r) => r.id),
			[2, 1, 0],
		);
	});

	test("ties keep input order", () => {
		const tied = [0, 1, 2, 3, 4, 5].map((id) => ({ id, v: 1 }));
		const t = tertiles(tied, (r) => r.v);
		assert.deepEqual(
			t.low.map((r) => r.id),
			[0, 1],
		);
		assert.deepEqual(
			t.high.map((r) => r.id),
			[4, 5],
		);
	});

	test("does not reorder its input", () => {
		const before = rows.map((r) => r.id);
		tertiles(rows, (r) => r.v);
		assert.deepEqual(
			rows.map((r) => r.id),
			before,
		);
	});
});

describe("equivalent", () => {
	test("small gaps pass and gaps near the margin fail", () => {
		assert.isTrue(equivalent(0.05, 0.02, 0.3));
		assert.isFalse(equivalent(0.28, 0.02, 0.3));
	});

	test("sign of the gap does not matter", () => {
		assert.strictEqual(
			equivalent(-0.05, 0.02, 0.3),
			equivalent(0.05, 0.02, 0.3),
		);
	});
});

describe("nearestCentroid", () => {
	test("separated clusters are classified almost perfectly", () => {
		const { accuracy } = nearestCentroid(clusters(3, 40, 6), { topK: 1 });
		assert.isAbove(accuracy, 0.95);
	});

	test("noise labels score near chance and top-2 beats top-1", () => {
		const samples = noise(5, 300, 5);
		const top1 = nearestCentroid(samples, { topK: 1 }).accuracy;
		const top2 = nearestCentroid(samples, { topK: 2 }).accuracy;
		assert.approximately(top1, 1 / 5, 0.1);
		assert.isAbove(top2, top1);
	});

	test("the held out sample never trains its own centroid", () => {
		const samples = [
			{ label: "a", x: [0] },
			{ label: "a", x: [0.1] },
			{ label: "b", x: [10] },
			{ label: "b", x: [10.1] },
			{ label: "c", x: [100] },
		];
		const { accuracy, confusion } = nearestCentroid(samples, { topK: 1 });
		assert.approximately(accuracy, 0.8, 1e-12);
		assert.strictEqual(confusion.c?.b, 1);
	});

	test("a constant feature does not break standardization", () => {
		const samples = clusters(9, 10, 6).map((s) => ({
			label: s.label,
			x: [...s.x, 1],
		}));
		assert.isAbove(nearestCentroid(samples, { topK: 1 }).accuracy, 0.9);
	});

	test("an exact tie goes to the label seen first", () => {
		const samples = [
			{ label: "a", x: [-1] },
			{ label: "a", x: [-1] },
			{ label: "b", x: [1] },
			{ label: "b", x: [1] },
			{ label: "c", x: [0] },
		];
		const { confusion } = nearestCentroid(samples, { topK: 1 });
		assert.strictEqual(confusion.c?.a, 1);
		assert.isUndefined(confusion.c?.b);
	});

	test("confusion rows add up to the sample count", () => {
		const { confusion } = nearestCentroid(clusters(4, 10, 1), { topK: 1 });
		const total = Object.values(confusion)
			.flatMap((row) => Object.values(row))
			.reduce((a, b) => a + b, 0);
		assert.strictEqual(total, 30);
	});
});

describe("binomialUpper", () => {
	const independent = (n: number, p: number, alpha: number) => {
		const choose = (k: number) => {
			let c = 1;
			for (let i = 1; i <= k; i++) {
				c = (c * (n - k + i)) / i;
			}
			return c;
		};
		const tail = (k: number) => {
			let total = 0;
			for (let j = k; j <= n; j++) {
				total += choose(j) * p ** j * (1 - p) ** (n - j);
			}
			return total;
		};
		for (let k = 0; k <= n + 1; k++) {
			if (tail(k) < alpha) {
				return k;
			}
		}
		return n + 1;
	};

	test("matches an independent summation", () => {
		assert.strictEqual(
			binomialUpper(60, 0.2, 0.001),
			independent(60, 0.2, 0.001),
		);
		assert.strictEqual(
			binomialUpper(60, 0.2, 0.05),
			independent(60, 0.2, 0.05),
		);
		assert.strictEqual(
			binomialUpper(10, 0.5, 0.01),
			independent(10, 0.5, 0.01),
		);
	});

	test("degenerate chances", () => {
		assert.strictEqual(binomialUpper(20, 0, 0.001), 1);
		assert.strictEqual(binomialUpper(20, 1, 0.001), 21);
	});
});
