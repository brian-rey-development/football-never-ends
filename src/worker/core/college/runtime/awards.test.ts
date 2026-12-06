import { afterAll, assert, beforeAll, describe, test } from "vitest";
import type { CollegeRanking, CollegeTeam } from "@fne/college";
import {
	closeFakeLeague,
	openFakeLeague,
} from "../../../../test/fakeLeague.ts";
import g from "../../../util/g.ts";
import local from "../../../util/local.ts";
import { loadNames } from "../../../util/loadNames.ts";
import { PROGRAMS } from "../../../../common/collegePrograms.ts";
import { standingOf, teamOf } from "../../../../test/fixtures/college.ts";
import { commitPending, discardPending } from "../io/db.ts";
import {
	STARTERS,
	buildAwards,
	buildLeaders,
	LEADER_CATEGORIES,
	type PlanPosition,
	PLAN_POSITIONS,
	fieldGoals,
	productionScore,
	type Person,
	type TeamTotals,
	rankTeams,
	type SeasonSim,
	playedGames,
	buildStandings,
} from "@fne/college";
import { loadSeasonInput, simulateSeason } from "./season.ts";
import { buildWorld } from "./world.ts";

type Totals = Map<number, Record<string, number>>;

const LID = 7815;
const SEASON = 2026;
const LEAGUE_SEED = 815;
const SEEDS = PROGRAMS.slice(0, 8);
const PID_STRIDE = 100;
const SHOWN = 3;
const POY_POSITIONS = ["QB", "RB", "WR"];
const NATIONAL_TYPE = "All-America First Team";
const CONFERENCE_TYPE = "All-Conference First Team";
const GROUP_AWARDS = [
	"Best Quarterback",
	"Best Running Back",
	"Best Receiver",
	"Best Offensive Lineman",
	"Best Defensive Lineman",
	"Best Linebacker",
	"Best Defensive Back",
	"Best Kicker",
	"Best Punter",
];

const TEAMS = [
	teamOf(0, undefined, { conference: "East" }),
	teamOf(1, undefined, { conference: "East" }),
	teamOf(2, undefined, { conference: "West" }),
	teamOf(3, undefined, { conference: "West" }),
];

const standing = (ctid: number, won: number) =>
	standingOf(ctid, won, 12 - won, 0, 0, won * 30, (12 - won) * 30);

const STANDINGS = [
	standing(0, 11),
	standing(1, 6),
	standing(2, 5),
	standing(3, 1),
];

const RANKING: CollegeRanking = { week: 12, teams: [{ ctid: 0, rating: 12 }] };

const person = (ctid: number, index: number, pos: PlanPosition): Person => ({
	pid: ctid * PID_STRIDE + index,
	name: `Player ${ctid}-${index}`,
	pos,
	ctid,
});

const STATS_BY_POSITION: Record<PlanPosition, Record<string, number>> = {
	QB: { gs: 12, pss: 300, pssCmp: 190, pssYds: 2500, pssTD: 20, pssInt: 8 },
	RB: { gs: 12, rus: 200, rusYds: 900, rusTD: 8, rec: 20, recYds: 150 },
	WR: { gs: 12, rec: 50, recYds: 700, recTD: 5 },
	TE: { gs: 12, rec: 30, recYds: 350, recTD: 3 },
	OL: { gs: 12 },
	DL: { gs: 12, defTckSolo: 25, defTckAst: 15, defSk: 5 },
	LB: { gs: 12, defTckSolo: 50, defTckAst: 30, defSk: 3, defInt: 1 },
	CB: { gs: 12, defTckSolo: 30, defTckAst: 10, defInt: 3, defPssDef: 8 },
	S: { gs: 12, defTckSolo: 40, defTckAst: 15, defInt: 2, defPssDef: 5 },
	K: { gs: 12, fg20: 6, fg30: 9, fga20: 6, fga30: 12, xp: 35, xpa: 36 },
	P: { gs: 12, pnt: 50, pntYds: 2100, pntIn20: 15 },
};

const MAIN_STAT: Record<PlanPosition, string> = {
	QB: "pssYds",
	RB: "rusYds",
	WR: "recYds",
	TE: "recYds",
	OL: "gs",
	DL: "defSk",
	LB: "defTckSolo",
	CB: "defInt",
	S: "defPssDef",
	K: "fg30",
	P: "pntIn20",
};

const grow = (stats: Record<string, number>, index: number) =>
	Object.fromEntries(
		Object.entries(stats).map(([key, value]) => [
			key,
			key === "gs" ? value : value + index,
		]),
	);

const fullRoster = (ctids: number[]) => {
	const people: Person[] = [];
	const totals: Totals = new Map();
	for (const ctid of ctids) {
		for (const pos of PLAN_POSITIONS) {
			for (let index = 0; index < STARTERS[pos] + 1; index++) {
				const p = person(ctid, people.length, pos);
				people.push(p);
				totals.set(p.pid, grow(STATS_BY_POSITION[pos], index + ctid));
			}
		}
	}
	return { people, totals };
};

const awardsOf = (people: Person[], totals: Totals) =>
	buildAwards({
		people,
		totals,
		teams: TEAMS,
		standings: STANDINGS,
		ranking: RANKING,
	});

const teamTotals = (overrides: Partial<TeamTotals>): TeamTotals => ({
	games: 12,
	won: 6,
	pf: 300,
	pa: 300,
	rusYds: 1800,
	pssYds: 2400,
	sacksAllowed: 20,
	pssAtt: 360,
	rus: 400,
	...overrides,
});

test("the passing yards leaders come in order and no more than the count", () => {
	const { people, totals } = fullRoster([0, 1]);
	const passers = people.filter((p) => p.pos === "QB");
	for (const [index, p] of passers.entries()) {
		totals.get(p.pid)!.pssYds = 1000 + index * 10;
	}
	const leaders = buildLeaders(totals, people, 2);
	const list = leaders.find((l) => l.category === "Passing Yards")!;
	assert.lengthOf(list.players, 2);
	assert.isAtLeast(list.players[0]!.value, list.players[1]!.value);
	const best = Math.max(...passers.map((p) => totals.get(p.pid)!.pssYds!));
	assert.strictEqual(list.players[0]!.value, best);
	assert.lengthOf(leaders, LEADER_CATEGORIES.length);
});

test("the leader lists default to ten players", () => {
	const { people, totals } = fullRoster([0, 1, 2, 3]);
	const list = buildLeaders(totals, people).find(
		(l) => l.category === "Passing Yards",
	)!;
	assert.lengthOf(list.players, 8);
	const tackles = buildLeaders(totals, people).find(
		(l) => l.category === "Tackles",
	)!;
	assert.lengthOf(tackles.players, 10);
});

test("tackles add the solo and the assisted", () => {
	const people = [person(0, 1, "LB"), person(0, 2, "LB")];
	const totals: Totals = new Map([
		[1, { defTckSolo: 40, defTckAst: 5 }],
		[2, { defTckSolo: 30, defTckAst: 20 }],
	]);
	const list = buildLeaders(totals, people).find(
		(l) => l.category === "Tackles",
	)!;
	assert.deepStrictEqual(
		list.players.map((p) => [p.pid, p.value]),
		[
			[2, 50],
			[1, 45],
		],
	);
});

test("a quarterback on the top ranked team beats an equal one on a losing team for Player of the Year", () => {
	const strong = person(0, 1, "QB");
	const weak = person(3, 1, "QB");
	const bench = person(1, 1, "QB");
	const totals: Totals = new Map([
		[strong.pid, STATS_BY_POSITION.QB],
		[weak.pid, STATS_BY_POSITION.QB],
		[bench.pid, { gs: 1, pss: 20, pssYds: 90 }],
	]);
	const [poy] = awardsOf([weak, bench, strong], totals);
	assert.strictEqual(poy!.type, "Player of the Year");
	assert.strictEqual(poy!.pid, strong.pid);
});

test("a linebacker far above his position never takes Player of the Year from a skill player", () => {
	const { people, totals } = fullRoster([0, 1, 2, 3]);
	const star = people.find((p) => p.pos === "LB" && p.ctid === 0)!;
	totals.set(star.pid, {
		gs: 12,
		defTckSolo: 150,
		defTckAst: 60,
		defSk: 14,
		defInt: 5,
		defPssDef: 12,
	});
	const awards = awardsOf(people, totals);
	assert.include(POY_POSITIONS, awards[0]!.pos);
	const linebacker = awards.find((a) => a.type === "Best Linebacker");
	assert.strictEqual(linebacker!.pid, star.pid);
});

test("the All-America team fields the starter shape with no player twice", () => {
	const { people, totals } = fullRoster([0, 1, 2, 3]);
	const national = awardsOf(people, totals).filter(
		(a) => a.type === NATIONAL_TYPE,
	);
	assert.lengthOf(national, 24);
	assert.lengthOf(new Set(national.map((a) => a.pid)), 24);
	for (const pos of PLAN_POSITIONS) {
		assert.strictEqual(
			national.filter((a) => a.pos === pos).length,
			STARTERS[pos],
		);
	}
});

test("each conference gets a team of its own players", () => {
	const { people, totals } = fullRoster([0, 1, 2, 3]);
	const picks = awardsOf(people, totals).filter(
		(a) => a.type === CONFERENCE_TYPE,
	);
	for (const conference of ["East", "West"]) {
		const members = picks.filter((a) => a.conference === conference);
		assert.lengthOf(members, 24);
		assert.lengthOf(new Set(members.map((a) => a.pid)), 24);
		for (const a of members) {
			assert.strictEqual(
				TEAMS.find((t) => t.ctid === a.ctid)!.conference,
				conference,
			);
		}
	}
	assert.lengthOf(picks, 48);
});

test("the awards come in the order of the list", () => {
	const { people, totals } = fullRoster([0, 1, 2, 3]);
	const types = awardsOf(people, totals).map((a) => a.type);
	const firstOfEach = [...new Set(types)];
	assert.deepStrictEqual(firstOfEach, [
		"Player of the Year",
		...GROUP_AWARDS,
		NATIONAL_TYPE,
		CONFERENCE_TYPE,
	]);
});

test("every award and leader carries the name and the team of the player", () => {
	const { people, totals } = fullRoster([0, 1, 2, 3]);
	const byPid = new Map(people.map((p) => [p.pid, p]));
	const entries = [
		...awardsOf(people, totals),
		...buildLeaders(totals, people).flatMap((l) => l.players),
	];
	assert.isAbove(entries.length, 0);
	for (const entry of entries) {
		const source = byPid.get(entry.pid)!;
		assert.isAbove(entry.name.length, 0);
		assert.strictEqual(entry.name, source.name);
		assert.strictEqual(entry.pos, source.pos);
		assert.strictEqual(entry.ctid, source.ctid);
	}
});

test("a lineman of the best rushing team outscores one of the worst with equal starts", () => {
	const best = teamTotals({ rusYds: 2400, sacksAllowed: 10 });
	const worst = teamTotals({ rusYds: 1200, sacksAllowed: 40 });
	const totals = { gs: 12 };
	assert.isAbove(
		productionScore("OL", totals, best),
		productionScore("OL", totals, worst),
	);
});

test("a kicker's field goals count from every distance, and his misses cost him", () => {
	const kicks = {
		fg0: 1,
		fg20: 2,
		fg30: 3,
		fg40: 2,
		fg50: 1,
		fga0: 1,
		fga20: 2,
		fga30: 4,
		fga40: 3,
		fga50: 2,
	};
	assert.deepStrictEqual(fieldGoals(kicks), { made: 9, tried: 12 });
	assert.deepStrictEqual(fieldGoals({}), { made: 0, tried: 0 });
	const team = teamTotals({});
	assert.strictEqual(productionScore("K", kicks, team), 9);
	assert.isAbove(
		productionScore("K", kicks, team),
		productionScore("K", { ...kicks, fg50: 0 }, team),
	);
});

test("a lineman who starts more games scores higher on the same team", () => {
	const same = teamTotals({});
	assert.isAbove(
		productionScore("OL", { gs: 12 }, same),
		productionScore("OL", { gs: 6 }, same),
	);
});

test("a running back with more yards and touchdowns on the same carries never scores lower", () => {
	const base = { gs: 12, rus: 200, rusYds: 800, rusTD: 6 };
	const more = { ...base, rusYds: 1000, rusTD: 9 };
	const team = teamTotals({});
	assert.isAbove(
		productionScore("RB", more, team),
		productionScore("RB", base, team),
	);
});

test("within every position more of the main production never scores lower", () => {
	const team = teamTotals({});
	for (const pos of PLAN_POSITIONS.filter((p) => p !== "OL")) {
		const base = STATS_BY_POSITION[pos];
		const more = { ...base, [MAIN_STAT[pos]]: base[MAIN_STAT[pos]]! + SHOWN };
		assert.isAtLeast(
			productionScore(pos, more, team),
			productionScore(pos, base, team),
			pos,
		);
	}
});

test("a position with fewer players than starters does not crash", () => {
	const people = [person(0, 1, "QB"), person(0, 2, "OL"), person(1, 3, "OL")];
	const totals: Totals = new Map(
		people.map((p) => [p.pid, STATS_BY_POSITION[p.pos]]),
	);
	const awards = awardsOf(people, totals);
	const national = awards.filter((a) => a.type === NATIONAL_TYPE);
	assert.deepStrictEqual(
		national.map((a) => a.pid).sort((a, b) => a - b),
		[1, 2, 103],
	);
	assert.isUndefined(awards.find((a) => a.type === "Best Kicker"));
});

test("the same people in another order give the same awards", () => {
	const { people, totals } = fullRoster([0, 1, 2, 3]);
	const forward = awardsOf(people, totals);
	assert.deepStrictEqual(awardsOf([...people].reverse(), totals), forward);
});

test("a tie goes to the lower pid", () => {
	const a = person(0, 5, "QB");
	const b = person(0, 4, "QB");
	const totals: Totals = new Map([
		[a.pid, STATS_BY_POSITION.QB],
		[b.pid, STATS_BY_POSITION.QB],
	]);
	const best = awardsOf([a, b], totals).find(
		(x) => x.type === "Best Quarterback",
	);
	assert.strictEqual(best!.pid, b.pid);
});

describe("a simulated season", () => {
	let sim: SeasonSim;
	let people: Person[];
	let teams: CollegeTeam[];

	beforeAll(async () => {
		await openFakeLeague(LID);
		local.playerBioInfo = await loadNames();
		g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
		await buildWorld(SEASON, SEEDS);
		await commitPending();
		const input = await loadSeasonInput(SEASON);
		sim = simulateSeason(input);
		teams = input.teams;
		people = input.players.map((p) => ({
			pid: p.pid,
			name: `${p.firstName} ${p.lastName}`,
			pos: p.ratings.at(-1)!.pos as PlanPosition,
			ctid: p.collegeCareer!.ctid,
		}));
	});

	afterAll(() => {
		discardPending();
		closeFakeLeague();
	});

	test("a simulated season gives every award, with a quarterback, running back or receiver as Player of the Year", () => {
		const games = playedGames(sim.weeks);
		const awards = buildAwards({
			people,
			totals: sim.totals,
			teams,
			standings: buildStandings(teams, games),
			ranking: rankTeams(teams, games, sim.weeks.length),
		});
		const types = new Set(awards.map((a) => a.type));
		for (const type of [
			"Player of the Year",
			...GROUP_AWARDS,
			NATIONAL_TYPE,
			CONFERENCE_TYPE,
		]) {
			assert.isTrue(types.has(type), type);
		}
		assert.include(POY_POSITIONS, awards[0]!.pos);
		for (const award of awards) {
			assert.isTrue(Number.isFinite(award.value), award.type);
		}
	});
});
