import { assert, describe, test } from "vitest";
import {
	buildJobs,
	compareFingerprints,
	EXPECTED,
	parseFingerprint,
} from "../../../tools/gm-harness/neutralityParse.ts";

const SAMPLE = `
 RUN  v5.1.1 /somewhere

[simProfile] sport=football seasons=3 season=2019 total=33104ms
┌─────────┬───────────────────────────────┬───────┬─────────┬─────────┐
│ (index) │ label                         │ calls │ totalMs │ pct     │
│ 1       │ 'trade.betweenAiTeams'        │ 114   │ 3018    │ '9.7%'  │
└─────────┴───────────────────────────────┴───────┴─────────┴─────────┘
[simProfile] seed=1 fingerprint=df7e27ac estimateCacheSize=1058

 Test Files  1 passed (1)
`;

describe("parseFingerprint", () => {
	test("reads the fingerprint of a real profile run", () => {
		assert.strictEqual(parseFingerprint(SAMPLE), "df7e27ac");
	});

	test("accepts a short hash", () => {
		assert.strictEqual(
			parseFingerprint(
				"[simProfile] seed=2 fingerprint=5f9592 estimateCacheSize=1",
			),
			"5f9592",
		);
	});

	test("throws when there is no fingerprint line", () => {
		assert.throws(
			() => parseFingerprint("Test Files  1 failed (1)"),
			/fingerprint/,
		);
	});
});

describe("jobs and comparison", () => {
	test("covers both seeds and both modes", () => {
		const jobs = buildJobs();
		assert.strictEqual(jobs.length, 4);
		assert.deepStrictEqual(
			new Set(jobs.map((job) => job.mode)),
			new Set(["neutral", "off"]),
		);
	});

	test("reports a mismatch", () => {
		const [job] = buildJobs();
		const wrong = compareFingerprints([{ job: job!, fingerprint: "00000000" }]);
		assert.isFalse(wrong.allMatch);
		const right = compareFingerprints([
			{ job: job!, fingerprint: EXPECTED[job!.sport][job!.seed]! },
		]);
		assert.isTrue(right.allMatch);
	});
});
