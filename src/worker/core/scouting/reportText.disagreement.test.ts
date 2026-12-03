import { assert, test } from "vitest";
import { generateReportText, type ReportInput } from "./reportText.ts";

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

test("names the department the scouts disagreed about most", () => {
	const text = generateReportText(
		input({
			thp: "Split",
			tha: "Consistent",
			pbk: "Split",
			rbk: "Split",
			hnd: "Consistent",
		}),
	);
	assert.match(text, /blocking/);
});
