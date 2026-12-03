import type { ReactNode } from "react";
import type {
	PlayByPlayEvent,
	PlayByPlayEventOutput,
	PlayByPlayEventScore,
	PlayerInjury,
} from "@fne/football";
import type { LiveGameBoxScore } from "../LiveGamePlaybackBase.ts";
import type { getScoreInfo } from "./scoreInfo.ts";

type BoxScorePlayer = {
	name: string;
	pid: number;
	injury: PlayerInjury;
};

type BoxScoreTeam = {
	abbrev: string;
	players: BoxScorePlayer[];
	pts: number;
	ptsQtrs: number[];
	sAtt?: number;
	sPts?: number;
	timeouts: number;
	[key: string]: unknown;
};

export type SportState = {
	awaitingAfterTouchdown: boolean;
	awaitingKickoff: boolean;
	awaitingShootout: boolean;
	t: 0 | 1;
	scrimmage: number;
	toGo: number;
	plays: {
		down: number;
		toGo: number;
		scrimmage: number;
		yards: number;
		texts: ReactNode[];
		scoreInfo: ReturnType<typeof getScoreInfo> | undefined;
		intendedPossessionChange: boolean; // For punts and kickoffs
		turnover: boolean;
		flags: (null | { text: ReactNode; accept: boolean })[];
		countsTowardsNumPlays: boolean;
		countsTowardsYards: boolean;
		tagOverride: string | undefined;
		subPlay: boolean; // subPlay is like a kick return or turnover return
		// Part of yards that came from an accepted penalty, drawn in yellow
		penaltyYards: number;

		// Team with the ball after the play ends
		t: 0 | 1;
	}[];
	text: string;
	newPeriodText: ReactNode | undefined;
};

export type Event = PlayByPlayEvent<PlayByPlayEventOutput>;

// Events that are part of a play, rather than something happening between plays
export type PlayEvent = Exclude<
	Event,
	{
		type:
			| "clock"
			| "init"
			| "overtime"
			| "quarter"
			| "removeLastScore"
			| "stat"
			| "timeouts";
	}
>;

export type BoxScore = LiveGameBoxScore<BoxScoreTeam> & {
	scoringSummary: PlayByPlayEventScore[];
};
