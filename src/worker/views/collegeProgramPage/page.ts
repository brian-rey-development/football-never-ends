import type { CollegeRoster, CollegeSeason, CollegeTeam } from "@fne/college";
import { type ScheduledGame, type WeekResult } from "@fne/college";
import type { SeasonFacts } from "../../core/college/index.ts";
import {
	type Places,
	type Roles,
	type RosterBio,
	type ProgramPage,
	type HistoryRow,
	type RosterData,
	fullName,
	standingOf,
} from "./types.ts";
import { shapeHeader } from "./header.ts";
import {
	shapeTiles,
	yardsPerGame,
	type DraftedFrom,
	shapeDraftPicks,
} from "./tiles.ts";
import { shapePercentiles } from "./percentiles.ts";
import { gamesOf, shapeMargins } from "./margins.ts";
import { shapeLeaders } from "./leaders.ts";
import { shapeRoster, shapeProspects } from "./roster.ts";
import { shapeSchedule } from "./schedule.ts";

export const HISTORY_LINES = 10;

export const shapeHistory = (team: CollegeTeam): HistoryRow[] =>
	team.history
		.slice(-HISTORY_LINES)
		.reverse()
		.map(({ season, won, lost, confWon, confLost, rank, coach, title }) => ({
			season,
			won,
			lost,
			confWon,
			confLost,
			rank,
			coach,
			title,
		}));

const honorNames = (doc: CollegeSeason) =>
	[
		...(doc.leaders ?? []).flatMap((leader) => leader.players),
		...(doc.awards ?? []),
	].map((honor) => [honor.pid, honor.name] as const);

const departedNames = (doc: CollegeSeason) =>
	Object.entries(doc.departed ?? {}).map(
		([pid, name]) => [Number(pid), name] as const,
	);

const nameLookup = (doc: CollegeSeason, bios: readonly RosterBio[]) =>
	new Map<number, string>([
		...departedNames(doc),
		...honorNames(doc),
		...bios.map((bio) => [bio.pid, fullName(bio)] as const),
	]);

const resultsKept = (
	team: CollegeTeam,
	doc: CollegeSeason,
	facts: SeasonFacts | undefined,
) => {
	const record = standingOf(doc, team.ctid);
	return record.won + record.lost === 0 || gamesOf(team, facts).length > 0;
};

export type ProgramInput = {
	team: CollegeTeam;
	teams: readonly CollegeTeam[];
	doc: CollegeSeason;
	facts: SeasonFacts | undefined;
	roster: CollegeRoster | undefined;
	bios: readonly RosterBio[];
	upcoming: readonly ScheduledGame[];
	places?: Places;
	draftYear: number;
	roles?: Roles;
	weeks?: readonly WeekResult[];
	drafted?: readonly DraftedFrom[];
};

const overviewOf = (
	{ team, teams, doc, facts, bios, draftYear, roles }: ProgramInput,
	shaped: RosterData,
) => ({
	margins: shapeMargins(team, teams, facts),
	percentiles: shapePercentiles(team, teams, doc, facts),
	leaders: shapeLeaders(team, facts, nameLookup(doc, bios)),
	history: shapeHistory(team),
	prospects: shapeProspects(shaped.rows, roles),
	draftYear,
});

export const shapeProgram = (input: ProgramInput): ProgramPage => {
	const { team, teams, doc, facts, roster, bios, upcoming, places } = input;
	const { weeks = [], drafted = [] } = input;
	const shaped = shapeRoster(team, roster, bios, facts, places, teams);
	return {
		header: shapeHeader(team, doc),
		tiles: shapeTiles(
			team,
			teams,
			doc,
			yardsPerGame(team.ctid, weeks),
			shapeDraftPicks(team.ctid, drafted),
		),
		overview: overviewOf(input, shaped),
		resultsKept: resultsKept(team, doc, facts),
		roster: shaped,
		schedule: shapeSchedule(team, teams, doc, facts, upcoming),
	};
};
