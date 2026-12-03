import { assert, test } from "vitest";
import type {
	DraftClass,
	FootballDraftScouting,
	ScoutedProspect,
} from "@fne/football";
import { abilitySpread, summaryItems } from "./model.ts";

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
			["Reports left", "2"],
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

const rated = (rank: number, est: number) =>
	({ rank, ovr: { est, lo: est - 5, hi: est + 5 } }) as ScoutedProspect;

test("the spread bins the class on rounded-to-five estimates and marks the top prospect", () => {
	const spread = abilitySpread([rated(2, 47), rated(1, 62), rated(3, 51)]);
	assert.deepStrictEqual(spread.values, [45, 60, 50]);
	assert.deepStrictEqual(spread.domain, [45, 65]);
	assert.strictEqual(spread.bins, 4);
	assert.strictEqual(spread.top, 60);
});
