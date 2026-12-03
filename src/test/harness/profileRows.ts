import type { GateRow } from "./effectGate.ts";

export type HarnessProfile = "fast" | "full";

// Rows that a short league cannot settle, from comparing a 4 season league with a 10 season one on seeds 1 to 6, 7 to 12 and all 12 (see fast-harness-report.md). Either the row changed its verdict between the two, because it reads the end of the run or all of its seasons, or its on against off test needs more leagues than a fast round has and can never pass. The fast profile prints these and never fails on them, and a full round is unchanged.
const FULL_ONLY_ROWS: ReadonlySet<string> = new Set([
	"E5-DL",
	"E10",
	"E11",
	"accountant:capRoomMean",
	"archetype:monotone",
	"persistence",
	"trades",
	"firsts",
	"payrollSd",
	"atCap",
	"nflSpread",
]);

const currentProfile = (): HarnessProfile =>
	(globalThis as { process?: { env: Record<string, string | undefined> } })
		.process?.env.GM_HARNESS_PROFILE === "fast"
		? "fast"
		: "full";

const FULL_ONLY_NOTE = " (full league only)";

export const rowsForProfile = (
	rows: readonly GateRow[],
	profile: HarnessProfile = currentProfile(),
	fullOnly: ReadonlySet<string> = FULL_ONLY_ROWS,
): GateRow[] =>
	profile === "full"
		? [...rows]
		: rows.map((row) =>
				fullOnly.has(row.id)
					? {
							...row,
							status: "report" as const,
							statement: `${row.statement}${FULL_ONLY_NOTE}`,
						}
					: row,
			);
