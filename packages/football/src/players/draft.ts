import type { Range } from "@fne/kernel";
import type { RosterInjury, RosterSlot } from "./roster.ts";

export type DraftProspect = {
	pid: number;
	name: string;
	pos: string;
	age: number;
	rank: number;
	ovr: Range;
	pot: Range | undefined;
	injury: RosterInjury | undefined;
	watch: boolean;
};

export type DraftSelection = Pick<
	DraftProspect,
	"pid" | "name" | "pos" | "ovr"
>;

export type DraftSlot = {
	key: string;
	dpid: number | undefined;
	round: number;
	pick: number;
	tid: number;
	originalTid: number;
	selection: DraftSelection | undefined;
};

export type FootballDraft = {
	prospects: DraftProspect[];
	order: DraftSlot[];
	positions: RosterSlot[];
	// Where each prospect sits on the user's own board, by pid
	boardRanks: Record<number, number>;
};

export type ScoutingStatus = {
	pending: boolean;
	reports: number;
	block: string | undefined;
};

export type ScoutedProspect = DraftProspect & { scouting: ScoutingStatus };

export type DraftClass = {
	season: number;
	prospects: ScoutedProspect[];
	// Its players are still college players, and enter the pool when the college season ends
	inCollege: boolean;
};

export type ScoutingCapacity = {
	perWeek: number;
	used: number;
	remaining: number;
};

export type FootballDraftScouting = {
	classes: DraftClass[];
	positions: RosterSlot[];
	enabled: boolean;
	capacity: ScoutingCapacity;
};
