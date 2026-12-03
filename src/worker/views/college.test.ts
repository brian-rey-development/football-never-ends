import {
	afterAll,
	assert,
	beforeAll,
	beforeEach,
	describe,
	test,
} from "vitest";
import type { CollegeRoster, CollegeSeason, CollegeTeam } from "@fne/college";
import type { UpdateEvent } from "../../common/types/updateEvents.ts";
import { DEFAULT_LEVEL } from "@fne/football";
import { closeFakeLeague, openFakeLeague } from "../../test/fakeLeague.ts";
import { resetCache } from "../../test/helpers.ts";
import {
	factsOf,
	gameOf,
	rankingOf,
	seasonDocOf,
	standingOf,
	teamOf,
} from "../../test/fixtures/college.ts";
import { setScoutingLevels } from "../../test/setScoutingLevels.ts";
import college from "../core/college/index.ts";
import { PROGRAMS } from "../../common/collegePrograms.ts";
import {
	endBuild,
	reportBuild,
} from "../core/college/runtime/buildProgress.ts";
import { commitPending, discardPending } from "../core/college/io/db.ts";
import { clearWorld } from "../core/college/runtime/world.ts";
import { SEASON_WEEKS } from "@fne/college";
import type { SeasonFacts } from "../core/college/io/facts.ts";
import g from "../util/g.ts";
import helpers from "../util/helpers.ts";
import local from "../util/local.ts";
import { loadNames } from "../util/loadNames.ts";
import collegeView, { shapeSeasons, type CollegeData } from "./college.ts";
import { shapeOverview } from "./collegeHub/overview.ts";
import { shapePostseason } from "./collegeHub/postseason.ts";
import { shapeRankings } from "./collegeHub/rankings.ts";
import { shapeScores } from "./collegeHub/scores.ts";
import { shapeStandings, shapeTop25 } from "./collegeHub/standings.ts";
import type {
	CollegeBody,
	CollegeTab,
	OverviewBody,
} from "./collegeHub/types.ts";
import generate from "../core/team/generate.ts";

const LID = 7861;
const SEASON = 2027;
const LEAGUE_SEED = 931;
const SEEDS = PROGRAMS.slice(0, 8);
const MIDSEASON = 7;
const TOP_SIZE = 25;

const TEAMS = [
	teamOf(0, "AAA"),
	teamOf(1, "BBB"),
	teamOf(2, "CCC"),
	teamOf(3, "DDD", { division: "South" }),
	teamOf(4, "EEE", { conference: "Big West" }),
];

type Inputs = { season: number; tab: CollegeTab };

const played = (season: number): CollegeTeam["history"][number] => ({
	season,
	won: 8,
	lost: 4,
	confWon: 5,
	confLost: 3,
	rank: 20,
	level: 60,
	coach: "A Coach",
});

test("the seasons a page can show are the played ones and the one in view, newest first", () => {
	const teams = [
		{ ...teamOf(0, "AAA"), history: [played(SEASON - 2), played(SEASON - 1)] },
		{ ...teamOf(1, "BBB"), history: [played(SEASON - 1)] },
	];
	assert.deepStrictEqual(shapeSeasons(teams, SEASON), [
		SEASON,
		SEASON - 1,
		SEASON - 2,
	]);
	assert.deepStrictEqual(shapeSeasons(teams, SEASON - 1), [
		SEASON - 1,
		SEASON - 2,
	]);
	assert.deepStrictEqual(shapeSeasons([teamOf(0, "AAA")], SEASON), [SEASON]);
});

const load = (
	season = SEASON,
	events: UpdateEvent[] = ["firstRun"],
	prevInputs?: Inputs,
	tab: CollegeTab = "overview",
) =>
	collegeView.load({
		inputs: { season, tab },
		updateEvents: new Set(events),
		prevInputs,
		prevOutput: {},
		conditions: {},
	}) as Promise<CollegeData | undefined>;

const built = async <T extends CollegeTab>(tab: T) => {
	const data = await load(SEASON, ["firstRun"], undefined, tab);
	if (!data?.enabled || data.building) {
		throw new Error("expected a built view");
	}
	return { ...data, body: data.body as Extract<CollegeBody, { tab: T }> };
};

const LONG_AGO = 40;

const ONLY_BUILDING = (data: CollegeData | undefined) => {
	if (!data?.enabled || !data.building) {
		throw new Error("expected a view with nothing to show");
	}
	return data;
};

const USER_TID = 0;
const PREVIEW_SIZE = 8;
const FORBIDDEN_KEYS = new Set(["ovr", "pot", "ratings", "skills"]);

const forbiddenPaths = (value: unknown, path = "$"): string[] => {
	if (typeof value !== "object" || value === null) {
		return [];
	}
	return Object.entries(value).flatMap(([key, child]) => [
		...(FORBIDDEN_KEYS.has(key) ? [`${path}.${key}`] : []),
		...forbiddenPaths(child, `${path}.${key}`),
	]);
};

describe("shaping", () => {
	test("a division keeps the order of the stored standings, which is the order that picks its title game", () => {
		const groups = shapeStandings(
			TEAMS.slice(0, 4),
			seasonDocOf({
				standings: [
					standingOf(1, 6, 6, 6, 2),
					standingOf(2, 8, 4, 5, 3),
					standingOf(0, 9, 3, 5, 3),
					standingOf(3, 1, 11, 0, 8),
				],
			}),
			new Map(),
		);
		assert.deepStrictEqual(
			groups.map((group) => [group.conference, group.division]),
			[
				["ACC", "North"],
				["ACC", "South"],
			],
		);
		assert.deepStrictEqual(
			groups[0]!.teams.map((t) => t.abbrev),
			["BBB", "CCC", "AAA"],
		);
	});

	test("a team in the top 25 carries its place in the standings", () => {
		const groups = shapeStandings(
			TEAMS.slice(0, 2),
			seasonDocOf({
				standings: [standingOf(0, 1, 0, 1, 0), standingOf(1, 0, 1, 0, 1)],
			}),
			new Map([[1, 1]]),
		);
		const [first, second] = groups[0]!.teams;
		assert.strictEqual(first!.abbrev, "AAA");
		assert.isUndefined(first!.rank);
		assert.strictEqual(second!.abbrev, "BBB");
		assert.strictEqual(second!.rank, 1);
	});

	test("a team with no results yet shows a blank record", () => {
		const [group] = shapeStandings(
			TEAMS.slice(0, 1),
			seasonDocOf({}),
			new Map(),
		);
		assert.deepStrictEqual(group!.teams[0], {
			ctid: 0,
			name: "School AAA",
			abbrev: "AAA",
			won: 0,
			lost: 0,
			confWon: 0,
			confLost: 0,
			pf: 0,
			pa: 0,
		});
	});

	test("the top 25 is the last ranking, with names and records", () => {
		const rows = shapeTop25(
			TEAMS,
			seasonDocOf({
				standings: [standingOf(2, 4, 1, 2, 1), standingOf(0, 3, 2, 1, 2)],
				rankings: [
					{ week: 1, teams: [{ ctid: 0, rating: 9 }] },
					{
						week: 2,
						teams: [
							{ ctid: 2, rating: 8 },
							{ ctid: 0, rating: 5 },
						],
					},
				],
			}),
		);
		assert.deepStrictEqual(rows, [
			{
				rank: 1,
				ctid: 2,
				name: "School CCC",
				abbrev: "CCC",
				conference: "ACC",
				won: 4,
				lost: 1,
			},
			{
				rank: 2,
				ctid: 0,
				name: "School AAA",
				abbrev: "AAA",
				conference: "ACC",
				won: 3,
				lost: 2,
			},
		]);
	});
});

const FAMILY_TEAM: CollegeTeam = {
	...teamOf(1, "BBB"),
	regime: { family: "airRaid", startSeason: 2025 } as CollegeTeam["regime"],
};
const WITH_FAMILY = [TEAMS[0]!, FAMILY_TEAM, ...TEAMS.slice(2)];

const honor = { pid: 1, name: "A Player", pos: "QB", ctid: 1, value: 3 };

describe("overview", () => {
	const overview = (
		teams: CollegeTeam[],
		season: CollegeSeason,
		facts?: SeasonFacts,
		roster?: CollegeRoster,
	): OverviewBody => shapeOverview(teams, season, facts, roster);

	const final = {
		week: 18,
		home: 0,
		away: 3,
		neutral: true,
		label: "National Championship",
		score: [27, 24] as [number, number],
	};

	test("the champion's final is the headline of a finished season", () => {
		const { headline } = overview(
			TEAMS,
			seasonDocOf({
				revealedWeek: 18,
				standings: [standingOf(0, 14, 2, 8, 1), standingOf(3, 14, 2, 7, 2)],
				postseason: {
					titleGames: [],
					bowls: [],
					playoff: { seeds: [3, 1, 0], rounds: [[final]] },
					champion: 0,
				},
			}),
		)!;
		assert.isTrue(headline!.championship);
		assert.deepStrictEqual(headline!.home, {
			ctid: 0,
			abbrev: "AAA",
			name: "School AAA",
			pts: 27,
			won: 14,
			lost: 2,
			seed: 3,
		});
		assert.deepStrictEqual(headline!.away, {
			ctid: 3,
			abbrev: "DDD",
			name: "School DDD",
			pts: 24,
			won: 14,
			lost: 2,
			seed: 1,
		});
	});

	test("a season in play leads with the latest week's games, the best ranked first", () => {
		const { headline, games } = overview(
			TEAMS,
			seasonDocOf({
				revealedWeek: 6,
				rankings: [
					rankingOf(5, [0, 1, 2, 3, 4]),
					rankingOf(6, [4, 3, 2, 1, 0]),
				],
			}),
			factsOf([
				gameOf(5, 0, 1, 10, 7),
				gameOf(6, 0, 4, 20, 17),
				gameOf(6, 1, 2, 30, 31),
				gameOf(6, 3, 4, 14, 3),
			]),
		)!;
		assert.isUndefined(headline);
		assert.lengthOf(games, 3);
		const [top] = games;
		assert.isFalse(top!.championship);
		assert.isUndefined(top!.label);
		assert.strictEqual(top!.week, 6);
		assert.deepStrictEqual(
			[top!.home, top!.away].map((side) => [side.ctid, side.rank]),
			[
				[1, 2],
				[2, 3],
			],
		);
		assert.strictEqual(top!.home.pts, 30);
		assert.strictEqual(top!.away.pts, 31);
	});

	test("a postseason game names itself in sentence case", () => {
		const { games } = overview(
			TEAMS,
			seasonDocOf({
				revealedWeek: 14,
				rankings: [rankingOf(14, [0, 1, 2, 3, 4])],
			}),
			factsOf([gameOf(14, 0, 1, 10, 7, { label: "ACC Championship" })]),
		)!;
		assert.strictEqual(games[0]!.label, "ACC championship");
	});

	test("with one ranked side in each game the better ranked side goes first", () => {
		const { games } = overview(
			TEAMS,
			seasonDocOf({ revealedWeek: 3, rankings: [rankingOf(2, [3, 2])] }),
			factsOf([
				gameOf(3, 0, 1, 20, 3),
				gameOf(3, 2, 4, 7, 6),
				gameOf(3, 3, 1, 9, 6),
			]),
		)!;
		assert.deepStrictEqual(
			games.map((g) => [g.home.ctid, g.away.ctid]),
			[
				[3, 1],
				[2, 4],
				[0, 1],
			],
		);
	});

	test("there are no games before the first week or without the games", () => {
		assert.isEmpty(overview(TEAMS, seasonDocOf({})).games);
		assert.isEmpty(
			overview(TEAMS, seasonDocOf({ revealedWeek: 4 }), factsOf([])).games,
		);
		assert.isEmpty(overview(TEAMS, seasonDocOf({ revealedWeek: 4 })).games);
	});

	test("the top ten are the first ten of the ranking", () => {
		const many = Array.from({ length: 12 }, (_, i) => teamOf(i, `T${i}`));
		const { top } = overview(
			many,
			seasonDocOf({
				revealedWeek: 4,
				rankings: [rankingOf(4, [...many.keys()].reverse())],
			}),
		);
		assert.lengthOf(top, 10);
		assert.deepStrictEqual(
			top.map((row) => [row.rank, row.ctid]),
			Array.from({ length: 10 }, (_, i) => [i + 1, 11 - i]),
		);
	});

	const awardsDoc = seasonDocOf({
		revealedWeek: 18,
		awards: [
			{ ...honor, type: "Player of the Year" },
			{ ...honor, pid: 2, pos: "K", type: "Best Kicker" },
			{ ...honor, type: "All-America First Team" },
		],
	});
	const passer = {
		ctid: 1,
		stats: { pssYds: 4645, pssTD: 53, pssInt: 8 },
	};

	test("an award carries the stat line of the winner from the season facts", () => {
		const { awards, games } = overview(
			TEAMS,
			awardsDoc,
			factsOf([], { players: new Map([[1, passer]]) }),
		);
		assert.lengthOf(awards!, 2);
		assert.deepStrictEqual(awards![0], {
			type: "Player of the Year",
			name: "A Player",
			pos: "QB",
			program: { ctid: 1, abbrev: "BBB", name: "School BBB" },
			line: [
				{ value: 4645, unit: "yds" },
				{ value: 53, unit: "TD" },
				{ value: 8, unit: "int" },
			],
		});
		assert.deepStrictEqual(awards![1]!.line, []);
		assert.deepStrictEqual(games, []);
	});

	test("a kicker's line adds his field goals from every distance", () => {
		const kicker = {
			ctid: 1,
			stats: { fg20: 3, fg40: 2, fga20: 3, fga40: 4 },
		};
		const { awards } = overview(
			TEAMS,
			awardsDoc,
			factsOf([], { players: new Map([[2, kicker]]) }),
		);
		assert.deepStrictEqual(awards![1]!.line, [
			{ value: 5, unit: "FGM" },
			{ value: 7, unit: "FGA" },
		]);
	});

	test("an award has no stat line when the facts are empty", () => {
		const { awards } = overview(TEAMS, awardsDoc);
		assert.deepStrictEqual(
			awards!.map((award) => award.line),
			[[], []],
		);
	});

	test("before the awards every game of the latest week is in the strip", () => {
		const { awards, games } = overview(
			TEAMS,
			seasonDocOf({
				revealedWeek: 4,
				rankings: [rankingOf(3, [2, 0, 1]), rankingOf(4, [0, 2, 1])],
			}),
			factsOf([
				gameOf(4, 3, 4, 10, 7),
				gameOf(4, 0, 1, 24, 20),
				gameOf(4, 2, 3, 3, 9),
			]),
		);
		assert.isUndefined(awards);
		assert.deepStrictEqual(
			games.map((row) => [
				row.away.ctid,
				row.away.rank,
				row.home.ctid,
				row.home.rank,
			]),
			[
				[1, 3, 0, 2],
				[3, undefined, 2, 1],
				[4, undefined, 3, undefined],
			],
		);
	});

	const quarterbacks = (name: string, pid: number) => ({
		...honor,
		pid,
		ctid: pid === 1 ? 1 : 0,
		name,
		value: 3000 + pid,
	});
	const roster = {
		season: SEASON,
		pid: Int32Array.from([1, 2]),
		ctid: Uint8Array.from([1, 0]),
		pos: Uint8Array.from([0, 0]),
		depth: Uint8Array.from([0, 0]),
		classYear: Uint8Array.from([3, 5]),
		redshirt: Uint8Array.from([0, 1]),
	} as CollegeRoster;
	const leadersDoc = seasonDocOf({
		revealedWeek: 9,
		leaders: [
			{
				category: "Passing Yards",
				players: [
					quarterbacks("Zach Banks", 1),
					quarterbacks("Grant Griffin", 2),
				],
			},
			{
				category: "Rushing Yards",
				players: [
					{ ...honor, pid: 2, name: "Garrett Parker", pos: "RB", ctid: 0 },
				],
			},
			{ category: "Receiving Yards", players: [] },
		],
	});

	test("a leader row carries class, program and its stats, and no scheme, which belongs to the program", () => {
		const players = new Map<
			number,
			{ ctid: number; stats: Record<string, number> }
		>([
			[1, { ctid: 1, stats: { pssYds: 4645, pssTD: 53, pssInt: 8 } }],
			[
				2,
				{
					ctid: 0,
					stats: {
						pssYds: 4248,
						pssTD: 43,
						pssInt: 6,
						rusYds: 1808,
						rus: 400,
						rusTD: 30,
						rusPly: 400,
						rusEpa: 40,
					},
				},
			],
		]);
		const boards = overview(
			WITH_FAMILY,
			leadersDoc,
			factsOf([], { players }),
			roster,
		).leaders;
		assert.deepStrictEqual(
			boards.map((board) => board.key),
			["passing", "rushing", "receiving"],
		);
		const [first, second] = boards[0]!.rows;
		assert.deepStrictEqual(first, {
			pid: 1,
			name: "Zach Banks",
			classLabel: "Junior",
			program: { ctid: 1, abbrev: "BBB", name: "School BBB" },
			values: [4645, 53],
		});
		assert.strictEqual(second!.classLabel, "RS Senior");
		assert.deepStrictEqual(boards[1]!.rows[0]!.values, [1808, 30, 0.1]);
		assert.deepStrictEqual(boards[2]!.rows, []);
	});

	test("without facts a leader keeps the one value the season document holds, under the one column it fills", () => {
		const [passing] = overview(TEAMS, leadersDoc, undefined, roster).leaders;
		assert.deepStrictEqual(passing!.rows[0]!.values, [3001]);
		assert.deepStrictEqual(
			passing!.columns.map((column) => column.label),
			["Yds"],
		);
	});
});

describe("scores", () => {
	const games = [
		gameOf(1, 0, 1, 24, 17, { conference: true }),
		gameOf(2, 2, 3, 10, 31),
		gameOf(14, 0, 2, 20, 10, { neutral: true, label: "ACC Championship" }),
		gameOf(15, 1, 3, 9, 3, { neutral: true, label: "Bowl" }),
		gameOf(15, 0, 4, 9, 3, { neutral: false, label: "Playoff First Round" }),
	];
	const scoresDoc = seasonDocOf({
		revealedWeek: 15,
		rankings: [
			rankingOf(1, [3, 0]),
			rankingOf(13, [2, 0]),
			rankingOf(14, [0, 1]),
		],
	});

	test("every revealed week lists its games with the ranks they were played under", () => {
		const body = shapeScores(TEAMS, scoresDoc, factsOf(games));
		assert.isTrue(body.kept);
		assert.deepStrictEqual(
			body.weeks.map((week) => [week.week, week.games.length]),
			[
				[1, 1],
				[2, 1],
				[14, 1],
				[15, 2],
			],
		);
		const [week1, week2, week14] = body.weeks;
		assert.deepStrictEqual(week1!.games[0], {
			week: 1,
			home: {
				ctid: 0,
				abbrev: "AAA",
				name: "School AAA",
				won: 1,
				lost: 0,
				pts: 24,
			},
			away: {
				ctid: 1,
				abbrev: "BBB",
				name: "School BBB",
				won: 0,
				lost: 1,
				pts: 17,
			},
			kind: "ACC",
			conferences: ["ACC"],
		});
		assert.deepStrictEqual(week2!.games[0]!.away, {
			ctid: 3,
			abbrev: "DDD",
			name: "School DDD",
			rank: 1,
			won: 1,
			lost: 0,
			pts: 31,
		});
		assert.strictEqual(week14!.games[0]!.kind, "ACC championship");
		assert.strictEqual(week14!.games[0]!.section, "Conference championships");
		assert.strictEqual(week14!.games[0]!.home.rank, 2);
	});

	test("a game between conferences is a non-conference game, and the select lists the conferences", () => {
		const body = shapeScores(
			TEAMS,
			seasonDocOf({ revealedWeek: 3 }),
			factsOf([
				gameOf(3, 0, 4, 20, 3),
				gameOf(3, 1, 2, 7, 6, { conference: true }),
			]),
		);
		assert.deepStrictEqual(
			body.weeks[0]!.games.map((row) => [row.kind, row.conferences]),
			[
				["Non-conference", ["ACC", "Big West"]],
				["ACC", ["ACC"]],
			],
		);
		assert.deepStrictEqual(body.conferences, ["ACC", "Big West"]);
	});

	test("the games with ranked programs lead, then the others run by the conference of the home side", () => {
		const body = shapeScores(
			TEAMS,
			seasonDocOf({ revealedWeek: 4, rankings: [rankingOf(3, [2, 1])] }),
			factsOf([
				gameOf(4, 4, 3, 1, 0),
				gameOf(4, 0, 3, 1, 0),
				gameOf(4, 1, 3, 1, 0),
				gameOf(4, 2, 3, 1, 0),
			]),
		);
		assert.deepStrictEqual(
			body.weeks[0]!.games.map((row) => row.home.ctid),
			[2, 1, 0, 4],
		);
	});

	test("a game between two ranked programs comes before one with a single ranked program", () => {
		const body = shapeScores(
			TEAMS,
			seasonDocOf({ revealedWeek: 4, rankings: [rankingOf(3, [2, 1, 0])] }),
			factsOf([gameOf(4, 1, 3, 1, 0), gameOf(4, 0, 2, 1, 0)]),
		);
		assert.deepStrictEqual(
			body.weeks[0]!.games.map((row) => row.home.ctid),
			[0, 1],
		);
	});

	test("each side carries its record after the week, the postseason included", () => {
		const week14 = shapeScores(TEAMS, scoresDoc, factsOf(games)).weeks[2]!;
		const { home, away } = week14.games[0]!;
		assert.deepStrictEqual(
			[home.won, home.lost, away.won, away.lost],
			[2, 0, 0, 2],
		);
	});

	test("the games of a postseason week are grouped, the playoff before the bowls", () => {
		const week15 = shapeScores(TEAMS, scoresDoc, factsOf(games)).weeks.at(-1)!;
		assert.deepStrictEqual(
			week15.games.map((row) => [row.kind, row.section]),
			[
				["Playoff first round", "Playoff"],
				["Bowl", "Bowls"],
			],
		);
	});

	test("a week counts the programs on a bye in each conference", () => {
		const body = shapeScores(
			TEAMS,
			seasonDocOf({ revealedWeek: 3 }),
			factsOf([
				gameOf(3, 0, 4, 20, 3),
				gameOf(3, 1, 2, 7, 6, { conference: true }),
			]),
		);
		assert.deepStrictEqual(body.weeks[0]!.byes, { ACC: 1, "Big West": 0 });
		const early = shapeScores(
			TEAMS,
			seasonDocOf({ revealedWeek: 1 }),
			factsOf([gameOf(1, 0, 1, 24, 17, { conference: true })]),
		);
		assert.deepStrictEqual(early.weeks[0]!.byes, { ACC: 2, "Big West": 1 });
	});

	test("a season whose weeks are no longer stored says so", () => {
		assert.deepStrictEqual(shapeScores(TEAMS, scoresDoc, undefined), {
			tab: "scores",
			kept: false,
			conferences: [],
			weeks: [],
		});
		assert.isFalse(shapeScores(TEAMS, scoresDoc, factsOf([])).kept);
	});
});

describe("rankings", () => {
	const rankingsDoc = seasonDocOf({
		revealedWeek: 6,
		standings: [standingOf(1, 5, 1, 3, 0)],
		rankings: [rankingOf(5, [0, 1, 2, 3]), rankingOf(6, [1, 0, 4, 2])],
	});

	test("movement compares with the ranking of the week before", () => {
		const { rows, dropped, week } = shapeRankings(
			TEAMS,
			rankingsDoc,
			undefined,
		);
		assert.strictEqual(week, 6);
		assert.deepStrictEqual(
			rows.map((row) => [row.ctid, row.move]),
			[
				[1, { kind: "up", places: 1 }],
				[0, { kind: "down", places: 1 }],
				[4, { kind: "new" }],
				[2, { kind: "down", places: 1 }],
			],
		);
		assert.deepStrictEqual(dropped, [
			{ ctid: 3, abbrev: "DDD", name: "School DDD" },
		]);
		assert.strictEqual(rows[0]!.rating, 20);
		assert.strictEqual(rows[0]!.won, 5);
	});

	test("a rating reaches the page rounded to one decimal", () => {
		const { rows } = shapeRankings(
			TEAMS,
			seasonDocOf({
				rankings: [{ week: 1, teams: [{ ctid: 0, rating: 12.3456789 }] }],
			}),
			undefined,
		);
		assert.strictEqual(rows[0]!.rating, 12.3);
	});

	test("a program that held its place shows no movement", () => {
		const { rows } = shapeRankings(
			TEAMS,
			seasonDocOf({ rankings: [rankingOf(1, [0, 1]), rankingOf(2, [0, 1])] }),
			undefined,
		);
		assert.deepStrictEqual(
			rows.map((row) => row.move),
			[{ kind: "same" }, { kind: "same" }],
		);
	});

	test("the first ranking has nothing to move from", () => {
		const { rows, dropped } = shapeRankings(
			TEAMS,
			seasonDocOf({ rankings: [rankingOf(1, [0, 1])] }),
			undefined,
		);
		assert.deepStrictEqual(
			rows.map((row) => row.move),
			[{ kind: "same" }, { kind: "same" }],
		);
		assert.deepStrictEqual(dropped, []);
	});

	test("each row carries the result of the latest game of its program", () => {
		const { rows } = shapeRankings(
			TEAMS,
			rankingsDoc,
			factsOf([gameOf(5, 1, 3, 10, 7), gameOf(6, 0, 1, 24, 27)]),
		);
		assert.deepStrictEqual(rows[0]!.last, {
			won: true,
			pts: 27,
			oppPts: 24,
			opponent: "AAA",
		});
		assert.deepStrictEqual(rows[1]!.last, {
			won: false,
			pts: 24,
			oppPts: 27,
			opponent: "BBB",
		});
		assert.isUndefined(rows[2]!.last);
	});
});

describe("postseason", () => {
	const many = Array.from({ length: 12 }, (_, i) => teamOf(i, `T${i}`));
	const seeds = [...many.keys()];
	const play = (
		week: number,
		home: number,
		away: number,
		score: [number, number],
	) => ({
		week,
		home,
		away,
		neutral: week > 15,
		label: "Game",
		score,
	});
	const firstRound = [
		play(15, 7, 8, [24, 17]),
		play(15, 4, 11, [30, 10]),
		play(15, 6, 9, [14, 20]),
		play(15, 5, 10, [21, 17]),
	];
	const twelve = seasonDocOf({
		revealedWeek: 15,
		postseason: {
			titleGames: [],
			bowls: [],
			playoff: { seeds, rounds: [firstRound] },
		},
	});
	const seedsOf = (
		slots: { teams: ({ seed: number } | undefined)[] }[],
		at: 0 | 1,
	) => slots.map((slot) => slot.teams[at]?.seed);

	test("twelve teams make four rounds with a bye for each of the top four seeds", () => {
		const { bracket } = shapePostseason(many, twelve);
		const [round1, quarters, semis, decider] = bracket!.rounds;
		assert.deepStrictEqual(
			[round1!, quarters!, semis!, decider!].map((round) => round.slots.length),
			[8, 4, 2, 1],
		);
		assert.deepStrictEqual(
			bracket!.rounds.map((round) => round.label),
			["First round", "Quarterfinals", "Semifinals", "National championship"],
		);
		assert.deepStrictEqual(
			round1!.slots.map((slot) => slot.bye),
			[true, false, true, false, true, false, true, false],
		);
		assert.deepStrictEqual(seedsOf(round1!.slots, 0), [1, 8, 4, 5, 2, 7, 3, 6]);
		assert.deepStrictEqual(seedsOf(round1!.slots, 1), [
			undefined,
			9,
			undefined,
			12,
			undefined,
			10,
			undefined,
			11,
		]);
	});

	test("a played game shows its score and outcome, and its winner meets the resting seed", () => {
		const { bracket } = shapePostseason(many, twelve);
		const [round1, quarters, semis] = bracket!.rounds;
		const opener = round1!.slots[1]!.teams;
		assert.deepStrictEqual(
			opener.map((side) => [side!.seed, side!.pts, side!.outcome]),
			[
				[8, 24, "won"],
				[9, 17, "lost"],
			],
		);
		assert.deepStrictEqual(seedsOf(quarters!.slots, 0), [1, 4, 2, 3]);
		assert.deepStrictEqual(seedsOf(quarters!.slots, 1), [8, 5, 10, 6]);
		assert.isTrue(
			semis!.slots.every((slot) => slot.teams.every((side) => !side)),
		);
	});

	test("a round played later fills the rest of the tree", () => {
		const quarterGames = [play(16, 0, 7, [35, 20]), play(16, 3, 4, [10, 13])];
		const later = seasonDocOf({
			revealedWeek: 16,
			postseason: {
				titleGames: [],
				bowls: [],
				playoff: { seeds, rounds: [firstRound, quarterGames] },
			},
		});
		const { bracket } = shapePostseason(many, later);
		const [, quarters, semis] = bracket!.rounds;
		assert.strictEqual(quarters!.slots[0]!.teams[0]!.pts, 35);
		assert.strictEqual(quarters!.slots[0]!.teams[0]!.outcome, "won");
		assert.strictEqual(semis!.slots[0]!.teams[0]!.seed, 1);
		assert.strictEqual(semis!.slots[0]!.teams[1]!.seed, 5);
	});

	test("a field of four plays the semifinals and the final", () => {
		const four = seasonDocOf({
			revealedWeek: 17,
			postseason: {
				titleGames: [],
				bowls: [],
				playoff: {
					seeds: [0, 1, 2, 3],
					rounds: [[play(17, 0, 3, [20, 10]), play(17, 1, 2, [7, 14])]],
				},
			},
		});
		const { bracket } = shapePostseason(many, four);
		assert.deepStrictEqual(
			bracket!.rounds.map((round) => round.slots.length),
			[2, 1],
		);
		assert.deepStrictEqual(seedsOf(bracket!.rounds[0]!.slots, 0), [1, 2]);
		assert.deepStrictEqual(seedsOf(bracket!.rounds[1]!.slots, 0), [1]);
		assert.deepStrictEqual(seedsOf(bracket!.rounds[1]!.slots, 1), [3]);
	});

	test("the champion is named once the final is played", () => {
		const finished = seasonDocOf({
			revealedWeek: 18,
			postseason: {
				titleGames: [],
				bowls: [],
				playoff: {
					seeds: [0, 1],
					rounds: [[play(18, 0, 1, [14, 28])]],
				},
				champion: 1,
			},
		});
		const { bracket } = shapePostseason(many, finished);
		assert.strictEqual(bracket!.champion!.seed, 2);
		assert.strictEqual(bracket!.champion!.abbrev, "T1");
	});

	test("the postseason waits for the title games and names no field before them", () => {
		const waiting = shapePostseason(
			TEAMS,
			seasonDocOf({
				revealedWeek: 9,
				postseason: {
					titleGames: [],
					bowls: [],
					playoff: { seeds: [2, 0], rounds: [] },
				},
			}),
		);
		assert.isFalse(waiting.started);
		assert.isUndefined(waiting.bracket);
		assert.deepStrictEqual(waiting.field, []);
		const bare = shapePostseason(TEAMS, seasonDocOf({ revealedWeek: 9 }));
		assert.deepStrictEqual(bare.field, []);
		assert.isFalse(bare.started);
	});

	test("title games and bowls carry the ranks they were played under", () => {
		const body = shapePostseason(
			TEAMS,
			seasonDocOf({
				revealedWeek: 15,
				rankings: [rankingOf(13, [0, 1]), rankingOf(14, [2, 3])],
				postseason: {
					titleGames: [play(14, 0, 1, [20, 10])],
					bowls: [play(15, 2, 3, [7, 3])],
					playoff: { seeds: [], rounds: [] },
				},
			}),
		);
		assert.isTrue(body.started);
		assert.deepStrictEqual(body.titleGames[0]!.home, {
			ctid: 0,
			abbrev: "AAA",
			name: "School AAA",
			rank: 1,
			pts: 20,
		});
		assert.strictEqual(body.bowls[0]!.away.rank, 2);
		assert.strictEqual(body.bowls[0]!.label, "Game");
	});
});

describe("view", () => {
	beforeAll(async () => {
		await openFakeLeague(LID);
		local.playerBioInfo = await loadNames();
		g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
		g.setWithoutSavingToDB("season", SEASON);
		g.setWithoutSavingToDB("userTid", USER_TID);
		await resetCache({
			teams: helpers.getTeamsDefault().map(generate),
		});
		setScoutingLevels({ [USER_TID]: DEFAULT_LEVEL });
	});

	afterAll(() => {
		discardPending();
		closeFakeLeague();
	});

	beforeEach(() => {
		g.setWithoutSavingToDB("collegeLeague", true);
	});

	describe("without a world", () => {
		beforeEach(async () => {
			discardPending();
			await clearWorld();
			await commitPending();
		});

		test("it is off when the setting is off", async () => {
			g.setWithoutSavingToDB("collegeLeague", false);
			assert.deepStrictEqual(await load(), { enabled: false });
		});

		test("it says the world is being built when there is none", async () => {
			g.setWithoutSavingToDB("collegeLeague", true);
			assert.deepStrictEqual(await load(), {
				enabled: true,
				building: true,
				season: SEASON,
				seasons: [SEASON],
				known: true,
			});
		});

		test("it says how far a running build is, and reloads when the build reports", async () => {
			g.setWithoutSavingToDB("collegeLeague", true);
			reportBuild(3, 13);
			const data = ONLY_BUILDING(await load());
			endBuild();
			assert.deepStrictEqual(data.progress, { done: 3, total: 13 });
			const prev = { season: SEASON, tab: "overview" } as const;
			assert.isDefined(await load(SEASON, ["collegeWorld"], prev));
		});

		test("it recomputes only on the events and inputs that change it", async () => {
			const prev = { season: SEASON, tab: "overview" } as const;
			assert.isUndefined(await load(SEASON, ["playerMovement"], prev));
			assert.isDefined(await load(SEASON, ["gameSim"], prev));
			assert.isDefined(await load(SEASON, ["newPhase"], prev));
			assert.isDefined(
				await load(SEASON, ["playerMovement"], { ...prev, season: 2020 }),
			);
			assert.isDefined(
				await load(SEASON, ["playerMovement"], { ...prev, tab: "scores" }),
			);
		});

		test("the tab comes from the route and falls back to the overview", () => {
			const inputs = (tab?: string) =>
				collegeView.processInputs!(
					tab === undefined
						? { lid: "1", season: String(SEASON) }
						: { lid: "1", season: String(SEASON), tab },
				);
			assert.deepStrictEqual(inputs(), { season: SEASON, tab: "overview" });
			assert.deepStrictEqual(inputs("rankings"), {
				season: SEASON,
				tab: "rankings",
			});
			assert.deepStrictEqual(inputs("nonsense"), {
				season: SEASON,
				tab: "overview",
			});
		});
	});

	describe("with a world", () => {
		beforeAll(async () => {
			await college.buildWorld(SEASON, SEEDS);
			await commitPending();
		});

		describe("before the first week", () => {
			beforeAll(() => {
				discardPending();
			});

			test("a world that is ready shows every program at nought and nought", async () => {
				const { body, revealedWeek, gamesPlayed, programs } =
					await built("standings");
				assert.strictEqual(revealedWeek, 0);
				assert.strictEqual(gamesPlayed, 0);
				assert.strictEqual(programs, SEEDS.length);
				const rows = body.groups.flatMap((group) => group.teams);
				assert.lengthOf(rows, SEEDS.length);
				assert.isTrue(rows.every((row) => row.won === 0 && row.lost === 0));
			});

			test("the other tabs are empty and there is no card", async () => {
				const overview = (await built("overview")).body;
				assert.isUndefined(overview.headline);
				assert.deepStrictEqual(overview.top, []);
				assert.isUndefined(overview.awards);
				assert.deepStrictEqual(overview.games, []);
				assert.isFalse((await built("scores")).body.kept);
				assert.deepStrictEqual((await built("rankings")).body.rows, []);
				const postseason = (await built("postseason")).body;
				assert.isFalse(postseason.started);
				assert.isUndefined(postseason.bracket);
			});

			test("a season after the current one is not one a page can show", async () => {
				const data = await load(SEASON + 1);
				assert.deepInclude(data, {
					enabled: true,
					building: true,
					season: SEASON + 1,
					known: false,
				});
				assert.strictEqual(ONLY_BUILDING(data).seasons[0], SEASON);
			});

			test("a season before the first one the world played is not one a page can show", async () => {
				const data = ONLY_BUILDING(await load(SEASON - LONG_AGO));
				assert.isFalse(data.known);
				assert.notInclude(data.seasons, SEASON - LONG_AGO);
			});
		});

		describe("in the middle of the season", () => {
			beforeAll(async () => {
				discardPending();
				await college.revealThrough(SEASON, MIDSEASON);
			});

			test("the overview carries the top of the class that leaves after the season, in the order of the public board", async () => {
				const { body } = await built("overview");
				const { entries } = await college.draftBoard();
				const leaving = entries.filter((entry) => entry.standing !== "return");

				assert.strictEqual(body.draftClass?.draftYear, SEASON);
				assert.deepStrictEqual(
					body.draftClass?.rows.map((row) => row.pid),
					leaving.slice(0, PREVIEW_SIZE).map((entry) => entry.p.pid),
				);
			});

			test("the overview of another season has no class waiting on it", async () => {
				const data = await load(SEASON - 1);
				if (data?.enabled && !data.building && data.body.tab === "overview") {
					assert.isUndefined(data.body.draftClass);
				}
			});

			test("the top ten are the first of the ranking, with records from the standings", async () => {
				const { body, revealedWeek } = await built("overview");
				const teams = await college.service.getTeams();
				const stored = (await college.service.getSeason(SEASON))!;
				assert.strictEqual(revealedWeek, MIDSEASON);
				assert.lengthOf(body.top, Math.min(TOP_SIZE, SEEDS.length));
				assert.deepStrictEqual(
					body.top.map((row) => row.ctid),
					stored.rankings!.at(-1)!.teams.map((t) => t.ctid),
				);
				for (const row of body.top) {
					const own = teams.find((t) => t.ctid === row.ctid)!;
					const record = stored.standings!.find((s) => s.ctid === row.ctid)!;
					assert.strictEqual(row.name, own.name);
					assert.strictEqual(row.won, record.won);
					assert.strictEqual(row.lost, record.lost);
				}
			});

			test("the standings cover every division with every team once", async () => {
				const { body } = await built("standings");
				const teams = await college.service.getTeams();
				const divisions = new Set(
					teams.map((t) => `${t.conference}/${t.division}`),
				);
				assert.sameMembers(
					body.groups.map((group) => `${group.conference}/${group.division}`),
					[...divisions],
				);
				assert.sameMembers(
					body.groups.flatMap((group) => group.teams.map((t) => t.ctid)),
					teams.map((t) => t.ctid),
				);
			});

			test("a division follows conference record, then overall record", async () => {
				const { body } = await built("standings");
				for (const group of body.groups) {
					const share = (won: number, lost: number) =>
						won + lost === 0 ? 0 : won / (won + lost);
					const keys = group.teams.map((t) => [
						share(t.confWon, t.confLost),
						share(t.won, t.lost),
					]);
					const sorted = [...keys].sort(
						(a, b) => b[0]! - a[0]! || b[1]! - a[1]!,
					);
					assert.deepStrictEqual(keys, sorted);
				}
			});

			test("the leaders carry names, programs and class years", async () => {
				const { leaders } = (await built("overview")).body;
				const abbrevs = new Set(SEEDS.map((seed) => seed.abbrev));
				const players = leaders.flatMap((board) => board.rows);
				assert.isAbove(players.length, 0);
				for (const player of players) {
					assert.isAbove(player.name.length, 0);
					assert.isTrue(abbrevs.has(player.program.abbrev));
					assert.match(player.classLabel ?? "", /^(RS )?(Fresh|Soph|Jun|Sen)/);
					assert.lengthOf(player.values, 3);
				}
			});

			test("the scores hold every revealed week with its games", async () => {
				const { body } = await built("scores");
				assert.isTrue(body.kept);
				assert.deepStrictEqual(
					body.weeks.map((week) => week.week),
					Array.from({ length: MIDSEASON }, (_, i) => i + 1),
				);
				const last = (await college.service.getWeek(SEASON, MIDSEASON))!;
				assert.sameDeepMembers(
					body.weeks.at(-1)!.games.map((row) => [row.home.ctid, row.away.ctid]),
					last.scheduled.map((scheduled) => [scheduled.home, scheduled.away]),
				);
			});

			test("the rankings hold the last ranking with the latest result of each program", async () => {
				const { body } = await built("rankings");
				assert.strictEqual(body.week, MIDSEASON);
				assert.lengthOf(body.rows, Math.min(TOP_SIZE, SEEDS.length));
				assert.isTrue(body.rows.every((row) => row.last !== undefined));
			});

			test("there is no postseason or awards yet", async () => {
				const { body } = await built("postseason");
				assert.isFalse(body.started);
				assert.isUndefined(body.bracket);
				assert.isUndefined((await built("overview")).body.awards);
			});

			test("no rating of a college player reaches the page", async () => {
				for (const tab of [
					"overview",
					"scores",
					"standings",
					"rankings",
					"postseason",
				] as const) {
					assert.deepStrictEqual(forbiddenPaths(await built(tab)), []);
				}
			});
		});

		describe("at the end of the season", () => {
			beforeAll(async () => {
				discardPending();
				await college.revealAll(SEASON);
			});

			test("the postseason plays the rounds of the playoff and names the champion", async () => {
				const { body, revealedWeek } = await built("postseason");
				const stored = (await college.service.getSeason(SEASON))!;
				const champion = (await college.service.getTeams()).find(
					(t) => t.ctid === stored.postseason!.champion,
				)!;
				assert.strictEqual(revealedWeek, SEASON_WEEKS);
				assert.isTrue(body.started);
				assert.strictEqual(body.bracket!.champion!.abbrev, champion.abbrev);
				assert.isAbove(body.bracket!.rounds.length, 0);
				assert.isAbove(body.field.length, 0);
				assert.strictEqual(body.field[0]!.seed, 1);
			});

			test("the card is the national championship and the awards stand where the latest games were", async () => {
				const { body } = await built("overview");
				assert.isTrue(body.headline!.championship);
				assert.isAbove(body.awards!.length, 0);
				assert.isEmpty(body.games);
			});

			test("no rating of a college player reaches the page", async () => {
				for (const tab of [
					"overview",
					"scores",
					"standings",
					"rankings",
					"postseason",
				] as const) {
					assert.deepStrictEqual(forbiddenPaths(await built(tab)), []);
				}
			});
		});
	});
});
