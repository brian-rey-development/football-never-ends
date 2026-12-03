import type { LeagueUrlParts } from "@fne/contract";
import type { Phase } from "./types/phase.ts";

export type GameTime = { season: number; phase: Phase };

// A to-do the user wrote, kept per team so multi-team mode keeps each office separate
export type GmTaskWithoutKey = {
	tid: number;
	text: string;
	pid?: number;
	done: boolean;
	created: GameTime;
	completed?: GameTime;
};

export type GmTask = GmTaskWithoutKey & { id: number };

type OfficeLink = LeagueUrlParts;

export type MatterIcon =
	| "roster"
	| "cap"
	| "depth"
	| "contracts"
	| "talks"
	| "draft"
	| "scouting"
	| "needs"
	| "mail";

// Also the key of the wording in the UI catalog, which turns a matter into text
export type MatterKey =
	| "cut"
	| "sign"
	| "cap"
	| "talks"
	| "reSign"
	| "expiring"
	| "draft"
	| "scout"
	| "inbox"
	| "depth"
	| "depthMany"
	| "needsOne"
	| "needsFew"
	| "needsMore";

// Counts travel as numbers and the UI pluralizes them, so the worker never words a matter
export type MatterValues = Record<string, string | number>;

// Built from league state each time the office loads, so it clears itself once handled
export type Matter = {
	key: MatterKey;
	values: MatterValues;
	urgent: boolean;
	icon: MatterIcon;
	link: OfficeLink;
};

type NoteKind = "player" | "teamSeason" | "draftPick" | "game";

export type OfficeNote = {
	key: string;
	kind: NoteKind;
	title: string;
	sub: string;
	note: string;
	link: OfficeLink;
};
