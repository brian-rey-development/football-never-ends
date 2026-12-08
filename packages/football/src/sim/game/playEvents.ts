import type { State } from "./PlayState.ts";
import { type PlayerGameSim } from "../types.ts";
import { type TeamNum } from "../../playByPlay.ts";

export type PlayEvent =
	| {
			type: "k";
			p: PlayerGameSim;
			kickTo: number;
	  }
	| {
			type: "onsideKick";
			p: PlayerGameSim;
			kickTo: number;
	  }
	| {
			type: "touchbackKick";
			p: PlayerGameSim;
	  }
	| {
			type: "kr";
			p: PlayerGameSim;
			yds: number;
	  }
	| {
			type: "onsideKickRecovery";
			success: boolean;
			kicker: PlayerGameSim;
			p: PlayerGameSim;
			yds: number;
	  }
	| {
			type: "krTD";
			p: PlayerGameSim;
	  }
	| {
			type: "p";
			p: PlayerGameSim;
			yds: number;
	  }
	| {
			type: "touchbackPunt";
			p: PlayerGameSim;
	  }
	| {
			type: "pr";
			p: PlayerGameSim;
			yds: number;
	  }
	| {
			type: "prTD";
			p: PlayerGameSim;
	  }
	| {
			type: "rus";
			p: PlayerGameSim;
			yds: number;
			outOfBounds?: boolean;
			rbw?: Map<PlayerGameSim, { won: boolean }>;
	  }
	| {
			type: "rusTD";
			p: PlayerGameSim;
	  }
	| {
			type: "kneel";
			p: PlayerGameSim;
			yds: number;
	  }
	| {
			type: "sk";
			qb: PlayerGameSim;
			p: PlayerGameSim;
			ol: PlayerGameSim | undefined;
			yds: number;
	  }
	| {
			type: "dropback";
			qb: PlayerGameSim;
			pbw: Map<PlayerGameSim, { won: boolean }>;
	  }
	| {
			type: "pss";
			qb: PlayerGameSim;
			// A throwaway targets nobody
			target: PlayerGameSim | undefined;
			defender: PlayerGameSim | undefined;
			airYds: number | undefined;
	  }
	| {
			type: "pssCmp";
			qb: PlayerGameSim;
			target: PlayerGameSim;
			yds: number;
			outOfBounds?: boolean;
	  }
	| {
			type: "pssInc";
			defender: PlayerGameSim | undefined;
	  }
	| {
			type: "pssTD";
			qb: PlayerGameSim;
			target: PlayerGameSim;
	  }
	| {
			type: "int";
			qb: PlayerGameSim;
			defender: PlayerGameSim;
			ydsReturn: number;
	  }
	| {
			type: "intTD";
			p: PlayerGameSim;
	  }
	| {
			type: "touchbackInt";
	  }
	| {
			type: "xp";
			p: PlayerGameSim;
			distance: number;
			made: boolean;
	  }
	| {
			type: "fg";
			p: PlayerGameSim;
			distance: number;
			made: boolean;
			late: boolean;
	  }
	| {
			type: "penalty";
			p: PlayerGameSim | undefined;
			automaticFirstDown: boolean;
			name: string;
			penYds: number;
			spotYds: number | undefined; // undefined if not spot/tackOn foul
			tackOn: boolean;
			t: TeamNum;
	  }
	| {
			type: "fmb";
			pFumbled: PlayerGameSim;
			pForced: PlayerGameSim;
			yds: number;
	  }
	| {
			type: "fmbRec";
			pFumbled: PlayerGameSim;
			pRecovered: PlayerGameSim;
			lost: boolean;
			yds: number;
	  }
	| {
			type: "fmbTD";
			p: PlayerGameSim;
	  }
	| {
			type: "twoPointConversion";
			t: TeamNum;
	  }
	| {
			type: "twoPointConversionDone";
			t: TeamNum;
			made: boolean;
	  }
	| {
			type: "defSft";
			p: PlayerGameSim;
	  }
	| {
			type: "possessionChange";
			subtype: "kickoff" | "punt" | "missedFg" | "turnover";
			yds: number;
	  }
	| {
			type: "tck";
			tacklers: Set<PlayerGameSim>;
			loss: boolean;
	  }
	| {
			type: "newDrive";
	  };

export type PlayType = PlayEvent["type"];

export type PlayEventOf<T extends PlayType> = Extract<PlayEvent, { type: T }>;

export type PlayEventPenalty = PlayEventOf<"penalty">;

type PlayEventNonPenalty = Exclude<PlayEvent, PlayEventPenalty>;

export type StatChange = [
	t: TeamNum,
	p: PlayerGameSim | undefined,
	s: string,
	amt?: number,
	remove?: boolean,
];

export type PenaltyInfo = {
	halfDistanceToGoal: boolean;
	onDefense: boolean;
	penYdsSigned: number;
	placeOnOne: boolean;
};

export type WrappedPenaltyEvent = {
	event: PlayEventPenalty;
	statChanges: StatChange[];
	penaltyInfo: PenaltyInfo;
};

export type WrappedPlayEvent =
	| {
			event: PlayEventNonPenalty;
			statChanges: StatChange[];
	  }
	| WrappedPenaltyEvent;

// Events that move the ball, so a later spot foul is enforced from where they left it
export const UPDATE_SPOT_OF_ENFORCEMENT = new Set<PlayType>([
	"possessionChange",
	"k",
	"onsideKick",
	"touchbackKick",
	"kr",
	"onsideKickRecovery",
	"p",
	"touchbackPunt",
	"touchbackInt",
	"pr",
	"rus",
	"kneel",
	"sk",
	"pssCmp",
	"int",
	"fg",
	"xp",
	"fmb",
	"fmbRec",
]);

export const getPts = (event: PlayEvent, twoPointConversion: boolean) => {
	if (event.type.endsWith("TD")) {
		return twoPointConversion ? 2 : 6;
	}
	if (event.type === "xp" && event.made) {
		return 1;
	}
	if (event.type === "fg" && event.made) {
		return 3;
	}
	return event.type === "defSft" ? 2 : undefined;
};

export const getPenaltyInfo = (
	state: State,
	event: PlayEventPenalty,
): PenaltyInfo => {
	const side = state.o === event.t ? "off" : "def";
	const penYdsSigned = side === "off" ? -event.penYds : event.penYds;
	return {
		halfDistanceToGoal: side === "off" && state.scrimmage / 2 < event.penYds,
		onDefense: event.t === state.d,
		penYdsSigned,
		placeOnOne: side === "def" && state.scrimmage + penYdsSigned > 99,
	};
};
