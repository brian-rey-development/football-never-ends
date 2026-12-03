import { describe, expect, test } from "vitest";
import type {
	CollegeCareer,
	CollegeSeasonRow,
	CollegeTeam,
} from "@fne/college";
import {
	programNamed,
	shapeCollegeCareer,
	type CollegeSource,
} from "./college.ts";

const FORBIDDEN_KEYS = new Set(["ovr", "pot", "ratings", "skills"]);
const INTAKE = 2024;

const teamOf = (ctid: number, abbrev: string, name: string): CollegeTeam =>
	({ ctid, abbrev, name }) as CollegeTeam;

const TEAMS = [teamOf(3, "ALA", "Alabama"), teamOf(8, "XYZ", "Xyz State")];

const seasonRow = (
	season: number,
	stats: Record<string, number>,
	rest: Partial<CollegeSeasonRow> = {},
): CollegeSeasonRow => ({
	season,
	ctid: 3,
	gp: 12,
	gs: 10,
	stats,
	age: 20,
	sos: 0,
	share: 0.5,
	adjusted: 5,
	injuries: [],
	...rest,
});

const careerOf = (rest: Partial<CollegeCareer> = {}): CollegeCareer => ({
	ctid: 3,
	intakeSeason: INTAKE,
	seasonsPlayed: 2,
	redshirted: false,
	stars: 4,
	transfers: [],
	seasons: [
		seasonRow(2024, { pssYds: 2100, pssTD: 14, pssInt: 6 }),
		seasonRow(2025, { pssYds: 3200, pssTD: 28, pssInt: 5 }),
	],
	awards: [],
	...rest,
});

const playerOf = (
	pos: string,
	collegeCareer: CollegeCareer | undefined,
	college = "Alabama",
): CollegeSource => ({
	college,
	collegeCareer,
	ratings: [{ pos }],
});

const walkKeys = (value: unknown): string[] => {
	if (Array.isArray(value)) {
		return value.flatMap(walkKeys);
	}
	if (value && typeof value === "object") {
		return Object.entries(value).flatMap(([key, inner]) => [
			key,
			...walkKeys(inner),
		]);
	}
	return [];
};

describe("shapeCollegeCareer", () => {
	test("a player without a college career has no college part", () => {
		expect(
			shapeCollegeCareer(playerOf("QB", undefined), TEAMS),
		).toBeUndefined();
	});

	test("a career without a season row has no college part", () => {
		const empty = careerOf({ seasons: [] });
		expect(shapeCollegeCareer(playerOf("QB", empty), TEAMS)).toBeUndefined();
	});

	test("the program of each season is resolved with its mark", () => {
		const moved = careerOf({
			seasons: [
				seasonRow(2024, { pssYds: 1 }),
				seasonRow(2025, { pssYds: 2 }, { ctid: 8 }),
			],
		});
		const shape = shapeCollegeCareer(playerOf("QB", moved), TEAMS)!;
		expect(shape.seasons.map((row) => row.program.name)).toEqual([
			"Alabama",
			"Xyz State",
		]);
		expect(shape.seasons[0]!.program).toMatchObject({
			abbrev: "ALA",
			logo: "/img/college/ALA.png",
		});
		expect(shape.seasons[1]!.program.logo).toBeUndefined();
	});

	test("a program that no longer exists falls back to the college text", () => {
		const shape = shapeCollegeCareer(playerOf("QB", careerOf()), [])!;
		expect(shape.seasons[0]!.program).toEqual({
			name: "Alabama",
			abbrev: undefined,
			logo: undefined,
			color: undefined,
		});
	});

	test("the season a player first plays for a new program names the program he left", () => {
		const moved = careerOf({
			ctid: 8,
			transfers: [{ season: 2025, fromCtid: 3, toCtid: 8 }],
			seasons: [
				seasonRow(2024, { pssYds: 1 }),
				seasonRow(2025, { pssYds: 2 }, { ctid: 8 }),
			],
		});
		const shape = shapeCollegeCareer(
			playerOf("QB", moved, "Xyz State"),
			TEAMS,
		)!;
		expect(shape.seasons[0]!.transferredFrom).toBeUndefined();
		expect(shape.seasons[1]!.transferredFrom).toMatchObject({
			name: "Alabama",
			abbrev: "ALA",
			logo: "/img/college/ALA.png",
		});
	});

	test("a career without a transfer has no season that names a program he left", () => {
		const shape = shapeCollegeCareer(playerOf("QB", careerOf()), TEAMS)!;
		expect(shape.seasons.map((row) => row.transferredFrom)).toEqual([
			undefined,
			undefined,
		]);
	});

	test("a program he left that no longer exists is not replaced by his current college", () => {
		const moved = careerOf({
			transfers: [{ season: 2025, fromCtid: 99, toCtid: 8 }],
		});
		const shape = shapeCollegeCareer(
			playerOf("QB", moved, "Xyz State"),
			TEAMS,
		)!;
		expect(shape.seasons[1]!.transferredFrom).toEqual({
			name: "Unknown program",
			abbrev: undefined,
			logo: undefined,
			color: undefined,
		});
	});

	test("the recruit stars are a count", () => {
		expect(shapeCollegeCareer(playerOf("QB", careerOf()), TEAMS)!.stars).toBe(
			4,
		);
	});

	test("seasons run oldest first with the class of each", () => {
		const shape = shapeCollegeCareer(playerOf("QB", careerOf()), TEAMS)!;
		expect(shape.seasons.map((row) => [row.season, row.classLabel])).toEqual([
			[2024, "Freshman"],
			[2025, "Sophomore"],
		]);
	});

	test("a redshirt prefixes the class and the redshirt year is not counted", () => {
		const shirt = careerOf({
			redshirted: true,
			seasons: [
				seasonRow(2025, { pssYds: 10 }),
				seasonRow(2026, { pssYds: 20 }),
			],
		});
		const shape = shapeCollegeCareer(playerOf("QB", shirt), TEAMS)!;
		expect(shape.seasons.map((row) => row.classLabel)).toEqual([
			"RS Freshman",
			"RS Sophomore",
		]);
	});

	test("the redshirt year itself reads as a freshman year, and the tag begins the season after", () => {
		const shirt = careerOf({
			redshirted: true,
			seasons: [seasonRow(2024, {}), seasonRow(2025, { pssYds: 10 })],
		});
		const shape = shapeCollegeCareer(playerOf("QB", shirt), TEAMS)!;
		expect(shape.seasons.map((row) => row.classLabel)).toEqual([
			"Freshman",
			"RS Freshman",
		]);
	});

	test("games played and started come from the season row", () => {
		const row = shapeCollegeCareer(playerOf("QB", careerOf()), TEAMS)!
			.seasons[0]!;
		expect([row.gp, row.gs]).toEqual([12, 10]);
	});

	test("a quarterback line is passing yards, touchdowns and interceptions", () => {
		const row = shapeCollegeCareer(playerOf("QB", careerOf()), TEAMS)!
			.seasons[0]!;
		expect(row.line).toEqual([
			{ value: "2,100", unit: "yds" },
			{ value: "14", unit: "TD" },
			{ value: "6", unit: "int" },
		]);
	});

	test("a kicker line sums the field goals of every distance", () => {
		const kicker = careerOf({
			seasons: [
				seasonRow(2024, {
					fg0: 2,
					fg20: 5,
					fg30: 4,
					fga0: 2,
					fga20: 6,
					fga30: 5,
					xp: 31,
				}),
			],
		});
		const row = shapeCollegeCareer(playerOf("K", kicker), TEAMS)!.seasons[0]!;
		expect(row.line).toEqual([
			{ value: "11", unit: "FG" },
			{ value: "13", unit: "FGA" },
			{ value: "31", unit: "XP" },
		]);
	});

	test("a lineman has no stat line and a punter has an average", () => {
		const punts = careerOf({
			seasons: [seasonRow(2024, { pnt: 40, pntYds: 1700 })],
		});
		expect(
			shapeCollegeCareer(playerOf("OL", careerOf()), TEAMS)!.seasons[0]!.line,
		).toEqual([]);
		expect(
			shapeCollegeCareer(playerOf("P", punts), TEAMS)!.seasons[0]!.line,
		).toEqual([
			{ value: "40", unit: "punts" },
			{ value: "1,700", unit: "yds" },
			{ value: "42.5", unit: "avg" },
		]);
	});

	test("awards sit on the season they were won", () => {
		const honored = careerOf({
			awards: [
				{ season: 2025, type: "All-American" },
				{ season: 2024, type: "Freshman of the Year" },
				{ season: 2025, type: "Conference Player of the Year" },
			],
		});
		const shape = shapeCollegeCareer(playerOf("QB", honored), TEAMS)!;
		expect(shape.seasons.map((row) => row.awards)).toEqual([
			["Freshman of the Year"],
			["All-American", "Conference Player of the Year"],
		]);
	});

	test("the shape never holds a rating of his college years", () => {
		const ratings = [{ pos: "QB", ovr: 70, pot: 80, skills: ["pss"] }];
		const career = careerOf({ awards: [{ season: 2024, type: "A" }] });
		const shape = shapeCollegeCareer(
			{ college: "Alabama", collegeCareer: career, ratings },
			TEAMS,
		);
		const keys = walkKeys(shape);
		expect(keys.length).toBeGreaterThan(0);
		expect(keys.filter((key) => FORBIDDEN_KEYS.has(key))).toEqual([]);
	});
});

describe("programNamed", () => {
	test("a college that equals the name of a program gets its abbreviation", () => {
		expect(programNamed("Xyz State", TEAMS, true)).toEqual({
			name: "Xyz State",
			abbrev: "XYZ",
		});
	});

	test("a college that matches no program gets nothing", () => {
		expect(programNamed("Nowhere Tech", TEAMS, true)).toBeUndefined();
	});

	test("a name that differs only in case gets nothing", () => {
		expect(programNamed("alabama", TEAMS, true)).toBeUndefined();
	});

	test("an empty college gets nothing", () => {
		expect(programNamed("", TEAMS, true)).toBeUndefined();
	});

	test("a league without programs gets nothing", () => {
		expect(programNamed("Alabama", [], true)).toBeUndefined();
	});

	test("with the college league off a matching college gets nothing", () => {
		expect(programNamed("Alabama", TEAMS, false)).toBeUndefined();
	});
});

describe("headline advanced figures of a college season", () => {
	const ADVANCED = {
		advGp: 12,
		pss: 380,
		drb: 400,
		drbEpa: 60,
		drbSucc: 180,
		pssTrk: 380,
		pssCmpTrk: 266,
		pssCmpExp: 247,
	};

	const metricsOf = (pos: string, stats: Record<string, number>) => {
		const career = careerOf({ seasons: [seasonRow(2025, stats)] });
		return shapeCollegeCareer(playerOf(pos, career), TEAMS)!.seasons[0]!
			.metrics;
	};

	test("a quarterback gets the first two tracked figures of his first group, as the pro page reads them", () => {
		expect(metricsOf("QB", ADVANCED)).toEqual([
			{ value: "0.15", unit: "EPA/DB" },
			{ value: "45.0%", unit: "Succ%" },
		]);
	});

	test("a season from before advanced stats were tracked has none", () => {
		expect(
			metricsOf("QB", { pss: 300, pssYds: 3000, pssCmp: 200 }),
		).toBeUndefined();
	});

	test("a position with no advanced figure that reads without the league has none", () => {
		expect(
			metricsOf("K", { advGp: 12, fgaTrk: 20, fgTrk: 18 }),
		).toBeUndefined();
	});

	test("a player who did not take part in the tracked plays has none", () => {
		expect(metricsOf("QB", { advGp: 12, pss: 0 })).toBeUndefined();
	});
});
