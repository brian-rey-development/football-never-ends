import { type RoleSpan } from "@fne/football";
import type {
	CollegeSeason,
	CollegeStanding,
	CollegeTeamSeason,
} from "@fne/college";
import type { Player } from "../../../common/types/player.ts";
import type { BoardPlace } from "../../core/college/index.ts";
import { blankRecord, recordsOf } from "../collegePrograms.ts";

export const TABS = ["overview", "roster", "schedule"] as const;

export type ProgramTab = (typeof TABS)[number];

export type Stats = Readonly<Record<string, number>>;

export type Where = "vs" | "at" | "neutral";

export type StatPair = { value: string; unit: string };

export type RosterGroup = "offense" | "defense" | "special";

export type Places = ReadonlyMap<number, BoardPlace>;

export type Roles = ReadonlyMap<number, RoleSpan | undefined>;

export type RosterBio = Pick<
	Player,
	| "pid"
	| "firstName"
	| "lastName"
	| "born"
	| "hgt"
	| "weight"
	| "collegeCareer"
	| "jerseyNumber"
>;

export type ProgramHeader = {
	ctid: number;
	abbrev: string;
	name: string;
	nickname: string;
	jersey: [string, string, string] | undefined;
	conference: string;
	division: string;
	won: number;
	lost: number;
	confWon: number;
	confLost: number;
	rank: number | undefined;
	finalRank: boolean;
	nationalChampion: boolean;
	conferenceChampion: boolean;
	seed: number | undefined;
	coach: string;
	coachSince: number;
	coachWon: number;
	coachLost: number;
	scheme: string;
};

export type YardsPerGame = { offense: number; defense: number };

export type DraftPicks = { total: number; firstRound: number };

export type ProgramTiles = {
	won: number;
	lost: number;
	confWon: number;
	confLost: number;
	pointsFor: number | undefined;
	pointsAgainst: number | undefined;
	yardsFor: number | undefined;
	yardsAgainst: number | undefined;
	draftPicks: DraftPicks | undefined;
	prestigeStars: number;
	prestigeRank: number;
	programs: number;
	nationalTitles: number;
	conferenceTitles: number;
};

export type PercentileKey =
	| "pointsFor"
	| "pointsAgainst"
	| "yardsFor"
	| "epaPlay"
	| "success"
	| "passRate";

export type PercentileRow = {
	key: PercentileKey;
	label: string;
	percentile: number;
	value: number;
	// The middle program nationally, own value included, so the reader knows what the percentile is measured against
	median: number;
	digits: number;
	unit?: string;
	tip?: string;
	// A fact about how the program plays, which a high or low percentile does not make good or bad
	neutral?: true;
};

export type MarginBar = {
	week: number;
	opponent: string;
	margin: number;
	won: boolean;
	where: Where;
	pts: number;
	oppPts: number;
};

export type LeaderRow = {
	category: string;
	leader:
		| { pid: number; name: string; line: StatPair[]; advanced?: StatPair }
		| undefined;
};

export type HistoryRow = {
	season: number;
	won: number;
	lost: number;
	confWon: number;
	confLost: number;
	rank: number;
	coach: string;
	title: CollegeTeamSeason["title"];
};

export type RosterRow = {
	pid: number;
	name: string;
	number: string | undefined;
	pos: string;
	group: RosterGroup;
	depth: number;
	starter: boolean;
	classYear: number;
	redshirt: boolean;
	classLabel: string;
	// The program he left, when he arrived for the season the roster shows
	transferredFrom: string | undefined;
	age: number;
	hgt: number;
	weight: number;
	stars: number | undefined;
	gp: number | undefined;
	line: StatPair[];
	awards: string[];
	// Where the public board of the coming draft has him, when he could be in it
	draft: BoardPlace | undefined;
};

export type ProspectRow = {
	pid: number;
	name: string;
	pos: string;
	classLabel: string;
	standing: BoardPlace["standing"];
	rank: number;
	round: string;
	// The role the scouts see the player filling on a pro team today, empty while they have none to name
	role: RoleSpan | undefined;
};

export type RosterData = {
	season: number | undefined;
	statSeason: number | undefined;
	rows: RosterRow[];
};

export type Opponent = { ctid: number; abbrev: string; name: string };

export type PlayedRow = {
	week: number;
	where: Where;
	opponent: Opponent & { rank: number | undefined };
	won: boolean;
	pts: number;
	oppPts: number;
	after: { won: number; lost: number };
	kind: string;
};

export type UpcomingRow = {
	week: number;
	where: Where;
	opponent: Opponent;
	kind: string;
};

export type ScheduleData = { games: PlayedRow[]; upcoming: UpcomingRow[] };

export type ProgramPage = {
	header: ProgramHeader;
	tiles: ProgramTiles;
	overview: {
		margins: MarginBar[];
		percentiles: PercentileRow[];
		leaders: LeaderRow[];
		history: HistoryRow[];
		prospects: ProspectRow[];
		// The class of the draft the prospects wait for, which follows the college season and not the pro one
		draftYear: number;
	};
	// False for a season that has a record and no game results, as one played while the world was built
	resultsKept: boolean;
	roster: RosterData;
	schedule: ScheduleData;
};

export type ProgramData =
	| { enabled: false }
	| { enabled: true; building: true; season: number }
	| {
			enabled: true;
			building: false;
			season: number;
			tab: ProgramTab;
			page: ProgramPage | undefined;
	  };

export const FIRST_ROUND = 1;

export const NO_ROLES: Roles = new Map();

export const fullName = (bio: RosterBio) => `${bio.firstName} ${bio.lastName}`;

export const standingOf = (doc: CollegeSeason, ctid: number): CollegeStanding =>
	recordsOf(doc).get(ctid) ?? blankRecord(ctid);
