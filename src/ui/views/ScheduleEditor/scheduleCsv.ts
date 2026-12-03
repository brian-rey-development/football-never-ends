import { ALL_STAR_GAME_TIDS, TRADE_DEADLINE_TIDS } from "@fne/football";
import { csvFormatRows, csvParse } from "d3-dsv";
import { groupByUnique, orderBy } from "../../../common/utils.ts";
import { downloadFile } from "../../util/downloadFile.ts";
import type { Schedule, Team } from "./types.ts";

// If these are ever changed it will break any previous CSV schedules on import, so be careful!
const ALL_STAR_GAME_LABEL = "All-Star Game";
const TRADE_DEADLINE_LABEL = "Trade Deadline";

type CsvRow = Record<string, string | undefined>;
type TeamsByAbbrev = Record<string, Team | undefined>;
type DayGame = { away: Team; home: Team };
type SpecialGame = Extract<
	Schedule[number],
	{ type: "allStarGame" | "tradeDeadline" }
>;

type ParseState = {
	teamColumns: string[];
	teamsByAbbrev: TeamsByAbbrev;
	gamesByDay: Map<number, DayGame[]>;
	teamsByDay: Map<number, Set<number>>;
	specials: SpecialGame[];
};

const findDuplicates = (strings: string[]) => {
	const seen = new Set<string>();
	const duplicates = new Set<string>();

	for (const string of strings) {
		if (seen.has(string)) {
			duplicates.add(string);
		} else {
			seen.add(string);
		}
	}

	return duplicates;
};

const parseTeamColumns = (
	columns: string[],
	teams: Team[],
	teamsByAbbrev: TeamsByAbbrev,
) => {
	const teamColumns = columns.slice(1).map((abbrev) => abbrev.trim());
	if (!teamColumns[0]) {
		throw new Error("No team columns found");
	}
	for (const abbrev of teamColumns) {
		if (!teamsByAbbrev[abbrev]) {
			throw new Error(
				`Unknown abbrev in header: "${abbrev}". Available teams: ${teams.map((t) => t.seasonAttrs.abbrev).join(", ")}`,
			);
		}
	}
	const duplicateAbbrevs = findDuplicates(teamColumns);
	if (duplicateAbbrevs.size > 0) {
		const array = Array.from(duplicateAbbrevs);
		throw new Error(`Duplicate abbrevs in header: ${array.join(", ")}`);
	}
	return teamColumns;
};

const parseDay = (dayStr: string, maxDayAlreadyPlayed: number) => {
	const day = Number.parseInt(dayStr);
	if (Number.isNaN(day)) {
		throw new Error(`Invalid day "${dayStr}". Must be a number.`);
	}
	if (day <= maxDayAlreadyPlayed) {
		throw new Error(
			`Day ${day} has already been played. Cannot upload schedules for days <= ${maxDayAlreadyPlayed}.`,
		);
	}
	return day;
};

const makeSpecial = (label: string, day: number): SpecialGame =>
	label === ALL_STAR_GAME_LABEL
		? {
				type: "allStarGame",
				day,
				homeTid: ALL_STAR_GAME_TIDS[0],
				awayTid: ALL_STAR_GAME_TIDS[1],
			}
		: {
				type: "tradeDeadline",
				day,
				homeTid: TRADE_DEADLINE_TIDS[0],
				awayTid: TRADE_DEADLINE_TIDS[1],
			};

const readSpecial = (
	row: CsvRow,
	teamColumns: string[],
	day: number,
): SpecialGame | undefined => {
	const firstCell = row[teamColumns[0]!]?.trim();
	if (firstCell !== ALL_STAR_GAME_LABEL && firstCell !== TRADE_DEADLINE_LABEL) {
		return undefined;
	}
	for (const abbrev of teamColumns.slice(1)) {
		if (row[abbrev]?.trim()) {
			throw new Error(`${firstCell} must be the only entry on day ${day}`);
		}
	}
	return makeSpecial(firstCell, day);
};

const readGameCell = (
	state: ParseState,
	row: CsvRow,
	colAbbrev: string,
	day: number,
	teamsOnDay: Set<number>,
) => {
	const cellAbbrev = row[colAbbrev]?.trim();
	if (!cellAbbrev) {
		return undefined;
	}

	const colTeam = state.teamsByAbbrev[colAbbrev]!;

	const cellTeam = state.teamsByAbbrev[cellAbbrev];
	if (!cellTeam) {
		throw new Error(
			`Unknown opponent "${cellAbbrev}" for ${colAbbrev} on day ${day}`,
		);
	}
	if (colTeam.tid === cellTeam.tid) {
		throw new Error(`${colAbbrev} cannot play itself on day ${day}`);
	}
	if (teamsOnDay.has(cellTeam.tid)) {
		throw new Error(`${cellAbbrev} has multiple games on day ${day}`);
	}

	teamsOnDay.add(cellTeam.tid);

	return { away: cellTeam, home: colTeam };
};

const readGames = (state: ParseState, row: CsvRow, day: number) => {
	const dayGames = state.gamesByDay.getOrInsertComputed(day, () => []);
	const teamsOnDay = state.teamsByDay.getOrInsertComputed(day, () => new Set());

	for (const colAbbrev of state.teamColumns) {
		const game = readGameCell(state, row, colAbbrev, day, teamsOnDay);
		if (game) {
			dayGames.push(game);
		}
	}
};

const readRow = (
	state: ParseState,
	row: CsvRow,
	dayColumn: string,
	maxDayAlreadyPlayed: number,
) => {
	const dayStr = row[dayColumn];
	if (!dayStr) {
		return;
	}

	const day = parseDay(dayStr, maxDayAlreadyPlayed);
	const special = readSpecial(row, state.teamColumns, day);
	if (special) {
		state.specials.push(special);
		return;
	}

	readGames(state, row, day);
};

const buildSchedule = (state: ParseState): Schedule => {
	const newSchedule: Schedule = [...state.specials];
	for (const [day, dayGames] of state.gamesByDay) {
		for (const { away, home } of dayGames.values()) {
			newSchedule.push({
				type: "game",
				day,
				awayTid: away.tid,
				awayAbbrev: away.seasonAttrs.abbrev,
				homeTid: home.tid,
				homeAbbrev: home.seasonAttrs.abbrev,
			});
		}
	}

	return orderBy(newSchedule, ["day"]);
};

export const validateAndParseScheduleCSV = (
	csvText: string,
	teams: Team[],
	maxDayAlreadyPlayed: number,
): Schedule => {
	const parsed = csvParse(csvText);

	const teamsByAbbrev = groupByUnique(teams, (t) => t.seasonAttrs.abbrev);
	const state: ParseState = {
		teamColumns: parseTeamColumns(parsed.columns, teams, teamsByAbbrev),
		teamsByAbbrev,
		gamesByDay: new Map(),
		teamsByDay: new Map(),
		specials: [],
	};

	const dayColumn = parsed.columns[0];
	if (dayColumn) {
		for (const row of parsed) {
			readRow(state, row, dayColumn, maxDayAlreadyPlayed);
		}
	}

	return buildSchedule(state);
};

const exportDayRow = (
	day: number,
	games: Schedule[number][],
	abbrevs: string[],
	abbrevToIdx: Map<string, number>,
) => {
	const row = Array<string>(abbrevs.length + 1).fill("");
	row[0] = String(day);
	for (const game of games) {
		if (game.type === "allStarGame") {
			row[1] = ALL_STAR_GAME_LABEL;
		} else if (game.type === "tradeDeadline") {
			row[1] = TRADE_DEADLINE_LABEL;
		} else if (game.type === "game") {
			const homeIdx = abbrevToIdx.get(game.homeAbbrev);
			if (homeIdx !== undefined) {
				row[homeIdx + 1] = game.awayAbbrev;
			}
		}
	}
	return row;
};

export const exportScheduleCSV = (schedule: Schedule, teams: Team[]) => {
	const sortedTeams = orderBy(teams, (t) => t.seasonAttrs.abbrev);
	const abbrevs = sortedTeams.map((t) => t.seasonAttrs.abbrev);
	const abbrevToIdx = new Map(abbrevs.map((a, i) => [a, i]));

	const dayMap = new Map<number, Schedule[number][]>();
	for (const game of schedule) {
		if (game.type === "completed" || game.type === "placeholder") {
			continue;
		}
		dayMap.getOrInsertComputed(game.day, () => []).push(game);
	}

	const rows: string[][] = [["Day", ...abbrevs]];
	for (const day of orderBy([...dayMap.keys()], (d) => d)) {
		rows.push(exportDayRow(day, dayMap.get(day)!, abbrevs, abbrevToIdx));
	}

	downloadFile("schedule.csv", csvFormatRows(rows), "text/csv");
};
