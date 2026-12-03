import { assert, describe, test } from "vitest";
import {
	CONFIDENCE_HIGH_MAX_SD,
	CONFIDENCE_MODERATE_MAX_SD,
	GROWTH_LARGE,
	generateReportText,
	getConfidenceLabel,
	humanizeComposite,
	rankComposites,
	type ReportInput,
} from "./reportText.ts";

const NORM = { mean: 50, sd: 10 };

const input = (overrides: Partial<ReportInput> = {}): ReportInput => ({
	pid: 7,
	reportIndex: 0,
	pos: "QB",
	composites: {
		passingAccuracy: 72,
		passingDeep: 64,
		passingVision: 50,
		avoidingSacks: 41,
		rushing: 20,
	},
	norms: {
		passingAccuracy: NORM,
		passingDeep: NORM,
		passingVision: NORM,
		avoidingSacks: NORM,
		rushing: NORM,
	},
	ovr: 60,
	ovrRange: [55, 65],
	ovrSd: 3,
	pot: 72,
	potRange: [66, 78],
	...overrides,
});

const HYPE =
	/elite|amazing|incredible|superstar|generational|franchise|phenom|unreal/i;

const agreementOf = (
	labels: Record<string, "Consistent" | "Mixed" | "Split">,
) => generateReportText(input({ agreement: labels }));

describe("report text agreement", () => {
	test("says nothing about agreement for a team with no report", () => {
		assert.strictEqual(
			generateReportText(input()),
			generateReportText(input({ agreement: undefined })),
		);
	});

	test("is quiet about disagreement when the scouts agreed", () => {
		const text = agreementOf({
			thp: "Consistent",
			tha: "Consistent",
			pbk: "Mixed",
		});
		assert.match(text, /scouts saw him much the same way|little disagreement/);
		assert.notMatch(text, /disagreed most|split on/i);
	});

	test("stays plain: no em dashes or colons", () => {
		const text = agreementOf({ thp: "Split", pbk: "Split" });
		assert.notInclude(text, "\u2014");
		assert.notInclude(text, ":");
	});
});

describe("report text", () => {
	test("is deterministic for the same knowledge state", () => {
		assert.strictEqual(
			generateReportText(input()),
			generateReportText(input()),
		);
	});

	test("does not change its input", () => {
		const frozen = Object.freeze(input());
		assert.doesNotThrow(() => generateReportText(frozen));
	});

	test("names the two strongest and the weakest composite at the position", () => {
		const ranked = rankComposites(input().composites, input().norms);
		assert.deepStrictEqual(
			ranked.map((r) => r.key),
			[
				"passingAccuracy",
				"passingDeep",
				"passingVision",
				"avoidingSacks",
				"rushing",
			],
		);
		const text = generateReportText(input());
		assert.include(text, humanizeComposite("passingAccuracy"));
		assert.include(text, humanizeComposite("passingDeep"));
		assert.include(text, humanizeComposite("rushing"));
		assert.notInclude(text, humanizeComposite("passingVision"));
	});

	test("judges composites against the position norm, not the raw value", () => {
		const text = generateReportText(
			input({
				composites: {
					passingAccuracy: 60,
					rushing: 58,
					speed: 30,
					catching: 45,
				},
				norms: {
					passingAccuracy: { mean: 80, sd: 10 },
					rushing: { mean: 40, sd: 10 },
					speed: { mean: 30, sd: 10 },
					catching: { mean: 50, sd: 10 },
				},
			}),
		);
		assert.include(text, humanizeComposite("rushing"));
		assert.include(text, humanizeComposite("passingAccuracy"));
		assert.notInclude(text, humanizeComposite("catching"));
	});

	test("confidence label follows the ovr sd", () => {
		assert.strictEqual(getConfidenceLabel(CONFIDENCE_HIGH_MAX_SD), "high");
		assert.strictEqual(
			getConfidenceLabel(CONFIDENCE_MODERATE_MAX_SD),
			"moderate",
		);
		assert.strictEqual(
			getConfidenceLabel(CONFIDENCE_MODERATE_MAX_SD + 1),
			"low",
		);
		assert.include(generateReportText(input({ ovrSd: 5 })), "low");
	});

	test("the projection quotes the potential range rounded to five points", () => {
		const grows = generateReportText(
			input({ ovr: 50, pot: 50 + GROWTH_LARGE, potRange: [52, 64] }),
		);
		assert.include(grows, "50 to 65");
		const done = generateReportText(
			input({ ovr: 60, pot: 61, potRange: [58, 63] }),
		);
		assert.include(done, "55 to 65");
		assert.match(done, /ceiling|growth/);
	});

	test("never quotes a single rating", () => {
		for (let pid = 0; pid < 20; pid++) {
			const text = generateReportText(
				input({
					pid,
					ovr: 63,
					ovrRange: [54, 72],
					pot: 92,
					potRange: [87, 97],
				}),
			);
			assert.notInclude(text, "63");
			assert.notInclude(text, "54");
			assert.include(text, "50 and 75");
		}
	});

	test("varies across players and across reports on the same player", () => {
		const texts = new Set<string>();
		for (let pid = 0; pid < 12; pid++) {
			texts.add(generateReportText(input({ pid })));
		}
		assert.isAbove(texts.size, 3);
		assert.notStrictEqual(
			generateReportText(input({ reportIndex: 0 })),
			generateReportText(input({ reportIndex: 1 })),
		);
	});

	test("stays plain: no hype words, no em dashes, no colons", () => {
		for (let pid = 0; pid < 40; pid++) {
			for (const reportIndex of [0, 1, 2]) {
				const text = generateReportText(input({ pid, reportIndex }));
				assert.notMatch(text, HYPE);
				assert.notInclude(text, "—");
				assert.notInclude(text, ":");
			}
		}
	});

	test("with no norms it still gives a confidence and projection line", () => {
		const text = generateReportText(input({ norms: {} }));
		assert.match(text, /confidence/i);
		assert.include(text, "potential");
	});
});
