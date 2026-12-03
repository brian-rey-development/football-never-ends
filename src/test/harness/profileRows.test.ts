import { assert, describe, test } from "vitest";
import { countsTowardGate, gateFailures, type GateRow } from "./effectGate.ts";
import { rowsForProfile } from "./profileRows.ts";

const row = (
	id: string,
	pass: boolean,
	status?: GateRow["status"],
): GateRow => ({
	id,
	statement: `row ${id}`,
	pass,
	detail: "",
	status,
});

const ROWS = [row("short", false), row("long", false), row("fine", true)];
const FULL_ONLY = new Set(["long"]);

describe("rowsForProfile", () => {
	test("leaves every row as it is in a full round", () => {
		assert.deepStrictEqual(rowsForProfile(ROWS, "full", FULL_ONLY), ROWS);
	});

	test("reports the full league rows without failing on them in a fast round", () => {
		const rows = rowsForProfile(ROWS, "fast", FULL_ONLY);
		assert.deepStrictEqual(
			gateFailures(rows).map((r) => r.id),
			["short"],
		);
		const long = rows.find((r) => r.id === "long")!;
		assert.isFalse(countsTowardGate(long));
		assert.isFalse(long.pass);
		assert.include(long.statement, "full league only");
	});

	test("does not mutate its input and keeps rows already reported", () => {
		rowsForProfile(ROWS, "fast", FULL_ONLY);
		assert.isUndefined(ROWS[1]!.status);
		const reported = row("long", false, "report");
		assert.strictEqual(
			rowsForProfile([reported], "fast", new Set())[0]!.status,
			"report",
		);
	});
});
