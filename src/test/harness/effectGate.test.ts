import { assert, describe, test } from "vitest";
import {
	EFFECT_EXPECTATIONS,
	evaluateEffect,
	evaluateTraitEffects,
	formatRows,
	gateFailures,
} from "./effectGate.ts";
import { syntheticDiscovery } from "./fixtures/synthetic.ts";

const SEED = 20261204;
const LEAGUES = 6;

const failed = (rows: Parameters<typeof gateFailures>[0]) =>
	gateFailures(rows).map((row) => row.id);

const REPORT_ROWS = [
	"E1",
	"E2a",
	"E2b",
	"E5-QB",
	"E5-DL",
	"gambler:firstsSent",
	"draftBuilder:firstsSent",
	"traditionalist:capShareFront",
];

const LIVE_NEW = ["E7", "E8", "E9", "E10", "E11", "E11-draft", "E12"];

describe("effect gate", () => {
	test("passes on a league where traits move behavior", () => {
		const { records } = syntheticDiscovery({
			seed: SEED,
			leagues: LEAGUES,
			signal: true,
		});
		const rows = evaluateEffect(records);
		assert.deepStrictEqual(failed(rows), [], formatRows(rows));
	});

	test("E1 is measured and fails when the win-now effect is removed, but only as a report row", () => {
		const { records } = syntheticDiscovery({
			seed: SEED,
			leagues: LEAGUES,
			signal: true,
		});
		const flat = records.map((record, i) => ({
			...record,
			metrics: { ...record.metrics, firstsSent: 1 + (i % 3) * 0.01 },
		}));
		const rows = evaluateEffect(flat);
		const e1 = rows.find((row) => row.id === "E1")!;
		assert.isFalse(e1.pass);
		assert.strictEqual(e1.status, "report");
		assert.notInclude(failed(rows), "E1");
	});

	test("adds the draft, contract and retention rows, and every one of them is measured", () => {
		const ids = EFFECT_EXPECTATIONS.map((row) => row.id);
		assert.includeMembers(ids, LIVE_NEW);
		const { records } = syntheticDiscovery({
			seed: SEED,
			leagues: LEAGUES,
			signal: true,
		});
		const rows = evaluateTraitEffects(records);
		const byId = new Map(rows.map((row) => [row.id, row]));
		for (const id of LIVE_NEW) {
			assert.isTrue(byId.get(id)?.pass, formatRows(rows));
			assert.notMatch(byId.get(id)!.detail, /waits on/, id);
		}
	});

	test("fails the new rows when the traits do not move behavior", () => {
		const { records } = syntheticDiscovery({
			seed: SEED,
			leagues: LEAGUES,
			signal: false,
		});
		const failing = failed(evaluateTraitEffects(records));
		assert.includeMembers(failing, ["E7", "E8", "E9", "E10", "E11"]);
	});

	test("fails every trait row on a league without signal", () => {
		const { records } = syntheticDiscovery({
			seed: SEED,
			leagues: LEAGUES,
			signal: false,
		});
		const rows = evaluateEffect(records);
		assert.isAbove(failed(rows).length, rows.length / 2, formatRows(rows));
	});

	test("the trade only and cap share rows are report, the rest stay gated", () => {
		const { records } = syntheticDiscovery({
			seed: SEED,
			leagues: LEAGUES,
			signal: false,
		});
		const rows = evaluateEffect(records);
		const reportIds = rows
			.filter((row) => row.status === "report")
			.map((row) => row.id);
		assert.sameMembers(reportIds, REPORT_ROWS);
		assert.notInclude(failed(rows), "E1");
		assert.match(formatRows(rows), /REPORT FAIL E1 /);
	});
});
