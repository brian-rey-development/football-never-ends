import type { CollegeAward, CollegeSeason } from "@fne/college";
import type { SeasonFacts } from "../../core/college/index.ts";
import { fieldGoals } from "@fne/college";
import { lookup, programOf, type Teams } from "./shared.ts";
import type { AwardRow, StatPart } from "./types.ts";

const PLAYER_OF_THE_YEAR = "Player of the Year";
const POSITION_AWARD_PREFIX = "Best ";

type Sums = Record<string, number>;

const stat = (sums: Sums, key: string) => sums[key] ?? 0;
const tackles = (sums: Sums) =>
	stat(sums, "defTckSolo") + stat(sums, "defTckAst");
const part = (value: number, unit: string, digits?: number): StatPart => ({
	value,
	unit,
	...(digits === undefined ? {} : { digits }),
});

const perPunt = (sums: Sums) =>
	stat(sums, "pnt") > 0 ? stat(sums, "pntYds") / stat(sums, "pnt") : 0;

const passer = (s: Sums) => [
	part(stat(s, "pssYds"), "yds"),
	part(stat(s, "pssTD"), "TD"),
	part(stat(s, "pssInt"), "int"),
];
const rusher = (s: Sums) => [
	part(stat(s, "rus"), "car"),
	part(stat(s, "rusYds"), "yds"),
	part(stat(s, "rusTD"), "TD"),
];
const receiver = (s: Sums) => [
	part(stat(s, "rec"), "rec"),
	part(stat(s, "recYds"), "yds"),
	part(stat(s, "recTD"), "TD"),
];
const defensiveBack = (s: Sums) => [
	part(tackles(s), "tkl"),
	part(stat(s, "defInt"), "int"),
	part(stat(s, "defPssDef"), "PD"),
];

const LINE_BY_POSITION: Record<string, (sums: Sums) => StatPart[]> = {
	QB: passer,
	RB: rusher,
	WR: receiver,
	TE: receiver,
	OL: (s) => [part(stat(s, "gs"), "starts")],
	DL: (s) => [part(tackles(s), "tkl"), part(stat(s, "defSk"), "sacks", 1)],
	LB: (s) => [part(tackles(s), "tkl"), part(stat(s, "defTckLoss"), "TFL")],
	CB: defensiveBack,
	S: defensiveBack,
	K: (s) => [part(fieldGoals(s).made, "FGM"), part(fieldGoals(s).tried, "FGA")],
	P: (s) => [part(stat(s, "pnt"), "punts"), part(perPunt(s), "avg", 1)],
};

const lineOf = (award: CollegeAward, facts: SeasonFacts | undefined) => {
	const sums = facts?.players.get(award.pid)?.stats;
	const line = LINE_BY_POSITION[award.pos];
	return sums && line ? line(sums) : [];
};

const isPlainAward = (award: CollegeAward) =>
	award.type === PLAYER_OF_THE_YEAR ||
	award.type.startsWith(POSITION_AWARD_PREFIX);

export const shapeAwards = (
	teams: Teams,
	doc: CollegeSeason,
	facts: SeasonFacts | undefined,
): AwardRow[] | undefined => {
	if (!doc.awards) {
		return undefined;
	}
	const byCtid = lookup(teams);
	return doc.awards.filter(isPlainAward).map((award) => ({
		type: award.type,
		name: award.name,
		pos: award.pos,
		program: programOf(byCtid, award.ctid),
		line: lineOf(award, facts),
	}));
};
