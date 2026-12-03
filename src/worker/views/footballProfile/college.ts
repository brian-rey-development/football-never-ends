import {
	COLLEGE_IDENTITY,
	collegeLogoURL,
} from "../../../common/collegeIdentity.ts";
import {
	formatProfileValue,
	type ProfileCollege,
	type ProfileCollegeLink,
	type ProfileCollegeProgram,
	type ProfileCollegeSeason,
	type ProfileStatPair,
	derive,
	getPositionConfig,
} from "@fne/football";
import type {
	CollegeCareer,
	CollegeSeasonRow,
	CollegeTeam,
} from "@fne/college";
import { fieldGoals } from "@fne/college";
import { classLabelAt } from "../collegeHub/classLabel.ts";
export type CollegeSource = {
	college: string;
	collegeCareer?: CollegeCareer;
	ratings: readonly { pos: string; season?: number }[];
};

type Stats = Readonly<Record<string, number>>;
type StatSpec = { unit: string; of: (stats: Stats) => number };

const UNKNOWN_PROGRAM = "Unknown program";
const AVERAGE_DIGITS = 1;

// Copied from LINE_BY_POSITION in views/collegeProgramPage/leaders.ts, which owns the roster tables
const stat = (key: string, unit: string): StatSpec => ({
	unit,
	of: (stats) => stats[key] ?? 0,
});

const TACKLES: StatSpec = {
	unit: "tkl",
	of: (stats) => (stats.defTckSolo ?? 0) + (stats.defTckAst ?? 0),
};

const PUNT_AVERAGE: StatSpec = {
	unit: "avg",
	of: (stats) => (stats.pnt ? (stats.pntYds ?? 0) / stats.pnt : 0),
};

const PASSING = [
	stat("pssYds", "yds"),
	stat("pssTD", "TD"),
	stat("pssInt", "int"),
];
const RUSHING = [
	stat("rus", "car"),
	stat("rusYds", "yds"),
	stat("rusTD", "TD"),
];
const RECEIVING = [
	stat("rec", "rec"),
	stat("recYds", "yds"),
	stat("recTD", "TD"),
];
const FRONT_SEVEN = [
	TACKLES,
	stat("defTckLoss", "TFL"),
	stat("defSk", "sacks"),
];
const SECONDARY = [TACKLES, stat("defInt", "int"), stat("defPssDef", "PD")];

const LINE_BY_POSITION: Record<string, StatSpec[]> = {
	QB: PASSING,
	RB: RUSHING,
	WR: RECEIVING,
	TE: RECEIVING,
	OL: [],
	DL: FRONT_SEVEN,
	LB: FRONT_SEVEN,
	CB: SECONDARY,
	S: SECONDARY,
	K: [
		{ unit: "FG", of: (stats) => fieldGoals(stats).made },
		{ unit: "FGA", of: (stats) => fieldGoals(stats).tried },
		stat("xp", "XP"),
	],
	P: [stat("pnt", "punts"), stat("pntYds", "yds"), PUNT_AVERAGE],
};

const formatStat = (value: number) =>
	Number.isInteger(value)
		? value.toLocaleString("en-US")
		: value.toFixed(AVERAGE_DIGITS);

export const lineOf = (
	pos: string | undefined,
	stats: Stats,
): ProfileStatPair[] =>
	(LINE_BY_POSITION[pos ?? ""] ?? []).map((spec) => ({
		value: formatStat(spec.of(stats)),
		unit: spec.unit,
	}));

// Two figures fit a season row beside its box line without the table scrolling
const HEADLINE_COUNT = 2;
const NO_CONTEXT = { team: {}, league: {} };

// The figures that read from the player's own line and need no pool, so an old season can show them without keeping its league
const headlineMetrics = (
	pos: string | undefined,
	stats: Stats,
): ProfileStatPair[] | undefined => {
	const config = pos ? getPositionConfig(pos) : undefined;
	const totals = derive(stats);
	if (!config || (stats.advGp ?? 0) <= 0 || config.volume(totals) <= 0) {
		return undefined;
	}
	const shown = config.groups
		.flatMap(([, defs]) => defs)
		.filter((def) => def.tracked && !def.needsContext)
		.slice(0, HEADLINE_COUNT);
	return shown.length === 0
		? undefined
		: shown.map((def) => ({
				value: formatProfileValue(def.value(totals, NO_CONTEXT), def.format),
				unit: def.short,
			}));
};

const programOf = (
	ctid: number,
	teams: readonly CollegeTeam[],
	college: string,
): ProfileCollegeProgram => {
	const team = teams.find((t) => t.ctid === ctid);
	if (!team) {
		return {
			name: college || UNKNOWN_PROGRAM,
			abbrev: undefined,
			logo: undefined,
			color: undefined,
		};
	}
	return {
		name: team.name,
		abbrev: team.abbrev,
		logo: collegeLogoURL(team.abbrev),
		color: COLLEGE_IDENTITY[team.abbrev]?.color,
	};
};

const positionIn = (ratings: CollegeSource["ratings"], season: number) =>
	(ratings.find((r) => r.season === season) ?? ratings.at(-1))?.pos;

const transferredFromOf = (
	row: CollegeSeasonRow,
	career: CollegeCareer,
	teams: readonly CollegeTeam[],
): ProfileCollegeProgram | undefined => {
	const move = career.transfers.find((t) => t.season === row.season);
	return move && programOf(move.fromCtid, teams, "");
};

const seasonOf = (
	row: CollegeSeasonRow,
	source: CollegeSource,
	career: CollegeCareer,
	teams: readonly CollegeTeam[],
): ProfileCollegeSeason => ({
	season: row.season,
	program: programOf(row.ctid, teams, source.college),
	classLabel: classLabelAt(career, row.season),
	transferredFrom: transferredFromOf(row, career, teams),
	gp: row.gp,
	gs: row.gs,
	line: lineOf(positionIn(source.ratings, row.season), row.stats),
	metrics: headlineMetrics(positionIn(source.ratings, row.season), row.stats),
	awards: career.awards
		.filter((award) => award.season === row.season)
		.map((award) => award.type),
});

export const shapeCollegeCareer = (
	source: CollegeSource,
	teams: readonly CollegeTeam[],
): ProfileCollege | undefined => {
	const career = source.collegeCareer;
	if (!career || career.seasons.length === 0) {
		return undefined;
	}
	const rows = [...career.seasons].sort((a, b) => a.season - b.season);
	return {
		stars: career.stars,
		seasons: rows.map((row) => seasonOf(row, source, career, teams)),
	};
};

export const programNamed = (
	collegeName: string,
	teams: readonly CollegeTeam[],
	enabled: boolean,
): ProfileCollegeLink | undefined => {
	const team =
		enabled && collegeName
			? teams.find((t) => t.name === collegeName)
			: undefined;
	return team && { name: team.name, abbrev: team.abbrev };
};
