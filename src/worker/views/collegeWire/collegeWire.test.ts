import { assert, test } from "vitest";
import type { CollegeSeason, CollegeTeam, CollegePostGame } from "@fne/college";
import { SEASON_WEEKS, TITLE_WEEK } from "@fne/college";
import { gameOf } from "../../../test/fixtures/college.ts";
import { shapeCollegeWire } from "./index.ts";

const SEASON = 2030;
const LEVELS = { QB: 1, skill: 1, OL: 1, DL: 1, LB: 1, DB: 1, ST: 1 };

const team = (
	ctid: number,
	coach = `Coach ${ctid}`,
	since = 2020,
): CollegeTeam => ({
	ctid,
	name: `School ${ctid}`,
	abbrev: `S${ctid}`,
	conference: "C",
	division: "",
	state: "",
	prestige: 50,
	coachingLevel: 1,
	regime: {
		coach,
		startSeason: since,
		family: "spread",
		devLevels: LEVELS,
		emphasis: LEVELS,
	},
	history: [],
});

const TEAMS = Array.from({ length: 40 }, (_, ctid) => team(ctid));

// A poll with the given programs on top, then the rest in ctid order
const poll = (week: number, top: number[]) => ({
	week,
	teams: [
		...top,
		...TEAMS.map((t) => t.ctid).filter((c) => !top.includes(c)),
	].map((ctid) => ({ ctid, rating: 0 })),
});

const post = (
	week: number,
	home: number,
	away: number,
	label: string,
): CollegePostGame => ({
	week,
	home,
	away,
	neutral: true,
	label,
	score: [30, 20],
});

const doc = (over: Partial<CollegeSeason>): CollegeSeason => ({
	season: SEASON,
	offseasonStep: 0,
	nextPid: 0,
	...over,
});

test("an unranked win over a top program is an upset, and two top 10 programs meeting is a showdown", () => {
	const stories = shapeCollegeWire(
		TEAMS,
		doc({ rankings: [poll(1, [0, 1, 2, 3, 4])] }),
		[
			gameOf(2, 35, 2, 24, 21),
			gameOf(2, 0, 4, 31, 10),
			gameOf(2, 36, 37, 7, 3),
		],
	);
	assert.deepEqual(
		stories.map((s) => s.kind),
		["upset", "showdown"],
	);
	const upset = stories[0]!;
	assert.strictEqual(upset.kind === "upset" && upset.loser.rank, 3);
});

test("bowls without a ranked team become one roundup, while ranked bowls and the final stand alone", () => {
	const stories = shapeCollegeWire(
		TEAMS,
		doc({
			rankings: [poll(TITLE_WEEK, [5, 6])],
			postseason: {
				titleGames: [],
				bowls: [
					post(TITLE_WEEK + 1, 5, 30, "Bowl"),
					post(TITLE_WEEK + 1, 31, 32, "Bowl"),
					post(TITLE_WEEK + 1, 33, 34, "Bowl"),
				],
				playoff: {
					seeds: [],
					rounds: [[post(SEASON_WEEKS, 5, 6, "National Championship")]],
				},
				champion: 5,
			},
		}),
		[],
	);
	const kinds = stories.map((s) =>
		s.kind === "postseason" ? s.stage : s.kind,
	);
	assert.deepEqual(kinds.toSorted(), ["bowl", "bowls", "final"]);
	assert.strictEqual(
		stories[0]!.kind === "postseason" && stories[0]!.stage,
		"final",
	);
	const roundup = stories.find((s) => s.kind === "bowls");
	assert.strictEqual(roundup?.kind === "bowls" && roundup.games.length, 2);
});

test("a new number one and programs entering the top 25 come from consecutive polls", () => {
	const stories = shapeCollegeWire(
		TEAMS,
		doc({ rankings: [poll(3, [0, 1]), poll(4, [1, 0])] }),
		[],
	);
	const one = stories.find((s) => s.kind === "numberOne");
	assert.strictEqual(one?.kind === "numberOne" && one.program.ctid, 1);
	const entered = stories.find((s) => s.kind === "entered");
	assert.isUndefined(
		entered,
		"the same 25 programs in a new order is no entry",
	);
});

test("a head coach hired before the season is news, a coach who stayed is not", () => {
	const hired = {
		...team(0, "New Coach", SEASON),
		history: [
			{
				season: SEASON - 1,
				coach: "Old Coach",
				won: 0,
				lost: 0,
				confWon: 0,
				confLost: 0,
				rank: 1,
				level: 0,
			},
		],
	};
	const stories = shapeCollegeWire([hired, team(1)], doc({}), []);
	assert.deepEqual(
		stories.map((s) =>
			s.kind === "coach" ? [s.coach, s.previous, s.phase] : s.kind,
		),
		[["New Coach", "Old Coach", "offseason"]],
	);
});
