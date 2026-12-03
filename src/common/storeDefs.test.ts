import { assert, test } from "vitest";
import {
	COLLEGE_STORE_NAMES,
	EXPORT_SECTIONS,
	FILE_STORE_NAMES,
	STORE_NAMES,
	storesInSection,
	type ExportSection,
	type StoreName,
} from "./storeDefs.ts";

// The lists the export screen kept by hand before STORE_DEFS, which fixed what an export wrote and in which order
const OLD_STORES_BY_SECTION: Record<ExportSection, StoreName[]> = {
	players: ["players", "awards"],
	teamsBasic: ["teams", "gameAttributes"],
	teams: ["teamSeasons", "teamStats"],
	headToHead: ["headToHeads"],
	schedule: ["schedule", "playoffSeries"],
	draftPicks: ["draftPicks"],
	leagueSettings: ["gameAttributes"],
	gameState: [
		"gameAttributes",
		"trade",
		"negotiations",
		"draftLotteryResults",
		"messages",
		"playerFeats",
		"allStars",
		"scheduledEvents",
		"seasonLeaders",
		"savedTrades",
		"savedTradingBlock",
		"draftBoards",
		"executives",
		"tasks",
	],
	newsFeedTransactions: ["events"],
	newsFeedOther: ["events"],
	games: ["games"],
};

const exportedStores = (
	stores: (section: ExportSection) => readonly StoreName[],
	checked: ExportSection[],
) => [...new Set(checked.flatMap(stores))];

const subsets = <T>(items: readonly T[]): T[][] =>
	items.reduce<T[][]>(
		(all, item) => [...all, ...all.map((subset) => [...subset, item])],
		[[]],
	);

test("each export section writes the stores it wrote before the table", () => {
	for (const section of EXPORT_SECTIONS) {
		assert.deepStrictEqual(
			storesInSection(section),
			OLD_STORES_BY_SECTION[section],
			section,
		);
	}
});

test("any selection of sections writes its stores in the order the old lists gave", () => {
	for (const checked of subsets(EXPORT_SECTIONS)) {
		assert.deepStrictEqual(
			exportedStores(storesInSection, checked),
			exportedStores((section) => OLD_STORES_BY_SECTION[section], checked),
			checked.join(),
		);
	}
});

test("league file stores and college stores split the table without overlap", () => {
	assert.sameMembers(
		[...FILE_STORE_NAMES, ...COLLEGE_STORE_NAMES],
		[...STORE_NAMES],
	);
	const college: readonly StoreName[] = COLLEGE_STORE_NAMES;
	assert.isEmpty(FILE_STORE_NAMES.filter((store) => college.includes(store)));
});
