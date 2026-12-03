import type { CollegeRoster, CollegeSeason, CollegeTeam } from "@fne/college";
import type { Player } from "../../../common/types/player.ts";
import type { RouteParams } from "@fne/contract";
import college from "../../core/college/index.ts";
import { REGULAR_WEEKS, type WeekResult } from "@fne/college";
import type { SeasonFacts } from "../../core/college/index.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import { validateOption, validateSeason } from "../../util/processInputs.ts";
import { rolesOf } from "../collegeDraftClass.ts";
import { openCollege } from "../collegePrograms.ts";
import { getStarterOvrs } from "../footballRoster/league.ts";
import {
	TABS,
	type ProgramTab,
	type Places,
	type Roles,
	type ProgramData,
	FIRST_ROUND,
	NO_ROLES,
} from "./types.ts";
import { gamesOf } from "./margins.ts";
import { shapeProgram } from "./page.ts";
import { getUserEstimate } from "../../core/scouting/estimate/levels.ts";
import { loadUserScoutingLevel } from "../../core/scouting/estimate/levels.ts";

const DRAFT_WINDOW = 5;

export const processInputs = (params: RouteParams<"collegeProgram">) => ({
	abbrev: params.abbrev,
	tab: validateOption(params.tab, TABS, "overview"),
});

const sameAbbrev = (a: string, b: string) =>
	a.toLowerCase() === b.toLowerCase();

// In the pro offseason the next season's roster exists, with the returning players a year older and the new recruits
const presentRoster = async (season: number) =>
	(await college.service.getRoster(season + 1)) ??
	college.service.getRoster(season);

const pidsOf = (
	team: CollegeTeam,
	roster: CollegeRoster | undefined,
	facts: SeasonFacts | undefined,
) => {
	const onRoster = [...(roster?.pid ?? [])].filter(
		(_, i) => roster?.ctid[i] === team.ctid,
	);
	const played = [...(facts?.players ?? [])]
		.filter(([, player]) => player.ctid === team.ctid)
		.map(([pid]) => pid);
	return [...new Set([...onRoster, ...played])];
};

const upcomingOf = (season: number, doc: CollegeSeason) =>
	(doc.revealedWeek ?? 0) < REGULAR_WEEKS
		? college.service.getSchedule(season)
		: Promise.resolve([]);

const scoutedOf = (p: Player) => {
	const prospect = college.asProspect(p);
	return getUserEstimate(prospect, prospect.ratings.at(-1)!);
};

// Only the players the board ranks are read, so a program with none costs no read of the pro league
const rolesOfRanked = async (
	bios: readonly Player[],
	places: Places,
): Promise<Roles> => {
	const ranked = bios.filter((p) => places.get(p.pid)?.rank !== undefined);
	if (ranked.length === 0) {
		return NO_ROLES;
	}
	const starterOvrs = await getStarterOvrs();
	await loadUserScoutingLevel();
	return new Map(
		ranked.map((p) => [
			p.pid,
			rolesOf(scoutedOf(p), starterOvrs[p.ratings.at(-1)!.pos]).role,
		]),
	);
};

const weeksOf = async (team: CollegeTeam, facts: SeasonFacts | undefined) => {
	const played = [...new Set(gamesOf(team, facts).map((game) => game.week))];
	const weeks = await Promise.all(
		played.map((week) => college.service.getWeek(facts!.season, week)),
	);
	return weeks.filter((week): week is WeekResult => week !== undefined);
};

const draftedIn = (year: number) =>
	idb.merged.players.getAll(
		{ draftYear: year },
		{ filter: (p) => p.draft.year === year && p.draft.round >= FIRST_ROUND },
	);

// The drafts held before the class the board waits on
const lastDrafts = async (draftYear: number) =>
	(
		await Promise.all(
			Array.from({ length: DRAFT_WINDOW }, (_, i) =>
				draftedIn(draftYear - 1 - i),
			),
		)
	).flat();

const readPage = async (
	season: number,
	team: CollegeTeam,
	doc: CollegeSeason,
) => {
	const [facts, roster, upcoming, board] = await Promise.all([
		college.seasonFacts(season),
		presentRoster(season),
		upcomingOf(season, doc),
		college.draftBoard(),
	]);
	const bios = await college.service.getPlayers(pidsOf(team, roster, facts));
	return {
		facts,
		roster,
		upcoming,
		bios,
		places: board.places,
		draftYear: board.season,
	};
};

const loadPage = async (
	season: number,
	team: CollegeTeam,
	teams: CollegeTeam[],
	doc: CollegeSeason,
) => {
	const read = await readPage(season, team, doc);
	return shapeProgram({
		team,
		teams,
		doc,
		...read,
		roles: await rolesOfRanked(read.bios, read.places),
		weeks: await weeksOf(team, read.facts),
		drafted: await lastDrafts(read.draftYear),
	});
};

export const loadProgram = async (
	abbrev: string,
	tab: ProgramTab,
): Promise<ProgramData> => {
	if (!g.get("collegeLeague")) {
		return { enabled: false };
	}
	const season = validateSeason(undefined);
	const opened = await openCollege(season);
	if (!opened) {
		return { enabled: true, building: true, season };
	}
	const team = opened.teams.find((t) => sameAbbrev(t.abbrev, abbrev));
	const page = team
		? await loadPage(season, team, opened.teams, opened.doc)
		: undefined;
	return { enabled: true, building: false, season, tab, page };
};
