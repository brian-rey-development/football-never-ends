import { assert, describe, test } from "vitest";
import {
	DISCOVERABILITY_PAIRS,
	evaluateDiscoverability,
	evaluatePairs,
	pairCorrelation,
} from "./discoverabilityGate.ts";
import { formatRows, gateFailures } from "./effectGate.ts";
import { syntheticDiscovery } from "./fixtures/synthetic.ts";

const SEED = 20261204;
const LEAGUES = 6;
const PLANTED_MIN_R = 0.55;

const failed = (rows: Parameters<typeof gateFailures>[0]) =>
	gateFailures(rows).map((row) => row.id);

const NEW_PAIRS = [
	"riskTolerance:contractYears",
	"capDiscipline:contractYears",
	"capDiscipline:avgSigningAmount",
	"winNow:draftAge",
	"positional.QB:acquiredShareQB",
	"positional.OL:acquiredShareOL",
	"positional.DL:acquiredShareDL",
];

const idOf = (pair: { trait: string; metric: string }) =>
	`${pair.trait}:${pair.metric}`;

const GATED_PAIRS = [
	"winNow:avgAgeAcquired",
	"riskTolerance:contractYears",
	"capDiscipline:contractYears",
	"winNow:draftAge",
];

const statusIds = (status: "gated" | "report") =>
	DISCOVERABILITY_PAIRS.filter((p) => p.status === status).map(idOf);

describe("discoverability pairs", () => {
	test("keep the old eleven and add the seven new ones", () => {
		const ids = DISCOVERABILITY_PAIRS.map(idOf);
		assert.lengthOf(ids, 18);
		assert.includeMembers(ids, NEW_PAIRS);
	});

	test("only the four pairs the calibration could read stay gated", () => {
		assert.sameMembers(statusIds("gated"), GATED_PAIRS);
		assert.lengthOf(statusIds("report"), 14);
	});

	test("the trade only, positional, endowment, cap room and price pairs are report", () => {
		assert.includeMembers(statusIds("report"), [
			"activity:tradesPerSeason",
			"pickValue:picksNet",
			"winNow:firstsSent",
			"positional.QB:capShareQB",
			"positional.QB:acquiredShareQB",
			"positional.OL:capShareOL",
			"positional.OL:acquiredShareOL",
			"positional.DL:capShareDL",
			"positional.DL:acquiredShareDL",
			"endowment:ownDrafteesKept",
			"capDiscipline:capRoom",
			"capDiscipline:commitNext3",
			"riskTolerance:avgAgeAcquired",
			"capDiscipline:avgSigningAmount",
		]);
	});
});

describe("discoverability gate", () => {
	test("passes when evidence tracks traits", () => {
		const { runs } = syntheticDiscovery({
			seed: SEED,
			leagues: LEAGUES,
			signal: true,
		});
		const rows = evaluateDiscoverability(runs);
		assert.deepStrictEqual(failed(rows), [], formatRows(rows));
	});

	test("reads each new pair from planted evidence", () => {
		const { runs } = syntheticDiscovery({
			seed: SEED,
			leagues: LEAGUES,
			signal: true,
		});
		for (const pair of DISCOVERABILITY_PAIRS.filter((p) =>
			NEW_PAIRS.includes(idOf(p)),
		)) {
			const { r, n } = pairCorrelation(runs, pair);
			assert.isAbove(pair.sign * r, PLANTED_MIN_R, idOf(pair));
			assert.isAbove(n, 100, idOf(pair));
		}
	});

	test("fails every gated pair when evidence is unrelated to traits and archetypes", () => {
		const { runs } = syntheticDiscovery({
			seed: SEED,
			leagues: LEAGUES,
			signal: false,
		});
		const rows = evaluateDiscoverability(runs);
		const pairRows = rows.filter(
			(row) => row.id.includes(":") && !row.id.startsWith("archetype"),
		);
		assert.sameMembers(failed(pairRows), GATED_PAIRS, formatRows(rows));
		assert.include(failed(rows), "archetype:season3");
	});

	test("a report pair that fails is printed and never fails the gate", () => {
		const { runs } = syntheticDiscovery({
			seed: SEED,
			leagues: LEAGUES,
			signal: false,
		});
		const pair = { ...DISCOVERABILITY_PAIRS[0]!, status: "report" as const };
		const rows = evaluatePairs(runs, "3", [pair]);
		assert.isFalse(rows[0]!.pass);
		assert.strictEqual(rows[0]!.status, "report");
		assert.deepStrictEqual(failed(rows), []);
		assert.match(formatRows(rows), /^REPORT FAIL winNow:firstsSent/);
	});

	test("a pair with no evidence at all fails instead of passing by default", () => {
		const { runs } = syntheticDiscovery({
			seed: SEED,
			leagues: 2,
			signal: true,
		});
		const empty = runs.map((run) => ({ ...run, evidence: {} }));
		assert.sameMembers(failed(evaluatePairs(empty)), GATED_PAIRS);
	});
});
