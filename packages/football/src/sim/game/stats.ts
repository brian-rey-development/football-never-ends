import type { TeamNum } from "../../playByPlay.ts";
import type { PlayerGameSim } from "../types.ts";
import type { GameSimHost } from "./host.ts";

export type StatsHost = Pick<GameSimHost, "lngTracker" | "playByPlay" | "team">;

// Called for every stat of every play, so plain comparisons instead of set lookups
const isOncePerGame = (s: string) => s === "gs" || s === "gp" || s === "advGp";

// The tracked field goal keys go through recordStat so a reverted kick reverts them too, but they never reach the play-by-play stream
const isUnloggedKickStat = (s: string) =>
	s === "fgaTrk" || s === "fgTrk" || s === "fgExp";

const isLoggedTeamOnlyStat = (s: string) =>
	s === "pts" || s === "pen" || s === "penYds" || s === "sPts" || s === "sAtt";

const applyPlayerStat = (
	sim: StatsHost,
	p: PlayerGameSim,
	s: string,
	amt: number,
	signedAmount: number,
	isLng: boolean,
	remove?: boolean,
) => {
	if (isOncePerGame(s)) {
		// gs check is in case player starts on offense and defense, only record once
		p.stat[s] = 1;
	} else if (isLng) {
		p.stat[s] = sim.lngTracker.log("player", p.id, s, amt, remove);
	} else {
		p.stat[s]! += signedAmount;
	}
};

const logTeamOnlyStat = (
	sim: StatsHost,
	t: TeamNum,
	s: string,
	signedAmount: number,
) => {
	// Team points, and also team penalties like delay of game, for the team penalty display at the top
	sim.playByPlay.logStat(t, undefined, s, signedAmount);

	if (s === "pts") {
		const teamStat = sim.team[t].stat;
		const qtr = teamStat.ptsQtrs.length - 1;
		teamStat.ptsQtrs[qtr]! += signedAmount;
	}
};

const logStatToPlayByPlay = (
	sim: StatsHost,
	t: TeamNum,
	p: PlayerGameSim | undefined,
	s: string,
	signedAmount: number,
	isLng: boolean,
) => {
	if (p !== undefined) {
		const logAmount = isLng ? p.stat[s]! : signedAmount;
		sim.playByPlay.logStat(t, p.id, s, logAmount);
	} else if (isLoggedTeamOnlyStat(s)) {
		logTeamOnlyStat(sim, t, s, signedAmount);
	}
};

const applyTeamStat = (
	sim: StatsHost,
	t: TeamNum,
	s: string,
	amt: number,
	signedAmount: number,
	isLng: boolean,
	remove?: boolean,
) => {
	const teamStat = sim.team[t].stat;
	if (isLng) {
		teamStat[s] = sim.lngTracker.log("team", t, s, amt, remove);
	} else {
		teamStat[s]! += signedAmount;
	}
};

// Pass undefined as p for some team-only stats
export const recordStat = (
	sim: StatsHost,
	t: TeamNum,
	p: PlayerGameSim | undefined,
	s: string,
	amt: number = 1,
	remove?: boolean,
) => {
	const signedAmount = remove ? -amt : amt;

	const isLng = s.endsWith("Lng");

	if (p !== undefined) {
		applyPlayerStat(sim, p, s, amt, signedAmount, isLng, remove);
	}

	if (!isOncePerGame(s)) {
		applyTeamStat(sim, t, s, amt, signedAmount, isLng, remove);

		if (isUnloggedKickStat(s)) {
			return;
		}

		logStatToPlayByPlay(sim, t, p, s, signedAmount, isLng);
	}
};
