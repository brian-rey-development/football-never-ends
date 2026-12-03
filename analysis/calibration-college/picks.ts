import type { RowReader } from "../calibration-football/rowReader.ts";
import type { Pick } from "./draftTargets.ts";

export const PICK_COLUMNS = [
	"season",
	"round",
	"pick",
	"gsis_id",
	"pfr_player_id",
	"position",
	"college",
	"w_av",
	"games",
	"seasons_started",
] as const;
export const BIRTH_COLUMNS = ["gsis_id", "pfr_id", "birth_date"] as const;
type PickColumn = (typeof PICK_COLUMNS)[number];
type BirthColumn = (typeof BIRTH_COLUMNS)[number];

type BirthYears = {
	byGsis: ReadonlyMap<string, number>;
	byPfr: ReadonlyMap<string, number>;
};

const YEAR_DIGITS = 4;

const birthYear = (date: string) => {
	const year = Number(date.slice(0, YEAR_DIGITS));
	return Number.isInteger(year) && year > 0 ? year : undefined;
};

const setKnown = (
	map: Map<string, number>,
	id: string | undefined,
	year: number,
) => {
	if (id !== undefined) {
		map.set(id, year);
	}
};

export const birthYears = async (
	rows:
		| Iterable<RowReader<BirthColumn>>
		| AsyncIterable<RowReader<BirthColumn>>,
): Promise<BirthYears> => {
	const byGsis = new Map<string, number>();
	const byPfr = new Map<string, number>();
	for await (const r of rows) {
		const year = birthYear(r.text("birth_date"));
		if (year !== undefined) {
			setKnown(byGsis, r.id("gsis_id"), year);
			setKnown(byPfr, r.id("pfr_id"), year);
		}
	}
	return { byGsis, byPfr };
};

const bornIn = (r: RowReader<PickColumn>, births: BirthYears) =>
	births.byGsis.get(r.id("gsis_id") ?? "") ??
	births.byPfr.get(r.id("pfr_player_id") ?? "");

const required = (r: RowReader<PickColumn>, column: PickColumn) => {
	const value = r.number(column);
	if (value === undefined) {
		throw new Error("draft_picks row is missing season, round or pick");
	}
	return value;
};

// Age follows the game's convention, draft season minus birth year. The table's own age column is the age on September 1 and reads a year lower for a third of picks.
export const toPick = (r: RowReader<PickColumn>, births: BirthYears): Pick => {
	const season = required(r, "season");
	const born = bornIn(r, births);
	const neverPlayed = r.number("games") === undefined;
	return {
		season,
		round: required(r, "round"),
		pick: required(r, "pick"),
		position: r.text("position"),
		college: r.text("college"),
		age: born === undefined ? null : season - born,
		careerValue: r.number("w_av") ?? (neverPlayed ? 0 : null),
		seasonsStarted: r.number("seasons_started") ?? null,
	};
};
