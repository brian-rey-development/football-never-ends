import type { Range } from "@fne/kernel";
import type { FaceConfig } from "facesjs";
import type { ProfileValueFormat } from "./profile/types.ts";

export type RosterSide = "offense" | "defense" | "special";

export type RosterSlot = {
	pos: string;
	name: string;
	side: RosterSide;
	count: number;
	target: number;
	starters: number;
	spending: number;
	leagueSpending: number;
	starterOvr: number | undefined;
	ownStarterOvr: number | undefined;
};

export type RosterStatColumn = {
	key: string;
	label: string;
	short: string;
	format: ProfileValueFormat;
};

export type RosterTrend = "up" | "flat" | "down";

export type RosterInjury = { type: string; gamesRemaining: number };

export type RosterPlayer = {
	pid: number;
	name: string;
	pos: string;
	jerseyNumber: string | undefined;
	imgURL: string | undefined;
	face: FaceConfig | undefined;
	age: number;
	ovr: Range;
	pot: Range | undefined;
	trend: RosterTrend | undefined;
	salary: number;
	exp: number;
	yearsWithTeam: number;
	draft: string;
	injury: RosterInjury | undefined;
	gamesMissed: number;
	careerInjuries: number;
	gp: number;
	gs: number;
	av: number;
	stats: Record<string, number>;
	watch: boolean;
	untradable: boolean;
	untradableMsg: string;
	justDrafted: boolean;

	// What releasing the player now leaves on the team's cap and takes off it, in thousands
	deadMoney: number;
	capSavings: number;
};

export type RosterCap = {
	payroll: number;
	salaryCap: number;
	minPayroll: number;
	luxuryPayroll: number;
	hardCap: boolean;
};

export type FootballRoster = {
	players: RosterPlayer[];
	slots: RosterSlot[];
	statColumns: Record<string, RosterStatColumn[]>;
	cap: RosterCap;
	teamRating: Range;
	medical: { regular: number; playoffs: number };
	maxRosterSize: number;
	own: boolean;
	canRelease: boolean;
};
