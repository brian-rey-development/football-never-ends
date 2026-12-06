import { assert, test } from "vitest";
import type { NewLeagueTeam } from "../../../common/newLeagueTypes.ts";
import { marketRank, teamSections } from "./teamChoices.ts";

const team = (
	tid: number,
	region: string,
	did: number,
	pop: number,
): NewLeagueTeam => ({
	tid,
	region,
	name: "Team",
	abbrev: region.slice(0, 3).toUpperCase(),
	pop,
	popRank: 0,
	cid: 0,
	did,
});

const CONFS = [
	{ cid: 0, name: "AFC" },
	{ cid: 1, name: "NFC" },
];
const DIVS = [
	{ did: 0, cid: 0, name: "East" },
	{ did: 1, cid: 1, name: "West" },
	{ did: 2, cid: 1, name: "North" },
];

test("teams sit under their conference and division, ordered by name", () => {
	const teams = [
		team(0, "Miami", 0, 6),
		team(1, "Buffalo", 0, 1),
		team(2, "Seattle", 1, 4),
		team(3, "Nowhere", 9, 1),
	];
	const sections = teamSections(teams, CONFS, DIVS, "Other");
	assert.deepEqual(
		sections.map((s) => [s.label, s.groups.map((g) => g.label)]),
		[
			["AFC", ["East"]],
			["NFC", ["West"]],
			["Other", [""]],
		],
	);
	assert.deepEqual(
		sections[0]!.groups[0]!.teams.map((t) => t.name),
		["Buffalo Team", "Miami Team"],
	);
	assert.deepEqual(
		sections[2]!.groups[0]!.teams.map((t) => t.id),
		[3],
	);
});

test("market rank is a whole place that tied markets share", () => {
	const teams = [
		team(0, "New York", 0, 20.1),
		team(1, "Brooklyn", 0, 20.1),
		team(2, "Buffalo", 0, 1.1),
	];
	assert.deepEqual(marketRank(teams[1]!, teams), {
		pop: "20.1",
		rank: "1st",
		count: 3,
	});
	assert.deepEqual(marketRank(teams[2]!, teams), {
		pop: "1.1",
		rank: "3rd",
		count: 3,
	});
});
