import { assert, test } from "vitest";
import type {
	DraftClass,
	FootballDraftScouting,
	ScoutedProspect,
} from "@fne/football";
import { summaryItems } from "./model.ts";

const SEASON = 2027;
const board: Pick<FootballDraftScouting, "capacity" | "enabled"> = {
	enabled: true,
	capacity: { perWeek: 3, used: 1, remaining: 2 },
};

const prospect = (reports: number) =>
	({ scouting: { reports, pending: false } }) as ScoutedProspect;

const draftClass = (
	prospects: ScoutedProspect[],
	inCollege: boolean,
): DraftClass => ({ season: SEASON, prospects, inCollege });

const labels = (items: { label: string }[]) => items.map((i) => i.label);

test("a class in the pool counts its prospects and those with a report", () => {
	const items = summaryItems(
		board,
		draftClass([prospect(1), prospect(0), prospect(2)], false),
	);
	assert.deepStrictEqual(
		items.map((i) => [i.label, i.value]),
		[
			["Prospects", "3"],
			["Scouted", "2"],
			["Reports left", "2 of 3 this week"],
		],
	);
});

test("a class still in college prints no count of prospects, since zero would read as an empty class", () => {
	const items = summaryItems(board, draftClass([], true));
	assert.deepStrictEqual(labels(items), ["Reports left"]);
});

test("a class in college with reports off has nothing to summarize", () => {
	const items = summaryItems(
		{ ...board, enabled: false },
		draftClass([], true),
	);
	assert.deepStrictEqual(items, []);
});
