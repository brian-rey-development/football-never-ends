import type { CollegeRoster } from "@fne/college";
import { POSITIONS } from "@fne/football";
import { COLLEGE_SEASON, teamOf } from "../../../test/fixtures/college.ts";
import type { WeekResult } from "@fne/college";
import type { RosterBio } from "./types.ts";

export const SENIOR = 4;

export const AAA = teamOf(0, "AAA", { name: "Penn State" });
export const BBB = teamOf(1, "BBB");
export const CCC = teamOf(2, "CCC");
export const DDD = teamOf(3, "DDD");
export const EEE = teamOf(4, "EEE");
export const TEAMS = [AAA, BBB, CCC, DDD, EEE];

export const stored = (
	week: number,
	games: { home: number; away: number; lines: [number, number, number][] }[],
): WeekResult => ({
	week,
	scheduled: games.map(({ home, away }) => ({
		week,
		home,
		away,
		conference: false,
	})),
	games: games.map(({ home, away, lines }) => ({
		home,
		away,
		score: [0, 0],
		injured: [],
		lines: lines.map(([ctid, pssYds, rusYds], i) => ({
			pid: ctid * 100 + i,
			ctid,
			stats: { pssYds, rusYds },
		})),
	})),
	injuries: [],
	active: [],
});

const BODY = {
	hgt: 76,
	weight: 215,
	born: { year: 2005, loc: "" },
};

export const bio = (pid: number, rest: Partial<RosterBio> = {}): RosterBio => ({
	pid,
	firstName: "Player",
	lastName: String(pid),
	collegeCareer: {
		ctid: 0,
		intakeSeason: 2024,
		seasonsPlayed: 2,
		redshirted: false,
		stars: 4,
		transfers: [],
		seasons: [],
		awards: [],
	},
	...BODY,
	...rest,
});

export const seasonRow = (season: number, stats: Record<string, number>) => ({
	season,
	ctid: 0,
	gp: stats.gp ?? 0,
	gs: 0,
	stats,
	age: 21,
	sos: 0,
	share: 0,
	adjusted: 0,
	injuries: [],
});

export const rosterOf = (
	rows: [
		pid: number,
		ctid: number,
		pos: string,
		depth: number,
		classYear: number,
		redshirt: number,
	][],
): CollegeRoster => {
	const column = (index: number) => rows.map((row) => row[index] as number);
	return {
		season: COLLEGE_SEASON,
		pid: Int32Array.from(column(0)),
		ctid: Uint8Array.from(column(1)),
		pos: Uint8Array.from(rows.map((row) => POSITIONS.indexOf(row[2] as never))),
		depth: Uint8Array.from(column(3)),
		classYear: Uint8Array.from(column(4)),
		redshirt: Uint8Array.from(column(5)),
	};
};
