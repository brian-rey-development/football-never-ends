import { describe, expect, test } from "vitest";
import type { SummaryDrive } from "@fne/football";
import type { Game } from "../../../common/types/game.ts";
import { drivesByTeam, driveOutcomeRows, pointsByStartRows } from "./drives.ts";
import { pickSelected } from "./compareTab.ts";
import { gameControl, gameDrives, gameRows } from "./gamesTab.ts";
import { qualified } from "./playersTab.ts";
import { rankAmong } from "./rank.ts";
import {
	CLASSIC_METRICS,
	defenseView,
	TEAM_METRIC,
	UNIT_METRICS,
	unitRows,
	valueOf,
} from "./teamMetrics.ts";
import { weekOfDay, weekRows } from "./weeks.ts";

const drive = (
	t: 0 | 1,
	start: number,
	result: SummaryDrive[5],
): SummaryDrive => [t, start, 5, 30, 120, result];

const game = (
	gid: number,
	day: number,
	home: { tid: number; pts: number; epa: number; plays: number },
	away: { tid: number; pts: number; epa: number; plays: number },
	drives: SummaryDrive[] = [],
): Game => {
	const side = ({ tid, pts, epa, plays }: typeof home) => ({
		tid,
		pts,
		players: [],
		drb: plays,
		rusPly: 0,
		drbEpa: epa,
		rusEpa: 0,
	});
	return {
		gid,
		day,
		att: 0,
		season: 2025,
		overtimes: 0,
		teams: [side(home), side(away)],
		won: { tid: home.pts >= away.pts ? home.tid : away.tid, pts: 0 },
		lost: { tid: home.pts >= away.pts ? away.tid : home.tid, pts: 0 },
		matchSummary: { v: 1, wp: [], drives },
	};
};

describe("rankAmong", () => {
	test("ranks the best value first and orients the percentile", () => {
		expect(rankAmong(0.2, [0.1, 0.2, -0.1, 0], false)).toEqual({
			value: 0.2,
			rank: 1,
			percentile: 88,
			median: 0.05,
		});
		expect(rankAmong(0.2, [0.1, 0.2, -0.1, 0], true).rank).toBe(4);
	});
});

describe("team metrics", () => {
	test("the defense reads the opponent counters as its own", () => {
		expect(defenseView({ drb: 10, oppDrb: 12, oppDrbEpa: -3 })).toEqual({
			drb: 12,
			drbEpa: -3,
		});
	});

	test("defense ranks lower allowed values first", () => {
		const teams = [
			{ tid: 0, totals: { drb: 10, drbEpa: 2, oppDrb: 10, oppDrbEpa: -1 } },
			{ tid: 1, totals: { drb: 10, drbEpa: 1, oppDrb: 10, oppDrbEpa: 1 } },
		];
		const epa = unitRows(0, teams).find((row) => row.metric.key === "epaPlay");
		expect(epa?.offense.rank).toBe(1);
		expect(epa?.defense.rank).toBe(1);
		expect(epa?.defense.value).toBeCloseTo(-0.1);
		expect(UNIT_METRICS.length).toBe(10);
	});
});

describe("box score units for a season without tracking", () => {
	const untracked = (pss: number, pssYds: number, oppPssYds: number) => ({
		pss,
		pssYds,
		rus: 0,
		rusYds: 0,
		oppPss: 10,
		oppPssYds,
		oppRus: 0,
		oppRusYds: 0,
	});

	test("ranks yards per play without any advanced counter", () => {
		const teams = [
			{ tid: 0, totals: untracked(10, 80, 40) },
			{ tid: 1, totals: untracked(10, 50, 70) },
		];
		const rows = unitRows(0, teams, CLASSIC_METRICS);
		const ypp = rows.find((row) => row.metric.key === "ydsPerPlay");
		expect(ypp?.offense.value).toBeCloseTo(8);
		expect(ypp?.offense.rank).toBe(1);
		expect(ypp?.defense.value).toBeCloseTo(4);
		expect(ypp?.defense.rank).toBe(1);
	});

	test("reads nothing that only tracked seasons record", () => {
		const tracked = new Set(["drb", "drbEpa", "rusPly", "rusEpa", "advGp"]);
		const reads = new Set<string>();
		const spy = new Proxy({} as Record<string, number>, {
			get: (_, key) => {
				reads.add(String(key));
				return 1;
			},
		});
		for (const def of CLASSIC_METRICS) {
			valueOf(def, spy);
		}
		expect([...reads].filter((key) => tracked.has(key))).toEqual([]);
	});
});

describe("drives", () => {
	const games = [
		game(
			1,
			1,
			{ tid: 5, pts: 10, epa: 2, plays: 20 },
			{ tid: 6, pts: 3, epa: -1, plays: 20 },
			[
				drive(0, 25, "Touchdown"),
				drive(1, 30, "Punt"),
				drive(0, 85, "Field goal"),
				drive(1, 50, "Interception"),
				drive(0, 10, "In progress"),
			],
		),
	];

	test("drives are split by the team on offense and the team defending", () => {
		const byTeam = drivesByTeam(games);
		expect(byTeam.get(5)?.offense.length).toBe(2);
		expect(byTeam.get(5)?.defense.length).toBe(2);
		expect(byTeam.get(6)?.offense.map((d) => d[5])).toEqual([
			"Punt",
			"Interception",
		]);
	});

	test("outcome shares sum to one for each side", () => {
		const rows = driveOutcomeRows(5, drivesByTeam(games));
		const sum = (side: "offense" | "defense") =>
			rows.reduce((total, row) => total + row[side], 0);
		expect(sum("offense")).toBeCloseTo(1);
		expect(sum("defense")).toBeCloseTo(1);
		expect(rows.find((row) => row.key === "td")?.offense).toBe(0.5);
	});

	test("points per drive count a touchdown as 7 and bucket the start", () => {
		const rows = pointsByStartRows(5, drivesByTeam(games));
		expect(rows.find((row) => row.key === "own21")?.offense).toBe(7);
		expect(rows.find((row) => row.key === "redZone")?.offense).toBe(3);
		expect(rows.find((row) => row.key === "own1")?.offense).toBe(0);
	});
});

describe("weekRows", () => {
	test("one row per game in day order, from the team's side", () => {
		const games = [
			game(
				2,
				2,
				{ tid: 6, pts: 21, epa: 4, plays: 40 },
				{ tid: 5, pts: 24, epa: 8, plays: 40 },
			),
			game(
				1,
				1,
				{ tid: 5, pts: 10, epa: 2, plays: 20 },
				{ tid: 7, pts: 13, epa: -1, plays: 20 },
			),
		];
		const abbrev = (tid: number) => `T${tid}`;
		expect(weekRows(5, games, abbrev, true)).toEqual([
			{
				gid: 1,
				week: 1,
				opponent: "T7",
				result: "L",
				score: "10–13",
				offense: 0.1,
				defense: -0.05,
			},
			{
				gid: 2,
				week: 2,
				opponent: "T6",
				result: "W",
				score: "24–21",
				offense: 0.2,
				defense: 0.1,
			},
		]);
	});
});

describe("qualified", () => {
	test("keeps players with at least the share of the busiest volume", () => {
		const entries = [
			{ volume: 100 },
			{ volume: 40 },
			{ volume: 39 },
			{ volume: 0 },
		];
		expect(qualified(entries, 0.4).map((e) => e.volume)).toEqual([100, 40]);
		expect(qualified([{ volume: 0 }], 0.4)).toEqual([]);
	});
});

describe("games tab", () => {
	const withWp = (g: Game, wp: number[]): Game => ({
		...g,
		matchSummary: { v: 1, wp, drives: g.matchSummary?.drives ?? [] },
	});
	const won = withWp(
		game(
			1,
			1,
			{ tid: 5, pts: 20, epa: 0, plays: 10 },
			{ tid: 6, pts: 17, epa: 0, plays: 10 },
			[drive(0, 25, "Touchdown"), drive(1, 60, "Field goal")],
		),
		[500, 200, 600, 1000],
	);
	const lost = withWp(
		game(
			2,
			2,
			{ tid: 7, pts: 30, epa: 0, plays: 10 },
			{ tid: 5, pts: 10, epa: 0, plays: 10 },
		),
		[400, 100, 900, 1000],
	);
	const abbrev = (tid: number) => ({
		tid,
		abbrev: `T${tid}`,
		region: "R",
		name: "N",
		colors: undefined,
	});

	test("win probability is read from the chosen team's side", () => {
		const rows = gameRows(5, [lost, won], abbrev);
		expect(rows.map((r) => r.gid)).toEqual([1, 2]);
		expect(rows[0]?.low).toBeCloseTo(0.2);
		expect(rows[0]?.swing).toBeCloseTo(0.4);
		expect(rows[1]?.high).toBeCloseTo(0.9);
		expect(rows[1]?.avgWp).toBeCloseTo(1.6 / 3);
		expect(rows[1]?.low).toBeCloseTo(0.1);
		expect(rows[1]?.home).toBe(false);
	});

	test("comebacks and blown leads use the win probability", () => {
		const rows = gameRows(5, [won, lost], abbrev);
		expect(gameControl(rows)).toEqual({
			oneScore: "1–0",
			comebacks: 1,
			blown: 1,
		});
	});

	test("drive time is whole seconds", () => {
		const timed = {
			...won,
			matchSummary: {
				v: 1 as const,
				wp: [],
				drives: [[0, 25, 3, 10, 70.6, "Punt"] as SummaryDrive],
			},
		};
		expect(gameDrives(timed, 5)[0]?.time).toBe("1:11");
	});

	test("drives say whose they were and where they started", () => {
		expect(gameDrives(won, 5)).toEqual([
			{
				n: 1,
				own: true,
				start: "Own 25",
				plays: 5,
				yards: 30,
				time: "2:00",
				result: "Touchdown",
			},
			{
				n: 2,
				own: false,
				start: "Opp 40",
				plays: 5,
				yards: 30,
				time: "2:00",
				result: "Field goal",
			},
		]);
	});
});

describe("compare", () => {
	const row = (pid: number, tid: number, volume: number, y: number) => ({
		pid,
		name: `P${pid}`,
		tid,
		abbrev: `T${tid}`,
		pos: "QB",
		age: 25,
		volume,
		capHit: undefined,
		values: { epaPerDropback: y },
	});
	const rows = [
		row(1, 5, 300, 0.1),
		row(2, 6, 500, 0.3),
		row(3, 5, 400, 0.0),
		row(4, 7, 200, 0.2),
	];

	test("selection keeps the asked players in order and caps at four", () => {
		expect(pickSelected("4-1-99", rows, 5, "epaPerDropback")).toEqual([4, 1]);
		expect(pickSelected("1-2-3-4-1", rows, 5, "epaPerDropback")).toEqual([
			1, 2, 3, 4,
		]);
	});

	test("with no selection it starts from the team's busiest player and the league leader", () => {
		expect(pickSelected(undefined, rows, 5, "epaPerDropback")).toEqual([3, 2]);
		expect(pickSelected(undefined, rows, 6, "epaPerDropback")).toEqual([2, 4]);
		const withPidZero = [...rows, row(0, 9, 100, -1)];
		expect(pickSelected(undefined, withPidZero, 5, "epaPerDropback")).toEqual([
			3, 2,
		]);
	});

	test("league weeks follow the order of the game days", () => {
		const games = [
			game(
				1,
				3,
				{ tid: 5, pts: 1, epa: 0, plays: 1 },
				{ tid: 6, pts: 0, epa: 0, plays: 1 },
			),
			game(
				2,
				1,
				{ tid: 7, pts: 1, epa: 0, plays: 1 },
				{ tid: 5, pts: 0, epa: 0, plays: 1 },
			),
			game(
				3,
				3,
				{ tid: 7, pts: 1, epa: 0, plays: 1 },
				{ tid: 8, pts: 0, epa: 0, plays: 1 },
			),
		];
		expect([...weekOfDay(games)]).toEqual([
			[1, 1],
			[3, 2],
		]);
	});
});

describe("review fixes", () => {
	test("sack and turnover rates count only the tracked games' sacks and turnovers", () => {
		const t = {
			gp: 10,
			advGp: 5,
			pssSk: 10,
			drb: 100,
			oppGp: 10,
			oppPssSk: 4,
			oppDrb: 100,
		};
		expect(valueOf(TEAM_METRIC.sackRate, t)).toBeCloseTo(0.05);
		expect(valueOf(TEAM_METRIC.sackRate, defenseView(t))).toBeCloseTo(0.02);
	});

	test("an untracked game leaves a gap in the weekly efficiency", () => {
		const games = [
			game(
				1,
				1,
				{ tid: 5, pts: 1, epa: 0, plays: 0 },
				{ tid: 6, pts: 0, epa: 0, plays: 0 },
			),
		];
		expect(
			weekRows(5, games, (tid) => `T${tid}`, true)[0]?.offense,
		).toBeUndefined();
	});

	test("a box score season charts yards per play, counting sacks as plays", () => {
		const side = (tid: number, pts: number) => ({
			tid,
			pts,
			pss: 8,
			pssSk: 2,
			pssYds: 70,
			pssSkYds: 10,
			rus: 10,
			rusYds: 40,
		});
		const games = [
			{ gid: 1, day: 1, playoffs: false, teams: [side(5, 21), side(7, 14)] },
		] as unknown as Game[];
		const [row] = weekRows(5, games, (tid) => `T${tid}`, false);
		expect(row?.offense).toBe(5);
		expect(row?.defense).toBe(5);
	});

	test("weeks follow the league's game days, so a skipped day keeps its number", () => {
		const games = [
			game(
				1,
				1,
				{ tid: 5, pts: 1, epa: 0, plays: 1 },
				{ tid: 6, pts: 0, epa: 0, plays: 1 },
			),
			game(
				2,
				2,
				{ tid: 7, pts: 1, epa: 0, plays: 1 },
				{ tid: 8, pts: 0, epa: 0, plays: 1 },
			),
			game(
				3,
				3,
				{ tid: 5, pts: 1, epa: 0, plays: 1 },
				{ tid: 7, pts: 0, epa: 0, plays: 1 },
			),
		];
		expect(
			weekRows(5, games, (tid) => `T${tid}`, true).map((r) => r.week),
		).toEqual([1, 3]);
		expect(
			gameRows(5, games, (tid) => ({
				tid,
				abbrev: "",
				region: "",
				name: "",
				colors: undefined,
			})).map((r) => r.week),
		).toEqual([1, 3]);
	});

	test("a comeback needs the win probability to fall in the second half, not before kickoff", () => {
		const teamOf = (tid: number) => ({
			tid,
			abbrev: "",
			region: "",
			name: "",
			colors: undefined,
		});
		const underdog = {
			...game(
				1,
				1,
				{ tid: 5, pts: 20, epa: 0, plays: 1 },
				{ tid: 6, pts: 10, epa: 0, plays: 1 },
			),
			matchSummary: {
				v: 1 as const,
				wp: [150, 300, 600, 800, 1000],
				drives: [],
			},
		};
		const rally = {
			...game(
				2,
				2,
				{ tid: 5, pts: 20, epa: 0, plays: 1 },
				{ tid: 6, pts: 17, epa: 0, plays: 1 },
			),
			matchSummary: {
				v: 1 as const,
				wp: [500, 600, 200, 700, 1000],
				drives: [],
			},
		};
		expect(gameControl(gameRows(5, [underdog], teamOf)).comebacks).toBe(0);
		expect(gameControl(gameRows(5, [rally], teamOf)).comebacks).toBe(1);
	});

	test("the one-score record keeps ties, like the header", () => {
		const teamOf = (tid: number) => ({
			tid,
			abbrev: "",
			region: "",
			name: "",
			colors: undefined,
		});
		const tie = game(
			1,
			1,
			{ tid: 5, pts: 10, epa: 0, plays: 1 },
			{ tid: 6, pts: 10, epa: 0, plays: 1 },
		);
		expect(gameControl(gameRows(5, [tie], teamOf)).oneScore).toBe("0–0–1");
	});
});
