import { rangeOrPoint } from "@fne/kernel";
import { type ProfileStatPair, roleSpan, type RoleSpan } from "@fne/football";
import type { CollegeTeam } from "@fne/college";
import type { Player } from "../../common/types/player.ts";
import college from "../core/college/index.ts";
import type { PublicEntry, Standing } from "@fne/college";
import type { SeasonFacts } from "../core/college/index.ts";
import { defineView } from "../util/defineView.ts";
import g from "../util/g.ts";
import { classLabelOf } from "./collegeFlagged.ts";
import { lineOf } from "./footballProfile/college.ts";
import { getStarterOvrs } from "./footballRoster/league.ts";
import { getUserEstimate } from "../core/scouting/estimate/levels.ts";
import { loadUserScoutingLevel } from "../core/scouting/estimate/levels.ts";

// The deepest a board goes, about two classes of drafted players
export const BOARD_SIZE = 400;

type DraftClassRow = {
	rank: number;
	pid: number;
	name: string;
	pos: string;
	classLabel: string;
	program: { abbrev: string; name: string; conference: string };
	age: number;
	heightInches: number;
	weight: number;
	standing: Standing;
	// Where the public board places him, as a span of rounds
	round: string;
	// The role he would fill on a pro team today, which stays empty while the league has no starter at his position to measure against
	role: RoleSpan | undefined;
	// The role the scouts expect him to reach, once they have seen his potential
	potentialRole: RoleSpan | undefined;
	watch: number;
	// What he has done this season at his position
	line: ProfileStatPair[];
};

export type DraftClassBoard = {
	enabled: true;
	building: false;
	season: number;
	draftYear: number;
	positions: string[];
	conferences: string[];
	rows: DraftClassRow[];
};

type DraftClassData =
	| { enabled: false }
	| { enabled: true; building: true; season: number }
	| DraftClassBoard;

// The last place on the board that reads as each span of rounds, in rounds of the draft
const ROUND_SPANS: [number, string][] = [
	[0.625, "Round 1"],
	[1.4, "Round 1–2"],
	[2.8, "Round 2–3"],
	[4.7, "Round 3–5"],
	[7, "Round 5–7"],
];
const UNDRAFTED = "Undrafted";
const EXPECTED_TO_RETURN: Standing = "return";
const NOT_WATCHED = 0;
const NO_PROGRAM = { abbrev: "", name: "", conference: "" };

export const roundOf = (rank: number) => {
	const rounds = rank / g.get("numActiveTeams");
	return ROUND_SPANS.find(([last]) => rounds <= last)?.[1] ?? UNDRAFTED;
};

const programOf = (p: Player, teams: Map<number, CollegeTeam>) => {
	const team = teams.get(p.collegeCareer?.ctid ?? -1);
	return team
		? { abbrev: team.abbrev, name: team.name, conference: team.conference }
		: NO_PROGRAM;
};

type Scouted = {
	ovr: number;
	ovrRange?: readonly [number, number];
	pot: number;
	potRange?: readonly [number, number];
	potVisible: boolean;
};

// A prospect reads as the pro role the scouts see now and the one they expect, as pro players do. The estimates behind them stay in the worker
export const rolesOf = (e: Scouted, starterOvr: number | undefined) => ({
	role:
		starterOvr === undefined
			? undefined
			: roleSpan(rangeOrPoint(e.ovr, e.ovrRange), starterOvr),
	potentialRole:
		starterOvr === undefined || !e.potVisible
			? undefined
			: roleSpan(rangeOrPoint(e.pot, e.potRange), starterOvr),
});

const scoutedOf = (p: Player) => {
	const prospect = college.asProspect(p);
	return getUserEstimate(prospect, prospect.ratings.at(-1)!);
};

type Sources = {
	season: number;
	teams: Map<number, CollegeTeam>;
	facts: SeasonFacts | undefined;
	starterOvrs: Record<string, number | undefined>;
};

const rowOf = (
	{ p, standing }: PublicEntry<Player>,
	rank: number,
	{ season, teams, facts, starterOvrs }: Sources,
): DraftClassRow => {
	const pos = p.ratings.at(-1)!.pos;
	return {
		rank,
		pid: p.pid,
		name: `${p.firstName} ${p.lastName}`,
		pos,
		classLabel: classLabelOf(p, season),
		program: programOf(p, teams),
		age: g.get("season") - p.born.year,
		heightInches: p.hgt,
		weight: p.weight,
		standing,
		round: roundOf(rank),
		...rolesOf(scoutedOf(p), starterOvrs[pos]),
		watch: p.watch ?? NOT_WATCHED,
		line: lineOf(pos, facts?.players.get(p.pid)?.stats ?? {}),
	};
};

const distinct = (values: string[]) => [...new Set(values)].sort();

// The watch flag is read from the row as it is now, since the board is kept for the season and a flag can change any day
const fresh = async (entries: PublicEntry<Player>[]) => {
	const rows = await college.userPlayers.getAll(entries.map((e) => e.p.pid));
	const byPid = new Map(rows.map((p) => [p.pid, p]));
	return entries.flatMap((entry) => {
		const p = byPid.get(entry.p.pid);
		return p ? [{ ...entry, p }] : [];
	});
};

const shapeBoard = async (
	season: number,
	entries: PublicEntry<Player>[],
): Promise<DraftClassBoard> => {
	const teams = await college.service.getTeams();
	const sources = {
		season,
		teams: new Map(teams.map((t) => [t.ctid, t])),
		facts: await college.seasonFacts(season),
		starterOvrs: await getStarterOvrs(),
	};
	await loadUserScoutingLevel();
	const rows = (await fresh(entries)).map((entry, index) =>
		rowOf(entry, index + 1, sources),
	);
	return {
		enabled: true,
		building: false,
		season,
		draftYear: season,
		positions: distinct(rows.map((row) => row.pos)),
		conferences: distinct(rows.map((row) => row.program.conference)),
		rows,
	};
};

const expectedToLeave = (entries: PublicEntry<Player>[]) =>
	entries
		.filter((entry) => entry.standing !== EXPECTED_TO_RETURN)
		.slice(0, BOARD_SIZE);

const loadBoard = async (): Promise<DraftClassData> => {
	if (!g.get("collegeLeague")) {
		return { enabled: false };
	}
	const { season, entries } = await college.draftBoard();
	const expected = expectedToLeave(entries);
	return expected.length === 0
		? { enabled: true, building: true, season }
		: shapeBoard(season, expected);
};

export type DraftPreview = { draftYear: number; rows: DraftClassRow[] };

// The top of the board for a page about the season it follows. A page about another season has no class waiting on it
export const draftPreview = async (
	season: number,
	count: number,
): Promise<DraftPreview | undefined> => {
	const board = await college.draftBoard();
	const expected = expectedToLeave(board.entries).slice(0, count);
	if (board.season !== season || expected.length === 0) {
		return undefined;
	}
	const { draftYear, rows } = await shapeBoard(season, expected);
	return { draftYear, rows };
};

export default defineView({
	id: "collegeDraftClass",
	load: ({ updateEvents }) =>
		updateEvents.has("firstRun") ||
		updateEvents.has("gameSim") ||
		updateEvents.has("newPhase") ||
		updateEvents.has("collegeWorld") ||
		updateEvents.has("scoutingReport") ||
		updateEvents.has("watchList")
			? loadBoard()
			: undefined,
});
