import type { Range } from "@fne/kernel";

export type DraftHonors = {
	mvp: number;
	roy: number;
	allLeague: number;
	hof: boolean;
};

export type DraftStatus =
	| { kind: "active"; tid: number }
	| { kind: "freeAgent" }
	| { kind: "retired"; year: number };

// A drafted player as the user's scouts and the record books see him. Ability is a scouted range, and only while he still plays
export type DraftedPlayer = {
	pid: number;
	name: string;
	pos: string;
	draftYear: number;
	round: number;
	pick: number;
	tid: number;
	originalTid: number;
	ageAtDraft: number;
	status: DraftStatus;
	ovr: Range | undefined;
	seasons: number;
	gp: number;
	av: number;
	keyStats: string;
	honors: DraftHonors;
};
