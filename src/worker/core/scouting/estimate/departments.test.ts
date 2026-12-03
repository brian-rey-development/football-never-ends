import { assert, describe, test } from "vitest";
import { RATINGS } from "@fne/football";
import { getDepartment } from "@fne/football/scouting";
import { generateReportText, type ReportInput } from "../reportText.ts";
const OTHER = "other";

const everyRatingSplit = (): ReportInput["agreement"] =>
	Object.fromEntries(RATINGS.map((key) => [key, "Split" as const]));

const input = (agreement: ReportInput["agreement"]): ReportInput => ({
	pid: 7,
	reportIndex: 0,
	pos: "QB",
	composites: {},
	norms: {},
	ovr: 60,
	ovrRange: [55, 65],
	ovrSd: 3,
	pot: 72,
	potRange: [66, 78],
	agreement,
});

const describeDepartments = () => {
	describe("departments", () => {
		test("every rating of the sport belongs to a department of its own and none to the leftover one", () => {
			for (const key of RATINGS) {
				assert.notStrictEqual(getDepartment(key), OTHER, key);
			}
		});

		test("a key that is not a rating falls to the leftover department", () => {
			assert.strictEqual(getDepartment("not a rating"), OTHER);
		});

		test("a report never names the leftover department, however the scouts split", () => {
			const text = generateReportText(input(everyRatingSplit()));
			assert.notMatch(text, new RegExp(OTHER, "i"));
		});
	});
};

describeDepartments();
